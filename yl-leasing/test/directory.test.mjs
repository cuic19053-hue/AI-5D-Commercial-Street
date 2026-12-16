import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';
import sections from '../directory.js';

test('两街位置去重，联铺共用档案，街段可在 16 个图位内完整呈现',()=>{
  const db=L.directorySeed();
  assert.notEqual(L.KEY,L.STREET_KEY);
  assert.equal(db.units.length,249);
  assert.equal(new Set(db.units.map(u=>u.id)).size,249);
  for(const [street,n,units] of [['北街',92,92],['南街',158,157]]){
    const rows=sections.filter(s=>s.street===street).flatMap(s=>s.rows);
    assert.equal(rows.length,n);
    const records=db.units.filter(u=>u.street===street);
    assert.equal(records.length,units);
    const addresses=records.flatMap(u=>u.aliases||[u.location]);
    assert.deepEqual(addresses,rows.map(row=>row[1]));
    assert.equal(new Set(addresses).size,n);
  }
  const groups=L.segments(db);
  const all=groups.flatMap(u=>{
    const group=L.segment(db,u.id);
    assert.ok(group.length<=16);
    return group.map(x=>x.id);
  });
  assert.deepEqual(all,db.units.map(x=>x.id));
  const joint=L.unit(db,'S-002');
  assert.deepEqual(joint.aliases,['南街1-2号','南街1-3号']);
  assert.equal(joint.area,320);
  assert.equal(L.unit(db,'S-076').area,158.1);
  assert.equal(L.unit(db,'S-042').areaSource,'上期参考');
  assert.equal(db.units.filter(u=>u.area!==null).length,6);
  assert.equal(L.record(db,'N-055').lessee,L.record(db,'N-058').lessee);
  assert.notEqual(L.record(db,'N-055').tenant,L.record(db,'N-058').tenant);
  assert.ok(db.contracts.every(c=>!c.lessee||/^承租方 \d{3}$/.test(c.lessee)));
});

test('历史到期、资料待核、明确空置相互独立，不误出账',()=>{
  const db=L.directorySeed();
  const today=S.snapshot(db,S.TODAY);
  assert.equal(today.count,155);
  assert.equal(today.open.length,4);
  assert.equal(today.items.filter(x=>x.state==='待核').length,33);
  assert.equal(today.items.filter(x=>x.state==='已到期').length,57);
  assert.equal(db.bills.length,today.count);
  for(const c of db.contracts){
    assert.equal(S.shift(c.start,0),c.start);
    assert.equal(S.shift(c.end,0),c.end);
    assert.ok(c.start<=c.end);
  }
  for(const x of today.items){
    assert.equal(L.status(db,x.id),x.active?(x.overdue?'欠缴':'在租'):x.base);
    assert.equal(Boolean(x.active),!!L.bill(db,x.id));
  }
  const state=d=>S.snapshot(db,d).items.find(x=>x.id==='S-020').base;
  assert.equal(state('2024-12-07'),'未覆盖');
  assert.equal(state('2024-12-08'),'在租');
  assert.equal(state('2025-12-07'),'在租');
  assert.equal(state('2025-12-08'),'已到期');
  assert.equal(S.snapshot(db,'2027-03-01').open.length,0);
  assert.equal(S.milestones(db)[0],S.bounds(db)[0]);
  assert.equal(S.milestones(db).at(-1),S.bounds(db)[1]);
  assert.throws(()=>L.quote(db,{unit:'S-007'}),/不完整/);
});

test('4D、简报和回执共用收缴数据，街道小计可加，到账按所选日截断',()=>{
  const db=L.directorySeed();
  assert.deepEqual(L.totals(db),{ar:168060000,paid:150380000,late:17680000,nLate:19,count:155});
  const payload=L.payload(db);
  assert.equal(payload.differences.length,2);
  assert.ok(L.reconcile(db,L.readFinance(payload,db)).every(x=>x.diff===0));
  const demo=L.seed();
  assert.throws(()=>L.readFinance(payload,demo),/不匹配/);
  assert.throws(()=>L.readFinance(L.payload(demo),db),/不匹配/);
  L.receive(db,'N-001','100.25','CHECK-100','2026-12-14');
  const at=d=>S.snapshot(db,d,'财务','北街').items[0];
  assert.equal(at('2026-12-01').paid,0);
  assert.equal(at('2026-12-13').paid,300000);
  assert.equal(at('2026-12-14').balance,419975);
  const totals=L.totals(db);
  for(const role of S.ROLES){
    const [n,s]=['北街','南街'].map(street=>S.snapshot(db,S.TODAY,role,street));
    assert.equal(n.count,87);
    assert.equal(s.count,68);
    for(const k of ['ar','paid','late','count'])assert.equal(n[k]+s[k],totals[k]);
    assert.doesNotMatch(S.digest(s),/北街/);
    if(role!=='招商')assert.match(S.digest(n),/北街1幢1-2号.*4,199.75/);
  }
});

