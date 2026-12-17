import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';

const plan={action:'schedule',topic:'收款',memo:'约好复核回执',date:'2026-12-18'};
const finish={action:'finish',memo:'已完成沟通'};

test('每铺保留最新一次回访，改期与办结均留痕，办结不代表收款',()=>{
  const db=L.seed(),id='A-103',before=L.totals(db);
  L.followUp(db,id,plan);
  L.followUp(db,'A-105',{...plan,topic:'招商',date:'2026-12-17'});
  assert.deepEqual(L.review(db).visits.map(v=>v.id),['A-105',id]);
  L.followUp(db,id,{...plan,date:L.DAY});
  assert.deepEqual(L.visits(db).map(v=>v.id),[id,'A-105']);
  const restored=JSON.parse(JSON.stringify(db));
  L.followUp(restored,id,finish);
  assert.deepEqual(L.visits(restored).map(v=>v.id),['A-105']);
  assert.deepEqual(restored.events.filter(e=>e.id===id&&e.visit).map(e=>e.kind),['办结回访','更新回访','安排回访']);
  assert.throws(()=>L.followUp(restored,id,finish),/没有待办/);
  assert.deepEqual(L.totals(restored),before);
  assert.equal(L.status(restored,id),'欠缴');
  assert.deepEqual(L.ledger(restored),L.ledger(db));
});

test('只在演示日和所属街道展示回访，简报不带私有备注，不从预算或回访推导欠款',()=>{
  const db=L.directorySeed(),id='S-002';
  L.followUp(db,id,{...plan,topic:'资料核实',memo:'仅在档案显示'});
  const south=S.snapshot(db,L.DAY,'招商','南街');
  assert.equal(S.tasks(south)[0].id,id);
  assert.equal(south.items.find(x=>x.id===id).ar,null);
  assert.match(S.digest(south),/【回访】南街1-2、3号.*2026-12-18 · 资料核实/);
  assert.doesNotMatch(S.digest(south),/仅在档案显示/);
  for(const s of [S.snapshot(db,L.DAY,'管理层','北街'),S.snapshot(db,'2026-12-14'),S.snapshot(db,'2026-12-16')]){
    assert.deepEqual(s.visits,[]);
    assert.doesNotMatch(S.digest(s),/【回访】/);
  }
  L.followUp(db,id,finish);
  assert.doesNotMatch(S.digest(S.snapshot(db,L.DAY)),/【回访】/);
});

test('拒绝无效日期、事项、铺位和空记录，原回访保持不变',()=>{
  const db=L.seed(),id='A-103';
  L.followUp(db,id,plan);
  const before=structuredClone(db);
  for(const change of [{date:'2026-12-14'},{date:'2027-02-29'},{date:''},{topic:'未知'},{memo:'   '},{memo:'甲'.repeat(201)},{action:'x'}]){
    assert.throws(()=>L.followUp(db,id,{...plan,...change}));
  }
  assert.throws(()=>L.followUp(db,'不存在',plan));
  assert.deepEqual(db,before);
});
