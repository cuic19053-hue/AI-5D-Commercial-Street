/* 静态街景资源。图片从内嵌 WebP 解码一次，不向 file:// 发起跨文件请求。 */
(function(){
  'use strict';
  const T=window.Street3D,{models,textures}=window.StreetAssets;
  const images={};
  for(const [id,uri] of Object.entries(textures)){
    const img=images[id]=new Image();
    img.src=uri;
  }
  const ready=Promise.all(Object.values(images).map(img=>img.decode()));
  // 换街段时复用 CPU 端的只读数据，GPU 端随场景释放。
  const buffers=new Map();
  function attribute(base64,Type,width,normalized=true){
    if(!buffers.has(base64)){
      const data=Uint8Array.fromBase64?Uint8Array.fromBase64(base64):Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
      buffers.set(base64,data.buffer);
    }
    return new T.BufferAttribute(new Type(buffers.get(base64)),width,normalized);
  }
  function geometry(part){
    const g=new T.BufferGeometry();
    g.setAttribute('position',attribute(part.p,Int16Array,3));
    g.setAttribute('normal',attribute(part.n,Int8Array,3));
    if(part.uv)g.setAttribute('uv',attribute(part.uv,Uint16Array,2));
    if(part.color)g.setAttribute('color',attribute(part.color,Uint8Array,3));
    g.setIndex(attribute(part.index,Uint16Array,1,false));
    return g;
  }
  function canvasMap(size,paint){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    paint(canvas.getContext('2d'));
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    return map;
  }
  // 每棵树的叶簇分布在不同高度和朝向的枝条上，俯视与平视均保留冠幅和透光间隙。
  function canopy(){
    let seed=289;
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const map=canvasMap(128,c=>{
      for(let i=0;i<245;i++){
        const a=random()*Math.PI*2,r=Math.sqrt(random())*56;
        const x=64+Math.cos(a)*r,y=64+Math.sin(a)*r;
        const tone=147+Math.floor(random()*103);
        c.fillStyle='rgb('+tone+','+tone+','+tone+')';
        c.beginPath();c.ellipse(x,y,3+random()*6,1.5+random()*3,a,0,Math.PI*2);c.fill();
      }
    });
    const xyz=[],uv=[],rgb=[];
    const right=new T.Vector3(),up=new T.Vector3(),pt=new T.Vector3();
    for(let j=0;j<115;j++){
      const a=j*2.39996,h=random()*2-1,r=.83*Math.sqrt(1-h*h)*Math.cbrt(random());
      const x=r*Math.cos(a),y=h*.77,z=r*Math.sin(a),size=.21+random()*.22;
      const rot=new T.Euler((random()-.5)*Math.PI,a,random()*2.8);
      right.set(size,0,0).applyEuler(rot);up.set(0,size,0).applyEuler(rot);
      const tone=.56+(h+1)*.55+random()*.44;
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        pt.set(x,y,z).addScaledVector(right,2*u-1).addScaledVector(up,2*v-1);
        xyz.push(pt.x,pt.y,pt.z);uv.push(u,v);rgb.push(tone,tone,tone);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.computeVertexNormals();
    return [g,new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.43})];
  }
  // 六个方向共用天际线和日照方向。把反射环境留在内存中，切换街段时只上传贴图。
  // 按立方体各采样方向与云层平面的交点生成同一片天空，转动镜头时接缝两边连续。
  function daylight(){
    const size=384;
    let seed=2587;
    const grid=Float32Array.from({length:256*256},()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296));
    const smooth=t=>t*t*(3-2*t),clamp=t=>Math.min(1,Math.max(0,t));
    function noise(x,y){
      const a=Math.floor(x),b=Math.floor(y),s=smooth(x-a),t=smooth(y-b);
      const x0=a&255,x1=(a+1)&255,y0=(b&255)<<8,y1=((b+1)&255)<<8;
      return (grid[y0+x0]*(1-s)+grid[y0+x1]*s)*(1-t)+(grid[y1+x0]*(1-s)+grid[y1+x1]*s)*t;
    }
    return Array.from({length:6},(_,face)=>{
      const tile=document.createElement('canvas');
      tile.width=tile.height=size;
      const ctx=tile.getContext('2d'),data=ctx.createImageData(size,size),out=data.data;
      for(let i=0;i<size*size;i++){
        const u=(i%size+.5)*2/size-1,v=1-((i/size|0)+.5)*2/size;
        const x=face===0?1:face===1?-1:face===5?-u:u;
        const y=face===2?1:face===3?-1:v;
        const z=face===0?-u:face===1?u:face===2?-v:face===3?v:face===4?1:-1;
        const elevation=y/Math.sqrt(1+u*u+v*v);
        const horizon=Math.exp(-Math.max(elevation,0)*7);
        const ground=clamp((-elevation-.07)*4);
        let cover=0,sun=0;
        if(elevation>.012){
          let a=x/(y+.09)*1.16+13,b=z/(y+.09)*1.16-5,weight=.55,density=0;
          for(let k=0;k<6;k++){
            density+=weight*noise(a,b);
            const dx=a*1.67+b*1.16;
            b=b*1.67-a*1.16;a=dx;weight*=.486;
          }
          cover=smooth(clamp((density-.473)*6.4))*smooth(clamp((elevation-.012)*14));
          sun=clamp((density-.43)*2.8);
        }
        const sky=(deep,pale,cloud,earth)=>
          ((deep+(pale-deep)*horizon)*(1-cover)+(cloud+sun*42)*cover)*(1-ground)+earth*ground;
        out[i*4]=sky(48,201,181,99);out[i*4+1]=sky(116,219,192,109);out[i*4+2]=sky(204,236,201,108);
        out[i*4+3]=255;
      }
      ctx.putImageData(data,0,0);return tile;
    });
  }
  function environment(){
    const sky=daylight();
    const faces=sky.map(source=>{
      const copy=document.createElement('canvas');copy.width=copy.height=256;
      copy.getContext('2d').drawImage(source,0,0,256,256);
      return copy;
    });
    for(const index of [0,1,4,5]){
      const c=faces[index].getContext('2d');
      for(let j=0;j<8;j++){
        const x=j*32,h=27+Math.sin(j*2+index)*10;
        c.fillStyle='#dedbd2';c.fillRect(x,142-h,30,h);
        c.fillStyle='#444d56';c.fillRect(x,138-h,31,5);
        for(let k=0;k<4;k++)c.fillRect(x+2+k*7,146-h,5,9);
        c.fillStyle='#343b41';c.fillRect(x+1,129,28,13);
        if(j%3===0){
          c.fillStyle='#35462e';c.beginPath();c.arc(x+10,120,13,0,Math.PI*2);c.fill();
        }
      }
    }
    return {sky,faces};
  }
  let environmentImages;
  window.streetDecor=function(world){
    const maps=new Map(),placements=new Map(),variable=[];
    environmentImages??=environment();
    function cube(images){
      const texture=new T.CubeTexture(images);
      texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
      return texture;
    }
    world.background=cube(environmentImages.sky);
    const reflection=cube(environmentImages.faces);
    const glass=(map,level)=>new T.MeshPhongMaterial({map,envMap:reflection,reflectivity:level,
      specular:0x33383e,shininess:60,combine:T.MixOperation});
    function texture(name,tile=false){
      if(!maps.has(name)){
        const map=new T.Texture(images[name]);
        map.colorSpace=T.SRGBColorSpace;map.flipY=tile;map.anisotropy=4;
        if(tile)map.wrapS=map.wrapT=T.RepeatWrapping;
        maps.set(name,map);
      }
      return maps.get(name);
    }
    function place(id,x,y,z,w,h,d,angle=0,tint='#ffffff',unit=null){
      if(!placements.has(id))placements.set(id,[]);
      placements.get(id).push({x,y,z,w,h,d,angle,tint,unit});
    }
    const shade=(x,y,z,w,d,unit)=>place('shade',x,y,z,w,1,d,0,undefined,unit);
    function batch(id,geometry,material,paint=false){
      const items=placements.get(id);
      const mesh=new T.InstancedMesh(geometry,material,items.length);
      mesh.name=id;mesh.castShadow=mesh.receiveShadow=id!=='shade';
      const matrix=new T.Matrix4(),color=new T.Color();
      function write(show){
        let count=0;
        for(const {x,y,z,w,h,d,angle,tint,unit} of items){
          if(unit&&!show(unit,id))continue;
          matrix.makeRotationY(angle).scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
          mesh.setMatrixAt(count,matrix);
          if(paint)mesh.setColorAt(count,color.set(tint));
          count++;
        }
        mesh.count=count;
        mesh.visible=count>0;
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
        mesh.boundingSphere=null;
      }
      if(items.some(p=>p.unit))variable.push(write);
      else write();
      world.add(mesh);
    }
    // 同一时间轴上切换在租、空置和待核时，仅更新需要显隐的实例。
    let last='';
    function occupancy(snapshot){
      const states=new Map(snapshot.items.map(x=>[x.id,x.active?'open':x.base==='空置'&&!snapshot.future?'empty':'unknown']));
      const key=Array.from(states.values()).join(',');
      if(key===last)return false;
      last=key;
      for(const write of variable)write((unit,id)=>states.get(unit)===(id==='shutter'?'empty':'open'));
      return true;
    }
    function finish(redraw){
      for(const id of placements.keys()){
        if(id==='foliage'){
          const [g,mat]=canopy();
          maps.set(id,mat.map);
          batch(id,g,mat,true);
        }else if(id==='case'){
          batch(id,new T.BoxGeometry(),new T.MeshLambertMaterial(),true);
        }else if(id==='bulb'){
          batch(id,new T.IcosahedronGeometry(.5,1),new T.MeshBasicMaterial(),true);
        }else if(id==='shade'){
          const map=canvasMap(64,c=>{
            const fade=c.createRadialGradient(32,32,0,32,32,32);
            fade.addColorStop(0,'#101819b0');fade.addColorStop(.45,'#19202370');fade.addColorStop(1,'#19202300');
            c.fillStyle=fade;c.fillRect(0,0,64,64);
          });
          maps.set(id,map);
          const g=new T.BufferGeometry();
          g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,.5,.5,0,.5,.5,0,-.5,-.5,0,-.5],3));
          g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));
          g.setIndex([0,1,2,0,2,3]);
          batch(id,g,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
        }else{
          for(const part of models[id]){
            const paint=part.map==='paint';
            const mat=part.map==='glass'?
              new T.MeshPhongMaterial({color:0x182734,envMap:reflection,combine:T.MixOperation,reflectivity:.26,shininess:78}):
              paint||part.color?
              new T.MeshPhongMaterial({vertexColors:!!part.color,specular:paint?0x626262:0x242424,shininess:48,
                envMap:reflection,combine:T.MixOperation,reflectivity:paint?.075:.019}):
              new T.MeshLambertMaterial({map:texture(part.map),color:part.map==='slats'?0xa5aeb2:0xffffff});
            batch(id,geometry(part),mat,paint);
          }
        }
      }
      placements.clear();
      ready.then(()=>{
        if(!maps.size)return;
        for(const map of maps.values())map.needsUpdate=true;
        redraw();
      });
    }
    function dispose(){
      for(const map of maps.values())map.dispose();
      reflection.dispose();world.background.dispose();maps.clear();
    }
    return {texture,glass,place,shade,finish,occupancy,dispose};
  };
})();

