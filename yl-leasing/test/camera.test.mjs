import test from 'node:test';
import assert from 'node:assert/strict';
import camera from '../camera.js';
import frontage from '../frontage.js';
import L from '../domain.js';

const door={side:-1,x:-22,z:-13.8,w:6.5};
const opposite={...door,side:1,x:21,z:13.8};
const pose=(state={},target=door)=>camera.pose({...camera.defaults(),...state},target,920,580,63);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b);
test('默认镜头覆盖街道两侧，门头镜头指向所选店面',()=>{
  for(const target of [door,opposite]){
    const p=pose({front:true},target);
    near(p.x-p.d*Math.sin(p.yaw)*Math.cos(p.pitch),target.x);
    near(p.z-p.d*Math.cos(p.yaw)*Math.cos(p.pitch),9.2*target.side);
    near(p.y-p.d*Math.sin(p.pitch),4.16);
    assert.ok(Math.abs(p.z)<6);
  }
});
test('远眺放大对准所选门面或屋脊，换铺后可恢复原取景',()=>{
  for(const yaw of [.977,Math.PI-.977]){
    for(const target of [door,opposite]){
      const initial={...camera.vista(),yaw};
      const state={...initial,zoom:camera.maxZoom};
      const start=pose(initial,target),p=pose(state,target);
      const front=target.side*Math.cos(yaw)<0;
      near(start.y,p.y);
      near(p.x-p.d*Math.sin(p.yaw)*Math.cos(p.pitch),target.x);
      near(p.z-p.d*Math.cos(p.yaw)*Math.cos(p.pitch),front?target.side*9.2:target.z);
      near(p.y-p.d*Math.sin(p.pitch),4.95);
      const other=target===door?opposite:door;
      const a=camera.focusOffset(state,target),b=camera.focusOffset(state,other);
      const restored=pose({...state,panX:a.x-b.x,panZ:a.z-b.z},other);
      for(const k of ['x','y','z','pitch','yaw','lens'])near(restored[k],p[k]);
    }
  }
});
test('鸟瞰推进对街沿弧线转向，途中可改选目标并平滑返回',()=>{
  const start=pose(),end=pose({front:true},opposite);
  assert.deepEqual(camera.between(start,end,0),start);
  assert.deepEqual(camera.between(start,end,1),end);
  for(let i=1;i<100;i++){
    const f=i/100,view=camera.between(start,end,f),back=camera.between(end,start,1-f);
    for(const k of ['x','y','z','d','lens','near','far','pitch'])near(view[k],back[k]);
    near(Math.sin(view.yaw),Math.sin(back.yaw));
    assert.ok(view.near<view.far&&view.lens>0&&view.pitch<Math.PI/2);
    if(view.y<10)assert.ok(Math.abs(view.z)<8,'镜头不能穿过店面');
    const redirected=camera.between(view,pose({along:true}),0);
    assert.deepEqual(redirected,view);
  }
});
test('全街店面在不同视口和观察角度下，镜头下降至屋顶高度时始终位于街道内',()=>{
  const db=L.fullSeed();
  for(const segment of L.segments(db)){
    const layout=frontage(L.segment(db,segment.id));
    for(const shop of layout.rows.flat()){
      const target={...shop,z:shop.side*13.8};
      for(const [w,h] of [[915,410],[360,278],[1280,640]]){
        for(const yaw of [0,-.29,Math.PI/2,Math.PI,-1.2]){
          const start=camera.pose({...camera.defaults(),yaw},target,w,h,layout.width);
          for(const mode of ['front','along']){
            const end=camera.pose({...camera.defaults(),[mode]:true},target,w,h*1.6,layout.width,true);
            for(let i=0;i<=60;i++){
              const p=camera.between(start,end,i/60);
              assert.ok(p.lens>0&&Number.isFinite(p.yaw)&&Number.isFinite(p.pitch)&&p.far>p.near,shop.unit.id);
              if(p.y<10.5)assert.ok(Math.abs(p.z)<=7.01,shop.unit.id);
            }
          }
        }
      }
    }
  }
});

test('相邻铺位平移时不绕路或穿过建筑，转向经过最短角',()=>{
  const src=pose({front:true}),dest=pose({front:true},{...door,x:-15.5});
  const mid=camera.between(src,dest,.5);
  near(mid.x,(src.x+dest.x)/2);
  near(mid.z,src.z);
  const turn=camera.between({...src,yaw:Math.PI-.1},{...dest,yaw:-Math.PI+.1},.5);
  near(turn.yaw,Math.PI);
});
test('滚轮缩放以光标对应的街面为中心，俯视和旋转后保持落点',()=>{
  for(const yaw of [-.29,0,2,Math.PI])for(const pitch of [.635,1.559]){
    const at=s=>camera.ground(pose({yaw,pitch,...s}),.35,.19,920/580);
    const a=at({}),b=at({zoom:1.4}),c=at({zoom:1.4,panX:a.x-b.x,panZ:a.z-b.z});
    near(a.x,c.x);near(a.z,c.z);
  }
});

test('街段保留原来的单段构图，缩小后相邻两段共享同一俯视镜头',()=>{
  const base=camera.defaults(),span=51.8,origin=19.2,total=90.2;
  const paired=(state,target=door)=>camera.blockPose(state,target,920,410,span,origin,total);
  const original=camera.pose(base,door,920,410,span);
  const start=paired(base);
  near(start.x,original.x+origin);
  for(const key of ['lens','y','z','yaw','pitch'])near(start[key],original[key]);
  const wide={...base,zoom:camera.wideZoom,pitch:1.559,yaw:0};
  assert.deepEqual(paired(wide),camera.blockPose(wide,opposite,920,410,34.4,-27.9,total));
  assert.ok(paired(wide).lens>start.lens);
  const zoom={...base,zoom:2};
  near(paired(zoom).x,camera.pose(zoom,{...door,x:door.x-origin},920,410,span).x+origin);
});
