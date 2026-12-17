import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';
import sections from '../directory.js';
import {embedShops} from '../scripts/local-shops.mjs';

// 使用脱敏目录生成测试铺名，测试不读取本机清单。
const samples=()=>sections.flatMap(({street,rows})=>rows.map(([id,door])=>
  [street,door,id==='S-003'||id==='S-007'?'':id==='N-006'?'空铺':'示例'+id]));

test('按完整门牌匹配乱序的两街清单，联铺合档，空铺无账单，缺项不采用合成店名和面积',()=>{
  const rows=samples().reverse(),db=L.localSeed(rows),s=S.snapshot(db,L.DAY);
  assert.equal(rows.length,250);
  assert.equal(db.units.length,249);
  assert.equal(L.person(db,'S-002'),'示例S-002');
  assert.equal(L.person(db,'N-001'),'示例N-001');
  assert.equal(s.items.find(x=>x.id==='S-007').tenant,'店名待核');
  assert.equal(s.items.find(x=>x.id==='N-006').base,'空置');
  assert.ok(!L.bill(db,'N-006')&&!L.record(db,'N-006'));
  assert.equal(db.units.filter(u=>u.area).length,6);
  assert.equal(s.items.find(x=>x.id==='S-002').shopArea,'320 ㎡ · 样例参考');
  assert.equal(s.items.find(x=>x.id==='N-001').shopArea,'面积待核');
  const payload=L.payload(db);
  assert.equal(payload.dataset,'local');
  assert.deepEqual(payload.differences,[]);
  assert.throws(()=>L.readFinance(payload,L.fullSeed()),/账套不匹配/);
});

test('清单允许补充实测面积，拒绝遗漏、重复、额外字段和联铺冲突',()=>{
  const rows=samples();
  rows[0].push('80.31');
  assert.equal(L.areaText(L.unit(L.localSeed(rows),'N-001')),'80.31 ㎡ · 本地清单');
  assert.throws(()=>L.localSeed(rows.slice(1)),/不完整/);
  assert.throws(()=>L.localSeed([...rows,rows[1]]),/重复/);
  rows[0][3]=-1;
  assert.throws(()=>L.localSeed(rows),/面积/);
  rows[0][3]=80;
  rows[0].push('无关字段');
  assert.throws(()=>L.localSeed(rows),/请只提供/);
  rows[0].pop();
  rows.find(r=>r[1]==='南街1-3号')[2]='不同名称';
  assert.throws(()=>L.localSeed(rows),/联铺店名不一致/);
});

test('离线清单中的特殊店名保持原文，不能插入可执行脚本',()=>{
  const rows=samples(),html='<head></head>';
  const original=embedShops(html,rows);
  rows[0][2]='示例</script><script>$&</script>';
  const data=embedShops(html,rows);
  assert.equal(data.match(/<script/g).length,1);
  assert.notEqual(original.match(/data-version="([^"]+)"/)[1],data.match(/data-version="([^"]+)"/)[1]);
  assert.deepEqual(JSON.parse(data.match(/<script[^>]*>(.*)<\/script>/)[1]),rows);
});
