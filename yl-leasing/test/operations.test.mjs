import test from 'node:test';
import assert from 'node:assert/strict';
import L from '../domain.js';
import S from '../timeline.js';
import I from '../insights.js';
import O from '../operations.js';
import B from '../briefing.js';
import camera from '../camera.js';
import F from '../footage.js';

test('四个租务场景只读台账，同日分街可汇总，不推测经营流水',()=>{
  const db=L.fullSeed(),before=structuredClone(db);
  const base=S.snapshot(db,L.DAY),original=structuredClone(base);
  for(const key of Object.keys(O.scenes)){
    const s=I.project(base,key);
    const streets=['北街','南街'].map(name=>I.project(S.snapshot(db,L.DAY,'招商',name),key));
    assert.equal(s.groups.reduce((sum,g)=>sum+g.n,0),249);
    for(const g of s.groups){
      assert.equal(I.list(s,g.state).length,g.n);
      assert.equal(streets.reduce((n,street)=>n+I.list(street,g.state).length,0),g.n);
    }
    assert.equal(S.digest(s),S.digest(base));
    const rows=O.table(s,I.list(s).map(x=>x.id));
    assert.equal(rows.length,250);
    const route=B.scenePlan(db,s,'N-001',key);
    assert.equal(route.chapters[1].id,'N-001');
    assert.deepEqual(route.chapters[0].facts,O.metrics(s,key).slice(0,3));
    assert.doesNotMatch(JSON.stringify([rows,route.chapters]),/进店|转化率|销售额|营业额|客流|人次|成交|undefined|NaN/);
    assert.ok(s.items.every(x=>!('trading' in x)&&!('periods' in x)));
  }
  assert.deepEqual(base,original);
  assert.deepEqual(db,before);
});

test('临期与逾期相交只算一次，逐铺清单与分组数、账单余额一致',()=>{
  const s=I.project(S.snapshot(L.fullSeed(),L.DAY),'focus');
  const rows=I.list(s,'欠缴且临期'),ids=rows.map(x=>x.id);
  assert.equal(ids.length,14);
  const overlap=s.items.filter(x=>x.renewal&&x.overdue);
  assert.deepEqual(new Set(ids),new Set(overlap.map(x=>x.id)));
  assert.deepEqual(O.metrics(s,'focus').map(m=>m[1]),['14 铺','¥92,400','37 铺','93 铺']);
  const [header,...table]=O.table(s,ids);
  assert.deepEqual(table.map(r=>r[1]),ids);
  const col=header.indexOf('逾期欠缴元');
  assert.equal(table.reduce((v,row)=>v+row[col],0),92400);
  assert.ok(table.every(r=>r[6]==='欠缴且临期'&&r[8]==='是'&&r[10]-r[11]===r[col]));
});

test('缴款日仍属待收，到账核销后保留续租提醒，历史只看当时的余额',()=>{
  const db=L.fullSeed(),at=date=>I.project(S.snapshot(db,date),'focus');
  assert.equal(at('2026-12-10').items[0].insight.label,'其他临期');
  const first=at(L.DAY).items[0];
  assert.equal(first.insight.label,'欠缴且临期');
  L.receive(db,first.id,'4300','TEST-LEASE',L.DAY);
  assert.equal(at(L.DAY).items[0].insight.label,'其他临期');
  assert.deepEqual(O.metrics(at(L.DAY),'focus').map(m=>m[1]),['13 铺','¥88,100','36 铺','93 铺']);
  assert.equal(at('2026-12-14').items[0].balance,430000);
  assert.equal(at('2026-12-14').items[0].insight.label,'欠缴且临期');
});

test('没有本期账单的列留空，未覆盖和到期铺位不能当作空置',()=>{
  for(const db of [L.seed(),L.directorySeed(),L.fullSeed()]){
    for(const d of [...S.bounds(db),'2026-11-30','2027-01-01']){
      const base=S.snapshot(db,d);
      const s=I.project(base,'focus');
      assert.equal(O.metrics(s,'focus')[0][1],'无账单');
      const rows=O.table(s,s.items.map(x=>x.id)).slice(1);
      assert.ok(rows.every(row=>row.slice(10,15).every(v=>v==null)));
      assert.ok(O.metrics(I.project(base,'arrears'),'arrears').every(([,v])=>v==='无账单'));
      const leased=I.project(base,'leasing');
      assert.ok(leased.items.every(x=>x.insight.label!=='可招商'||x.base==='空置'&&!base.future));
      for(const key of Object.keys(O.scenes)){
        const route=B.scenePlan(db,I.project(base,key),base.items[0].id,key);
        assert.doesNotMatch(JSON.stringify(route.chapters),/NaN|undefined|Infinity/);
      }
    }
  }
  const original=I.project(S.snapshot(L.directorySeed(),L.DAY),'leasing');
  assert.equal(O.metrics(original,'leasing')[1][1],'4 铺');
});

test('镜头检测排除持续移动和单次闪光，手动切分保留原注释，新增镜头不猜测地点',()=>{
  assert.equal(F.difference([1,2,3,0],[4,5,6,255]),3);
  const scores=Array(63).fill(4);
  scores[15]=38;scores[31]=32;scores[47]=30;
  const rows=F.detect(scores,.25);
  assert.deepEqual(rows.map(r=>r.start),[0,4,8,12]);
  assert.equal(F.detect([12,13,15,17,16,17,15],.25).length,1);
  assert.equal(F.detect([3,3,70,69,3,3],.25).length,1);
  assert.equal(F.detect([],.1).length,1);
  const session={duration:16,rows,file:{}};
  Object.assign(rows[3],{unit:'N-001',scene:'focus',note:'现场复核'});
  F.split(session,12.1);assert.equal(rows.length,4);
  F.split(session,14);assert.equal(rows.length,5);
  assert.equal(F.at(session,14),4);assert.equal(F.end(session,3),14);
  assert.equal(rows[4].scene+rows[4].unit+rows[4].note,'');
  const ctx=F.context(S.snapshot(L.fullSeed(),L.DAY));
  const table=ctx.table(session);
  assert.equal(table.length,6);
  assert.equal(table[4][6],'现场复核');
  assert.match(table[4].at(-1),/欠缴.*4,300.*2027-02-28/);
  assert.equal(table[5].at(-1),undefined);
  assert.equal(ctx.lookup({scene:'focus'}).summary,'欠缴且临期 14 铺 · 对应欠缴额 ¥92,400');
  assert.equal(F.clock(59.999),'1:00.0');
});

test('沿街远眺覆盖远景和屋顶，近远切换保持有效焦距',()=>{
  const unit={x:1.2,w:6.5,side:-1,z:-13.8};
  for(const [w,h] of [[920,420],[320,285]]){
    const start=camera.pose(camera.vista(),unit,w,h,54);
    const end=camera.pose({...camera.defaults(),front:true},unit,w,h,54);
    assert.ok(start.y>18&&start.y<30&&start.far>160);
    for(let i=0;i<=50;i++){
      const frame=camera.between(start,end,i/50);
      assert.ok(frame.lens>0&&frame.near<frame.far);
      if(frame.y<=10.5)assert.ok(Math.abs(frame.z)<=7);
    }
  }
});
