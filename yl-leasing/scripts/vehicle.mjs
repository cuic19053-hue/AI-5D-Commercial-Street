// 在 Kenney Car Kit 的四个轮组上重建车身。尺寸按街道比例估算，前进方向为 +Z。
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
export function vehicle(id,obj){
  const van=id==='van',suv=id==='suv';
  const length=van?4.8:suv?4.55:4.52,half=length/2,width=van?.94:.9;
  const axle=van?1.49:1.37,r=suv?.36:.328;
  const sill=van?1.12:suv?1.02:.92,top=van?1.92:suv?1.69:1.47;
  const paint=[],trim=[],glass=[];
  function part(geo,color){
    const g=geo.index?geo.toNonIndexed():geo;
    g.deleteAttribute('uv');
    if(!color){paint.push(g);return}
    if(color==='glass'){glass.push(g);return}
    const c=new T.Color(color),rgb=[];
    for(let j=0;j<g.attributes.position.count;j++)rgb.push(c.r,c.g,c.b);
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));trim.push(g);
  }
  const box=(x,y,z,w,h,d,color,rx=0)=>part(new T.BoxGeometry(w,h,d).rotateX(rx).translate(x,y,z),color);
  const dark='#1e2429',chrome='#afb4b5';
  for(const wheel of obj.children.filter(n=>n.name.startsWith('wheel-'))){
    if(wheel.name==='wheel-back')continue;
    const g=wheel.geometry.clone(),side=wheel.name.endsWith('left')?1:-1;
    const az=wheel.name.includes('front')?axle:-axle;
    g.center().scale(.68,r/.3,r/.3).translate(side*(width-.094),r,az);
    const rgb=[],uv=g.attributes.uv;
    for(let j=0;j<uv.count;j++){
      const swatch=Math.floor(uv.getX(j)*16)+16*Math.floor((1-uv.getY(j))*4);
      const tint=({37:'#131619',39:'#232831',43:'#8b9198',45:'#c1c4c7'})[swatch]||'#373a3d';
      rgb.push(...new T.Color(tint).toArray());
    }
    g.deleteAttribute('uv');
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));trim.push(g);
    const px=side*(width+.029);
    part(new T.CylinderGeometry(.17,.17,.017,16).rotateZ(Math.PI/2).translate(px,r,az),'#343940');
    for(let j=0;j<5;j++)box(px+side*.011,r,az,.02,.345,.028,chrome,j*Math.PI/5);
    part(new T.CylinderGeometry(.052,.052,.021,10).rotateZ(Math.PI/2).translate(px+side*.026,r,az),chrome);
  }
  // 轮拱、侧裙和发动机盖使用带倒角的连续侧面轮廓。
  const profile=new T.Shape();
  profile.moveTo(-half+.135,.217);
  for(const z of [-axle,axle]){
    profile.lineTo(z-r-.105,.222);
    profile.absarc(z,r,r+.089,Math.PI,0,true);
  }
  profile.lineTo(half-.18,.22);profile.lineTo(half-.07,.31);profile.lineTo(half-.07,.56);
  profile.lineTo(half-.22,sill-.22);profile.lineTo(half-.54,sill-.15);profile.lineTo(1.04,sill-.08);
  profile.lineTo(-half+.45,sill-.044);profile.lineTo(-half+.094,sill-.14);
  profile.lineTo(-half+.06,.48);profile.closePath();
  const depth=2*(width-.064);
  const body=new T.ExtrudeGeometry(profile,{steps:1,depth,bevelSize:.065,bevelThickness:.064,bevelSegments:3,curveSegments:7});
  part(body.translate(0,0,-depth/2).rotateY(-Math.PI/2));
  box(0,.32,0,1.51,.21,half*1.82,dark);
  // 四边收分的乘员舱。各片玻璃使用独立反射材质。
  const heel=van?-2.29:suv?-2.085:-1.76,nose=van?1.61:1.19;
  const aft=van?-2.19:suv?-1.81:-1.005,fore=van?1.12:suv?.55:.4;
  const rise=top-sill;
  function point(u,v,side,offset=0){
    const y=sill-.03+rise*v,x=side*(width-.034-(van?.117:.187)*v+offset);
    return [x,y,T.MathUtils.lerp(T.MathUtils.lerp(heel,aft,v),T.MathUtils.lerp(nose,fore,v),u)];
  }
  function sheet(a,b,c,d,material){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));
    g.computeVertexNormals();part(g,material);
  }
  for(const s of [1,-1]){
    const strip=(from,to,low,high,out,color)=>{
      const a=point(from,low,s,out),b=point(from,high,s,out),c=point(to,high,s,out),d=point(to,low,s,out);
      if(s===1)sheet(a,b,c,d,color);else sheet(d,c,b,a,color);
    };
    strip(0,1,0,1,0);
    strip(.094,.966,.11,.934,.009,dark);
    const cuts=van||suv?[.11,.33,.626,.951]:[.117,.495,.948];
    for(let k=1;k<cuts.length;k++)strip(cuts[k-1]+.008,cuts[k]-.012,.164,.87,.017,'glass');
    strip(.045,.984,.083,.126,.015,chrome);
    for(const z of [-.876,.314])box(s*(width+.003),sill-.126,z,.036,.038,.21,chrome);
    box(s*(width+.03),sill+.061,.765,.196,.069,.08,dark);
    box(s*(width+.103),sill+.095,.77,.182,.111,.161);
    if(suv)box(s*.601,top+.092,-.64,.06,.064,2.02,'#777e84');
    const end=s===1?1:0;
    const pane=(v,w)=>point(end,v,s*w);
    sheet(pane(0,-1),pane(0,1),pane(1,1),pane(1,-1),'glass');
    for(const a of [-1,1]){
      const px=a*.595;
      if(s===1){
        box(px,sill-.253,half-.087,.446,.121,.084,'#c4ccd1');
        box(px,sill-.228,half-.037,.395,.037,.033,'#fffbdf');
        box(px,.355,half-.054,.27,.044,.04,'#cbd6db');
      }else{
        box(px,sill-.23,-half,.454,.153,.069,'#9d171d');
        box(px,sill-.222,-half-.037,.365,.026,.012,'#ff5b38');
      }
    }
    box(0,.344,s*(half-.046),1.52,.115,.071,dark);
    box(0,.54,s*(half+.008),.42,.135,.028,'#21518b');
  }
  for(let j=0;j<5;j++)box(0,sill-.224-.035*j,half-.016,.718,.03,.043,j%2?chrome:dark);
  const roofWidth=(width-(van?.11:.18))*2;
  box(0,top,(aft+fore)/2,roofWidth,.079,fore-aft+.034);
  return [['paint',paint],['trim',trim],['glass',glass]].map(([key,parts])=>[key,mergeVertices(mergeGeometries(parts))]);
}
