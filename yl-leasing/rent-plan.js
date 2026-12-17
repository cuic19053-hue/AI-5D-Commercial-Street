/* 固定租金计划。每期是一条合同约定，不生成月账、到账或逾期记录。 */
(function(root){
  'use strict';
  const L=typeof module!=='undefined'?require('./domain.js'):root.Lease;
  const step={'月付':1,'季付':3,'半年付':6,'年付':12,'一次性':600};
  const day=86400000;
  const iso=ms=>new Date(ms).toISOString().slice(0,10);
  const valid=s=>typeof s==='string'&&/^(19|20|21)\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&iso(Date.parse(s))===s;
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  // 每次从原始日历锚点推移，1 月 31 日 → 2 月末 → 3 月 31 日。
  function shift(date,n){
    const d=new Date(date),y=d.getUTCFullYear(),m=d.getUTCMonth()+n;
    return Date.UTC(y,m,Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()));
  }
  function schedule(f){
    const {start,end,cycle,firstDue,freeStart='',freeEnd='',basis}=f;
    check(valid(start)&&valid(end)&&start<=end,'请核对起租日和截止日');
    check(Date.parse(end)<shift(start,600),'租期超过 50 年，请分段核实');
    check(L.cycles.includes(cycle),'请核实付款周期');
    check(basis==='年租'||basis==='月租','请选择合同金额为年租或月租');
    const price=L.money(f.price),annual=basis==='年租';
    const monthly=annual?Math.round(price/12):price;
    check(monthly>0,'折算月租须至少为 0.01 元');
    check(!freeStart&&!freeEnd||valid(freeStart)&&valid(freeEnd)&&start<=freeStart&&freeStart<=freeEnd&&freeEnd<=end,
      '免租起止日须成对填写，且均在租期内');
    const limit=Date.parse(end)+day,rows=[];
    let firstPaid=null;
    for(let n=0;shift(start,n)<limit;n++){
      const a=shift(start,n),b=shift(start,n+1),z=Math.min(limit,b);
      const free=freeStart?Math.max(0,Math.min(z,Date.parse(freeEnd)+day)-Math.max(a,Date.parse(freeStart))):0;
      // 年租按累计分差分配尾差，完整 12 个月总和严格等于合同年租。
      const rate=annual?Math.round((n+1)*price/12)-Math.round(n*price/12):price;
      const gross=Math.round(rate*(z-a)/(b-a)),net=Math.round(rate*(z-a-free)/(b-a));
      if(n%step[cycle]===0)rows.push({start:iso(a),gross:0,waived:0,amount:0,due:''});
      const r=rows.at(-1);
      r.end=iso(z-day);r.gross+=gross;r.amount+=net;r.waived+=gross-net;
    }
    for(const [i,r] of rows.entries()){
      if(!r.amount)continue;
      check(valid(firstDue),'请填写首个有租金期次的应付日');
      firstPaid??=i;
      r.due=iso(shift(firstDue,(i-firstPaid)*step[cycle]));
      check(valid(r.due),'应付日超出支持范围');
    }
    return {monthly,rows,terms:{start,end,cycle,firstDue:firstPaid==null?'':firstDue,freeStart,freeEnd,basis,price:String(f.price)}};
  }
  function cash(value){
    const m=/^(\d{1,11})(?:\.(\d{1,2}))?$/.exec(String(value).trim());
    check(m,'分期金额须为非负数字，最多两位小数');
    return Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'));
  }
  function revise(plan,edits={}){
    let last='';
    const rows=plan.rows.map((r,i)=>{
      const edit=edits[i];
      const amount=edit?cash(edit.amount):r.amount,due=edit?edit.due:r.due;
      check(r.amount>0||(!amount&&!due),'全免期不产生应付金额或应付日');
      check(amount===0||valid(due),'请核实第 '+(i+1)+' 期应付日');
      check(!amount||last<=due,'应付日须按期次先后排列');
      if(amount)last=due;
      return {...r,amount,due:amount?due:'',adjusted:amount!==r.amount||(amount?due:'')!==r.due};
    });
    return {...plan,rows,total:L.sum(rows.map(r=>r.amount)),waived:L.sum(rows.map(r=>r.waived)),
      delta:L.sum(rows.map(r=>r.amount))-L.sum(plan.rows.map(r=>r.amount))};
  }
  function save(db,key,f,edits){
    check(f.confirm,'请先逐项核对合同条款和分期计划');
    const {terms,monthly,rows,total}=revise(schedule(f),edits);
    const memo=String(f.reason||'').trim();
    const old=key?L.version(db,key):null;
    check(!old||old.unit===f.unit,'合同与铺位不一致');
    check(!old||old.signed||old.stage==='报价待审','当前阶段不能更正合同');
    check(memo.length<=160,'复核说明最多 160 字');
    check(memo||!old?.rentPlan&&!rows.some(r=>r.adjusted),'请填写修改原因');
    const form={unit:f.unit,tenant:f.tenant,lessee:f.lessee,code:f.code,...terms,rent:String(monthly/100),ref:f.ref};
    let c=old;
    if(old){
      const changed=['tenant','lessee','code','start','end','cycle'].some(k=>(form[k]||'')!==(old[k]||(k==='cycle'?'月付':'')))||old.rent!==monthly;
      if(changed)L.editLease(db,key,{...form,deposit:old.deposit==null?'':String(old.deposit/100),
        goods:old.goods,note:old.note||'人工复核合同条款'},{replanning:true});
    }else if(f.mode==='quote'){
      c=L.quote(db,{...form,months:'custom',note:memo||'按复核后的合同条款报价，已附固定租金计划。'});
    }else{
      check(f.mode==='signed'&&f.signed,'请确认已核验线下签章合同，未签请提交报价');
      c=L.importSigned(db,form);
    }
    const event=L.log(db,c.unit,c.rentPlan?'更正收款计划':'复核收款计划',
      c.key+' · '+terms.cycle+' · '+rows.filter(r=>r.amount).length+' 笔 · '+total/100+' 元'+(memo?' · '+memo:''));
    if(c.rentPlan)event.previousPlan=c.rentPlan;
    c.rentPlan={terms,rows,reviewedAt:event.time,memo};
    return c;
  }
  function csv(c){
    return [['合同版本','铺位','付款周期','期次','期间开始','期间结束','应付日','合同租金元','免租减免元','人工调整元','计划应付元','状态'],
      ...c.rentPlan.rows.map((r,i)=>[c.key,c.unit,c.cycle,i+1,r.start,r.end,r.due,r.gross/100,r.waived/100,
        (r.amount-r.gross+r.waived)/100,r.amount/100,!c.signed?'未签预览':r.amount?'计划':'无应付'])];
  }
  const api={valid,shift,iso,schedule,revise,save,csv};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.RentPlan=api;
})(globalThis);
