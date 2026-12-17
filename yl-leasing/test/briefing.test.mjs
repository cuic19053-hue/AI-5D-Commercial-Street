import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import B from '../briefing.js';
import L from '../domain.js';
import S from '../timeline.js';

const file=readFileSync(new URL('../vendor/narration.js',import.meta.url),'utf8');
const bank=JSON.parse(file.slice(file.indexOf('window.StreetNarration=')+'window.StreetNarration='.length,file.lastIndexOf(';')));
const guide=(db,date=L.DAY,street='',unit='N-001')=>B.score(B.plan(db,date,street,unit),bank);

test('默认巡街从指定铺位出发，核对欠缴和三十天内续约，汇报不改动台账',()=>{
  const db=L.fullSeed(),before=JSON.stringify(db);
  const {chapters,total}=guide(db);
  assert.deepEqual(chapters.map(x=>x.label),['经营概况','收款进度','欠缴跟进','临期续租','经营总结']);
  assert.deepEqual(chapters.slice(1,4).map(x=>x.id),['N-001','N-012','S-016']);
  assert.deepEqual(chapters[0].facts.map(x=>x[1]),['249 / 249','92.3%','93 铺']);
  assert.match(chapters[2].lines[0],/半夏食集.*5天.*12,600元/);
  assert.match(chapters[3].lines[0],/新桥食集.*16天.*5,000元/);
  assert.match(chapters[4].lines.join(''),/37家.*212,420元.*11份/);
  let cursor=0;
  for(const p of chapters){
    assert.equal(p.start,cursor);
    assert.ok(p.track===bank[p.lines.join('')],'默认路线需要逐字匹配的离线语音');
    assert.ok(p.track.cut>0&&p.track.cut<p.track.ms);
    assert.ok(p.cue+p.track.ms+1000<=p.duration);
    assert.ok(p.track.src.startsWith('data:audio/mpeg;base64,'));
    cursor+=p.duration;
  }
  assert.equal(total,cursor);
  assert.equal(before,JSON.stringify(db));
});

test('历史到账按日截断，新增核销后不再播报旧金额',()=>{
  const db=L.fullSeed();
  const first=guide(db,'2026-12-01'),second=guide(db,'2026-12-02');
  assert.match(first.chapters[1].lines[0],/已到账0元/);
  assert.match(second.chapters[1].lines[0],/已到账3,000元/);
  assert.equal(first.chapters[1].track===bank.payment,true);
  assert.equal(second.chapters[1].track===bank.payment,true);
  assert.match(first.chapters.at(-1).lines[0],/没有逾期/);
  L.receive(db,'N-001','4300','TOUR-TEST',L.DAY);
  const modified=guide(db);
  assert.equal(modified.chapters[1].progress,1);
  assert.equal(modified.chapters[1].track===bank.settled,true);
  assert.equal(modified.chapters.at(-1).track===bank.summary,true);
  assert.match(modified.chapters.at(-1).lines[0],/36家.*208,120元/);
  assert.deepEqual(guide(db,'2026-12-02').chapters[1].lines,second.chapters[1].lines);
});

test('跨账套、街道与无账期的讲解均跟随筛选，未来不预报收款',()=>{
  for(const db of [L.seed(),L.directorySeed(),L.fullSeed()]){
    const [min,max]=S.bounds(db);
    for(const street of db.directory?['北街','南街']:['']){
      const units=db.units.filter(u=>!street||u.street===street);
      for(const date of [min,'2026-12-10',L.DAY,max]){
        const {chapters,items}=guide(db,date,street,units.at(-1).id);
        assert.equal(items.length,units.length);
        const shops=chapters.filter(p=>p.kind==='shop');
        assert.equal(shops[0].id,units.at(-1).id);
        assert.equal(shops.length,new Set(shops.map(p=>p.id)).size);
        for(const p of chapters){
          assert.ok(units.some(u=>u.id===p.id));
          assert.ok(p.track&&p.track.ms>0);
          assert.doesNotMatch(p.lines.join(''),/undefined|NaN|null/);
          if(date===max)assert.doesNotMatch(p.lines.join(''),/已到账|逾期|应收/);
        }
      }
    }
  }
});

test('镜头连续进出门头，低空沿车道移动，减弱动态时保持静止',()=>{
  const {chapters}=guide(L.fullSeed());
  for(const aspect of [16/9,4/3,390/844]){
    const compact=aspect<1.06;
    let prev,prevPart;
    for(const part of chapters){
      const same=prevPart?.shot.key===part.shot.key;
      const frame=(t,still=false)=>B.frame(part,same?prev:null,t,part.arrival,aspect,compact,still);
      if(same)assert.deepEqual(frame(0),prev);
      assert.deepEqual(frame(0,true),frame(part.duration,true));
      let a;
      for(let t=0;t<part.duration;t+=1000/60){
        const p=frame(t);
        for(const k of ['x','y','z','yaw','pitch','d','lens','near','far','dx','dy'])assert.ok(Number.isFinite(p[k]),k);
        if(p.y<=10.5)assert.ok(Math.abs(p.z)<=7.01);
        if(a){
          const turn=p.yaw-a.yaw;
          assert.ok(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))<.022);
          assert.ok(Math.abs(p.pitch-a.pitch)<.018);
          assert.ok(Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z)<.55);
        }
        a=p;
      }
      prev=frame(part.duration);prevPart=part;
    }
  }
});
