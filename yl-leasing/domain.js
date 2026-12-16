/* 同一份领域逻辑用于本地页面和 node --test。所有金额均用整数分。 */
(function (root) {
  'use strict';
  const DAY = '2026-12-15', PERIOD = DAY.slice(0,7), KEY = 'yl-leasing:demo:v1';
  const STREET_KEY='yl-leasing:streets:v1';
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
    db.events.unshift({id,kind,note,time:new Date().toISOString()});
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
    if(db.directory&&u.area!==area)u.areaSource='演示补录';
    Object.assign(u,{area,category,remark});
    log(db,id,'更新铺位资料',before+' → '+areaText(u)+' · '+category+(remark?' · '+remark:''));
  }
  function completeRecord(db,id,form){
    const u=unit(db,id);
    check(u.unknown&&!db.contracts.some(c=>c.unit===id),'该档案已有租约，请核对合同履历');
    const tenant=short(form.tenant,'店铺名',24),lessee=short(form.lessee,'承租人代称',24);
    const area=readArea(form.area);
    const {start,end}=form;
    const valid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
    check(valid(start)&&valid(end)&&start<=end&&start>='2022-04-01'&&end<='2031-03-01','请核实起止日期，须在时间轴范围内且截止日不早于起租日');
    const c=makeContract(db,u,tenant,u.guide,start,end,'已归档','演示补录，按指导价模拟月租。未提供收款计划，不自动出账。');
    c.lessee=lessee;
    Object.assign(u,{area,areaSource:'演示补录',unknown:false});
    delete u.incomplete;
    log(db,id,'补录租约',c.key+' · '+start+' 至 '+end+'，未出账');
    return c;
  }
  function review(db){
    const overdue=db.bills.filter(late).map(b=>({id:b.unit,days:(Date.parse(DAY)-Date.parse(b.due))/86400000,amount:owing(b)}))
      .sort((a,b)=>b.days-a.days||b.amount-a.amount);
    const gaps=db.contracts.filter(c=>c.stage==='已归档'&&missing(c).length).map(c=>({id:c.unit,key:c.key,docs:missing(c)}));
    const expiring=[];
    for(const u of db.units){
      const c=current(db,u.id),future=next(db,u.id);
      if(!c||future?.signed)continue;
      const days=(Date.parse(c.end)-Date.parse(DAY))/86400000;
      if(days<=30)expiring.push({id:u.id,days,end:c.end,pending:future?.key});
    }
    return {overdue,gaps,expiring:expiring.sort((a,b)=>a.days-b.days)};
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
    const months=Number(form.months);
    check([12,24,36].includes(months),'请选择 12、24 或 36 个月');
    const {start,end}=renewalDates(cur,months);
    const lessee=String(form.lessee??'').trim();
    check(lessee.length<=24,'承租人代称最多 24 字');
    const c=makeContract(db,u,tenant,rent,start,end,'报价待审',note);
    c.lessee=lessee;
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
  function payload(db){
    const rows=ledger(db);
    validateRows(rows);
    const r=reconcile(db);
    return {schema:'yl-leasing.v1',dataset:db.directory?'streets':'demo',synthetic:true,period:PERIOD,asOf:DAY,currency:'CNY',amountUnit:'fen',rows,
      totals:{AR:sum(rows.filter(x=>x.kind==='AR').map(x=>x.amount)),RC:sum(rows.filter(x=>x.kind==='RC').map(x=>x.amount))},
      differences:r.filter(x=>x.state!=='一致')};
  }
  function readFinance(data,db){
    check(data?.schema==='yl-leasing.v1'&&data?.period===PERIOD&&data?.currency==='CNY'&&data?.amountUnit==='fen','版本、账期、币种或金额单位不符，请使用本页导出格式');
    if(db)check((data.dataset??'demo')===(db.directory?'streets':'demo'),'回执与当前样例不匹配，请核对南北街与 16 铺数据');
    return validateRows(data.rows);
  }
  function seed(){
    const db={units:[],contracts:[],bills:[],events:[],plans:{},finance:[]};
    const data=[
      ['A-101','江南食集','餐饮',168,24600,24000],
      ['A-102','拾光花房','零售',62,8500,8500],
      ['A-103','栖岸咖啡','咖啡茶饮',126,18000,18500,8000],
      ['A-104','山野烘焙','餐饮',98,14200,14500],
      ['A-105','','零售',76,10800,0],
      ['A-106','云朵童装','服饰',135,18500,18000],
      ['B-101','南风书局','文创',208,27000,28000],
      ['B-102','竹里茶舍','咖啡茶饮',92,12600,0],
      ['B-103','微澜造型','生活服务',104,14100,14500,0],
      ['B-104','小满生鲜','零售',185,23800,25000],
      ['C-101','水岸小馆','餐饮',152,21600,22000],
      ['C-102','','生活服务',84,11800,0],
      ['C-103','浅草手作','文创',93,12600,13000],
      ['C-104','米仓食堂','餐饮',132,18500,19000,12000],
      ['C-105','晴日眼镜','零售',88,12000,0],
      ['C-106','云间民宿','住宿',212,31000,30800]
    ];
    data.forEach(([id,tenant,category,area,guide,rent,partial],i)=>{
      const u={id,category,area,guide:guide*100,service:Math.round(area/10)*10000,promo:20000};
      db.units.push(u);
      if(i===2||i===4||i===9){
        const old=makeContract(db,u,['青石茶铺','半糖甜品','果园集市'][i===2?0:i===4?1:2],u.guide-80000,'2024-01-01','2025-12-31','已归档','历史移交台账');
        if(i===4)delete old.files['签章合同'];
      }
      if(!rent){
        if(tenant){
          const q=quote(db,{unit:id,tenant,rent:guide-(i===7?800:0),note:'首年入驻，拟按周边铺位租金定价',months:24});
          if(i!==7)advance(db,q.key,q.stage,'已核实商户信息');
        }
        return;
      }
      if(i===2)makeContract(db,u,tenant,1750000,'2026-01-01','2026-12-31','已退回','原报价低于指导价，退回重新议价');
      // 新示例将开业日错开，演示选铺和分批起租，12 月账单及原有版本键不变。
      const month=({1:'03',5:'04',8:'07',10:'04',12:'09',14:'09',15:'07'})[i]||'01';
      const c=makeContract(db,u,tenant,rent*100,'2026-'+month+'-01',i%3===0?'2026-12-31':'2027-12-31','已归档','双方确认合同条款，按月收取');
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
    return db;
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
  const api={editUnit,completeRecord,review,DAY,PERIOD,KEY,STREET_KEY,types,steps,actions,docs,sum,money,unit,version,current,next,latest,bill,person,record,address,areaText,segment,segments,renewalDates,owing,late,missing,status,totals,quote,advance,supplement,receive,saveDraft,plan,adjust,log,ledger,validateRows,reconcile,payload,readFinance,seed,directorySeed};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.Lease=api;
})(globalThis);
