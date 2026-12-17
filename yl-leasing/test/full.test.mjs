import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';

test('全街每份档案都有经营主体、面积、有效合同、收费明细和核销记录',()=>{
  const db=L.fullSeed(),s=S.snapshot(db,L.DAY);
  assert.equal(s.count,249);
  assert.equal(db.bills.length,249);
  assert.equal(db.contracts.length,307);
  assert.equal(new Set(db.contracts.map(c=>c.key)).size,db.contracts.length);
  assert.equal(new Set(db.contracts.flatMap(c=>Object.values(c.files))).size,db.contracts.length*L.docs.length);
  const refs=new Set();
  for(const x of s.items){
    const {id,active:c}=x, u=L.unit(db,id), b=L.bill(db,id);
    assert.ok(u.location&&u.category&&u.category!=='待定'&&u.remark&&u.area>0,id);
    assert.ok(!u.unknown&&!u.incomplete&&c&&b,id);
    assert.ok(c.tenant&&c.lessee&&c.rent>0,id);
    assert.doesNotMatch(c.tenant+c.lessee,/待核|空置招商|承租方 \d/);
    const versions=db.contracts.filter(v=>v.unit===id).sort((a,b)=>a.start.localeCompare(b.start));
    for(const [i,v] of versions.entries()){
      assert.ok(v.signed&&v.stage==='已归档'&&v.lessee&&v.tenant&&v.note,id);
      assert.deepEqual(L.missing(v),[],id);
      assert.equal(S.shift(v.start,0),v.start,id);
      assert.equal(S.shift(v.end,0),v.end,id);
      assert.ok(v.start<=v.end,id);
      if(i)assert.equal(S.shift(versions[i-1].end,1),v.start,id);
    }
    assert.equal(versions.at(-1),c,id);
    assert.equal(b.contract,c.key,id);
    assert.ok(b.due>=c.start&&b.due<=L.DAY,id);
    assert.deepEqual(b.lines,[{type:'rent',amount:c.rent},{type:'service',amount:u.service},{type:'promo',amount:u.promo}],id);
    assert.ok(x.paid>0&&x.ar>=x.paid&&x.balance===L.owing(b),id);
    assert.equal(L.plan(db,id).paid,x.paid,id);
    assert.equal(L.plan(db,id).ar,x.ar,id);
    for(const r of b.receipts){
      assert.ok(r.date>=c.start&&r.date>=L.PERIOD+'-01'&&r.date<=L.DAY,id);
      assert.ok(r.ref&&!refs.has(r.ref),id);
      refs.add(r.ref);
      assert.equal(L.sum(r.allocations.map(a=>a.amount)),r.amount,id);
    }
  }
  assert.equal(refs.size,249);
});

test('补全可重复，保留原有面积、租期、承租方关联和历史合同，不回写原档',()=>{
  const original=L.directorySeed(), db=L.fullSeed();
  assert.deepEqual(db,L.fullSeed());
  assert.equal(new Set([L.KEY,L.STREET_KEY,L.FULL_KEY]).size,3);
  assert.equal(L.totals(original).count,155);
  assert.equal(original.units.filter(u=>!u.area).length,243);
  const parties=new Map();
  for(const u of original.units){
    const id=u.id,unit=L.unit(db,id),record=L.record(original,id),c=L.current(db,id);
    assert.equal(unit.location,u.location);
    if(u.area)assert.equal(unit.area,u.area);
    if(record?.tenant)assert.equal(c.tenant,record.tenant);
    if(record?.lessee){
      assert.equal(unit.partyCode,record.lessee);
      if(parties.has(record.lessee))assert.equal(c.lessee,parties.get(record.lessee));
      parties.set(record.lessee,c.lessee);
    }
    if(record?.key){
      const copy=L.version(db,record.key);
      for(const field of ['start','end','rent','unit'])assert.equal(copy[field],record[field],id);
    }
  }
  assert.equal(new Set(parties.values()).size,parties.size);
  assert.equal(L.current(db,'S-087').start,'2026-05-13');
  assert.equal(L.current(db,'S-006').start,'2023-03-01');
  assert.equal(L.current(db,'N-055').lessee,L.current(db,'N-058').lessee);
  L.editUnit(db,'S-007',{area:'102.5',category:'餐饮',remark:'独立维护'});
  assert.deepEqual(original,L.directorySeed());
  assert.equal(L.unit(original,'S-007').area,null);
});

test('全街经营汇总与分街、财务简报、应收和到账分录保持一致，禁止混用回执',()=>{
  const db=L.fullSeed(),orig=L.directorySeed(), data=L.payload(db);
  assert.equal(data.dataset,'full');
  assert.equal(data.synthetic,true);
  assert.deepEqual(data.differences,[]);
  assert.deepEqual(L.readFinance(data,db),db.finance);
  for(const other of [orig,L.seed()]){
    assert.throws(()=>L.readFinance(data,other),/账套不匹配/);
    assert.throws(()=>L.readFinance(L.payload(other),db),/账套不匹配/);
  }
  const s=S.snapshot(db,L.DAY,'财务');
  assert.deepEqual(L.totals(db),{ar:s.ar,paid:s.paid,late:s.late,nLate:s.overdue.length,count:249});
  assert.deepEqual(data.totals,{AR:s.ar,RC:s.paid});
  for(const key of ['ar','paid','late'])assert.ok(S.digest(s).includes(S.price(s[key])));
  const split=['北街','南街'].map(street=>S.snapshot(db,L.DAY,'财务',street));
  assert.deepEqual(split.map(t=>t.count),[92,157]);
  for(const key of ['ar','paid','late','rent'])assert.equal(L.sum(split.map(t=>t[key])),s[key]);
});

test('历史回看只显示当时有效合同的账款，续租首日之前不计入新账',()=>{
  const db=L.fullSeed(),at=(id,date)=>S.snapshot(db,date).items.find(x=>x.id===id);
  assert.equal(at('N-001','2026-12-01').paid,0);
  assert.equal(at('N-001','2026-12-02').paid,300000);
  for(const id of ['S-115','S-120']){
    const c=L.current(db,id),prev=at(id,S.shift(c.start,-1)),now=at(id,c.start);
    assert.notEqual(prev.active.key,c.key);
    assert.equal(prev.ar,null);
    assert.equal(prev.paid,null);
    assert.ok(now.ar>0&&now.paid>0);
    assert.equal(now.active.key,c.key);
    const b=L.bill(db,id);
    b.receipts=[];
    assert.throws(()=>L.receive(db,id,'100','NEW-001',prev.active.end),/早于本期合同起租日/);
  }
});
