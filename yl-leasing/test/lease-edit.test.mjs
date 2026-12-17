import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';

const terms={tenant:'雨巷茶点',lessee:'雨巷经营部',code:'定制-001',goods:'乌龙茶和点心',cycle:'年付',deposit:'6000.25',
  start:'2026-03-01',end:'2027-04-30',area:'188.12',rent:'6900.15',note:'按合同收款计划结算'};
test('合同更正保留版本关联、原值和固定月账，预算、档案与简报同步',()=>{
  const db=L.fullSeed(),id='N-001',c=L.current(db,id),old=structuredClone(c);
  const before=L.ledger(db),plan=L.plan(db,id),b=structuredClone(L.bill(db,id));
  L.editLease(db,c.key,terms);
  const saved=JSON.parse(JSON.stringify(db)),current=L.current(saved,id);
  assert.equal(current.key,old.key);
  assert.equal(current.no,old.no);
  assert.equal(current.rent,690015);
  assert.equal(current.deposit,600025);
  assert.equal(current.cycle,'年付');
  assert.equal(current.goods,terms.goods);
  assert.equal(current.code,terms.code);
  assert.deepEqual(current.files,old.files);
  assert.equal(saved.events[0].previous.tenant,old.tenant);
  assert.equal(saved.events[0].previous.area,166.8);
  assert.equal(L.unit(saved,id).area,188.12);
  assert.notEqual(L.plan(saved,id).base,plan.base);
  assert.deepEqual(L.ledger(saved),before);
  assert.deepEqual(L.bill(saved,id),b);
  assert.match(S.digest(S.snapshot(saved,L.DAY)),/雨巷茶点.*4,300/);
  assert.equal(S.snapshot(saved,'2026-12-01').items[0].paid,0);
});
test('非法日期、费用、重号及覆盖已有回款的变更不留下半条记录',()=>{
  const db=L.fullSeed(),key=L.current(db,'N-001').key,before=JSON.stringify(db);
  for(const patch of [{start:'2026-02-30'},{start:'2026-12-03'},{end:'2026-04-30'},{end:'2020-03-01'},
    {deposit:'-1'},{area:'0'},{cycle:'日付'},{rent:'1.001'},{code:L.current(db,'N-002').key.toLowerCase()}]){
    assert.throws(()=>L.editLease(db,key,{...terms,...patch}));
    assert.equal(JSON.stringify(db),before);
  }
});
test('续租的自选起止日与原合同不重叠，审批前不记入已签预算',()=>{
  const db=L.fullSeed(),unit='N-001',plan=L.plan(db,unit).base;
  const input={...terms,unit,months:'custom',start:'2027-03-05',end:'2027-08-15',rent:'5000'};
  assert.throws(()=>L.quote(db,{...input,start:'2027-02-28'}),/重叠/);
  assert.throws(()=>L.quote(db,{...input,end:'2027-03-04'}),/截止日/);
  const c=L.quote(db,input);
  assert.equal(c.start,input.start);
  assert.equal(c.end,input.end);
  assert.equal(c.cycle,'年付');
  assert.equal(L.plan(db,unit).base,plan);
  assert.throws(()=>L.editLease(db,L.current(db,unit).key,{...terms,code:''}),/重叠/);
  assert.throws(()=>L.quote(db,{...input,unit:'N-002',start:'2030-02-01',end:'2030-12-31'}),/编号/);
  L.advance(db,c.key,c.stage,'同意');
  assert.equal(c.stage,'特批待审');
  assert.throws(()=>L.editLease(db,c.key,input),/退回/);
});
test('原档可按自定义条款补录，不由年付或押金自动生成应收',()=>{
  const db=L.directorySeed(),id=db.units.find(u=>u.unknown).id;
  const c=L.completeRecord(db,id,terms);
  assert.equal(c.rent,690015);
  assert.equal(c.code,terms.code);
  assert.equal(c.cycle,'年付');
  assert.equal(L.bill(db,id),undefined);
  assert.ok(!L.review(db).overdue.some(r=>r.id===id));
});

test('更正承租资料后旧催缴草稿失效，重新保存后可复核',()=>{
  const db=L.fullSeed(),id='N-001',b=L.bill(db,id);
  L.saveDraft(db,id,'原商户草稿',L.owing(b));
  L.editLease(db,b.contract,terms);
  assert.equal(b.draft.partyChanged,true);
  L.saveDraft(db,id,'新商户草稿',L.owing(b));
  assert.equal(b.draft.partyChanged,undefined);
});
