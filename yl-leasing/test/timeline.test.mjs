import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';

const plot=(s,id='A-103')=>s.items.find(x=>x.id===id);

test('跨租期换商户，早期档案未覆盖不能标成空置，新示例分批开业',()=>{
  const db=L.seed(),early=S.snapshot(db,S.MIN);
  assert.equal(early.coverage,3);
  assert.equal(early.occupancy,'—');
  assert.equal(plot(early).tenant,'青石茶铺');
  assert.equal(early.open.length,0);
  assert.equal(plot(early,'B-103').state,'未覆盖');
  const jan=S.snapshot(db,'2026-01-01');
  assert.equal(plot(jan).tenant,'栖岸咖啡');
  assert.equal(plot(jan,'B-103').state,'空置');
  assert.equal(plot(S.snapshot(db,'2026-07-01'),'B-103').state,'在租');
  assert.ok(jan.count<S.snapshot(db,'2026-07-01').count);
  assert.equal(plot(S.snapshot(db,'2026-11-30')).ar,null);
});
test('回看按实际到账日期截断，不泄露未来流水，缴款日当天尚未逾期',()=>{
  const db=L.seed();
  const before=JSON.stringify(db);
  const early=plot(S.snapshot(db,'2026-12-02','财务'));
  assert.equal(early.paid,0);
  assert.equal(early.receipts.length,0);
  assert.equal(plot(S.snapshot(db,'2026-12-03')).paid,800000);
  assert.equal(plot(S.snapshot(db,'2026-12-10')).state,'待缴');
  assert.equal(plot(S.snapshot(db,'2026-12-11')).state,'欠缴');
  assert.equal(JSON.stringify(db),before);
  L.receive(db,'A-103',12000,'HISTORY-TEST','2026-12-13');
  assert.equal(plot(S.snapshot(db,'2026-12-12')).balance,1200000);
  assert.equal(plot(S.snapshot(db,'2026-12-13')).balance,0);
  assert.equal(plot(S.snapshot(db,'2026-12-13')).state,'在租');
  assert.equal(S.snapshot(db,S.TODAY).late,L.totals(db).late);
});
test('不同岗位使用同一基准，招商不含金额，财务只汇总账款',()=>{
  const db=L.seed();
  const [manager,leasing,finance]=S.ROLES.map(role=>S.snapshot(db,S.TODAY,role));
  for(const s of [manager,leasing,finance]){
    assert.equal(s.count,12);
    assert.equal(s.occupancy,'75.0%');
    assert.equal(s.ar,25500000);
    assert.equal(s.paid,21880000);
    assert.equal(s.late,3620000);
    assert.equal(s.states.reduce((n,r)=>n+r.n,0),16);
    assert.match(S.digest(s),new RegExp(s.role));
  }
  assert.equal(leasing.expiring.length,6);
  assert.doesNotMatch(S.digest(leasing),/¥|逾期|欠缴/);
  assert.equal(S.tasks(finance).length,3);
  assert.match(S.digest(finance),/12,000/);
  assert.match(S.digest(manager),/36,200/);
  assert.equal(plot(leasing).state,'在租');
  assert.equal(plot(finance).state,'欠缴');
});
test('新报价需要用印才能进入未来推演，未来无预设回款，不能倒改历史',()=>{
  const db=L.seed(),future='2027-01-01';
  const s=S.snapshot(db,future);
  assert.equal(s.count,6);
  assert.equal(s.paid,null);
  assert.equal(s.late,null);
  assert.deepEqual(s.overdue,[]);
  const c=L.quote(db,{unit:'A-101',rent:25000,months:12,note:'续租',tenant:'续租新商户'});
  assert.equal(S.snapshot(db,future).count,6);
  assert.equal(plot(S.snapshot(db,S.TODAY),'A-101').renewal,true);
  while(!c.signed)L.advance(db,c.key,c.stage,'确认');
  assert.equal(S.snapshot(db,future).count,7);
  assert.equal(plot(S.snapshot(db,future),'A-101').tenant,'续租新商户');
  assert.equal(plot(S.snapshot(db,S.TODAY),'A-101').renewal,false);
  assert.equal(plot(S.snapshot(db,'2026-12-14'),'A-101').renewal,true);
  assert.equal(plot(S.snapshot(db,'2026-12-14'),'A-101').next,null);
});
test('临期按自然月处理月底，拒绝错误日期与无效岗位，播放节点有序且包含补录日期',()=>{
  const db=L.seed();
  assert.equal(S.monthsPrior('2026-12-31',3),'2026-09-30');
  assert.equal(S.monthsPrior('2024-05-31',3),'2024-02-29');
  assert.equal(S.snapshot(db,'2026-09-29').expiring.length,0);
  assert.equal(S.snapshot(db,'2026-09-30').expiring.length,6);
  for(const date of ['2026-02-29','2026-2-02','2028-01-01','2025-12-14',''])assert.throws(()=>S.snapshot(db,date));
  assert.throws(()=>S.snapshot(db,S.TODAY,'未知'));
  L.receive(db,'A-103',1,'ADD-POINT','2026-12-14');
  const dates=S.milestones(db);
  assert.equal(dates[0],S.MIN);
  assert.equal(dates.at(-1),S.MAX);
  assert.ok(dates.includes('2026-12-14'));
  assert.deepEqual(dates,[...new Set(dates)].sort());
});
