/* 街景镜头。位置用场景米数，方向用弧度，焦距用垂直半视角的正切值。 */
(function(root){
  'use strict';
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const defaults=()=>({yaw:-.245,pitch:.57,zoom:1,front:false,along:false,vista:false,heading:1.04,tilt:.105,
    panX:0,panZ:0,slide:0,lift:0,turn:0,pan:false});
  const vista=()=>({...defaults(),vista:true,yaw:.977,pitch:.167});
  const maxZoom=3.6;
  function focusOffset(state,shop){
    const weight=Math.max(0,1-1/state.zoom)/(state.vista?1-1/maxZoom:1);
    // 从正面接近门头，从背面观察屋脊，旋转经过侧墙时平滑切换。
    const front=state.vista?clamp(-shop.side*Math.cos(state.yaw)*2,0,1):0;
    return {x:shop.x*weight,z:(shop.z-shop.side*4.6*front)*weight,weight};
  }
  function aim(x,y,z,u,v,w,lens,near,far,mode){
    const yaw=Math.atan2(x-u,z-w),pitch=Math.atan2(y-v,Math.hypot(x-u,z-w));
    return {x,y,z,yaw,pitch,lens,near,far,mode,d:Math.hypot(x-u,y-v,z-w)};
  }
  function pose(state,target,width,height,streetWidth,reading=false){
    const aspect=width/height,{yaw,pitch,heading,tilt,zoom,slide,lift,turn}=state;
    const {side,x,w}=target;
    if(state.along){
      const eye=x+side*11.5+slide;
      return aim(eye,2.81,0,eye-side*Math.sin(heading)*12,2.81+12*Math.tan(tilt),side*Math.cos(heading)*12,
        Math.max(.412,(reading?.78:1)/aspect)/zoom,24,113,'along');
    }
    if(state.front){
      const shift=Math.min(2.5,w/4)*side;
      const eye=x+shift+slide;
      return aim(eye,reading?3.25:3.92,-side*4.6,x+slide+turn,4.16+lift,side*9.2,
        Math.max(reading?6.32:5.9,(w/2+1.4)/aspect)/(13.8*zoom),22,95,'front');
    }
    // 远眺保持机位高度。变焦时把注视点从天际线逐步移到所选铺位。
    const focus=focusOffset(state,target),tx=focus.x+state.panX,tz=focus.z+state.panZ;
    if(state.vista){
      const d=clamp(streetWidth*.64+16,48,51);
      return aim(tx+d*Math.sin(yaw)*Math.cos(pitch),16.8+d*Math.sin(pitch),tz+d*Math.cos(yaw)*Math.cos(pitch),
        tx,mix(16.8,4.95,focus.weight),tz,Math.max(.477,.69/aspect)/zoom,d+15,d+276,'orbit');
    }
    const sine=Math.abs(Math.sin(yaw)),cosine=Math.abs(Math.cos(yaw)),span=Math.max(streetWidth,25);
    const fit=Math.max((span*cosine+33*sine+6)*1.14/width,
      ((30*cosine+span*sine)*Math.sin(pitch)+10*Math.cos(pitch)+5+Math.max(0,pitch-1)*22)/height);
    const d=110/zoom;
    return aim(tx+d*Math.sin(yaw)*Math.cos(pitch),6.3+d*Math.sin(pitch),tz+d*Math.cos(yaw)*Math.cos(pitch),
      tx,6.3,tz,fit*height/220,d+10,d+113,'orbit');
  }
  const wideZoom=.6;
  // 相邻两段共用几何坐标。街段切换或放大时，以本段中心为起点，逐步对准所选铺位。
  function blockPose(state,target,width,height,span,origin,total){
    const wide=clamp((1-state.zoom)/(1-wideZoom),0,1);
    const panX=state.panX+origin*(1-wide)*(1-focusOffset(state,target).weight);
    return pose({...state,zoom:Math.max(1,state.zoom),panX},target,width,height,mix(span,total,wide));
  }
  function between(a,b,f){
    if(f<=0)return a;
    if(f>=1)return b;
    const t=f*f*(3-2*f);
    const turn=angle(a.yaw,b.yaw),yaw=a.yaw+turn*t,arc=Math.sin(t*Math.PI);
    const orbit=a.mode==='orbit'||b.mode==='orbit';
    const d=Math.exp(mix(Math.log(a.d),Math.log(b.d),t));
    const lens=mix(a.lens,b.lens,t),mode=b.mode;
    if(orbit){
      // 绕注视点走弧线。转向对街时抬高机位，让店面始终留在视野中。
      const centre=p=>{
        const r=p.d*Math.cos(p.pitch);
        return [p.x-r*Math.sin(p.yaw),p.y-p.d*Math.sin(p.pitch),p.z-r*Math.cos(p.yaw)];
      };
      const start=centre(a),end=centre(b);
      const [u,v,w]=start.map((x,i)=>mix(x,end[i],t));
      const lift=a.mode===b.mode?0:arc*(.15+.64*Math.abs(turn)/Math.PI);
      const pitch=Math.min(1.562,mix(a.pitch,b.pitch,t)+lift);
      const r=d*Math.cos(pitch);
      const x=u+r*Math.sin(yaw),y=v+d*Math.sin(pitch),z=w+r*Math.cos(yaw);
      const near=d+mix(a.near-a.d,b.near-b.d,t),far=d+mix(a.far-a.d,b.far-b.d,t);
      // 在下降到屋檐高度前，沿道路中线收拢。街铺从 |z|=9.2 开始，另留雨棚和树冠的距离。
      const ceiling=Math.min(25,a.mode==='orbit'?a.y:b.y);
      if(a.mode!==b.mode&&y<ceiling&&Math.abs(z)>5){
        const h=clamp((ceiling-y)/Math.max(1,ceiling-10.5),0,1);
        const lane=Math.sign(z)*(5+2*Math.tanh((Math.abs(z)-5)/2));
        return aim(x,y,mix(z,lane,h*h*(3-2*h)),u,v,w,lens,near,far,mode);
      }
      return {x,y,z,d,yaw,pitch,lens,near,far,mode};
    }
    // 同排平移和跨街转身时，镜头停留在道路范围内。
    const lift=arc*Math.min(1,Math.hypot(a.x-b.x,a.z-b.z)/26)*1.3;
    return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)+lift,z:mix(a.z,b.z,t),
      yaw,pitch:mix(a.pitch,b.pitch,t)+lift*.065,d,lens,
      near:mix(a.near,b.near,t),far:mix(a.far,b.far,t),mode};
  }
  // 俯瞰时拖动和滚轮都以同一个水平面为参照，使鼠标下的铺位留在原处。
  function ground(p,nx,ny,aspect){
    const vx=nx*aspect*p.lens,vy=ny*p.lens;
    const sp=Math.sin(p.pitch),cp=Math.cos(p.pitch),sy=Math.sin(p.yaw),cy=Math.cos(p.yaw);
    const t=(p.y-5)/Math.max(.14,sp-vy*cp),forward=cp+sp*vy;
    return {x:p.x+t*(cy*vx-sy*forward),z:p.z+t*(-sy*vx-cy*forward)};
  }
  const api={defaults,vista,maxZoom,wideZoom,focusOffset,pose,blockPose,between,ground,aim};
  if(typeof module!=='undefined')module.exports=api;else root.StreetCamera=api;
})(globalThis);
