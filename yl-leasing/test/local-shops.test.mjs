import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';
import sections from '../directory.js';
import {embedShops} from '../scripts/local-shops.mjs';

// 使用脱敏目录生成测试铺名，测试不读取本机清单。
const samples=()=>sections.flatMap(({street,rows})=>rows.map(([id,door])=>
  [street,door,id==='S-003'||id==='S-007'?'':id==='N-006'?'空铺':'示例'+id]));

test('按完整门牌匹配乱序清单，联铺合档，缺项沿用全街档案，空铺无合同和账单',()=>{
  const rows=samples().reverse(),db=L.localSeed(rows),s=S.snapshot(db,L.DAY);
  assert.equal(rows.length,250);
  assert.equal(db.units.length,249);
  assert.equal(L.person(db,'S-002'),'示例S-002');
  assert.equal(L.person(db,'N-001'),'示例N-001');
  assert.equal(s.items.find(x=>x.id==='S-007').tenant,'稻香馄饨');
  assert.equal(L.unit(db,'S-007').category,'餐饮');
  assert.equal(s.items.find(x=>x.id==='N-006').base,'空置');
  assert.ok(!L.bill(db,'N-006')&&!L.record(db,'N-006'));
  assert.ok(db.units.every(u=>u.area>0&&u.remark&&u.category!=='待定'));
  assert.equal(s.items.find(x=>x.id==='S-002').shopArea,'320 ㎡ · 分层合计');
  assert.equal(s.items.find(x=>x.id==='N-001').shopArea,'166.8 ㎡ · 整铺计租');
  assert.deepEqual(db,L.localSeed(samples()));
  assert.equal(new Set(db.contracts.map(c=>c.code)).size,db.contracts.length);
  assert.ok(db.contracts.every(c=>c.tenant&&c.goods&&c.deposit>0&&c.cycle==='月付'));
  const payload=L.payload(db);
  assert.equal(payload.dataset,'local');
  assert.deepEqual(payload.differences,[]);
  assert.throws(()=>L.readFinance(payload,L.fullSeed()),/账套不匹配/);
});

test('旧账套补缺不重置铺位编辑、选填项、报价、收款或财务快照',()=>{
  const seed=()=>L.localSeed(samples()),db=seed();
  delete db.profileVersion;
  const u=L.unit(db,'S-007'),c=L.current(db,u.id);
  Object.assign(u,{area:null,category:'待定',remark:'原表未填写店名。'});
  delete u.areaSource;
  c.tenant='店名待核';
  for(const field of ['deposit','code','cycle','goods'])delete c[field];
  L.editUnit(db,'N-001',{area:99.5,category:'文创',remark:'临街转角'});
  const edited=L.current(db,'N-001');
  Object.assign(edited,{tenant:'一方书店',deposit:null,goods:'',cycle:'季付',code:'手工编号'});
  L.quote(db,{unit:'N-006',tenant:'新报价',rent:'8000',months:12,note:'参照周边铺位'});
  L.receive(db,'N-001','500','RC-N001');
  const before=structuredClone(db);
  L.upgradeProfiles(db,seed);
  assert.deepEqual(u,L.unit(seed(),u.id));
  assert.deepEqual(c,L.current(seed(),u.id));
  assert.deepEqual(edited,L.current(before,'N-001'));
  assert.deepEqual(L.unit(db,'N-001'),L.unit(before,'N-001'));
  assert.deepEqual(L.next(db,'N-006'),L.next(before,'N-006'));
  for(const key of ['bills','events','finance'])assert.deepEqual(db[key],before[key]);
  L.upgradeProfiles(db,()=>assert.fail('已升级不应重建账套'));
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

test('本机四处空铺保持空置，已有账套只升级一次，手工报价、补件和账务原样保留',()=>{
  const rows=samples().map(([street,door,name])=>[street,door,
    ['示例N-089','示例N-090','示例S-104'].includes(name)?'空铺':name]);
  const db=L.localSeed(rows),initial=L.archiveGroups(db.contracts);
  assert.deepEqual(Object.values(initial).map(list=>list.length),[314,245,8,6,61]);
  for(const id of ['N-006','N-089','N-090','S-104'])assert.equal(L.status(db,id),'空置');
  // 还原到只含 303 份已归档合同的老缓存。
  delete db.archiveVersion;
  db.contracts=db.contracts.filter(c=>c.signed);
  for(const c of db.contracts)for(const doc of L.missing(c))c.files[doc]=c.key+'-0'+(L.docs.indexOf(doc)+1);
  const quote=L.quote(db,{unit:'N-069',tenant:'已有报价',rent:'14500',months:12,note:'经办人报价'});
  const changed=L.current(db,'S-079');
  changed.files['审批记录']='手工审批号';
  const old=L.current(db,'N-018');
  delete old.files['移交清单'];
  L.supplement(db,old.key,'移交清单',old.key+'-03');
  const before=structuredClone(db);
  assert.equal(L.initArchive(db),true);
  assert.equal(L.next(db,'N-069'),quote);
  assert.equal(changed.files['审批记录'],'手工审批号');
  assert.deepEqual(old,L.version(before,old.key));
  assert.deepEqual(L.totals(db),L.totals(before));
  for(const key of ['events','finance','bills','plans','units'])assert.deepEqual(db[key],before[key]);
  assert.equal(L.archiveGroups(db.contracts).open.length,8);
  const saved=structuredClone(db);
  assert.equal(L.initArchive(db),false);
  assert.deepEqual(db,saved);
});