/* 城市远景独立于单铺精模。路面共用一张地表贴图，建筑构件按几何体合批。 */
(function(root){
  'use strict';
  const T=root.Street3D,pi=Math.PI,sides=[-1,1];
  function build(world,plan){
    let seed=314159;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const pick=a=>a[Math.floor(random()*a.length)];
    const maps=[],batches=new Map(),facades=[];
    const cube=new T.BoxGeometry(),crown=new T.IcosahedronGeometry(.5,0);
    const pole=new T.CylinderGeometry(.5,.5,1,6);
    const m=new T.Matrix4(),p=new T.Vector3(),sc=new T.Vector3(),q=new T.Quaternion(),r=new T.Euler(),col=new T.Color();
    function part(g,x,y,z,w,h,d,color,rx=0,ry=0,rz=0){
      if(!batches.has(g))batches.set(g,{matrices:[],colors:[]});
      const batch=batches.get(g);
      m.compose(p.set(x,y,z),q.setFromEuler(r.set(rx,ry,rz,'YXZ')),sc.set(w,h,d));
      batch.matrices.push(...m.elements);col.set(color);
      batch.colors.push(col.r,col.g,col.b);
    }
    const box=(...a)=>part(cube,...a);
    function surface(w,h){
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const map=new T.CanvasTexture(canvas);
      map.colorSpace=T.SRGBColorSpace;
      map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
      maps.push(map);
      return {map,c:canvas.getContext('2d'),xyz:[],uv:[]};
    }
    function plane(batch,x,y,z,sx,sy,sz,tx,ty,tz,u=1,v=1,u0=0,v0=0){
      for(const k of [0,1,3,0,3,2]){
        const a=k&1,b=k>>1;
        batch.xyz.push(x+a*sx+b*tx,y+a*sy+b*ty,z+a*sz+b*tz);
        batch.uv.push(u0+a*u,v0+b*v);
      }
    }
    function finish(batch){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(batch.xyz,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(batch.uv,2));g.computeVertexNormals();
      const mesh=new T.Mesh(g,new T.MeshLambertMaterial({map:batch.map}));
      mesh.receiveShadow=true;world.add(mesh);
    }
    // 窗、遮阳板、阳台和侧墙分别按楼层重复，屋顶轮廓由三维构件生成。
    for(let variant=0;variant<4;variant++){
      const sheet=surface(512,512),c=sheet.c;
      facades.push(sheet);
      c.fillStyle=['#e9e6dd','#d3d5d4','#cec5b6','#f3efe9'][variant];
      c.fillRect(0,0,512,512);
      for(let i=0;i<4;i++)for(let k=0;k<4;k++){
        const x=i*128,y=k*128,side=variant===3,balcony=!side&&i%2===0;
        const width=side?38:balcony?112:76,left=x+(128-width)/2;
        c.fillStyle='#43423d46';c.fillRect(x,y,128,12);
        c.fillStyle='#8d8b84';c.fillRect(left-4,y+15,width+8,84);
        c.fillStyle=pick(['#32414e','#465462','#63737d','#425762','#31404a']);
        c.fillRect(left,y+21,width,74);
        for(let j=0,n=side?2:4;j<n;j++){
          c.fillStyle=pick(['#ab9e8155','#ece2d576','#90a9bc35','#0e243636']);
          c.fillRect(left+j*width/n,y+22,width/n,64);
          c.fillStyle='#bdc4c2';c.fillRect(left+j*width/n,y+21,2.2,74);
        }
        c.fillStyle='#303c41';c.fillRect(left,y+72,width,4);
        if(balcony){
          c.fillStyle='#2d3940';c.fillRect(left,y+81,width,4);
          for(let j=0;j<112;j+=6)c.fillRect(left+j,y+85,2.8,31);
          c.fillStyle='#f1efe7';c.fillRect(x,y+115,128,10);
        }else if(!side){
          c.fillStyle='#767678';c.fillRect(x+95,y+77,27,27);
          c.fillStyle='#d1d1cb';c.fillRect(x+95,y+77,27,19);
        }
      }
    }
    const density=matchMedia('(max-width: 680px)').matches?1.5:2;
    const ground=surface(2048*density,1536*density),ctx=ground.c;
    ctx.setTransform(density,0,0,density,1024*density,768*density);
    plane(ground,-1024,0,768,2048,0,0,0,0,-1536);
    const rect=(x,z,w,d,color)=>{ctx.fillStyle=color;ctx.fillRect(x-w/2,z-d/2,w,d)};
    const disc=(x,z,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,z,r,0,2*pi);ctx.fill()};
    function line(x,z,u,v,color,width,dash=[]){
      ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);
      ctx.moveTo(x,z);ctx.lineTo(u,v);ctx.stroke();
    }
    function shade(x,z,w,d){
      rect(x,z,w+4,d+4,'#11271f13');rect(x,z,w+2.5,d+2.5,'#11282024');rect(x,z,w+.96,d+.96,'#18292f52');
    }
    rect(0,0,2048,1536,'#8da16c');
    const vr=plan.roads.map(a=>({...a})),hr=[-650,-485,-337,-185,-68,0,68,198,335,485,650].map(z=>({z,w:z===0?7:Math.abs(z)===68?13:Math.abs(z)>300?22:16}));
    for(let j=1;j<5;j++)for(const a of sides)vr.push({x:a*(plan.length/2+149*j),w:j%2?15:24});
    vr.sort((a,b)=>a.x-b.x);
    const greens=['#567734','#789056','#8a9b4d','#568357','#649044','#486936','#406b42','#8c9b62'];
    function tree(x,z,r=2.1,full=false){
      const y=r*1.45;
      disc(x+.5,z+.4,r*1.27,'#11332935');
      const tint=pick(greens);
      if(full)part(pole,x,y*.46,z,.32,y,.32,'#685c45');
      part(crown,x,y,z,2.18*r,r*(1.94+random()*.57),2.12*r,tint,random(),random()*3);
      if(full)for(let a=0;a<2;a++){
        const angle=random()*6;
        part(crown,x+Math.cos(angle)*r*.76,y+r*(random()-.4),z+Math.sin(angle)*r*.76,
          1.51*r,1.83*r,1.55*r,a?tint:pick(greens),.2,angle);
      }
    }
    const cars=['#f5f5f0','#a2a9ad','#283644','#dedcd4','#edeff0','#cecbc6','#415266','#923c32'];
    function car(x,z,turn=false){
      const w=turn?1.91:4.24,d=turn?4.24:1.91;
      shade(x,z,w-.5,d-.49);
      const color=pick(cars);
      box(x,.59,z,w,.93,d,color);
      box(x,1.24,z,turn?1.77:2.84,.52,turn?2.84:1.77,'#344956');
      box(x,1.54,z,turn?1.49:2.15,.11,turn?2.15:1.49,color);
    }
    // 地块到地块的支路、车道线和斑马线均以相同的路口坐标为界。
    function road(start,end,w,center,vertical){
      const arterial=w>=22,main=w>=11;
      ctx.save();if(vertical)ctx.transform(0,1,1,0,0,0);
      const middle=(start+end)*.5,len=end-start;
      rect(middle,center,len,w+5.8,'#c7c2b5');
      rect(middle,center,len,w+1,'#e4e0d8');
      rect(middle,center,len,w,arterial?'#666967':'#72746f');
      if(main){
        line(start,center,end,center,'#f4cc74',.36,[3.5,2.7]);
        for(const a of sides){
          line(start,center+a*(w/2-.53),end,center+a*(w/2-.53),'#ece7db',.25);
          line(start,center+a*w*.27,end,center+a*w*.27,'#e7e6d9',.26,[3,3]);
          for(let j=0;j<Math.floor(w-1);j++){
            const z=center+(j-(Math.floor(w-1)-1)/2);
            rect(middle+a*(len/2-2.7),z,3.3,.49,'#edeade');
          }
        }
      }
      if(arterial)rect(middle,center,len-11,3.6,'#6a8b4b');
      ctx.restore();
      const near=Math.abs(center)<430&&Math.abs(middle)<520;
      if(!near)return;
      if(arterial)for(let j=start+8;j<end-6;j+=5)tree(vertical?center:j,vertical?j:center,1.76);
      for(const a of sides){
        for(let j=start+10+random()*9;j<end-6;j+=10+random()*19){
          if(!main||random()<.19)continue;
          const cross=center+a*(arterial?5:2.35);
          car(vertical?cross:j,vertical?j:cross,vertical);
        }
        for(let j=start+6;j<end-5;j+=6.1+random()*3.3){
          const cross=center+a*(w/2+1.76);
          tree(vertical?cross:j,vertical?j:cross,1.37+random()*.81,main&&Math.abs(center)<160);
        }
      }
    }
    for(const h of hr)rect(0,h.z,2048,h.w,'#6c706e');
    for(const v of vr)rect(v.x,0,v.w,1536,'#6c706e');
    for(const h of hr)for(let i=1;i<vr.length;i++){
      const l=vr[i-1],r=vr[i];
      road(l.x+l.w/2,r.x-r.w/2,h.w,h.z,false);
    }
    for(const v of vr)for(let i=1;i<hr.length;i++){
      const a=hr[i-1],b=hr[i];
      road(a.z+a.w/2,b.z-b.w/2,v.w,v.x,true);
    }
    // 水岸位于北侧住宅带之外。道路跨越河面时保留桥面、桥墩与两侧护栏。
    for(let i=1;i<vr.length;i++){
      const l=vr[i-1],r=vr[i],w=r.x-l.x;
      const a=l.x+l.w/2+2,b=r.x-r.w/2-2;
      rect((a+b)/2,-221,b-a,39,'#648974');
      rect((a+b)/2,-221,b-a,32,'#90b5a6');
      rect((a+b)/2,-221,b-a,30.8,'#549294');
      for(let j=0;j<w;j++)rect(a+random()*(b-a),-234+random()*26,3+random()*7,.38,'#e1f8ee36');
      for(const side of sides){
        rect((a+b)/2,-221+side*18,b-a,2.2,'#cdc7ae');
        for(let x=a+1;x<b;x+=4.55)tree(x,-221+side*(19.4+random()),1.9+random());
        box(l.x+side*(l.w/2+.48),.6,-221,.44,1.25,34.1,'#e4e1d3');
      }
    }
    const walls=['#eeeae1','#e3dfd6','#dbdfdc','#f7f4ef','#ddd6c8'];
    const roofs=['#686765','#79766b','#60656a','#716960','#626566'];
    // 不同层级共享轮廓和开窗节奏，外围省略栏杆、设备和小构件。
    function house(x,z,w,stories,kind,detailed){
      const h=stories*3.08,d=kind===2?15.6:11.6,wall=pick(walls),roof=pick(roofs),flat=kind>0;
      shade(x,z,w+1,d+1);
      box(x,h/2,z,w,h,d,wall);
      const face=facades[kind];
      const wings=detailed&&kind===0&&Math.floor(Math.abs(x+z))%3===1;
      if(wings){
        for(const side of sides){
          const sx=x+side*(w/2-2.2);
          box(sx,h*.5,z,4.4,h,14.68,wall);
          for(const a of sides){
            plane(face,sx-a*1.9,.8,z+a*7.42,a*3.8,0,0,0,h-.95,0,.25,stories/4);
            box(sx+a*1.27,h+.48,z,2.87,.32,15.43,roof,0,0,-a*.39);
          }
        }
      }
      const count=Math.max(5,Math.round((w-1.8)/3.43));
      for(const a of sides){
        const f=z+a*(d*.5+.08);
        plane(face,x-a*(w/2-.66),.81,f,a*(w-1.32),0,0,0,h-1.05,0,count/4,stories/4);
        plane(facades[3],x+a*(w/2+.08),.8,z+a*3,0,0,-a*6,0,h-1,0,.5,stories/4);
        if(detailed){
          for(const b of sides){
            const dx=x+b*w*.258;
            box(dx,h*.5,f,.92,h,1.1,wall);
            box(dx,h*.5,f+a*.54,.44,h-.4,.18,'#657078');
          }
          if(kind===2){
            box(x,h*.5,f,4.4,h,1.6,'#858885');
            box(x,h*.51,f+a*.86,2.9,h*.96,.26,'#505e64');
            for(let k=1;k<=stories;k+=3)box(x,k*3.08,f,w+.2,.28,1.18,wall);
          }else{
            for(let k=1;k<=stories;k++)box(x,k*3.08,f,w-.36,.23,1.88,k%3?wall:'#9a9a91');
          }
        }
      }
      if(flat){
        box(x,h+.12,z,w+.63,.28,d+.61,'#626b6f');
        box(x,h+.32,z,w-.68,.17,d-.73,'#b6b5ac');
        box(x,h+1.36,z,8.67,2.54,5.9,wall);
        box(x,h+2.73,z,9.43,.25,6.5,roof);
        for(const a of sides){
          box(x+a*(w/2-.15),h+.5,z,.27,.86,d,wall);
          box(x,h+.5,z+a*(d/2-.1),w,.86,.31,wall);
          if(detailed)box(x+a*w*.32,h+.95,z,3.6,1.18,3.1,'#c7c7bf');
        }
      }else{
        for(const side of sides){
          box(x,h+1.06,z+side*3.01,w+.8,.35,6.48,roof,.341*side);
          for(let n=0;n<(detailed?3:0);n++){
            const dx=x+(n-1)*w*.32;
            box(dx,h+1.37,z+side*4.38,3.37,2.37,3.29,wall);
            box(dx,h+1.44,z+side*6.09,2.67,1.62,.17,'#36444e');
            for(const t of sides)box(dx+t*1.01,h+2.62,z+side*4.49,2.26,.33,3.85,roof,0,0,-t*.38);
          }
        }
        box(x,h+2.23,z,w+.86,.37,.44,'#505357');
        if(detailed)for(let j=-1;j<=1;j++){
          const dx=x+j*w*.32+.5;
          box(dx,h+2.1,z+1.66,4,.19,2.29,'#394d62',.4);
          box(dx,h+2.74,z+.51,4.1,.48,.42,'#e0ded5');
        }
      }
    }
    function court(x,z){
      rect(x,z,32,18,'#d8d6bd');rect(x,z,30,16,'#4b9181');
      rect(x,z,28,14,'#eae7d6');rect(x,z,27.58,13.6,'#499581');
      rect(x,z,.29,14,'#f4eedb');disc(x,z,2.08,'#f8f5e5');disc(x,z,1.76,'#b26243');
      for(const a of sides){
        rect(x+a*11.2,z,5.5,5,'#bd7353');disc(x+a*8.4,z,1.93,'#f3f2dc');disc(x+a*8.4,z,1.63,'#c17051');
        box(x+a*13.7,1.73,z,.27,3.46,.28,'#324d54');box(x+a*13.2,3.47,z,.21,1.36,2.17,'#f6f3ee');
      }
    }
    function park(x,z,w,d){
      rect(x,z,w,d,'#9aa96a');rect(x,z,w-4,d-4,'#c6bfa1');rect(x,z,w-9,d-9,'#89a363');
      line(x-w*.45,z-d*.4,x+w*.45,z+d*.4,'#dfd6b8',2.7);
      line(x+w*.45,z-d*.4,x-w*.45,z+d*.4,'#dfd6b8',2.7);
      const radius=Math.min(d,w)*.21;
      disc(x,z,radius+2.6,'#dad1ad');disc(x,z,radius,'#729350');
      for(let j=0;j<w*d/76;j++){
        const u=random()-.5,v=random()-.5;
        if(Math.abs(Math.abs(u)-Math.abs(v))<.06)continue;
        tree(x+u*(w-9),z+v*(d-9),2+random()*2.28,true);
      }
    }
    function parking(x,z,w,d){
      rect(x,z,w,d,'#9c9d95');rect(x,z,w-2,d-2,'#777975');
      const n=Math.floor((w-3)/2.91);
      for(const a of sides){
        const dz=z+a*(d*.5-3.9);
        for(let j=0;j<n;j++){
          const px=x+(j-(n-1)/2)*2.91;
          rect(px-1.44,dz,.18,5.1,'#e8e6d7');
          if(random()<.68)car(px,dz,true);
        }
        rect(x,dz+a*2.53,w-2,.18,'#e7e2d6');
      }
    }
    function plaza(x,z,w,d){
      rect(x,z,w,d,'#a1af81');rect(x,z,w-7,d-7,'#d7cdb6');
      line(x-w*.42,z-d*.4,x+w*.42,z+d*.4,'#b6b7a3',1.8);
      line(x+w*.42,z-d*.4,x-w*.42,z+d*.4,'#b6b7a3',1.8);
      const r=Math.min(d*.33,w*.26);
      disc(x,z,r+1.8,'#ece8d2');disc(x,z,r,'#61999c');disc(x,z,r*.73,'#71a9a6');
      disc(x,z,r*.37,'#447a6c');tree(x,z,r*.39,true);
      for(const a of sides)for(let j=-1;j<=1;j++)tree(x+a*w*.4,z+j*d*.28,2.49,true);
    }
    function neighborhood(x1,x2,z1,z2){
      const w=x2-x1,d=z2-z1,x=(x1+x2)/2,z=(z1+z2)/2;
      const near=Math.abs(x)<480&&Math.abs(z)<360;
      const inner=Math.abs(z)<170&&Math.abs(x)<360;
      if(inner&&z<0&&Math.abs(z)<40&&x>156&&x<266){park(x,z,w,d);return}
      if(inner&&z< -100&&x< -270&&x>-348){park(x,z,w,d);return}
      const kind=inner?(Math.abs(z)>100?(x< -135||x>160?1:0):x<-140&&z>0?1:0):
        Math.abs(z)>330||Math.abs(x)>520?2:pick([0,0,1,2]);
      const stories=kind===2?12+Math.floor(random()*9):kind===1?8+Math.floor(random()*3):5+Math.floor(random()*2);
      const rows=Math.max(1,Math.floor(d/(kind===2?56:36)));
      const cols=Math.max(1,Math.round(w/(kind===2?44:41)));
      const dz=d/rows,dx=w/cols;
      rect(x,z,w,d,pick(['#849759','#879e6a','#859657','#91a36c']));
      rect(x,z,w-1,d-1,'#b3b1a0');rect(x,z,w-6,d-6,'#8a9d6b');
      for(let i=0;i<rows;i++){
        const cz=z1+(i+.5)*dz;
        if(i)rect(x,cz-dz/2,w,4.48,'#9a9b91');
        for(let j=0;j<cols;j++){
          const cx=x1+(j+.5)*dx;
          if(j)rect(cx-dx/2,cz,3.56,dz,'#bdbcae');
          if(inner&&x>0&&x<150&&z<0&&z>-60&&j===1){
            plaza(cx,cz,dx-4,dz-4);
          }else if(inner&&x<-122&&x>-264&&z<0&&z>-60&&j===1){
            parking(cx,cz,dx-3,22);
          }else if(inner&&z<-100&&x>150&&x<265&&i===1&&j===0){
            parking(cx,cz,dx-4,23);
          }else if(inner&&z>100&&x>10&&x<146&&i===1&&j===0){
            plaza(cx,cz,dx-6,dz-6);
          }else if(inner&&((x>0&&x<150&&z>0&&z<100&&j===1)||(z<-100&&x<0&&x>-121&&i===1&&j===0))){
            court(cx,cz);
          }else if(inner&&x<-114&&x>-270&&z>95&&i===1&&j===1){
            park(cx,cz,dx-3,dz-4);
          }else{
            const width=Math.min(dx-7,kind===2?27:35)-(near?random()*4.8:0);
            const cz2=cz+Math.min(3,dz/7)*Math.sin(j*.68+x*.17);
            const height=stories+(kind===2?Math.floor(random()*3):near?Math.round(random()*2)-1:0);
            rect(cx,cz2,width+3,kind===2?20:16,'#c1bfaf');
            const type=inner&&Math.abs(z)>100&&j===0&&i===1?1:kind;
            house(cx,cz2,width,height,type,near);
            if(inner){
              // 单元入口与组团内部的人行道，楼前穿插灌木和小片绿地。
              const sign=cz2>cz?-1:1;
              rect(cx,cz2+sign*10,2.6,7.4,'#d3cfc0');
              for(const a of sides){
                const gx=cx+a*width*.29;
                box(gx,.55,cz2+sign*8.3,width*.32,1.1,1.17,'#5c7937');
                if(random()<.64)tree(gx,cz2+sign*9.2,1.46+random()*.7,true);
              }
            }
          }
          const n=near?Math.floor(dx/5):2;
          for(const side of sides)for(let k=0;k<n;k++){
            const tx=cx+dx*((k+random()*.63)/n-.46),tz=cz+side*(dz/2-4.86+random()*1.6);
            tree(tx,tz,(near?1.8:3.9)+random()*1.83,inner&&k%2===0);
          }
        }
      }
    }
    for(let i=1;i<vr.length;i++){
      const l=vr[i-1],r=vr[i],a=l.x+l.w/2+3,b=r.x-r.w/2-3;
      for(let j=1;j<hr.length;j++){
        const n=hr[j-1],s=hr[j];
        const frontage=street=>Math.abs(street.z)===68&&a> -350&&b<350;
        const z1=n.z===-185?-174:n.z===-337?-325:n.z+(frontage(n)?26:n.w/2+3);
        const z2=s.z===-185?-244:s.z-(frontage(s)?26:s.w/2+3);
        neighborhood(a,b,z1,z2);
      }
    }
    // 内街尽头的两处小公园连接住宅与商铺，给北街较短的一排留出空隙。
    for(const i of [0,5]){
      const l=plan.roads[i],r=plan.roads[i+1],a=l.x+l.w/2+3,b=r.x-r.w/2-3;
      for(const s of sides)park((a+b)/2,-68+17*s,b-a,15.4);
    }
    const trim=['#91372b','#94502f','#236259','#664035','#485361','#a2352a'];
    for(const st of plan.avenues)st.blocks.forEach((block,i)=>{
      if(!block.length)return;
      const l=plan.roads[i],r=plan.roads[i+1],a=l.x+l.w/2+3,b=r.x-r.w/2-3;
      for(const s of sides){
        rect((a+b)/2,st.z+s*17.1,b-a,15.78,'#c3c1b5');
        rect((a+b)/2,st.z+s*22.76,b-a,4.5,'#98988c');
        for(let j=a+3;j<b-3;j+=6.16){
          rect(j-3,st.z+s*5.19,.24,1.82,'#f9f8ef');
          if(random()<.36)car(j,st.z+s*5.07);
          if(random()<.23)car(j,st.z+s*22.7);
          tree(j,st.z+s*25,1.54+random()*.83,true);
        }
      }
      for(const seg of block)for(const row of seg.rows){
        // 城市级简模也保留每铺一面阶梯山墙，与进入街段后的分隔一致。
        const tint=pick(['#515558','#565858','#585a5c','#535657']);
        for(const shop of row){
          const {x,z,side,w,last}=shop;
          const f=z-side*4.7,h=7.35+(shop.i%4===1?.37:0);
          shade(x,z,w,10.65);
          box(x,h/2,z,w-.04,h,9.52,'#f4f1ec');
          box(x,1.72,f-side*.14,w-.51,2.86,.27,'#304448');
          const sign=pick(trim);
          box(x,3.46,f-side*.22,w-.16,.96,.48,sign);
          if(random()<.61)box(x,2.92,f-side*.81,w-.45,.18,1.7,sign,-side*.22);
          box(x,5.8,z+side*4.85,.25,3.67,.26,'#a09e99');
          for(const a of sides)box(x+a*(w*.5-.23),3.61,f-side*.28,.33,7.21,.68,'#faf6f1');
          box(x,4.12,f-side*.22,w+.04,.22,1.14,'#595e59');
          for(const t of sides){
            box(x+t*w*.221,5.79,f-side*.14,w*.372,2.3,.23,'#45515a');
            box(x+t*w*.221,5.77,z+side*4.87,w*.36,2.02,.24,'#495155');
            box(x,h+.81,z+t*2.52,w+.01,.2,5.35,tint,t*.341);
            if(t<0||last){
              for(let k=0;k<3;k++){
                const px=x+t*(w/2-.18);
                box(px,h+.43+k*.82,z,.34,.92,9.58-k*2.98,'#f4f3ed');
                box(px,h+.91+k*.82,z,.43,.1,9.72-k*2.98,'#474d50');
              }
            }
          }
          box(x,h+1.79,z,w,.23,.25,'#4a4d4d');
          for(const a of sides){
            box(x,h-.16,z+a*5.03,w,.33,.26,'#46494b');
          }
          if(random()<.34)box(x-.24,h+1.3,z-side*1.83,.44,.84,.49,'#787d7b');
        }
      }
    });
    // 微弱的地面色差抑制长路面在远处产生的条纹。
    for(let k=0;k<44000;k++)rect(random()*1570-785,random()*1140-570,random()*3,random()*2,k%2?'#e5dabb17':'#142a3212');
    for(const mat of [ground,...facades])finish(mat);
    for(const [g,b] of batches){
      const mesh=new T.InstancedMesh(g,new T.MeshLambertMaterial(),b.colors.length/3);
      mesh.instanceMatrix.array.set(b.matrices);mesh.setColorAt(0,col);mesh.instanceColor.array.set(b.colors);
      mesh.castShadow=mesh.receiveShadow=true;
      world.add(mesh);
    }
    return ()=>maps.forEach(map=>map.dispose());
  }
  root.buildCityscape=build;
})(globalThis);
