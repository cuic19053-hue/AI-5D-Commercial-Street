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
  const rentAmount=lines=>sum(lines.filter(line=>line.type==='rent'),'amount');
  const price=n=>n==null?'未出账':'¥'+(n/100).toLocaleString('zh-CN',{maximumFractionDigits:2});
  const ratio=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
  colors['待核']='#8c659a';colors['已到期']='#a2633a';colors['回访']='#226995';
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
      // 先按回看日期筛到账，再按实际核销项分开租金与其他费用。
      const rentBalance=b?rentAmount(b.lines)-rentAmount(receipts.flatMap(r=>r.allocations)):null;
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
      const item={id,address:u.location||id,area:u.area,...(db.localShops?{shopArea:L.areaText(u)}:{}),category:u.category,street:u.street,tenant,active,prior,next,pending,renewAt,renewal,days,base,state,overdue,ar,paid,balance,rentBalance,receipts,rent,due:b?.due??null};
      // 仅基准日有经营标记。未核实的铺位不推定为空铺，仅欠物业费等也不算欠租。
      if(date===TODAY)item.operatingStatus=u.operatingStatus||(base==='空置'?'空铺':!active?'未设置':
        overdue&&rentBalance>0?'欠租':renewal?'待续约':'正常经营中');
      return item;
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
    const tag=future?'已签推演':history?'历史回看':db.complete?'基准日':'演示日';
    const visits=date===TODAY?L.visits(db).filter(v=>items.some(x=>x.id===v.id)):[];
    return {date,role,street,directory:db.directory,complete:db.complete,items,count,states,overdue,expiring,open,pending,ar,paid,late,coverage,occupancy,rent,billing,tag,future,history,visits};
  }
  const task=(x,label,note)=>({id:x.id,address:x.address,tenant:x.tenant,label,note});
  function taskGroups(s){
    const other=[];
    const add=(x,label,note)=>other.push(task(x,label,note));
    // 只把回访日期与事项写入简报，手工备注留在本铺档案内。
    const visits=s.visits.map(v=>task(s.items.find(x=>x.id===v.id),'回访',v.date+' · '+v.topic));
    const unpaid=s.role==='招商'?[]:[...s.overdue,...s.items.filter(x=>x.balance>0&&!x.overdue)];
    const renewals=s.role==='财务'?[]:s.expiring;
    if(s.role!=='财务'){
      for(const x of s.pending.filter(x=>!x.active))add(x,'待签',x.pending.stage+' · '+x.pending.start+' 拟起租');
      for(const x of s.open)add(x,'空置',s.future?'暂未见覆盖此日的已签租约':'跟进入驻意向');
      if(!s.history&&!s.future){
        for(const x of s.items.filter(x=>x.base==='待核'))add(x,'待核','核实合同起止日与铺位归属');
        for(const x of s.items.filter(x=>x.base==='已到期'))add(x,'已到期',x.prior.end+' 到期 · 核查续签或退租');
      }
    }
    return {visits,unpaid,renewals,other};
  }
  function tasks(s){
    const {visits,unpaid,renewals,other}=taskGroups(s);
    return [...visits,
      ...unpaid.map(x=>x.overdue?task(x,'欠缴',price(x.balance)+' · 逾期 '+diff(x.due,s.date)+' 天')
        :task(x,'待缴',price(x.balance)+' · '+x.due+' 到期')),
      ...renewals.map(x=>task(x,'临期',x.active.end+' 到期 · '+(x.pending?'跟进报价':'跟进续租'))),
      ...other];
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
    if(s.complete)return '按'+(s.street||'南北两街')+'的有效租约统计。'+(s.billing?'当月收款统计至 '+s.date+'，超过缴款日后按未核销余额跟进。':'当前日期无对应账单，仅展示合同状态。');
    if(s.directory)return '按'+(s.street||'南北两街')+'档案统计。租期已过、资料缺失都不推定为空置。'+(s.billing?'金额和到账为模拟月账。':'所选日期无模拟账单，不推算收缴。');
    if(s.coverage!==s.items.length)return '早期仅有 '+s.coverage+' 份在租档案，其他铺位状态未知，未统计出租率。';
    if(s.future)return '只按已用印租约推演。空置指缺少有效租约，未来到账未知。';
    if(!s.billing)return '仅有 2026 年 12 月演示账单，此日显示合同状态，无法判断收缴。';
    return '本期为月付样例，按到账日统计。临期按到期前 3 个月计算。';
  }
  const cell=value=>String(value??'').trim().replace(/\s+/g,' ').replace(/｜/g,'/')||'待核';
  const parties=x=>[x.address===x.id?x.id:x.id+' '+cell(x.address),cell(x.active.tenant),cell(x.active.lessee)];
  // 一次从快照取齐各单元格。TXT 和飞书都不需要按空格、符号或换行拆回业务字段。
  function brief(s){
    const {visits,unpaid,renewals,other}=taskGroups(s);
    const source=s.complete?(s.street||'南北两街')+' · 全街演示账套，仅供内部演练':
      s.directory?(s.street||'南北两街')+' · 脱敏档案，收款模拟，仅供演示':'合成数据 · 店名、承租人和金额均为虚构示例';
    const title='永联商业街｜'+s.role+'简报 · '+s.date+'（'+s.tag+'）';
    const columns=['铺位','商铺名','承租人'],tables=[];
    if(renewals.length)tables.push({
      title:'待续租 · '+renewals.length+' 铺',note:'',columns:[...columns,'合同到期日'],
      rows:renewals.map(x=>[...parties(x),x.active.end+(x.pending?' · 跟进报价':'')])
    });
    function collections(rows,rent){
      if(!rows.length)return;
      const title=(rent?'待收租金':'仅余其他费用')+' · '+rows.length+' 铺';
      const due=x=>x.due+(x.overdue?' · 逾期 '+diff(x.due,s.date)+' 天':x.due===s.date?' · 当日到期':' · 未到期');
      const shared=rows.every(x=>x.due===rows[0].due);
      tables.push({title,note:shared?'应缴日 '+due(rows[0]):'',amount:price(sum(rows,rent?'rentBalance':'balance')),
        columns:[...columns,...(rent?['未收租金']:[]),'账单余额',...(shared?[]:['应缴日及状态'])],
        rows:rows.map(x=>[...parties(x),...(rent?[price(x.rentBalance)]:[]),price(x.balance),...(shared?[]:[due(x)])])});
    }
    collections(unpaid.filter(x=>x.rentBalance>0),true);
    collections(unpaid.filter(x=>x.rentBalance===0),false);
    const total=sum(unpaid,'balance'),rent=sum(unpaid,'rentBalance');
    const followups=[...visits,...other].map(r=>['【'+r.label+'】'+cell(r.address),cell(r.tenant),r.note]);
    const empty=tables.length||followups.length?'':s.billing?'当前无待跟进项':'本日没有可核对的账单。';
    return {title,source,metrics:metrics(s),tables,followups,total,rent,empty,footer:caveat(s)};
  }
  function digest(s){
    const b=brief(s);
    const lines=[b.title,b.source,...b.metrics.map(([k,v])=>k+'　'+v)];
    for(const t of b.tables){
      lines.push('','【'+t.title+'】'+(t.amount?'合计 '+t.amount:''));
      if(t.note)lines.push(t.note);
      lines.push(t.columns.join('｜'),...t.rows.map(row=>row.join('｜')));
    }
    if(b.total)lines.push('账单余额合计 '+price(b.total)+'（租金 '+price(b.rent)+'，其他费用 '+price(b.total-b.rent)+'）');
    if(b.followups.length)lines.push('','【其他跟进】',...b.followups.map(([address,name,note])=>address+' '+name+'　'+note));
    if(b.empty)lines.push('',b.empty);
    return [...lines,'',b.footer].join('\n');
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
  const api={MIN,MAX,bounds,TODAY,ROLES,colors,diff,shift,monthsPrior,snapshot,tasks,metrics,brief,digest,price,ratio,milestones,caveat};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.StreetTime=api;
})(globalThis);
