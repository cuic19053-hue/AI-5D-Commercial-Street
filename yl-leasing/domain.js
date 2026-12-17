/* 同一份领域逻辑用于本地页面和 node --test。所有金额均用整数分。 */
(function (root) {
  'use strict';
  const DAY = '2026-12-15', PERIOD = DAY.slice(0,7), KEY = 'yl-leasing:demo:v1';
  const STREET_KEY='yl-leasing:streets:v1',FULL_KEY='yl-leasing:full:v1';
  const sections=typeof module!=='undefined'?require('./directory.js'):root.StreetDirectory;
  const types = {rent:'固定租金', service:'物业费', promo:'推广费'};
  const steps = ['报价待审','特批待审','合同待审','待用印','待移交','待归档','已归档'];
  const docs = ['审批记录','签章合同','移交清单','归档回执'];
  const check = (yes,msg) => { if(!yes) throw new Error(msg); };
  const sum = xs => xs.reduce((a,b) => a+b,0);
  const short = (x,name,limit=60) => {
    const s=String(x??'').trim();
    check(s.length && s.length<=limit, '请填写'+name+'（最多 '+limit+' 字）');
    return s;
  };
  function money(s,zero=false){
    s=String(s??'').trim();
    check(/^\d{1,7}(\.\d{1,2})?$/.test(s),'金额请填写不超过 7 位的数字，最多两位小数');
    const [whole,dec='']=s.split('.');
    const val=Number(whole)*100+Number(dec.padEnd(2,'0'));
    check(zero||val>0,'金额须大于零');
    return val;
  }
  function unit(db,id){
    const u=db.units.find(u=>u.id===id);
    check(u,'未找到对应铺位');
    return u;
  }
  function version(db,key){
    const v=db.contracts.find(c=>c.key===key);
    check(v,'未找到对应合同版本');
    return v;
  }
  const current=(db,id)=>db.contracts.find(c=>c.unit===id && c.signed && c.start<=DAY && c.end>=DAY);
  const next=(db,id)=>db.contracts.find(c=>c.unit===id && c.stage!=='已退回' && c.start>DAY);
  const latest=(db,id)=>db.contracts.find(c=>c.unit===id);
  const bill=(db,id)=>db.bills.find(b=>b.unit===id);
  function record(db,id){
    return current(db,id)||next(db,id)||(db.directory && (db.contracts.find(c=>c.unit===id&&c.signed)||unit(db,id).incomplete))||null;
  }
  function person(db,id){return record(db,id)?.tenant||(unit(db,id).unknown?'店名待核':'空置招商')}
  const address=(db,id)=>unit(db,id).location||id;
  const areaText=u=>u.area?u.area+' ㎡'+(u.areaSource?' · '+u.areaSource:''):'面积待核';
  function segment(db,id){
    if(!db.directory)return db.units;
    const section=unit(db,id).section;
    return db.units.filter(u=>u.section===section);
  }
  function segments(db){
    return [...new Set(db.units.map(u=>u.section))].map(section=>db.units.find(u=>u.section===section));
  }
  const owing=b=>b ? sum(b.lines.map(l=>l.amount))-sum(b.receipts.map(r=>r.amount)) : 0;
  const late=b=>!!b && b.due<DAY && owing(b)>0;
  const missing=c=>docs.filter(k=>!c.files[k]);
  const archiveGap=c=>c.signed&&c.stage==='已归档'&&missing(c).length>0;
  function archiveGroups(contracts){
    const returned=contracts.filter(c=>c.stage==='已退回');
    const expired=contracts.filter(c=>c.stage!=='已退回'&&c.end<DAY);
    return {'':contracts,active:contracts.filter(c=>c.signed&&c.start<=DAY&&DAY<=c.end),
      open:contracts.filter(c=>actions[c.stage]),missing:contracts.filter(archiveGap),
      history:[...returned,...expired]};
  }
  function status(db,id){
    if(current(db,id)) return late(bill(db,id))?'欠缴':'在租';
    const t=next(db,id);
    if(t)return t.signed?'待起租':'待签';
    if(db.directory){
      if(unit(db,id).unknown)return '待核';
      if(db.contracts.some(c=>c.unit===id&&c.signed))return '已到期';
    }
    return '空置';
  }
  function log(db,id,kind,note){
    const entry={id,kind,note,time:new Date().toISOString()};
    db.events.unshift(entry);
    return entry;
  }
  // 经营状态只标记铺位。未手动指定时，由基准日快照按实际租约和核销情况判断。
  const operatingStatuses=['空铺','设计中','装修中','欠租','待续约','正常经营中'];
  function setOperatingStatus(db,id,value,{create=false}={}){
    const u=unit(db,id),custom=db.customOperatingStatuses||[];
    const name=!create&&value===''?'':short(value,'经营状态名称',12);
    const options=[...operatingStatuses,...custom];
    if(create){
      const norm=s=>s.normalize('NFKC').replace(/\s/g,'').toLowerCase();
      check(!/[\p{Cc}\p{Cf}]/u.test(name),'状态名称不能包含控制字符或不可见字符');
      check(!['未设置','自动判断','恢复自动','自定义'].includes(norm(name)),'请换一个便于区分的状态名称');
      check(!options.some(s=>norm(s)===norm(name)),'该经营状态已存在，请直接选择');
      db.customOperatingStatuses=[...custom,name];
    }else{
      check(!name||options.includes(name),'请选择已有经营状态，或使用自定义新增');
    }
    const previous=u.operatingStatus||'';
    if(previous===name)return;
    if(name)u.operatingStatus=name;
    else delete u.operatingStatus;
    log(db,id,'更新经营状态',(previous||'自动判断')+' → '+(name||'自动判断'));
  }
  function removeOperatingStatus(db,name){
    check(db.customOperatingStatuses?.includes(name),'请选择自定义状态');
    check(!db.units.some(u=>u.operatingStatus===name),'该状态仍有铺位使用，暂不能删除');
    db.customOperatingStatuses=db.customOperatingStatuses.filter(s=>s!==name);
    log(db,'全街','删除自定义经营状态',name);
  }
  // 每铺保留一项人工约定的下次回访。事件按写入顺序倒排，办结后不再显示旧日期。
  const topics=['收款','续租','招商','资料核实','其他'];
  function visits(db){
    const seen=new Set(),pending=[];
    for(const {id,visit} of db.events){
      if(!visit||seen.has(id))continue;
      seen.add(id);
      if(visit.date)pending.push({id,...visit});
    }
    return pending.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  }
  function followUp(db,id,form){
    unit(db,id);
    const current=visits(db).find(v=>v.id===id);
    const finish=form.action==='finish';
    check(finish||form.action==='schedule','请选择跟进方式');
    check(!finish||current,'本铺没有待办回访');
    const topic=finish?current.topic:form.topic;
    check(topics.includes(topic),'请选择跟进事项');
    const memo=short(form.memo,'跟进情况',200);
    const date=finish?'':form.date;
    if(!finish){
      check(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&
        new Date(date).toISOString().slice(0,10)===date&&date>=DAY,'回访日期须为演示日或之后的有效日期');
    }
    const kind=finish?'办结回访':current?'更新回访':'安排回访';
    const entry=log(db,id,kind,topic+' · '+memo+(date?' · 下次回访 '+date:''));
    entry.visit={topic,memo,date};
  }
  function totals(db){
    const bs=db.bills;
    const ar=sum(bs.flatMap(b=>b.lines.map(l=>l.amount)));
    const paid=sum(bs.flatMap(b=>b.receipts.map(r=>r.amount)));
    return {ar,paid,late:sum(bs.filter(late).map(owing)),nLate:bs.filter(late).length,count:db.units.filter(u=>current(db,u.id)).length};
  }
  function readArea(value){
    const area=String(value??'').trim();
    check(/^\d{1,5}(\.\d{1,2})?$/.test(area)&&Number(area)>0,'面积须大于零、小于 100000 ㎡，最多两位小数');
    return Number(area);
  }
  function editUnit(db,id,form){
    const u=unit(db,id);
    const area=u.area==null&&!String(form.area??'').trim()?null:readArea(form.area);
    const category=short(form.category,'规划业态',14);
    const remark=String(form.remark??'').trim();
    check(remark.length<=120,'铺位备注最多 120 字');
    const before=areaText(u)+' · '+u.category;
    if(db.directory&&u.area!==area)u.areaSource=db.complete?'手工更新':'演示补录';
    Object.assign(u,{area,category,remark});
    log(db,id,'更新铺位资料',before+' → '+areaText(u)+' · '+category+(remark?' · '+remark:''));
  }
  const cycles=['月付','季付','半年付','年付','一次性'];
  const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  function codeUsed(db,code,exclude){
    const norm=s=>s.normalize('NFKC').toUpperCase().replace(/\s/g,'');
    const key=norm(code);
    return db.contracts.some(c=>c!==exclude&&[c.key,c.no,c.code].some(k=>k&&norm(k)===key));
  }
  function leaseFields(db,form,exclude){
    const code=String(form.code??'').trim(),goods=String(form.goods??'').trim();
    const cycle=form.cycle??'月付';
    const deposit=String(form.deposit??'').trim()?money(form.deposit,true):null;
    check(cycles.includes(cycle),'请选择付款周期');
    check(goods.length<=32,'主营店品最多 32 字');
    check(code.length<=48,'合同编号最多 48 字');
    check(!code||!codeUsed(db,code,exclude),'合同编号已使用，请核对合同档案');
    return {code,goods,cycle,deposit};
  }
  function validateTerm(db,id,start,end,exclude){
    check(validDate(start)&&validDate(end)&&start<=end,'请填写有效租期，截止日不能早于起租日');
    check(!db.contracts.some(c=>c!==exclude&&c.unit===id&&c.stage!=='已退回'&&start<=c.end&&end>=c.start),'租期与本铺已有合同或报价重叠');
  }
  function editLease(db,key,form,{replanning=false}={}){
    const c=version(db,key),u=unit(db,c.unit);
    check(c.signed||c.stage==='报价待审','已进入审批的报价请先退回，再重新报价');
    const {start,end}=form;
    validateTerm(db,c.unit,start,end,c);
    check((start>DAY)===(c.start>DAY)&&(end<DAY)===(c.end<DAY),'更正须保留原合同所属时段，新增租期请另建报价');
    const b=bill(db,c.unit);
    if(b?.contract===key){
      check(start<=b.due&&b.receipts.every(r=>r.date>=start),'起租日不能晚于本期缴款日或已登记的到账日期');
    }
    const changes={...leaseFields(db,form,c),start,end,rent:money(form.rent),
      tenant:short(form.tenant,'店铺名',24),lessee:short(form.lessee,'承租人',40),
      note:short(form.note,'合同条款',240)};
    check(!c.rentPlan||replanning||['start','end','rent','cycle'].every(k=>changes[k]===c[k]),
      '本合同已有收款计划，请从合同档案的「修改收款计划」一并更正租期、租金或周期');
    const area=String(form.area??'').trim()?readArea(form.area):u.area;
    check(area===u.area||current(db,c.unit)===c,'仅在租合同可更新铺位面积');
    const before=Object.fromEntries(Object.keys(changes).map(k=>[k,c[k]]));
    const event=log(db,c.unit,'更正合同资料',key+' · '+changes.tenant+' · '+start+' 至 '+end+' · 已出账金额不变');
    event.previous={...before,area:u.area};
    if(b?.contract===key&&b.draft&&(changes.tenant!==c.tenant||changes.lessee!==c.lessee))b.draft.partyChanged=true;
    Object.assign(c,changes);
    if(area!==u.area)Object.assign(u,{area,areaSource:'手工更新'});
    c.trail.push({stage:c.stage,role:'招商经办',action:'更正资料',memo:
      '原店名 '+before.tenant+'，承租人 '+(before.lessee||'待核')+'，租期 '+before.start+' 至 '+before.end+'，月租 '+before.rent/100+' 元。'});
    return c;
  }
  function completeRecord(db,id,form){
    const u=unit(db,id);
    check(u.unknown&&!db.contracts.some(c=>c.unit===id),'该档案已有租约，请核对合同履历');
    const tenant=short(form.tenant,'店铺名',24),lessee=short(form.lessee,'承租人代称',40);
    const area=readArea(form.area);
    const {start,end}=form;
    validateTerm(db,id,start,end);
    check(start>='2022-04-01'&&end<='2031-03-01','请核实起止日期，须在时间轴范围内');
    const fields=leaseFields(db,form);
    const note=short(form.note??'演示补录，未提供收款计划，不自动出账。','合同条款',240);
    const c=makeContract(db,u,tenant,form.rent==null?u.guide:money(form.rent),start,end,'已归档',note);
    Object.assign(c,fields,{lessee});
    Object.assign(u,{area,areaSource:'演示补录',unknown:false});
    delete u.incomplete;
    log(db,id,'补录租约',c.key+' · '+start+' 至 '+end+'，未出账');
    return c;
  }
  // 仅补录已线下签署的合同。不能替换已有版本，也不能把在审报价直接变成已签。
  function importSigned(db,form){
    const u=unit(db,form.unit),{start,end}=form;
    validateTerm(db,u.id,start,end);
    check(start<=DAY||!next(db,u.id),'本铺已有后续版本，请先核对合同档案');
    const fields=leaseFields(db,form);
    const tenant=short(form.tenant,'店铺名',24),lessee=short(form.lessee,'承租人代称',40);
    const rent=money(form.rent),ref=short(form.ref,'签章合同索引',70);
    check(!db.contracts.some(c=>c.files['签章合同']===ref),'签章合同索引已使用，请核对原档');
    const c=makeContract(db,u,tenant,rent,start,end,'已归档','已签合同补录，固定租金按复核后的收款计划执行。');
    // 仅登记人工核对的索引，其余材料照常进入缺件清单。
    Object.assign(c,fields,{lessee,files:{'签章合同':ref}});
    if(u.unknown){u.unknown=false;delete u.incomplete}
    log(db,u.id,'补录已签合同',c.key+' · '+ref);
    return c;
  }
  function review(db){
    const overdue=db.bills.filter(late).map(b=>({id:b.unit,days:(Date.parse(DAY)-Date.parse(b.due))/86400000,amount:owing(b)}))
      .sort((a,b)=>b.days-a.days||b.amount-a.amount);
    const gaps=db.contracts.filter(archiveGap).map(c=>({id:c.unit,key:c.key,docs:missing(c)}));
    const expiring=[];
    for(const u of db.units){
      const c=current(db,u.id),future=next(db,u.id);
      if(!c||future?.signed)continue;
      const days=(Date.parse(c.end)-Date.parse(DAY))/86400000;
      if(days<=30)expiring.push({id:u.id,days,end:c.end,pending:future?.key});
    }
    return {overdue,gaps,expiring:expiring.sort((a,b)=>a.days-b.days),visits:visits(db)};
  }
  function renewalDates(cur,months){
    const start=cur?new Date(Date.parse(cur.end)+86400000).toISOString().slice(0,10):'2027-01-01';
    const d=new Date(start);
    d.setUTCFullYear(d.getUTCFullYear()+months/12);
    return {start,end:new Date(+d-86400000).toISOString().slice(0,10)};
  }
  function quote(db,form){
    const u=unit(db,form.unit), cur=current(db,u.id);
    check(!u.unknown,'租期不完整，请先核实原租约');
    check(!next(db,u.id),'此铺已有后续版本，请先处理当前流程');
    const tenant=short(form.tenant,'商户名称',24), rent=money(form.rent);
    const note=short(form.note,'报价依据',140);
    const months=Number(form.months),custom=form.months==='custom';
    check(custom||[12,24,36].includes(months),'请选择 12、24、36 个月或自定义租期');
    const {start,end}=custom?form:renewalDates(cur,months);
    validateTerm(db,u.id,start,end);
    check(start>DAY,'新报价起租日须晚于演示日');
    const fields=leaseFields(db,form);
    const lessee=String(form.lessee??'').trim();
    check(lessee.length<=40,'承租人代称最多 40 字');
    const c=makeContract(db,u,tenant,rent,start,end,'报价待审',note);
    Object.assign(c,fields,{lessee});
    log(db,u.id,'新建报价',c.key+' · '+tenant);
    return c;
  }
  function makeContract(db,u,tenant,rent,start,end,stage,note){
    const no='YL-'+start.slice(0,4)+'-'+u.id.replace('-','');
    const v=db.contracts.filter(t=>t.no===no).length+1;
    const key=no+'-V'+v, archived=stage==='已归档';
    const files=archived?Object.fromEntries(docs.map((k,i)=>[k,key+'-0'+(i+1)])):{};
    const c={unit:u.id,no,v,key,tenant,rent,start,end,stage,note,files,signed:archived,trail:[]};
    db.contracts.unshift(c);
    return c;
  }
  const actions={
    '报价待审':['通过报价','招商主管'], '特批待审':['确认特批','招商负责人'],
    '合同待审':['通过合同','合同复核岗'], '待用印':['确认用印','用印岗'],
    '待移交':['移交档案馆','招商经办'], '待归档':['确认归档','档案馆']
  };
  function advance(db,key,expected,info,reject=false){
    const c=version(db,key), stage=c.stage;
    check(stage===expected && actions[stage],'当前流程已变化，请重新打开');
    const memo=short(info,reject?'退回原因':'处理意见或凭证号',100);
    const [name,role]=actions[stage];
    const i=steps.indexOf(stage);
    if(reject){
      check(i<=2,'已审批的合同无法直接退回');
      c.stage='已退回';
    }else{
      if(i>=3)check(docs.slice(0,i-2).every(k=>c.files[k]),'请先补齐前序档案材料');
      if(i>=2)c.files[docs[i-2]]=memo;
      if(i===3)c.signed=true;
      c.stage=steps[i+1];
      if(i===0 && c.rent>=unit(db,c.unit).guide)c.stage='合同待审';
    }
    const action=reject?'退回':name;
    c.trail.push({stage,role,action,memo});
    log(db,c.unit,action,c.key+' · '+role+' · '+memo);
    return c;
  }
  function supplement(db,key,doc,ref){
    const c=version(db,key);
    check(docs.includes(doc)&&!c.files[doc],'该材料已登记或类型无效');
    check(steps.indexOf(c.stage)>=docs.indexOf(doc)+3,'当前环节尚未生成此材料');
    c.files[doc]=short(ref,'材料索引号',70);
    log(db,c.unit,'补录'+doc,c.key+' · '+c.files[doc]);
  }
  function receive(db,id,amount,ref,date=DAY){
    const b=bill(db,id);
    check(b,'没有本期应收');
    const cents=money(amount);
    check(cents<=owing(b),'到账金额不能超过未核销余额');
    ref=String(ref??'').trim().toUpperCase();
    check(/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(ref),'流水号须为 3–40 位英文、数字、横线或下划线，首位为英文或数字');
    check(!db.bills.some(x=>x.receipts.some(r=>r.ref===ref)),'流水号已登记，请核对，避免重复核销');
    check(/^2026-12-\d{2}$/.test(date) && date>=PERIOD+'-01' && date<=DAY,'到账日期须在本月 1 日至演示日之间');
    let remaining=cents;
    check(date>=version(db,b.contract).start,'到账日期不能早于本期合同起租日');
    const allocations=[];
    for(const l of b.lines){
      const paid=sum(b.receipts.flatMap(r=>r.allocations.filter(a=>a.type===l.type).map(a=>a.amount)));
      const amt=Math.min(l.amount-paid,remaining);
      if(amt)allocations.push({type:l.type,amount:amt});
      remaining-=amt;
    }
    check(!remaining,'分摊异常，请复核明细');
    const r={date,ref,amount:cents,allocations};
    b.receipts.push(r);
    log(db,id,'到账核销',ref+' · '+cents/100+' 元');
    return r;
  }
  function saveDraft(db,id,text,balance){
    const b=bill(db,id);
    check(late(b) && balance===owing(b),'余额已改变，请重新生成草稿');
    b.draft={text:short(text,'催缴内容',600),balance};
    log(db,id,'保存催缴草稿','未发送 · 欠缴 '+balance/100+' 元');
  }
  function plan(db,id){
    const u=unit(db,id), b=bill(db,id);
    const leases=db.contracts.filter(x=>x.unit===id && x.signed && x.start<='2027-12-31' && x.end>='2027-01-01');
    // 仅用于经营预测。每个自然月按已签覆盖天数折算，不写入合同应收。
    const monthly=Array.from({length:12},(_,i)=>{
      const first=Date.UTC(2027,i,1),after=Date.UTC(2027,i+1,1);
      return sum(leases.map(x=>{
        const covered=Math.max(0,Math.min(after,Date.parse(x.end)+86400000)-Math.max(first,Date.parse(x.start)));
        return Math.round((x.rent+u.service+u.promo)*covered/(after-first));
      }));
    });
    const c=leases[0],base=sum(monthly);
    const pct=db.plans[id];
    const projected=pct?sum(monthly.slice(pct.months))+(pct.rent+u.service+u.promo)*pct.months:base;
    const target=u.guide+u.service+u.promo;
    const ar=b?sum(b.lines.map(x=>x.amount)):0;
    return {id,target,ar,paid:ar-owing(b),base,projected,diff:projected-base,contract:c,leases};
  }
  function adjust(db,id,form){
    unit(db,id);
    const months=Number(form.months), rent=money(form.rent,true);
    check(Number.isInteger(months)&&months>0&&months<=12,'调整月数须为 1 至 12 的整数');
    const note=short(form.note,'调整依据',120);
    db.plans[id]={rent,months,note};
    log(db,id,'保存预算方案',note);
  }
  function ledger(db){
    const rows=[];
    for(const b of db.bills){
      const common={unit:b.unit,contract:b.contract,period:PERIOD};
      const arKey=t=>['AR',PERIOD,b.contract,t].join('|');
      b.lines.forEach(l=>rows.push({...common,key:arKey(l.type),kind:'AR',type:l.type,amount:l.amount,due:b.due}));
      for(const r of b.receipts){
        r.allocations.forEach(a=>rows.push({...common,key:['RC',r.ref,a.type].join('|'),kind:'RC',type:a.type,amount:a.amount,ref:r.ref,date:r.date,against:arKey(a.type)}));
      }
    }
    return rows;
  }
  function validateRows(rows){
    check(Array.isArray(rows)&&rows.length>0&&rows.length<5000,'请提供 1 至 4999 行财务数据');
    const keys=new Set();
    return rows.map(r=>{
      check(r&&typeof r.key==='string'&&/^(AR\|2026-12\|[A-Z0-9_-]{3,80}|RC\|[A-Z0-9][A-Z0-9_-]{2,39})\|(rent|service|promo)$/.test(r.key),'业务键格式错误');
      check(!keys.has(r.key),'存在重复业务键 '+r.key);
      check(Number.isSafeInteger(r.amount)&&r.amount>=0&&r.amount<=999999999,'财务金额须为非负整数分且不超过 999999999');
      keys.add(r.key);
      return {key:r.key,amount:r.amount};
    });
  }
  function reconcile(db,finance=db.finance){
    const a=ledger(db), f=validateRows(finance);
    const m=new Map(f.map(r=>[r.key,r.amount]));
    const result=a.map(r=>{
      const amount=m.get(r.key)??null;
      m.delete(r.key);
      return {...r,finance:amount,diff:r.amount-(amount??0),state:amount===null?'财务缺行':amount===r.amount?'一致':'金额不符'};
    });
    for(const [key,amount] of m)result.push({key,kind:key.split('|')[0],amount:null,finance:amount,diff:-amount,state:'业务缺行'});
    return result;
  }
  const dataset=db=>db.localShops?'local':db.complete?'full':db.directory?'streets':'demo';
  function payload(db){
    const rows=ledger(db);
    validateRows(rows);
    const r=reconcile(db);
    return {schema:'yl-leasing.v1',dataset:dataset(db),synthetic:true,period:PERIOD,asOf:DAY,currency:'CNY',amountUnit:'fen',rows,
      totals:{AR:sum(rows.filter(x=>x.kind==='AR').map(x=>x.amount)),RC:sum(rows.filter(x=>x.kind==='RC').map(x=>x.amount))},
      differences:r.filter(x=>x.state!=='一致')};
  }
  function readFinance(data,db){
    check(data?.schema==='yl-leasing.v1'&&data?.period===PERIOD&&data?.currency==='CNY'&&data?.amountUnit==='fen','版本、账期、币种或金额单位不符，请使用本页导出格式');
    if(db)check((data.dataset??'demo')===dataset(db),'回执与当前账套不匹配，请核对数据来源');
    return validateRows(data.rows);
  }
  function seed(){
    const db={units:[],contracts:[],bills:[],events:[],plans:{},finance:[]};
    const data=[
      // 新建演示账套使用虚构的店名和承租人。
      ['A-101','江南食集','禾川餐饮管理部','餐饮',168,24600,24000],
      ['A-102','拾光花房','栖木花艺工作室','零售',62,8500,8500],
      ['A-103','栖岸咖啡','澄桥咖啡经营部','咖啡茶饮',126,18000,18500,8000],
      ['A-104','山野烘焙','晨禾食品经营部','餐饮',98,14200,14500],
      ['A-105','','','零售',76,10800,0],
      ['A-106','云朵童装','青川童装商行','服饰',135,18500,18000],
      ['B-101','南风书局','远山文化创意部','文创',208,27000,28000],
      ['B-102','竹里茶舍','听竹茶饮经营部','咖啡茶饮',92,12600,0],
      ['B-103','微澜造型','清和美发工作室','生活服务',104,14100,14500,0],
      ['B-104','小满生鲜','嘉盈生鲜商行','零售',185,23800,25000],
      ['C-101','水岸小馆','乐川餐饮管理部','餐饮',152,21600,22000],
      ['C-102','','','生活服务',84,11800,0],
      ['C-103','浅草手作','拾光手作工作室','文创',93,12600,13000],
      ['C-104','米仓食堂','丰禾餐饮管理部','餐饮',132,18500,19000,12000],
      ['C-105','晴日眼镜','明远眼镜商行','零售',88,12000,0],
      ['C-106','云间民宿','云栖旅宿管理部','住宿',212,31000,30800]
    ];
    data.forEach(([id,tenant,lessee,category,area,guide,rent,partial],i)=>{
      const u={id,category,area,guide:guide*100,service:Math.round(area/10)*10000,promo:20000,
        remark:tenant?'沿街门面，物业费与推广费按月结算。':'沿街门面，建议引入'+category+'业态。'};
      db.units.push(u);
      if(i===2||i===4||i===9){
        const [shop,party]=({2:['青石茶铺','青石茶业经营部'],4:['半糖甜品','杏禾食品经营部'],9:['果园集市','青果生鲜商行']})[i];
        const old=makeContract(db,u,shop,u.guide-80000,'2024-01-01','2025-12-31','已归档','历史移交台账');
        old.lessee=party;
        if(i===4)delete old.files['签章合同'];
      }
      if(!rent){
        if(tenant){
          const q=quote(db,{unit:id,tenant,lessee,rent:guide-(i===7?800:0),note:'首年入驻，拟按周边铺位租金定价',months:24});
          if(i!==7)advance(db,q.key,q.stage,'已核实商户信息');
        }
        return;
      }
      if(i===2)makeContract(db,u,tenant,1750000,'2026-01-01','2026-12-31','已退回','原报价低于指导价，退回重新议价').lessee=lessee;
      // 新示例将开业日错开，演示选铺和分批起租，12 月账单及原有版本键不变。
      const month=({1:'03',5:'04',8:'07',10:'04',12:'09',14:'09',15:'07'})[i]||'01';
      const c=makeContract(db,u,tenant,rent*100,'2026-'+month+'-01',i%3===0?'2026-12-31':'2027-12-31','已归档','双方确认合同条款，按月收取');
      c.lessee=lessee;
      if(i===2)delete c.files['移交清单'];
      if(i===8)delete c.files['归档回执'];
      const lines=Object.keys(types).map(type=>({type,amount:type==='rent'?c.rent:u[type]}));
      const b={unit:id,contract:c.key,due:PERIOD+'-10',lines,receipts:[]};
      db.bills.push(b);
      if(partial!==0) receive(db,id,partial??owing(b)/100,'YS202612'+String(i+1).padStart(3,'0'),PERIOD+'-0'+(i%8+1));
    });
    db.events=[];
    db.finance=validateRows(ledger(db)).filter(x=>x.key!=='AR|2026-12|YL-2026-B103-V1|promo');
    db.finance.find(x=>x.key==='RC|YS202612003|rent').amount-=50000;
    return completeTerms(db);
  }
  // 楼层面积仅来自六份脱敏样例。旧租期仅作参考，不能推算其他铺位的面积。
  const floorAreas={
    'S-002':[168,152], 'S-005':[84,76], 'S-011':[84], 'S-020':[84],
    'S-042':[84,76], 'S-076':[81.7,76.4]
  };
  const prefixes='竹里 云间 青禾 栖岸 初见 山野 拾光 半夏 江南 晴日 木棉 河畔 秋实 新桥 长亭 春山'.split(' ');
  const suffixes='茶社 花房 面馆 书局 手作 生鲜 咖啡 眼镜 小馆 烘焙 民宿 食集 童装 造型 果铺 布艺'.split(' ');
  const categories='茶饮 零售 餐饮 文创 文创 零售 茶饮 零售 餐饮 餐饮 住宿 餐饮 服饰 生活服务 零售 家居'.split(' ');
  function directorySeed(){
    const db={directory:true,units:[],contracts:[],bills:[],events:[],plans:{},finance:[]};
    for(const {street,name,rows} of sections){
      for(const [id,location,start,end,brand,party,tag] of rows){
        if(tag==='联铺')continue;
        const seq=db.units.length+1;
        const title=brand?prefixes[(Math.floor((brand-1)/16)+(brand-1)*5)%16]+suffixes[(brand-1)%16]:'';
        const lessee=party?'承租方 '+String(party).padStart(3,'0'):'';
        const floors=floorAreas[id];
        const u={id,street,section:street+' · '+name,location,category:brand?categories[(brand-1)%16]:'待定',
          unknown:tag==='待核',area:floors?Math.round(sum(floors)*100)/100:null,
          guide:(48+seq*17%107)*10000,service:(4+seq%7)*10000,promo:20000};
        if(floors){
          u.areaSource=['S-005','S-042','S-076'].includes(id)?'上期参考':'合同样例';
          u.remark=floors.map((n,i)=>(i?'二':'一')+'楼 '+n+' ㎡').join('，')+'（'+u.areaSource+'）';
        }
        if(id==='S-002'){
          u.aliases=[location,'南街1-3号'];
          u.location='南街1-2、3号';
          u.remark+='。两间联租，共用一份档案。';
        }
        if(u.unknown)u.incomplete={tenant:title,lessee,start,end};
        db.units.push(u);
        if(tag)continue;
        const c=makeContract(db,u,title,u.guide+(seq%3)*10000,start,end,'已归档','脱敏租期，店名与承租人使用代称。月租、收费与归档均为模拟。');
        c.lessee=lessee;
        if(start>DAY||end<DAY)continue;
        // 收款为独立合成月付样例。租期不明及已到期的记录不生成账单。
        const lines=Object.keys(types).map(type=>({type,amount:type==='rent'?c.rent:u[type]}));
        const b={unit:id,contract:c.key,due:PERIOD+'-10',lines,receipts:[]};
        db.bills.push(b);
        if(seq%19===0)delete c.files['移交清单'];
        if(seq%17!==0)receive(db,id,seq%11===1?3000:owing(b)/100,'DEMO-'+id,PERIOD+'-0'+(seq%8+1));
      }
    }
    db.events=[];
    db.finance=validateRows(ledger(db)).filter(r=>r.key!=='AR|2026-12|YL-2026-N002-V1|promo');
    db.finance.find(r=>r.key==='RC|DEMO-N-001|rent').amount-=50000;
    return db;
  }
  // 全街经营推演。仅以新建的脱敏样例为起点，不修改原始目录或读取它的本地账套。
  const additions={
    'N-006':['栖木修鞋','生活服务'],'N-089':['蓝屿瑜伽','运动健身'],'N-090':['邻里家居','家居'],
    'S-007':['稻香馄饨','餐饮'],'S-013':['南枝花艺','花艺'],'S-022':['澄湖书屋','文创'],
    'S-024':['榆园糕团','烘焙'],'S-047':['漫步鞋坊','鞋包'],'S-054':['橙里鲜榨','茶饮'],
    'S-062':['小桥糖水','餐饮'],'S-063':['白鹭文具','零售'],'S-064':['禾田便当','餐饮'],
    'S-065':['南巷裁缝','生活服务'],'S-069':['杳木香氛','零售'],'S-074':['小满果园','生鲜'],
    'S-077':['春汀照相','摄影'],'S-087':['晴窗画室','文创'],'S-090':['三月面包','烘焙'],
    'S-092':['岸芷花舍','花艺'],'S-100':['一笼鲜','餐饮'],'S-104':['青柚亲子','亲子'],
    'S-112':['和风洗护','生活服务'],'S-121':['南湖茶馆','茶饮'],'S-127':['竹风家纺','家居'],
    'S-128':['百川文印','生活服务'],'S-129':['溪岸咖啡','茶饮'],'S-130':['小禾童品','母婴'],
    'S-132':['瑞园便利','零售'],'S-144':['云朵鲜花','花艺']
  };
  // 不同铺型的面积独立配置。索引与地址绑定，换顺序或刷新不会改变同一铺位的读数。
  const specialAreas={
    'N-001':166.8,'N-002':164.2,'N-004':421.5,'N-005':84.6,'N-008':249.3,'N-009':168.4,
    'N-014':163.8,'N-016':268.7,'N-020':196.5,'N-022':161.6,'N-024':160.7,
    'N-045':387.2,'N-050':195.6,'N-053':126.3,'N-058':165.1,'N-059':116.8,
    'N-073':110.5,'N-079':117.9,'N-088':136.5,'N-089':228.4,'N-090':318.6,
    'S-071':269.5,'S-072':153.2,'S-103':125.8,'S-104':276.4,'S-121':120.4,
    'S-141':124.5,'S-157':18.6
  };
  function fittedArea(u,n){
    if(specialAreas[u.id])return specialAreas[u.id];
    const addr=u.location;
    const base=/室$/.test(addr)?54:/及二楼/.test(addr)?119:/半间|[东西](间|$)/.test(addr)?42:
      /二楼|2楼/.test(addr)?76:84;
    return (10*base+(n*37%69)-34)/10;
  }
  function streetBase(){
    const db=directorySeed();
    db.complete=true;
    const entities=new Map(),trades=new Map();
    for(const u of db.units){
      const code=record(db,u.id)?.lessee;
      if(!code)continue;
      if(!trades.has(code))trades.set(code,new Set());
      trades.get(code).add(additions[u.id]?.[1]||u.category);
    }
    for(const [i,u] of db.units.entries()){
      const id=u.id,n=Number(id.slice(2))+(u.street==='南街'?92:0);
      let c=record(db,id);
      const tenant=c?.tenant||additions[id]?.[0];
      check(tenant,'缺少铺位经营名称 '+id);
      if(!c?.tenant)u.category=additions[id][1];
      // 同一承租代号仍对应同一经营主体。没有代号时单独建户，避免按重名合并。
      const party=c?.lessee||id;
      if(c?.lessee)u.partyCode=c.lessee;
      if(!entities.has(party)){
        const k=entities.size*73%256;
        const trade='澄锦禾云晨青森栖嘉诚知悦安润映景'[k>>4]+'晖远和庭尚盈宁川盛源达茂新桥宜联'[k%16];
        const kind=trades.get(party)?.size>1?'商业管理':({餐饮:'餐饮管理',茶饮:'茶饮经营',烘焙:'食品经营',家居:'家居商行',文创:'文化创意',服饰:'服饰商行',住宿:'旅宿管理',花艺:'花艺工作室',摄影:'摄影工作室',生活服务:'生活服务'})[u.category]||'商贸经营';
        entities.set(party,trade+kind+(/商行|工作室/.test(kind)?'':'部'));
      }
      const lessee=entities.get(party);
      if(!u.area){
        u.area=fittedArea(u,n);
        u.areaSource='整铺计租';
        const type=/书报亭/.test(u.location)?'独立亭铺':/室$/.test(u.location)?'独立房间':/及.*(二楼|2楼)/.test(u.location)?'上下层合租':
          /二楼|2楼/.test(u.location)?'二层铺位':/半间|[东西](间|$)/.test(u.location)?'分隔门面':'沿街门面';
        u.remark=type+'，按整铺计租，物业费与推广费按月结算。';
      }else{
        u.areaSource='分层合计';
        u.remark=u.remark.replace(/（[^）]*）/,'');
      }
      // 已有的半段日期也要保留，只有截止日时先建历史版本。
      const partial=u.incomplete;
      if(partial?.end)c=makeContract(db,u,tenant,u.guide,'2022-04-01',partial.end,'已归档','上期租约，按月结算。');
      if(c?.key){
        c.lessee=lessee;
        c.note=c.end<DAY?'上期租约，按月结算。':'固定月租，物业费、推广费随租金一并结算。';
        docs.forEach((doc,j)=>{c.files[doc]||=c.key+'-0'+(j+1)});
      }
      if(!current(db,id)){
        const prior=c?.key?c:null;
        const start=prior?renewalDates(prior,12).start:partial?.start||'2026-'+String(1+n*7%11).padStart(2,'0')+'-01';
        const year=Math.max(2027,Number(start.slice(0,4))+1)+(n%3===0?1:0);
        const anniversary=year+start.slice(4);
        const end=new Date(Date.parse(anniversary)-86400000).toISOString().slice(0,10);
        c=makeContract(db,u,tenant,u.guide+(n%5)*10000,start,end,'已归档',
          prior?'到期续租，租期衔接上期合同，按月结算。':'固定租金按月支付，物业费、推广费随租金一并结算。');
        c.lessee=lessee;
      }
      u.unknown=false;
      delete u.incomplete;
      let b=bill(db,id);
      if(!b){
        const due=c.start>PERIOD+'-10'?c.start:PERIOD+'-10';
        const lines=Object.keys(types).map(type=>({type,amount:type==='rent'?c.rent:u[type]}));
        b={unit:id,contract:c.key,due,lines,receipts:[]};
        db.bills.push(b);
      }
      const ref='YL2612'+String(n).padStart(4,'0');
      if(b.receipts.length)b.receipts[0].ref=ref;
      else{
        const amount=owing(b)/100;
        const paid=(i+1)%17===0||n%11===1?Math.round(amount*.6):amount;
        const day=PERIOD+'-0'+(n%9+1);
        receive(db,id,paid,ref,day<c.start?c.start:day);
      }
    }
    db.events=[];
    db.finance=validateRows(ledger(db));
    return db;
  }
  // 只完善初始合同资料。押金独立登记，不加到租金应收、预算或已收款。
  const initialDeposit=(u,rent)=>rent*(u.area>=150||['餐饮','住宿','烘焙'].includes(u.category)?2:1);
  function completeTerms(db){
    for(const c of db.contracts){
      const u=unit(db,c.unit);
      c.code='永商租〔'+c.start.slice(0,4)+'〕'+(u.street||u.id)[0]+u.id.slice(2)+'-'+c.v;
      c.goods=u.category;
      c.cycle='月付';
      c.deposit=initialDeposit(u,c.rent);
    }
    db.profileVersion=1;
    initArchive(db);
    return db;
  }
  // 只给完整演示账套初始化一次。按业务流程生成版本和轨迹，不把初始数据记作用户操作。
  function initArchive(db){
    if(!db.complete||db.archiveVersion)return false;
    const offers=[
      ['N-069','报价待审',12,'沿用原门面范围，申请按现行月租续签一年。'],
      ['S-039','报价待审',24,'承租方申请锁定两年租期，按现行月租报审。'],
      ['N-083','特批待审',12,'门面整修期间经营面积受限，申请首年减租。'],
      ['S-123','特批待审',12,'承租方承担设备更新费用，申请低于指导价续签。'],
      ['S-029','合同待审',12,'核对交付清单后续签，原押金结转至新租期。'],
      ['S-094','合同待审',24,'保留现有经营范围，租金按月结算，续签两年。'],
      ['N-081','待用印',12,'双方已确认续租条款，沿用原铺位和缴款日。'],
      ['S-049','待用印',24,'租期与原合同衔接，物业费和推广费另列。'],
      ['N-066','已退回',12,'申请续租一年，押金沿用上期约定。','请补充上期押金结转凭据和抵扣金额。'],
      ['S-073','已退回',24,'申请续租两年并调整交付范围。','续租范围与上期移交清单不一致，请附门面范围图。'],
      ['S-128','已退回',12,'续签一年，申请将装修安排写入补充条款。','请明确装修起止日期及施工期间的租金承担方式。']
    ];
    const work={...db,contracts:db.contracts.slice(),events:[]};
    const edited=new Set(db.events.filter(e=>/^(新建报价|更正合同资料|补录|退回)/.test(e.kind)).map(e=>e.id));
    for(const [id,target,months,note,reason] of offers){
      const cur=current(db,id),code='续租报〔2026〕'+id;
      if(!cur||edited.has(id)||cur.trail.length||cur.tenant.length>24||codeUsed(db,code)||
        db.contracts.some(c=>c.unit===id&&c.start>DAY))continue;
      const u=unit(db,id),rent=target==='特批待审'?u.guide-30000:Math.max(cur.rent,u.guide);
      const c=quote(work,{unit:id,tenant:cur.tenant,lessee:cur.lessee,goods:cur.goods,code,
        rent:rent/100,months,note,deposit:initialDeposit(u,rent)/100});
      if(reason)advance(work,c.key,c.stage,reason,true);
      else if(target!=='报价待审'){
        advance(work,c.key,c.stage,target==='特批待审'?'低于指导月租 300 元，提交负责人特批。':'已核对指导价、租期和承租主体。');
        if(target==='待用印')advance(work,c.key,c.stage,c.key+'-01');
      }
      check(c.stage===target,'续租流程与目标环节不一致');
    }
    db.contracts=work.contracts;
    // 只撤下自动生成的示例编号。旧账套里已补录、已更正及手工编号均不动。
    const gaps=[['N-018','移交清单'],['N-025','归档回执'],['N-073','移交清单'],
      ['S-055','签章合同'],['S-079','审批记录','归档回执'],['S-115','审批记录']];
    for(const [id,...items] of gaps){
      const c=current(db,id);
      if(!c||edited.has(id)||c.trail.length||c.stage!=='已归档')continue;
      for(const doc of items)if(c.files[doc]===c.key+'-0'+(docs.indexOf(doc)+1))delete c.files[doc];
    }
    db.archiveVersion=1;
    return true;
  }
  function fullSeed(){return completeTerms(streetBase())}

  // 只接收本机位置索引。先按街道和完整门牌核对，不能按表格行号错位覆盖。
  function localSeed(rows){
    const db=streetBase(),vacant=new Set(),index=new Map();
    for(const u of db.units){
      for(const address of u.aliases||[u.location])index.set(u.street+'|'+address,u);
    }
    const names=new Map(),areas=new Map();
    for(const row of rows){
      check(Array.isArray(row)&&[3,4].includes(row.length),'请只提供街道、门牌、店名和可选面积');
      const [street,address,value,area]=row,key=street+'|'+address,u=index.get(key);
      check(u&&typeof value==='string'&&value.length<=60,'门牌重复或无法匹配，请检查位置清单');
      index.delete(key);
      const name=value.trim();
      if(name){
        check(!names.has(u.id)||names.get(u.id)===name,'联铺店名不一致，请核对 '+u.id);
        names.set(u.id,name);
      }
      if(area!=null&&area!==''){
        check(!areas.has(u.id),'联铺只填一次合计面积');
        areas.set(u.id,readArea(area));
      }
    }
    check(!index.size,'位置清单不完整，缺少 '+index.size+' 个门牌');
    db.localShops=true;
    for(const u of db.units){
      const name=names.get(u.id);
      if(name==='空铺')vacant.add(u.id);
      if(areas.has(u.id)){
        u.area=areas.get(u.id);u.areaSource='本地清单';
        u.remark=u.aliases?'两间联租，共用一份档案。':'按清单面积计租，物业费与推广费按月结算。';
      }
      if(vacant.has(u.id)){
        u.remark='沿街门面，建议引入'+u.category+'业态。';
        continue;
      }
      // 缺名时沿用该门牌在全街账套中的店名和业态。清单有名称时优先按实际店名分类。
      if(!name)continue;
      u.category=/银行/.test(name)?'金融服务':
        /药房|药店|诊所|医院/.test(name)?'医药健康':/宾馆|酒店|民宿/.test(name)?'住宿':
        /咖啡|奶茶|茶饮|茶社|茶馆|果汁/.test(name)?'茶饮':/蛋糕|面包|烘焙|西饼/.test(name)?'烘焙':
        /美发|理发|造型|美容|美甲|快递|驿站|照相|维修|洗染|洗衣|养生/.test(name)?'生活服务':
        /餐|小吃|饭|面馆|烧烤|早点|小酒馆|烤肉|熟食|火锅|馄饨|快食|米线|面店|汉堡|炸鸡|麻辣烫/.test(name)?'餐饮':
        /服装|服饰|女装|男装|童装|内衣|鞋/.test(name)?'服饰':/家居|家具|家纺|窗帘/.test(name)?'家居':
        /超市|便利|百货|文具|五金|水果|眼镜|烟酒|书店|商行|专卖|手机/.test(name)?'零售':'商业服务';
    }
    db.contracts=db.contracts.filter(c=>!vacant.has(c.unit));
    for(const c of db.contracts)c.tenant=names.get(c.unit)||c.tenant;
    db.bills=db.bills.filter(b=>!vacant.has(b.unit));
    db.finance=validateRows(ledger(db));
    return completeTerms(db);
  }
  // 旧缓存按铺位和合同版本补缺，保留手工更正、空白选填项、新报价及全部财务记录。
  function upgradeProfiles(db,seed){
    if((db.directory&&!db.complete)||db.profileVersion)return;
    const base=seed(),contracts=new Map(base.contracts.map(c=>[c.key,c]));
    const edited=new Set(db.events.filter(e=>e.kind==='更新铺位资料').map(e=>e.id));
    const codes=new Set(db.contracts.map(c=>c.code));
    for(const u of db.units){
      const src=unit(base,u.id);
      if(u.area==null||u.areaSource==='样例参考'){
        u.area??=src.area;
        u.areaSource=src.areaSource;
      }
      if(!edited.has(u.id)){
        if(!u.category||u.category==='待定'||db.localShops&&u.category==='商业服务')u.category=src.category;
        if(!u.remark||/原表未填写店名|样例参考/.test(u.remark))u.remark=src.remark;
      }
    }
    for(const c of db.contracts){
      const src=contracts.get(c.key);
      if(!src)continue;
      if(c.tenant==='店名待核')c.tenant=src.tenant;
      const initialOffer=!db.directory&&!c.lessee&&c.tenant===src.tenant;
      if(initialOffer)c.lessee=src.lessee;
      if((c.code===undefined||initialOffer&&!c.code)&&!codes.has(src.code))c.code=src.code;
      if(c.goods===undefined||initialOffer&&!c.goods)c.goods=unit(db,c.unit).category;
      if(c.cycle===undefined)c.cycle=src.cycle;
      if(c.deposit===undefined||initialOffer&&c.deposit===null)c.deposit=src.deposit;
    }
    db.profileVersion=base.profileVersion;
  }
  const api={archiveGroups,archiveGap,initArchive,upgradeProfiles,operatingStatuses,setOperatingStatus,removeOperatingStatus,localSeed,fullSeed,FULL_KEY,cycles,editLease,editUnit,completeRecord,review,topics,visits,followUp,DAY,PERIOD,KEY,STREET_KEY,types,steps,actions,docs,sum,money,unit,version,current,next,latest,bill,person,record,address,areaText,segment,segments,renewalDates,owing,late,missing,status,totals,quote,advance,supplement,receive,saveDraft,plan,adjust,log,ledger,validateRows,reconcile,payload,readFinance,seed,directorySeed};
  api.importSigned=importSigned;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.Lease=api;
})(globalThis);
