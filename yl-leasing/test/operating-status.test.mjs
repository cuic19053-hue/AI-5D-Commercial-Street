import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';

const item=(db,id,date=L.DAY)=>S.snapshot(db,date).items.find(x=>x.id===id);
const create={create:true};

test('经营状态沿用街区续租窗口和租金核销余额，待核或已到期不推断为空铺',()=>{
  const db=L.seed();
  assert.equal(item(db,'A-105').operatingStatus,'空铺');
  assert.equal(item(db,'A-101').operatingStatus,'待续约');
  assert.equal(item(db,'A-102').operatingStatus,'正常经营中');
  assert.equal(item(db,'A-103').operatingStatus,'欠租');
  L.receive(db,'A-103','10500','RENT-PAID');
  assert.equal(item(db,'A-103').operatingStatus,'正常经营中');
  assert.equal(L.status(db,'A-103'),'欠缴');
  const streets=L.directorySeed();
  for(const base of ['待核','已到期']){
    assert.equal(S.snapshot(streets,L.DAY).items.find(x=>x.base===base).operatingStatus,'未设置');
  }
  assert.equal(item(streets,'N-001').operatingStatus,'欠租');
  L.receive(streets,'N-001','3600','RENT-N001');
  assert.equal(item(streets,'N-001').operatingStatus,'待续约');
});

test('六种标记按铺保存，不改动合同、账单、简报和历史推演，恢复自动后跟随实际核销',()=>{
  const db=L.seed(),id='A-103',before=L.payload(db),brief=S.digest(S.snapshot(db,L.DAY));
  assert.deepEqual(L.operatingStatuses,['空铺','设计中','装修中','欠租','待续约','正常经营中']);
  for(const name of L.operatingStatuses){
    L.setOperatingStatus(db,id,name);
    assert.equal(item(db,id).operatingStatus,name);
    assert.equal(item(db,'A-105').operatingStatus,'空铺');
    assert.equal(L.status(db,id),'欠缴');
    assert.deepEqual(L.payload(db),before);
    assert.equal(S.digest(S.snapshot(db,L.DAY)),brief);
  }
  assert.equal(item(db,id,'2026-12-14').operatingStatus,undefined);
  assert.equal(item(db,id,'2026-12-16').operatingStatus,undefined);
  L.setOperatingStatus(db,id,'装修中');
  L.receive(db,id,'12000','FULL-PAID');
  assert.equal(item(db,id).operatingStatus,'装修中');
  L.setOperatingStatus(db,id,'');
  assert.equal(item(db,id).operatingStatus,'正常经营中');
  assert.match(db.events[0].note,/装修中 → 自动判断/);
});

test('自定义名称在本账套复用，重载保留，使用中的选项不可删除',()=>{
  const db=L.seed();
  L.setOperatingStatus(db,'A-101',' 试营业 ',create);
  const saved=JSON.parse(JSON.stringify(db));
  assert.deepEqual(saved.customOperatingStatuses,['试营业']);
  assert.equal(item(saved,'A-101').operatingStatus,'试营业');
  L.setOperatingStatus(saved,'A-102','试营业');
  L.setOperatingStatus(saved,'A-101','');
  assert.equal(item(saved,'A-102').operatingStatus,'试营业');
  assert.throws(()=>L.removeOperatingStatus(saved,'试营业'),/仍有铺位/);
  L.setOperatingStatus(saved,'A-102','设计中');
  L.removeOperatingStatus(saved,'试营业');
  assert.deepEqual(saved.customOperatingStatuses,[]);
  assert.throws(()=>L.setOperatingStatus(saved,'A-101','试营业'),/已有/);
  assert.throws(()=>L.setOperatingStatus(L.seed(),'A-101','试营业'),/已有/);
});

test('拒绝空白、超长、重名和无效铺位，不写入选项和操作记录',()=>{
  const db=L.seed();
  L.setOperatingStatus(db,'A-102','试营业 A',create);
  const before=structuredClone(db);
  for(const name of ['','  ','\u200b','未设置','装修中',' 试营业ａ ','一'.repeat(13)]){
    assert.throws(()=>L.setOperatingStatus(db,'A-102',name,create));
  }
  assert.throws(()=>L.setOperatingStatus(db,'不存在','新建',create));
  assert.throws(()=>L.removeOperatingStatus(db,'空铺'));
  assert.deepEqual(db,before);
});
