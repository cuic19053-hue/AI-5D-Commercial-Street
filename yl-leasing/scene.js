/* 离线低多边形街区。模型用米制示意坐标，X 沿街，Y 向上，Z 朝河岸。 */
(function(){
  'use strict';
  const T=window.Street3D;
  const positions=[...[-20.25,-13.05,-5.85,5.85,13.05,20.25].map(x=>[x,-9.2]),
    ...[-19.1,-10.1,10.1,19.1].map(x=>[x,0]),...[-20.25,-13.05,-5.85,5.85,13.05,20.25].map(x=>[x,9.2])];
  const order=['A-101','A-102','A-103','A-104','A-105','A-106','B-101','B-102','B-103','B-104','C-101','C-102','C-103','C-104','C-105','C-106'];
  const pi=Math.PI;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const initial=()=>({yaw:.15,pitch:.716,zoom:1,x:0,z:0});
  function construct(host,onPick,cameraState){
    const canvas=host.querySelector('canvas');
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
    if(!gl||!T)return null;
    const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true,preserveDrawingBuffer:true});
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    const world=new T.Scene(),cam=new T.OrthographicCamera(-30,30,20,-20,.5,300);
    const light=new T.DirectionalLight('#fff6dd',2.05);
    light.position.set(-30,50,18);light.castShadow=true;
    Object.assign(light.shadow.camera,{left:-36,right:36,top:36,bottom:-36,far:130});
    light.shadow.mapSize.set(2048,2048);light.shadow.normalBias=.025;light.shadow.bias=-.00015;light.shadow.radius=3;
    world.add(light,new T.HemisphereLight('#e8f6ff','#f4ece1',1.94));
    // 所有静态构件合并为一个网格。独立保存门头、选中框和点击区域。
    let seed=8362;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const cube=new T.BoxGeometry(),leaf=new T.IcosahedronGeometry(.5,0),cylinder=new T.CylinderGeometry(.5,.5,1,8);
    const m=new T.Matrix4(),v=new T.Vector3(),p=new T.Vector3(),sc=new T.Vector3(),q=new T.Quaternion(),rot=new T.Euler(),col=new T.Color();
    const points=[],tints=[];
    function shape(g,x,y,z,w,h,d,color,rx=0,ry=0,rz=0){
      const a=g.attributes.position,indices=g.index;
      col.set(color);
      m.compose(p.set(x,y,z),q.setFromEuler(rot.set(rx,ry,rz)),sc.set(w,h,d));
      const n=indices?indices.count:a.count;
      for(let j=0;j<n;j++){
        v.fromBufferAttribute(a,indices?indices.getX(j):j).applyMatrix4(m);
        points.push(v.x,v.y,v.z);tints.push(col.r,col.g,col.b);
      }
    }
    const box=(...a)=>shape(cube,...a),round=(...a)=>shape(cylinder,...a),bush=(...a)=>shape(leaf,...a);
    const trees=['#72a768','#548f6c','#a3c34d','#98bc66','#4f9579','#d2b560'];
    function tree(x,z,r=1){
      const tone=trees[Math.floor(rand()*trees.length)];
      round(x,.72*r,z,.18*r,1.44*r,.18*r,'#755440');
      bush(x,1.73*r,z,1.7*r,2.05*r,1.78*r,tone,.3,rand(),.2);
      bush(x+.31*r,2.14*r,z-.13*r,1.17*r,1.53*r,1.23*r,tone,.1,rand(),.1);
      bush(x-.42*r,1.64*r,z+.16*r,1.1*r,1.2*r,1.1*r,'#91b964',.1,rand(),.1);
    }
    function shrubs(x,z,n){
      for(let i=0;i<n;i++)bush(x+rand()*1.65-.8,.25,z+rand()*.65-.3,.72,.53+rand()*.28,.65,trees[Math.floor(rand()*4)],.3,rand());
    }
    function lamp(x,z){
      round(x,.86,z,.07,1.7,.07,'#374858');
      round(x,1.72,z,.29,.4,.29,'#ffe0a3');
      box(x,1.97,z,.39,.09,.39,'#344b54');
      box(x,.1,z,.26,.2,.26,'#45565e');
    }
    function bench(x,z){
      for(let k=-1;k<=1;k++)box(x,.4,z+k*.18,1.54,.09,.15,'#b57c51');
      for(let s of [-1,1])box(x+s*.57,.19,z,.1,.38,.45,'#4e5554');
    }
    function person(x,z){
      const clothes=['#cf5947','#375986','#ffbd58','#f3f0dd','#34898a'][Math.floor(rand()*5)];
      box(x,.23,z,.135,.36,.13,'#405766');
      box(x,.53,z,.27,.4,.21,clothes);
      bush(x,.82,z,.245,.255,.24,'#ecc296');
      box(x,.92,z,.22,.09,.21,'#424348');
    }
    function boat(x,z,a){
      box(x,.015,z,.73,.27,2.48,'#986747',0,a);
      box(x,.17,z,.59,.08,2.22,'#ead7af',0,a);
      for(const s of [-1,1]){
        box(x+Math.sin(a)*s*1.38,.1,z+Math.cos(a)*s*1.38,.55,.3,.39,'#75523b',s*-.39,a);
      }
      box(x,.5,z,.69,.58,1.32,'#d0a675',0,a);
      box(x,.81,z,.81,.13,1.52,'#425869',0,a);
    }
    // 水巷与驳岸
    box(0,-.49,0,185,.35,170,'#81c9cb');
    for(let i=0;i<670;i++){
      const x=rand()*82-41,z=rand()*54-27;
      if(Math.abs(x)>2.15&&Math.abs(x)<26&&Math.abs(z)<15)continue;
      box(x,-.302,z,.22+rand()*1.18,.015,.035+rand()*.065,rand()>.5?'#a2dcd8':'#6db8bd',0,-.09);
    }
    for(const side of [-1,1]){
      box(side*14.52,-.36,0,24.76,.7,30.4,'#9aaaa9');
      box(side*14.52,-.035,0,24.76,.08,30.4,'#e5e1d5');
      box(side*14.52,.025,0,24.1,.08,29.76,'#f2ebdf');
      for(let i=-14;i<=14;i++){
        box(side*2.28,.055,i,.37,.24,.97,'#bfcbc7');
        if(i%2===0)box(side*2.31,.315,i,.21,.62,.21,'#f5f4ed');
      }
      for(let z of [-4.65,4.65,13.05,-13.05]){
        box(side*14.48,.075,z,23.86,.025,2.16,'#d7d8d1');
        for(let i=0;i<32;i++)box(side*(2.95+i*.732),.094,z,.706,.02,2.11,i%4===1?'#edece2':'#e4e6df');
      }
      for(let k=0;k<14;k++){
        const z=-13+k*2;
        tree(side*(25.2+rand()*.68),z,.91+rand()*.6);
        shrubs(side*25,z,4);
      }
      for(let z of [-14.3,14.3])for(let x=3;x<26;x+=2.65){
        tree(side*x,z,.57+rand()*.62);
        shrubs(side*x,z,5);
      }
      for(let z of [-4.65,4.65]){
        for(let x of [3.5,9.6,16.8,24]){
          box(x*side,.18,z-.98,2.21,.21,.79,'#b7c5bb');
          tree(x*side,z-1,.58+rand()*.39);shrubs(x*side,z-1,4);
          lamp(x*side+.97,z-1);
        }
        for(let x of [6,13.2,20.4])bench(x*side,z+1.28);
        for(let i=0;i<7;i++)person(side*(2.8+rand()*20),z+rand()*1.5-.75);
      }
      for(let z of [-2.5,2.5])tree(side*3.45,z,.93);
      for(let x of [4.5,5.9])for(let z of [-1,1]){
        round(side*x,.38,z,.64,.07,.64,'#8f6c4b');round(side*x,.82,z,.065,1.56,.065,'#795238');
        round(side*x,1.59,z,1.35,.12,1.35,z>0?'#f1ab52':'#dc7353');
        for(let s of [-1,1])box(side*x,.27,z+.43*s,.26,.49,.26,'#b99464');
      }
      for(let x of [8.4,13.8,21])for(let z of [3.3,-3.32])shrubs(side*x,z,4);
      bench(side*4,0);
      for(let z of [-11.8,11.8])lamp(side*3.1,z);
    }
    // 拱桥由独立石阶和栏杆组成，旋转时保留真实高差
    for(const z of [-4.65,4.65]){
      for(let i=-9;i<=9;i++){
        const x=i*.33,y=.11+.85*Math.sin((i+9)*pi/18);
        box(x,y-.15,z,.34,.32,2.25,'#c5ccc5');
        box(x,y+.01,z,.321,.075,2.2,'#f9faf1');
        for(const s of [-1,1]){
          box(x,y+.22,z+s*1.06,.34,.45,.13,'#dbe1dc');
          if(i%2)box(x,y+.39,z+s*1.06,.16,.79,.16,'#f7f8ef');
          box(x,y+.62,z+s*1.06,.36,.11,.19,'#f2f2e8');
        }
      }
    }
    boat(-.77,.34,.18);boat(.43,10,-.27);boat(.18,-11,.07);boat(-17,17.1,1.17);boat(23,-17.6,1.63);
    // 白墙、瓦顶、木格窗和挑檐
    const shops=[],proxies=[],markerHost=host.querySelector('.sp-pins');
    const solid=(color,x,y,z,w,h,d)=>{
      const mesh=new T.Mesh(cube,new T.MeshBasicMaterial({color}));
      mesh.position.set(x,y,z);mesh.scale.set(w,h,d);world.add(mesh);return mesh;
    };
    positions.forEach(([x,z],i)=>{
      const id=order[i],wide=z===0, w=wide?7.7:6.32,d=wide?4.86:4.53;
      const two=[0,3,6,9,11,15].includes(i),h=two?3.32:2.37;
      const roof=['#465f73','#416265','#405265','#557b80','#6e7580','#4c655f'][i%6],wood=i%3===0?'#85523c':'#6a5446';
      box(x,.17,z,w+.42,.32,d+.52,'#b7b8a9');
      box(x,h/2+.28,z,w,h,d,'#fff8e8');
      for(let s of [-1,1]){
        const zz=z+s*d/2;
        box(x,.24,zz,w+.22,.18,.49,'#e8e6d9');
        box(x,1.02,zz,w-.52,1.4,.09,wood);
        for(let k=-3;k<=3;k++){
          const ax=x+k*(w-.7)/7;
          box(ax,1.05,zz+s*.069,(w-.7)/7-.095,1.22,.08,k===0?'#906749':'#698692');
          if(k!==0)box(ax,1.34,zz+s*.114,(w-.7)/7-.13,.065,.02,'#c6d0c8');
          if(two)box(ax,2.69,zz+s*.05,(w-.7)/7-.19,.61,.09,'#536f7a');
        }
        if(two){
          box(x,2.18,zz,w+.26,.13,.89,roof);
          box(x,3.09,zz,w,.09,.12,wood);
        }
        for(let j of [-1,1]){
          box(x+j*(w/2-.25),h/2+.26,zz+s*.13,.13,h,.16,wood);
          const lx=x+j*(w/2-.58);
          round(lx,1.51,zz+s*.35,.254,.34,.254,'#e45e3a');
          round(lx,1.69,zz+s*.35,.16,.11,.16,'#a33121');
          round(lx,1.26,zz+s*.35,.055,.16,.055,'#e6ab51');
          for(let k of [-1,1])box(x+s*w/2,1.39,z+k*1.15,.08,.92,.81,'#67818a');
        }
        const a=.365;
        box(x,h+.64,z+s*d*.277,w+.58,.17,d*.596,roof,s*a);
        for(let k=-4;k<=4;k++){
          const offset=k*.255;
          box(x,h+.756-offset*Math.sin(a),z+s*(d*.277+offset*Math.cos(a)),w+.61,.035,.048,'#627d86');
        }
        for(const j of [-1,1]){
          box(x+(w/2+.22)*j,h+.8,z+s*d*.273,.135,.19,d*.619,'#314c58',s*a);
          box(x+(w/2+.22)*j,h+.4,z+s*d*.546,.14,.22,.48,'#314c58',-s*.23);
        }
      }
      box(x,h+1.205,z,w+.83,.215,.24,'#2f4954');
      for(let j of [-1,1]){
        box(x+j*(w/2+.41),h+1.32,z,.36,.15,.22,'#324756',0,0,j*.41);
        // 山墙
        for(let k=0;k<6;k++)box(x+j*(w/2-.06),h+.28+k*.13,z,.18,.16,d*(1-k/6),'#f9f4e8');
      }
      // 街角的花池、外摆、门廊、遮阳篷
      for(const s of [-1,1]){
        const zz=z+s*d/2;
        if([1,2,3,5,8,10,12,14].includes(i)){
          for(let j=-3;j<=3;j++){
            const ax=x+j*(w-.72)/7;
            const tone=j%2===0?'#fff8e7':i%3===0?'#ce7358':i%3===1?'#e5ac55':'#47958a';
            box(ax,1.79,zz+s*.63,(w-.71)/7,.075,.69,tone,s*.29);
            box(ax,1.65,zz+s*.96,(w-.71)/7,.13,.06,tone);
          }
        }
        if(i%3===0||i===1||i===2){
          for(const j of [-1,1]){
            const px=x+j*(w/2-.84);
            box(px,.32,zz+s*.58,.97,.45,.38,'#ac7754');
            for(let k=-1;k<=1;k++)bush(px+k*.3,.65,zz+s*.58,.45,.43,.4,k===0?'#729856':'#b4c865');
          }
        }
        if([0,6,9,15].includes(i)){
          box(x,2.3,zz+s*.32,w+.12,.12,.92,wood);
          for(let k=-8;k<=8;k++)box(x+k*w/17,2.55,zz+s*.73,.065,.49,.07,wood);
          box(x,2.78,zz+s*.73,w,.07,.07,wood);
        }
      }
      const bands=[-1,1].map(s=>solid('#00776b',x,1.91,z+s*(d/2+.16),w-.23,.335,.35));
      const outline=solid('#0b8175',x,.18,z,w+.63,.12,d+.77);
      const proxy=solid('#ffffff',x,h*.5+.53,z,w+.52,h+1.1,d+.58);
      proxy.visible=false;proxy.name=id;proxies.push(proxy);
      const pin=document.createElement('button');pin.type='button';pin.className='sp-pin';pin.dataset.plot=id;
      const dot=document.createElement('i'),name=document.createElement('span');pin.append(dot,name);
      pin.addEventListener('click',()=>onPick(id));markerHost.append(pin);
      shops.push({id,x,z,h,pin,name,bands,outline,anchor:new T.Vector3(x,h+1.41,z)});
    });
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(tints,3));geometry.computeVertexNormals();
    points.length=0;tints.length=0;
    const town=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true}));
    town.castShadow=true;town.receiveShadow=true;world.add(town);
    const state=Object.assign(initial(),cameraState);
    let width=0,height=0,frame=0,selection,values,activeFilter='',moving=false,drag=null,closed=false;
    const raycaster=new T.Raycaster();
    function draw(){
      frame=0;
      if(!width||!height||closed)return;
      const {yaw,pitch,x,z,zoom}=state;
      const sine=Math.abs(Math.sin(yaw)),cosine=Math.abs(Math.cos(yaw));
      const fit=Math.max((53*cosine+31*sine)/width,((32*cosine+52*sine)*Math.sin(pitch)+6*Math.cos(pitch))/height)*1.025/zoom;
      const h=fit*height/2,w=fit*width/2;
      Object.assign(cam,{left:-w,right:w,top:h,bottom:-h});
      cam.position.set(x+100*Math.sin(yaw)*Math.cos(pitch),2.3+100*Math.sin(pitch),z+100*Math.cos(yaw)*Math.cos(pitch));
      cam.lookAt(x,2.3,z);cam.updateProjectionMatrix();cam.updateMatrixWorld();
      renderer.render(world,cam);
      const used=[];
      const compact=width<680;
      host.querySelector('.sp-compass svg').style.transform='rotate('+(-yaw)+'rad)';
      for(const shop of [...shops].sort((a,b)=>Number(b.id===selection)-Number(a.id===selection))){
        const pos=shop.anchor.clone().project(cam);
        const px=(pos.x+1)*width/2,py=(1-pos.y)*height/2;
        const pin=shop.pin,active=selection===shop.id;
        const item=values?.items.find(i=>i.id===shop.id);
        if(!item)continue;
        const full=active||(!compact&&width>825&&Math.abs(Math.sin(yaw))<.46)||zoom>1.4;
        const name=item.active||item.next||item.pending?item.tenant:shop.id;
        const label=full?(name.length>6?name.slice(0,5)+'…':name):shop.id;
        if(shop.name.textContent!==label)shop.name.textContent=label;
        const half=(full?Math.max(label.length*6.3,19):18)+13;
        const crowded=used.some(r=>Math.abs(px-r.x)<half+r.half&&Math.abs(py-r.y)<25);
        const dot=!active&&(crowded||compact&&zoom<1.35||activeFilter&&item.state!==activeFilter);
        if(!dot)used.push({x:px,y:py,half});
        pin.classList.toggle('tiny',!!dot);
        pin.style.left=px+'px';pin.style.top=py+'px';
        pin.style.visibility=px<0||px>width||py<5||py>height?'hidden':'visible';
      }
    }
    function schedule(){if(!frame&&!closed)frame=requestAnimationFrame(draw)}
    function resize(){
      width=host.clientWidth;height=host.clientHeight;
      renderer.setPixelRatio(Math.min(2,Math.max(1.4,window.devicePixelRatio||1)));
      renderer.setSize(width,height,false);schedule();
    }
    function update(s,id,filter){
      if(selection&&id!==selection&&state.zoom>1){
        const shop=shops.find(x=>x.id===id);
        const factor=1-1/state.zoom;
        state.x=shop.x*factor;state.z=shop.z*factor;
      }
      values=s;selection=id;activeFilter=filter;
      for(const item of s.items){
        const obj=shops.find(x=>x.id===item.id);
        const active=item.id===id;
        const tone=StreetTime.colors[item.state];
        obj.pin.classList.toggle('chosen',active);
        obj.pin.style.setProperty('--tone',tone);
        obj.pin.setAttribute('aria-pressed',String(active));
        obj.pin.title=item.id+'　'+item.tenant+' · '+item.state;
        obj.pin.setAttribute('aria-label',obj.pin.title);
        obj.bands.forEach(b=>b.material.color.set(tone));
        obj.outline.visible=active;
        obj.outline.material.color.set(tone);
      }
      schedule();
    }
    function command(k){
      if(k==='reset')Object.assign(state,initial());
      if(k==='top')Object.assign(state,{pitch:1.54,yaw:0,x:0,z:0,zoom:1});
      if(k==='in'||k==='out'){
        state.zoom=clamp(state.zoom*(k==='in'?1.3:1/1.3),1,3.6);
        const shop=shops.find(i=>i.id===selection);
        const factor=1-1/state.zoom;
        state.x=shop.x*factor;state.z=shop.z*factor;
      }
      if(k==='left'||k==='right')state.yaw+=k==='left'?-.32:.32;
      schedule();
    }
    canvas.onpointerdown=ev=>{
      if(drag)return;
      canvas.setPointerCapture(ev.pointerId);moving=false;
      drag={x:ev.clientX,y:ev.clientY,id:ev.pointerId,yaw:state.yaw,pitch:state.pitch};
    };
    canvas.onpointermove=ev=>{
      if(!drag||ev.pointerId!==drag.id)return;
      const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
      if(Math.hypot(dx,dy)<4&&!moving)return;
      moving=true;state.yaw=drag.yaw-dx*.007;state.pitch=clamp(drag.pitch+dy*.006,.34,1.54);
      schedule();
    };
    canvas.onpointerup=ev=>{
      if(!drag||ev.pointerId!==drag.id)return;
      drag=null;
      if(moving)return;
      const rect=canvas.getBoundingClientRect();
      raycaster.setFromCamera({x:(ev.clientX-rect.left)*2/width-1,y:1-(ev.clientY-rect.top)*2/height},cam);
      const hit=raycaster.intersectObjects(proxies,false)[0];
      if(hit)onPick(hit.object.name);
    };
    canvas.onpointercancel=()=>{drag=null};
    const observer=new ResizeObserver(resize);observer.observe(host);resize();
    return {update,command,state,destroy(){
      closed=true;observer.disconnect();cancelAnimationFrame(frame);
      world.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
      light.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
      leaf.dispose();cylinder.dispose();
    }};
  }
  window.buildStreet=construct;
})();
