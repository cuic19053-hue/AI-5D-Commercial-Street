/* 只读快照，日期统一使用 YYYY-MM-DD 和 UTC 日历。 */
(function(root){
  'use strict';
  const L=typeof module!=='undefined'?require('./domain.js'):root.Lease;
  const MIN='2025-12-15', MAX='2027-03-31', TODAY=L.DAY;
  const bounds=db=>db.directory?['2022-04-01','2031-03-01']:[MIN,MAX];
  const ROLES=['管理层','招商','财务'];
  const colors={'在租':'#118772','欠缴':'#d74939','待缴':'#4283cf','临期':'#d68116','空置':'#8597a5','待签':'#8663c6','待起租':'#367db0','未覆盖':'#9facb3'};
  const diff=(from,to)=>(Date.parse(to)-Date.parse(from))/86400000;
  const format=d=>d.toISOString().slice(0,10);
  const shift=(day,count)=>format(new Date(Date.parse(day)+count*86400000));
  function monthsPrior(day,n){
    const d=new Date(day), date=d.getUTCDate();
    d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-n+1);d.setUTCDate(0);
    d.setUTCDate(Math.min(date,d.getUTCDate()));
    return format(d);
  }
  const sum=(rows,field)=>rows.reduce((n,r)=>n+(r[field]||0),0);
  const price=n=>n==null?'未出账':'¥'+(n/100).toLocaleString('zh-CN',{maximumFractionDigits:2});
  const ratio=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
  colors['待核']='#8c659a';colors['已到期']='#a2633a';
  function snapshot(db,date,role='管理层',street=''){
    const [min,max]=bounds(db);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||format(new Date(date))!==date||date<min||date>max)throw Error('请选择时间轴范围内的有效日期');
    if(!ROLES.includes(role))throw Error('未知岗位视图');
    const future=date>TODAY,history=date<TODAY;
    const period=date.slice(0,7);
    const billing=period===L.PERIOD&&!future;
    const items=db.units.filter(u=>!street||u.street===street).map(u=>{
      const id=u.id;
      const all=db.contracts.filter(c=>c.unit===id);
      const active=all.find(c=>c.signed&&date>=c.start&&date<=c.end);
      // 历史记录按履约日期回看。后续报价与用印只有演示日的处理状态，不能倒推到过去。
      const proposal=!history?L.next(db,id):null;
      const next=proposal?.signed&&proposal.start>date?proposal:null;
      const pending=proposal&&!proposal.signed&&proposal.start>date?proposal:null;
      const days=active?diff(date,active.end):null;
      const renewAt=active?monthsPrior(active.end,3):null;
      const renewal=!!active&&renewAt<=date&&!next;
      const raw=L.bill(db,id);
      const b=billing&&active&&raw?.contract===active.key?raw:null;
      const receipts=b?b.receipts.filter(r=>r.date<=date).sort((a,b)=>a.date.localeCompare(b.date)):[];
      const ar=b?sum(b.lines,'amount'):null, paid=b?sum(receipts,'amount'):null;
      const balance=b?ar-paid:null;
      const overdue=!!b&&date>b.due&&balance>0;
      const prior=all.find(c=>c.signed&&c.end<date);
      const emptyState=db.directory?
        u.unknown?'待核':prior?'已到期':date===TODAY?'空置':'未覆盖':
        date<'2026-01-01'?'未覆盖':'空置';
      const base=active?'在租':next?'待起租':pending?'待签':emptyState;
      const lease=renewal?'临期':base;
      const finance=overdue?'欠缴':balance>0?'待缴':base;
      const state=role==='招商'?lease:role==='财务'?finance:overdue?'欠缴':renewal?'临期':balance>0?'待缴':base;
      const tenant=active?.tenant||next?.tenant||pending?.tenant||
        (base==='待核'?'资料待核':base==='已到期'?'租期已结束':base==='未覆盖'?'暂无档案':future?'暂无签约':'空置招商');
      const rent=active?.rent??null;
      return {id,address:u.location||id,area:u.area,tenant,active,prior,next,pending,renewAt,renewal,days,base,state,overdue,ar,paid,balance,receipts,rent,due:b?.due??null};
    });
    const count=items.filter(r=>r.active).length;
    const states=Object.keys(colors).map(state=>({state,n:items.filter(x=>x.state===state).length})).filter(x=>x.n);
    const overdue=items.filter(r=>r.overdue).sort((a,b)=>b.balance-a.balance);
    const expiring=items.filter(r=>r.renewal).sort((a,b)=>a.days-b.days);
    const open=items.filter(x=>x.base==='空置');
    const pending=items.filter(x=>x.pending);
    const ar=billing?sum(items,'ar'):null,paid=billing?sum(items,'paid'):null;
    const late=billing?sum(overdue,'balance'):null;
    const coverage=items.filter(x=>!['未覆盖','待核','已到期'].includes(x.base)).length;
    const occupancy=coverage===items.length?ratio(count,items.length):'—';
    const rent=sum(items,'rent');
    const tag=future?'已签推演':history?'历史回看':'演示日';
    return {date,role,street,directory:db.directory,items,count,states,overdue,expiring,open,pending,ar,paid,late,coverage,occupancy,rent,billing,tag,future,history};
  }
  function tasks(s){
    const actions=[];
    const add=(x,label,note)=>actions.push({id:x.id,address:x.address,tenant:x.tenant,label,note});
    if(s.role!=='招商'){
      for(const x of s.overdue)add(x,'欠缴',price(x.balance)+' · 逾期 '+diff(x.due,s.date)+' 天');
      for(const x of s.items.filter(x=>x.balance>0&&!x.overdue))add(x,'待缴',price(x.balance)+' · '+x.due+' 到期');
    }
    if(s.role!=='财务'){
      for(const x of s.expiring)add(x,'临期',x.active.end+' 到期 · '+(x.pending?'跟进报价':'跟进续租'));
      for(const x of s.pending.filter(x=>!x.active))add(x,'待签',x.pending.stage+' · '+x.pending.start+' 拟起租');
      for(const x of s.open)add(x,'空置',s.future?'暂未见覆盖此日的已签租约':'跟进入驻意向');
      if(!s.history&&!s.future){
        for(const x of s.items.filter(x=>x.base==='待核'))add(x,'待核','核实合同起止日与铺位归属');
        for(const x of s.items.filter(x=>x.base==='已到期'))add(x,'已到期',x.prior.end+' 到期 · 核查续签或退租');
      }
    }
    return actions;
  }
  function metrics(s){
    if(s.role==='财务')return s.billing?
      [['账期应收',price(s.ar)],['累计到账',price(s.paid)],['未核销',price(s.ar-s.paid)],['已逾期',price(s.late)]]:
      [['合同覆盖',s.count+' 铺'],['合同月租合计',price(s.rent)],['应收','无账单'],['到账',s.future?'未知':'无记录']];
    const coverage=s.directory?['租约覆盖率',ratio(s.count,s.items.length)]:['出租率',s.occupancy];
    if(s.role==='招商')return [coverage,['合同在租',s.count+' 铺'],['临期未续',s.expiring.length+' 铺'],['空置',s.open.length+' 铺']];
    return [coverage,['合同在租',s.count+' / '+s.items.length],['临期未续',s.expiring.length+' 铺'],s.billing?['逾期金额',price(s.late)]:['合同月租合计',price(s.rent)]];
  }
  function caveat(s){
    if(s.directory)return '按'+(s.street||'南北两街')+'档案统计。租期已过、资料缺失都不推定为空置。'+(s.billing?'金额和到账为模拟月账。':'所选日期无模拟账单，不推算收缴。');
    if(s.coverage!==s.items.length)return '早期仅有 '+s.coverage+' 份在租档案，其他铺位状态未知，未统计出租率。';
    if(s.future)return '只按已用印租约推演。空置指缺少有效租约，未来到账未知。';
    if(!s.billing)return '仅有 2026 年 12 月演示账单，此日显示合同状态，无法判断收缴。';
    return '本期为月付样例，按到账日统计。临期按到期前 3 个月计算。';
  }
  function digest(s){
    const rows=tasks(s);
    return ['永联商业街｜'+s.role+'简报 · '+s.date+'（'+s.tag+'）',s.directory?(s.street||'南北两街')+' · 脱敏档案，收款模拟，仅供演示':'合成数据 · 仅供内部演示',...metrics(s).map(([k,v])=>k+'　'+v),'',...rows.map(r=>'【'+r.label+'】'+r.address+' '+r.tenant+'　'+r.note),
      ...(rows.length?[]:[s.billing?'当前无待跟进项':'本日没有可核对的账单。']),'',caveat(s)].join('\n');
  }
  function milestones(db){
    const [min,max]=bounds(db);
    const dates=new Set([min,'2026-01-01','2026-04-01','2026-07-01','2026-09-30','2026-12-01','2026-12-10','2026-12-11',TODAY,'2026-12-31','2027-01-01',max]);
    for(const c of db.contracts.filter(c=>c.signed)){
      dates.add(c.start);dates.add(shift(c.end,1));dates.add(monthsPrior(c.end,3));
    }
    for(const b of db.bills)for(const r of b.receipts)dates.add(r.date);
    return [...dates].filter(d=>d>=min&&d<=max).sort();
  }
  const api={MIN,MAX,bounds,TODAY,ROLES,colors,diff,shift,monthsPrior,snapshot,tasks,metrics,digest,price,ratio,milestones,caveat};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.StreetTime=api;
})(globalThis);