test('二月底到期次日续租，已签月度覆盖与独立调整方案不会产生应收',()=>{
  const db=L.directorySeed(),id='N-001',before=L.ledger(db);
  const old=L.current(db,id),u=L.unit(db,id);
  const fees=u.promo+u.service;
  const base=2*(old.rent+fees);
  assert.equal(L.plan(db,id).base,base);
  const c=L.quote(db,{unit:id,tenant:'云上手作',lessee:'承租方 301',rent:'12345.67',months:12,note:'模拟续租'});
  assert.equal(c.start,'2027-03-01');
  assert.equal(c.end,'2028-02-29');
  assert.equal(L.plan(db,id).base,base);
  while(!c.signed)L.advance(db,c.key,c.stage,'通过');
  assert.equal(S.snapshot(db,c.start).items[0].active.key,c.key);
  assert.equal(L.plan(db,id).base,base+10*(c.rent+fees));
  L.adjust(db,id,{months:4,rent:'2000',note:'试算'});
  assert.equal(L.plan(db,id).projected,4*(200000+fees)+8*(c.rent+fees));
  const part=L.current(db,'N-081');
  assert.equal(part.end,'2026-12-21');
  const short=L.current(db,'N-069'),shop=L.unit(db,'N-069');
  assert.equal(L.plan(db,shop.id).base,Math.round((short.rent+shop.service+shop.promo)*2/31));
  assert.deepEqual(L.ledger(db),before);
});

test('补录缺失租约先完整校验，再更新覆盖，未提供收款计划不生成账单',()=>{
  const db=L.directorySeed(),id='S-007',before=JSON.stringify(db);
  const valid={tenant:'山间花房',lessee:'承租方 302',start:'2026-09-01',end:'2027-08-31',area:89.5};
  for(const change of [{area:-5},{tenant:''},{lessee:''},{start:'2026-02-29'},{end:'2026-01-01'},{end:'2031-03-02'}]){
    assert.throws(()=>L.completeRecord(db,id,{...valid,...change}));
    assert.equal(JSON.stringify(db),before);
  }
  const payload=L.payload(db);
  L.completeRecord(db,id,valid);
  assert.equal(L.status(db,id),'在租');
  assert.equal(L.record(db,id).lessee,valid.lessee);
  assert.equal(L.unit(db,id).area,89.5);
  assert.equal(S.snapshot(db,S.TODAY).count,156);
  assert.equal(S.snapshot(db,S.TODAY).items.find(x=>x.id===id).ar,null);
  assert.deepEqual(L.payload(db),payload);
  assert.throws(()=>L.completeRecord(db,id,valid),/已有租约/);
});

test('三维与平面共用沿街顺序，全部档案占位无重叠',async()=>{
  const {default:frontage}=await import('../frontage.js');
  for(const db of [L.directorySeed(),L.seed()]){
    const groups=db.directory?L.segments(db).map(u=>L.segment(db,u.id)):[db.units];
    for(const units of groups){
      const {rows,plots,width}=frontage(units);
      assert.deepEqual(rows.flat().map(p=>p.unit.id),units.map(u=>u.id));
      assert.equal(plots.length,units.length);
      for(const [index,row] of rows.entries()){
        let edge=-width/2;
        assert.ok(row.length);
        for(const plot of row){
          assert.equal(plot.side,index?1:-1);
          assert.ok(plot.w>0&&plot.x-plot.w/2>=edge-1e-6,plot.unit.id);
          edge=plot.x+plot.w/2;
        }
        assert.ok(edge<=width/2+1e-6);
      }
    }
  }
});
