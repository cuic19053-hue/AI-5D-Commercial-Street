import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';
import I from '../insights.js';

const options={base:'6600',rate:'10',offer:'7500',gap:'2'};
test('月租先按分取整，比较同一窗口的固定租金，持平门槛向上取整',()=>{
  const result=I.compare(options);
  assert.deepEqual(result.rows.map(r=>r.total),[7920000,8712000,7500000]);
  assert.deepEqual(result.rows.map(r=>r.diff),[0,792000,-420000]);
  assert.equal(result.best,8712000);
  assert.equal(result.threshold,792000);
  const lowered=I.compare({...options,base:'100.05',rate:'-10',gap:'1'});
  assert.equal(lowered.rows[1].monthly,9005);
  assert.equal(lowered.threshold,10915);
  assert.equal(I.compare({...options,gap:'0'}).rows[2].total,9000000);
  const empty=I.compare({...options,gap:'12'});
  assert.equal(empty.threshold,null);
  assert.equal(empty.rows[2].total,0);
});

test('无效输入不能推导收入或覆盖基准',()=>{
  for(const data of [{base:''},{base:'0'},{offer:'-1'},{offer:'0.001'},{gap:'1.3'},{gap:'13'},{gap:'-1'},
    {rate:''},{rate:'100.01'},{rate:'-100'},{rate:'1e2'},{rate:'3.1415'}]){
    assert.throws(()=>I.compare({...options,...data}));
  }
});

test('图层各分档互斥且覆盖当前范围，切换图层不更改原快照、账套或岗位简报',()=>{
  const db=L.directorySeed(),before=structuredClone(db);
  for(const street of ['','北街','南街']){
    const s=S.snapshot(db,L.DAY,'管理层',street),original=structuredClone(s);
    for(const id of ['rent','arrears','renewal','leasing']){
      const view=I.project(s,id);
      assert.equal(view.groups.reduce((n,g)=>n+g.n,0),s.items.length);
      assert.equal(new Set(I.list(view).map(x=>x.id)).size,s.items.length);
      for(const g of view.groups)assert.equal(I.list(view,g.state).length,g.n);
      assert.equal(S.digest(view),S.digest(s));
    }
    assert.deepEqual(s,original);
  }
  assert.deepEqual(db,before);
});

test('收款按回看日期截断，欠缴只取已过缴款日的余额',()=>{
  const db=L.directorySeed();
  const at=date=>I.project(S.snapshot(db,date),'arrears').items.find(x=>x.id==='N-001').insight;
  assert.equal(at('2026-11-30').label,'无账单');
  assert.equal(at('2026-12-01').value,'¥7,300');
  assert.equal(at('2026-12-02').value,'¥4,300');
  assert.equal(at('2026-12-10').label,'待缴');
  assert.equal(at('2026-12-11').label,'部分欠缴');
  L.receive(db,'N-001','4300','SIM-01',L.DAY);
  assert.equal(at(L.DAY).label,'已结清');
  assert.equal(at('2026-12-14').label,'部分欠缴');
  assert.equal(at('2026-12-16').label,'无账单');
});

test('月租分档取整铺合同金额，待核、已到期和未来未签都不能充当可招商铺位',()=>{
  const db=L.directorySeed(),s=S.snapshot(db,L.DAY);
  const rent=I.project(s,'rent');
  assert.equal(rent.items.find(x=>x.id==='N-001').insight.value,'¥6,600');
  assert.equal(I.list(rent,'无月租').length,s.items.length-s.count);
  const view=I.project(s,'leasing');
  assert.equal(I.list(view,'可招商').length,4);
  assert.ok(view.items.filter(x=>['待核','已到期'].includes(x.base)).every(x=>I.group(x)==='需核实'));
  for(const ledger of [db,L.seed()]){
    assert.equal(I.list(I.project(S.snapshot(ledger,'2027-01-01'),'leasing'),'可招商').length,0);
  }
  const lease=I.project(s,'renewal');
  assert.equal(I.list(lease,'30 天内').length+I.list(lease,'临期').length,s.expiring.length);
});
