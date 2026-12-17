import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import frontage from '../frontage.js';
const {district}=frontage;

for(const [name,make] of [['完整版',L.fullSeed],['南北街原档',L.directorySeed]]){
  test(name+'全景覆盖 21 段 249 铺，近景换排、幢间距与铺位键保持一致',()=>{
    const db=make(),original=structuredClone(db.units),plan=district(db.units);
    assert.deepEqual(db.units,original);
    assert.deepEqual(plan.avenues.map(st=>st.sections.length),[8,13]);
    assert.deepEqual(plan.avenues.map(st=>st.sections.reduce((n,s)=>n+s.plots.length,0)),[92,157]);
    assert.deepEqual(plan.plots.map(p=>p.unit.id).sort(),db.units.map(u=>u.id).sort());
    for(const s of plan.segments){
      const {plots}=frontage(L.segment(db,s.id));
      for(const [i,p] of plots.entries()){
        const q=s.plots[i];
        assert.equal(q.unit.id,p.unit.id);
        assert.equal(q.w,p.w);assert.equal(q.side,p.side);
        assert.equal(q.x,s.x+p.x);assert.equal(q.z,s.z+p.side*14.3);
      }
    }
  });
  test(name+'街区示意没有重叠店面或占用交叉路口的铺位',()=>{
    const {avenues,roads}=district(make().units);
    for(const avenue of avenues)avenue.blocks.forEach((block,i)=>{
      const left=roads[i],right=roads[i+1];
      for(const side of [-1,1]){
        let edge=left.x+left.w/2;
        for(const row of block.flatMap(s=>s.rows))for(const p of row){
          if(p.side!==side)continue;
          assert.ok(p.x-p.w/2>=edge-1e-6);
          edge=p.x+p.w/2;
          assert.ok(edge<=right.x-right.w/2);
        }
      }
    });
  });
}

test('同街相邻两段共享街道，保留各铺的招牌索引，间隔和边界均在可用路段内',()=>{
  const db=L.fullSeed(),groups=L.segments(db),seen=new Set();
  for(const [i,g] of groups.entries()){
    const other=groups[i+1];
    if(other?.street!==g.street)continue;
    const first=L.segment(db,g.id),next=L.segment(db,other.id);
    const plan=frontage.pair(first,next);
    assert.equal(plan.plots.length,first.length+next.length);
    assert.equal(plan.firstWidth,frontage(first).width);
    assert.equal(plan.secondWidth,frontage(next).width);
    assert.equal(plan.width,plan.firstWidth+plan.secondWidth+4);
    for(const row of plan.rows){
      let edge=-62;
      for(const p of row){
        seen.add(p.unit.id);
        assert.equal(p.unit,L.segment(db,p.unit.id)[p.i]);
        assert.ok(p.x-p.w/2>=edge-1e-6);
        edge=p.x+p.w/2;
        assert.ok(edge<62);
      }
    }
  }
  assert.equal(seen.size,249);
});
