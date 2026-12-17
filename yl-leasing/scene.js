/* 参考南街局部航拍的离线街景。坐标为示意米数，X 沿街，Y 向上，Z 跨街。 */
(function(){
  'use strict';
  const T=window.Street3D,pi=Math.PI;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const rig=window.StreetCamera,initial=rig.defaults;
  function construct(host,onPick,cameraState,units,cinema=false,adjacent=null){
    const canvas=host.querySelector('canvas');
    const gl=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
    if(!gl||!T)return null;
    const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,preserveDrawingBuffer:true});
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    const world=new T.Scene(),cam=new T.PerspectiveCamera(32,1,.25,370);
    world.fog=new T.Fog('#c9dbec',104,270);
    const light=new T.DirectionalLight('#fff4de',2.25);
    light.position.set(-39,67,33);light.castShadow=true;
    const reach=adjacent?74:51;
    Object.assign(light.shadow.camera,{left:-reach,right:reach,top:reach-4,bottom:4-reach,far:172});
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.mapSize.set(2048,2048);light.shadow.normalBias=.027;light.shadow.bias=-.00011;
    const skyLight=new T.HemisphereLight('#e7f2ff','#ded5c9',2.04);
    world.add(light,skyLight);
    const layout=adjacent?streetFrontage.pair(units,adjacent):streetFrontage(units);
    const decor=streetDecor(world),{place,shade}=decor;
    // 静态几何合并渲染。街道、瓦面和窗格按材质分别合批，门头按街段共用纹理。
    let seed=8362;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const cube=new T.BoxGeometry(),leaf=new T.IcosahedronGeometry(.5,0),cylinder=new T.CylinderGeometry(.5,.5,1,8);
    // 共用长方体、圆柱和多面体的顶点。只给每件构件存变换矩阵和颜色。
    const m=new T.Matrix4(),p=new T.Vector3(),sc=new T.Vector3(),q=new T.Quaternion(),rot=new T.Euler(),col=new T.Color();
    const streetParts=new Map();
    let parts=streetParts;
    function shape(g,x,y,z,w,h,d,color,rx=0,ry=0,rz=0){
      if(!parts.has(g))parts.set(g,{matrix:[],colors:[]});
      const group=parts.get(g);
      m.compose(p.set(x,y,z),q.setFromEuler(rot.set(rx,ry,rz,'YXZ')),sc.set(w,h,d));
      group.matrix.push(...m.elements);
      col.set(color);group.colors.push(col.r,col.g,col.b);
    }
    const box=(...a)=>shape(cube,...a),round=(...a)=>shape(cylinder,...a),bush=(...a)=>shape(leaf,...a);
    function assemble(group){
      const objects=[];
      for(const [geo,{matrix,colors}] of group){
        const mesh=new T.InstancedMesh(geo,new T.MeshLambertMaterial(),colors.length/3);
        mesh.instanceMatrix.array.set(matrix);
        mesh.setColorAt(0,col);
        mesh.instanceColor.array.set(colors);
        mesh.castShadow=mesh.receiveShadow=true;
        objects.push(mesh);world.add(mesh);
      }
      group.clear();
      return objects;
    }
    const pick=list=>list[Math.floor(rand()*list.length)];
    const surfaces=[];
    function surface(w,h,paint){
      const tile=document.createElement('canvas');tile.width=w;tile.height=h;
      const ctx=tile.getContext('2d');
      paint(ctx);
      const map=new T.CanvasTexture(tile);
      map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
      const batch={map,ctx,xyz:[],uv:[]};
      surfaces.push(batch);
      return batch;
    }
    function panel(batch,origin,right,up,u=1,v=1,u0=0,v0=0){
      for(const k of [0,1,3,0,3,2]){
        const a=k&1,b=k>>1;
        for(let j=0;j<3;j++)batch.xyz.push(origin[j]+right[j]*a+up[j]*b);
        batch.uv.push(u0+u*a,v0+v*b);
      }
    }
    function facade(mat,x,y,z,w,h,face,u=1,v=1,v0=0){
      panel(mat,[x-face*w/2,y,z],[face*w,0,0],[0,h,0],u,v,0,v0);
    }
    function paving(mat,x,z,w,d,y,repeat){
      panel(mat,[x-w/2,y,z+d/2],[w,0,0],[0,0,-d],w/repeat,d/repeat);
    }
    function noise(ctx,intensity){
      const {width:w,height:h}=ctx.canvas;
      const img=ctx.getImageData(0,0,w,h);
      for(let i=0;i<img.data.length;i+=4){
        const tone=(rand()-.5)*intensity;
        for(let j=0;j<3;j++)img.data[i+j]+=tone;
      }
      ctx.putImageData(img,0,0);
    }
    function outdoor(name,tint){
      const batch={map:decor.texture(name,true),tint,xyz:[],uv:[]};
      surfaces.push(batch);
      return batch;
    }
    const road=outdoor('asphalt','#fffcf8'),pavingStone=outdoor('stone','#e4e4df');
    road.tint=new T.Color(road.tint).multiplyScalar(1.23);
    // 细灰瓦交错的明暗线由本地画布绘制，与白墙和深色檐口共用原版配色。
    const tiles=surface(256,256,c=>{
      for(let i=0;i<16;i++)for(let j=0;j<8;j++){
        const x=i*16,y=j*32;
        c.fillStyle=pick(['#515558','#5a5e5e','#565858','#585a5c','#535657']);c.fillRect(x,y,16,32);
        c.fillStyle='#2c3235';c.fillRect(x,y,2,32);c.fillRect(x,y+30,16,2);
        c.fillStyle='#7b7e80';c.fillRect(x+2,y,3,31);c.fillRect(x,y+29,16,1);
      }
      noise(c,18);
    });
    // 住宅单元窗、阳台栏杆、空调百叶。
    const flats=surface(512,512,c=>{
      c.fillStyle='#deded9';c.fillRect(0,0,512,512);
      for(let i=0;i<4;i++)for(let j=0;j<4;j++){
        const x=i*128,y=j*128;
        c.fillStyle='#777b7c';c.fillRect(x+7,y+4,114,117);
        c.fillStyle=pick(['#273441','#41505a','#535b5d','#303a42']);c.fillRect(x+9,y+10,110,98);
        for(let k=0;k<4;k++){
          c.fillStyle=pick(['#c2c4bf77','#e1d8c588','#19202677','#38485699']);
          c.fillRect(x+10+k*27,y+11,26,75);
          c.fillStyle='#a4aaac';c.fillRect(x+9+k*27,y+10,2,92);
        }
        c.fillStyle='#454d50';c.fillRect(x+9,y+84,110,4);
        for(let k=10;k<117;k+=6)c.fillRect(x+k,y+88,1.8,29);
        c.fillStyle='#eeeeea';c.fillRect(x,y+116,128,9);
        if(i%2){
          c.fillStyle='#a3a5a1';c.fillRect(x+70,y+90,43,24);
          c.fillStyle='#616465';for(let k=0;k<9;k++)c.fillRect(x+72,y+92+k*2,32,1);
        }
      }
      noise(c,10);
    });
    const glazing=surface(512,256,c=>{
      const g=c.createLinearGradient(0,0,0,256);
      g.addColorStop(0,'#172127');g.addColorStop(.18,'#617682');g.addColorStop(.52,'#364550');g.addColorStop(1,'#222728');
      c.fillStyle=g;c.fillRect(0,0,512,256);
      for(let i=0;i<30;i++){
        c.fillStyle=pick(['#ffffff14','#18232838','#00000015']);
        c.fillRect(rand()*512,40+rand()*120,rand()*70,235);
      }
      for(let i=0;i<5;i++){
        c.fillStyle='#d0c3a755';c.fillRect(18+i*103,54,54,3);
        c.fillStyle='#1a242c';c.fillRect(i*102,0,5,256);
        c.fillStyle='#939695';c.fillRect(i*102+5,0,2,256);
      }
      noise(c,10);
    });
    // 分开绘制沿街橱窗与楼上窗户，给店面留出纵深、货架和室内灯光。
    const display=surface(512,1280,c=>{
      c.drawImage(glazing.ctx.canvas,0,1024);
      for(let i=0;i<4;i++){
        c.save();c.translate(0,i*256);
        const tint=['#473327','#262926','#26373a','#594139'][i];
        const g=c.createLinearGradient(0,0,0,256);
        g.addColorStop(0,'#1b2325');g.addColorStop(.37,tint);g.addColorStop(1,'#14191a');
        c.fillStyle=g;c.fillRect(0,0,512,256);
        for(const side of [0,1]){
          const x=side?335:9;
          for(let shelf=0;shelf<3;shelf++){
            const y=141+shelf*38;
            c.fillStyle='#826747';c.fillRect(x,y,171,5);
            for(let j=0;j<11;j++){
              const h=8+((j*19+i*3+shelf)%22);
              c.fillStyle=['#a99c77','#874b31','#888369','#50473c','#80563c','#82623e'][(shelf*3+i+j)%6];
              c.fillRect(x+5+j*15,y-h,10,h);
            }
          }
        }
        if(i===0){
          // 茶饮铺的木格、茶罐与操作台。
          for(const x of [4,329]){
            c.fillStyle='#3a2b21';c.fillRect(x,88,179,168);
            for(let k=0;k<12;k++){
              const sx=x+6+(k%6)*28,sy=94+Math.floor(k/6)*34;
              c.fillStyle='#9d7754';c.fillRect(sx,sy,25,31);
              c.fillStyle=k%4?'#443a2c':'#d0b282';c.fillRect(sx+5,sy+7,15,23);
              c.fillStyle='#d7ad69';c.fillRect(sx+4,sy+6,17,3);
            }
            c.fillStyle='#bd8448';c.fillRect(x,176,179,5);
            for(let k=0;k<18;k++){
              c.fillStyle='#755037';c.fillRect(x+k*10,181,7,75);
            }
          }
        }else if(i===1){
          // 花房橱窗。
          for(const x of [0,340]){
            c.fillStyle='#1d302e';c.fillRect(x,93,172,163);
            for(let pot=0;pot<5;pot++){
              const sx=x+17+34*pot,sy=176+Math.cos(pot*4)*22;
              c.fillStyle=pot%2?'#d6d1b4':'#a1694d';c.fillRect(sx-14,sy+12,28,32);
              for(let k=0;k<46;k++){
                const a=k*2.4,r=Math.sqrt(k/46);
                c.fillStyle=k%4?['#405a34','#699055','#8dad6b'][k%3]:['#ecc6af','#ec8a7b','#eeb661'][pot%3];
                c.beginPath();c.ellipse(sx+Math.cos(a)*r*23,sy-15+Math.sin(a)*r*34,8,4,a,0,2*pi);c.fill();
              }
            }
          }
        }else if(i===2){
          for(const x of [0,340]){
            c.fillStyle='#463227';c.fillRect(x,89,172,167);
            for(let k=0;k<3;k++){
              c.fillStyle='#d8a067';c.fillRect(x,125+k*47,172,3);
              for(let j=0;j<5;j++){
                c.fillStyle=['#d58c46','#bd763f','#fac881'][(j+k)%3];
                c.beginPath();c.ellipse(x+18+j*33,114+k*47,14,9,0,0,2*pi);c.fill();
              }
            }
          }
        }
        c.globalAlpha=.32;
        c.drawImage(glazing.ctx.canvas,0,0);
        c.globalAlpha=1;
        for(let j=0;j<5;j++){
          const x=44+j*103,y=50+(i%2?7:21);
          c.fillStyle='#36302a';c.fillRect(x,0,2,y);
          const halo=c.createRadialGradient(x,y,3,x,y,53);
          halo.addColorStop(0,'#ffae52a8');halo.addColorStop(1,'#e49c3d00');
          c.fillStyle=halo;c.fillRect(x-54,y-54,108,108);
          c.fillStyle='#fff4bd';c.fillRect(x-11,y,22,4);
        }
        // 对街檐线和树影留在玻璃上，柜台与室内灯光仍可见。
        c.save();c.transform(1,-.06,0,1,0,35);
        for(let k=0;k<4;k++){
          c.fillStyle='#bdd6e71d';c.fillRect(k*149,19,143,82);
          for(let j=0;j<3;j++){
            c.fillStyle='#2031433a';c.fillRect(k*149+8+j*45,27,36,42);
          }
          c.fillStyle='#0f222d54';c.fillRect(k*149,80,142,12);
        }
        c.restore();
        c.fillStyle=['#8a3329','#274347','#b89964','#80817d'][i];
        c.fillRect(0,147,512,8);
        c.fillStyle='#e3dfd4';c.fillRect(0,155,512,2);
        if(i===1||i===3){
          c.fillStyle='#eed6a9';c.fillRect(34,80,48,55);
          c.fillStyle='#9e3824';c.fillRect(36,82,44,23);
          for(let line=0;line<4;line++)c.fillRect(40,110+5*line,32,2);
        }
        c.restore();
      }
    });
    // 同一铺位换租、回看时只切换橱窗图集坐标。没有生效租约时保留玻璃反光。
    let displayUV;
    function dress(shop,item){
      const style=!item.active?4:/花房|花店/.test(item.tenant)?1:/烘焙|面包/.test(item.tenant)?2:
        /茶|咖啡/.test(item.tenant)?0:3;
      if(style===shop.style)return;
      shop.style=style;
      for(let j=shop.uvStart;j<shop.uvEnd;j++){
        const top=displayUV.getY(j)*5%1>.5;
        displayUV.setY(j,(4-style+(top?.995:.005))/5);
      }
      displayUV.needsUpdate=true;
    }
    display.material=new T.MeshBasicMaterial({map:display.map,color:0xc2b7aa});
    const glass=surface(128,128,c=>{
      const light=c.createLinearGradient(0,0,0,128);
      light.addColorStop(0,'#161e24');light.addColorStop(.39,'#7e8f9c');light.addColorStop(.54,'#3e4953');light.addColorStop(1,'#17191a');
      c.fillStyle=light;c.fillRect(0,0,128,128);
      c.fillStyle='#ffffff33';c.fillRect(0,80,128,2);
    });
    glass.material=decor.glass(glass.map,.38);
    glass.material.transparent=true;glass.material.opacity=.26;glass.material.depthWrite=false;
    glazing.material=decor.glass(glazing.map,.122);
    // 竖招每铺 256 像素，两段分开绘制，避免单张纹理超过 4096 像素。
    const boards=new Map();
    for(const group of adjacent?[units,adjacent]:[units]){
      const count=group.length;
      boards.set(group[0].section,{count,signs:surface(1024,128*count,()=>{}),blades:surface(96,256*count,()=>{})});
    }
    const fronts=['#7f2727','#214344','#263340','#8c2520','#775435','#25586a','#343637','#9c381d'];
    function letter(shop,name){
      if(shop.caption===name)return;
      shop.caption=name;
      const {signs,blades}=shop.board;
      const c=signs.ctx,y=shop.i*128;
      c.save();c.translate(0,y);
      c.fillStyle=fronts[shop.i%fronts.length];c.fillRect(0,0,1024,128);
      for(let k=0;k<1024;k+=10){
        c.fillStyle='#00000019';c.fillRect(k,0,2,128);
        c.fillStyle='#ffffff0c';c.fillRect(k+2,0,1,128);
      }
      const color=shop.i%3?'#fff8df':'#ffda82';
      c.fillStyle=color;c.fillRect(10,6,1004,2);c.fillRect(10,120,1004,2);
      c.textAlign='center';c.textBaseline='middle';
      c.translate(512,64);c.scale(7.9/(shop.w-.57),1);
      c.shadowColor='#140f0cbb';c.shadowBlur=4;c.shadowOffsetY=4;
      const width=(shop.w-.75)*124;
      const seal=shop.w>5&&name.length>2;
      if(seal){
        const x=-Math.min(width*.4,68+name.length*60);
        c.strokeStyle=color;c.lineWidth=4;
        c.beginPath();c.arc(x,0,39,0,2*pi);c.stroke();
        c.font='bold 52px "Songti SC",serif';c.fillText(Array.from(name)[0],x,2);
      }
      c.font=shop.i%3?'700 86px "PingFang SC","Microsoft YaHei",sans-serif':'900 94px "Songti SC",serif';
      c.fillText(Array.from(name).join(' '),seal?42:0,2,width-(seal?165:0));
      c.restore();
      signs.map.needsUpdate=true;
      if(shop.projecting){
        const b=blades.ctx,letters=Array.from(name).slice(0,6);
        b.save();b.translate(0,shop.i*256);
        b.fillStyle=fronts[shop.i%fronts.length];b.fillRect(0,0,96,256);
        b.strokeStyle=color;b.lineWidth=2;b.strokeRect(5,5,86,246);
        b.textAlign='center';b.textBaseline='middle';b.fillStyle=color;
        const step=Math.min(65,223/Math.max(1,letters.length));
        b.font='700 '+step*.82+'px "Songti SC",serif';
        letters.forEach((v,j)=>b.fillText(v,48,128+step*(j-(letters.length-1)/2)));
        b.restore();blades.map.needsUpdate=true;
      }
    }
    // 两侧人行道、停车带和双向车道。
    const {shopRoof,shopTrim,shopWindow,residence}=streetArchitecture({box,round,panel,tiles,place,shade});
    // 街段切换时打散车位、植被和楼栋配色。回看同一街段时位置固定。
    const sectionSeed=Array.from(units[0].id).reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,0);
    seed^=sectionSeed;
    const housing=[];
    const sides=[-1,1],wall='#f4f3ed',ink='#474d50';
    function tree(x,z,r){
      const palette=pick([['#355839','#45693b','#547340','#698943'],['#304e3c','#396449','#477854','#59834f']]);
      round(x,1.48*r,z,.17*r,2.96*r,.17*r,'#776554');
      for(let j=0;j<13;j++){
        const t=j*2.4,f=r*Math.sqrt(j/12),size=r*(1.1+rand()*.75);
        bush(x+Math.cos(t)*f, (4.6-.12*j+rand()*.48)*r,z+Math.sin(t)*f,size,size*1.3,size,palette[Math.floor((12-j)/4)],t,rand(),.3);
      }
    }
    function car(x,z,s){
      const id=pick(['sedan','sedan','suv','van','sedan','suv']);
      const length=id==='van'?4.8:id==='suv'?4.55:4.52;
      const color=pick(['#eeeae6','#303741','#efefed','#b0b5bb','#edece5','#262b32','#c0c4c8']);
      place(id,x,.026,z,id==='van'?2.27:2.19,id==='van'?1.96:id==='suv'?1.815:1.51,length,s*pi/2,color);
      shade(x,.033,z,length*1.42,2.79);
      shade(x,.034,z,length*1.12,2.02);
    }
    function scooter(x,z,s,color){
      shade(x,.022,z,2.36,1);
      for(const a of sides){
        round(x+a*.56,.25,z,.49,.14,.49,'#23282c',pi/2);
        round(x+a*.56,.25,z,.28,.17,.28,'#929696',pi/2);
      }
      box(x-s*.31,.58,z,.77,.37,.41,color);
      box(x-s*.29,.82,z,.74,.14,.46,'#272c33');
      box(x,.35,z,.85,.08,.32,ink);
      box(x+s*.46,.63,z,.17,.83,.34,color,0,0,s*.18);
      box(x+s*.35,1.08,z,.08,.085,.69,ink);
      box(x+s*.47,.94,z,.14,.1,.24,'#eee8c6');
    }
    function pedestrian(x,z){
      // 步行人物沿人行道错步，手臂与对侧腿同向摆动。
      const coat=pick(['#823738','#f1eee7','#1e3545','#395172','#bc996e']);
      const pants='#2b3440',skin='#cb9f7c',hair='#282421';
      const step=Math.sin(x*2.7)*.245,dir=x%3<1?-1:1;
      shade(x,.163,z,1.13,.69);
      for(const a of sides){
        const lane=z+a*.085,d=a*step;
        const thigh=Math.atan2(d*.66,.36),shin=Math.atan2(d*.34,.399);
        round(x+d*.33,.824,lane,.162,Math.hypot(.36,d*.66)+.06,.161,pants,0,0,thigh);
        round(x+d*.83,.46,lane,.124,Math.hypot(.4,d*.34)+.04,.129,pants,0,0,shin);
        box(x+d+.045*dir,.21,lane,.245,.113,.127,'#27282a');
        box(x+d+.045*dir,.172,lane,.246,.033,.128,'#c1baae');
        const dz=z+a*.196;
        round(x-d*.22,1.336,dz,.116,.324,.112,coat,0,0,-d*1.4);
        round(x-d*.58+.034*dir,1.095,dz,.098,.26,.095,coat,0,0,-d*1.4+.28*dir);
        bush(x-d*.79+.07*dir,.95,dz,.113,.166,.108,skin);
      }
      round(x,1.184,z,.277,.49,.387,coat,0,0,-.065*dir);
      bush(x+.02*dir,1.43,z,.31,.227,.478,coat);
      round(x+.034*dir,1.544,z,.144,.16,.144,skin);
      bush(x+.049*dir,1.687,z,.242,.32,.254,skin);
      bush(x+.013*dir,1.763,z,.288,.237,.285,hair);
      if(dir<0)bush(x+.135,1.683,z,.137,.19,.199,hair);
    }
    box(0,-.32,0,1200,.5,1200,'#50643e');
    paving(road,0,0,136,12,0,8);
    for(let x=-65;x<73;x+=21.4){
      const lane=Math.sin(x)>0?2.82:-2.86;
      round(x,.004,lane,.68,.012,.68,'#3a4041');
      round(x,.012,lane,.58,.009,.58,'#606160');
      for(let j=-2;j<=2;j++)box(x,.018,lane+j*.09,.45-.025*j*j,.006,.03,'#424746');
    }
    // 近处按选铺坐标建模，路口以外的楼栋沿缓弯排布，远景不用铺位拾取或业务标记。
    const bend=x=>-.0028*Math.max(0,Math.abs(x)-68)**2;
    function boulevard(){
      const start=68;
      for(const a of sides){
        // 横向路口只在商业段以外出现。车道在接缝处保持同一标高。
        paving(road,a*66,0,7.8,48,-.008,8);
        for(let j=-5;j<=5;j++){
          box(a*60,.018,j*.87,2.5,.016,.39,'#eeeadd');
          for(const b of sides)box(a*66+j*.68,.018,b*8.1,.3,.016,2.06,'#eeeadd');
        }
        for(let i=0;i<37;i++){
          const x=a*(start+5*i),z=bend(x),dz=bend(x+5*a)-z,angle=-Math.atan(dz*a/5);
          const px=x+2.5*a,pz=z+.5*dz;
          panel(road,[x,0,z+a*6],[5*a,0,dz],[0,0,-a*12],.625,1.5,i*.625);
          box(px,.015,pz,2.25,.015,.125,'#e7b647',0,angle);
          for(const side of sides){
            box(px,.085,pz+side*7.62,5.12/Math.cos(angle),.15,3.25,'#bcbcb4',0,angle);
            box(px,.014,pz+side*3.78,5.07/Math.cos(angle),.012,.096,'#e5e3dc',0,angle);
            if(i%3===0){
              const tx=px, tz=pz+side*6.91;
              round(tx,1.55,tz,.24,3.1,.24,'#665647');
              for(let k=-1;k<=1;k++)bush(tx+k,3.72+k*.3,tz+k*.5,2.62,3.13,2.69,k?'#638247':'#749245');
            }
            if(i<19&&i%4===1){
              const c=px+side*1.2,cz=bend(c)+side*4.86;
              box(c,.62,cz,4.24,1.01,1.88,i%3?'#e9e7de':'#495870',0,angle);
              box(c,1.3,cz,2.61,.59,1.72,'#394452',0,angle);
            }
          }
        }
        // 远端按幢组织灰瓦屋脊、粉墙、门窗和树冠。低细节实体保留道路两侧的视差。
        for(let j=0;j<7;j++){
          const x=a*(81+j*22),angle=Math.atan(.0056*(x-a*68));
          for(const side of sides){
            const z=bend(x)+side*13.8,h=7.25+(j%3)*.145;
            const part=(offset,y,d,w,height,depth,color,tilt=0)=>{
              const tx=x+Math.cos(angle)*offset+Math.sin(angle)*side*d;
              const tz=z-Math.sin(angle)*offset+Math.cos(angle)*side*d;
              shape(cube,tx,y,tz,w,height,depth,color,tilt,angle,0);
            };
            part(0,h/2,0,19.25,h,9.18,wall);
            for(const k of sides){
              part(0,h+.81,k*2.52,19.55,.2,5.35,'#55585a',k*side*.341);
              for(const px of [k*9.42,k*3.15])for(let l=0;l<3;l++){
                const depth=9.88-l*2.91;
                part(px,h+.42+l*.81,0,.38,.87,depth,wall);
                part(px,h+.86+l*.81,0,.51,.11,depth+.18,ink);
              }
              part(k*9.64,1.92,0,.085,3.78,9.19,'#bdbcb3');
              part(k*9.68,4.75,1.08,.12,2.17,.77,'#65696a');
            }
            for(let k=-1;k<=1;k++){
              part(k*6.3,1.57,-4.61,5.94,2.81,.22,ink);
              part(k*6.3,3.38,-4.76,6.05,.91,.33,fronts[(j+k+3)%fronts.length]);
              for(const q of sides)part(k*6.3+q*1.5,5.42,-4.62,2.42,2.06,.23,'#60666a');
            }
            part(0,3.96,-4.99,19.35,.18,1.07,'#676967');
          }
        }
      }
    }
    boulevard();
    const cross=adjacent?layout.origin-layout.firstWidth*.34:-layout.width*.34;
    for(let x=-62;x<68;x+=5)if(Math.abs(x-cross)>2.8)box(x,.012,0,2.4,.014,.13,'#f1bd43');
    for(let j=-6;j<=6;j++)box(cross,.019,j*.87,3.2,.02,.41,'#efece2');
    for(const side of sides){
      box(0,.03,side*7.6,124,.22,3.2,'#969c98');
      paving(pavingStone,0,side*7.62,124,3.16,.15,2.38);
      box(0,.116,side*6.05,124,.11,.16,'#e1ddd2');
      box(0,.011,side*3.78,124,.016,.115,'#e6e3dc');
      for(let x=-58;x<58;x+=1.1)box(x,.174,side*6.05,.018,.01,.159,'#767973');
      for(let x=-50;x<50;x+=11.3){
        box(x,.018,side*5.8,.72,.012,.29,'#3c4245');
        for(let i=-4;i<=4;i++)box(x+i*.074,.026,side*5.8,.035,.01,.26,'#696b69');
      }
      const joints=layout.rows[side===1?1:0].map(p=>p.x-p.w/2);
      let lastTree=-Infinity;
      for(let j=-11;j<12;j++){
        const x=cross+j*6.2;
        if(!j||Math.abs(x)>56)continue;
        const z=side*4.9;
        if(j===-2||j===4){
          // 车位边的坐凳、花槽与石材基座，避开正对店铺的通行带。
          const px=x+1.7,pz=side*6.54;
          for(const a of sides){
            box(px+.77*a,.36,pz,.14,.47,.52,'#807d71');
            box(px+.77*a,.72,pz-side*.23,.09,.82,.08,ink);
          }
          for(let k=-1;k<=1;k++){
            box(px,.61,pz+k*.162,2.04,.07,.142,'#885e49');
            box(px,.95+k*.124,pz-side*.26,2.04,.095,.054,'#855a41');
          }
          shade(px,.166,pz,3.45,1.11);
        }
        if(j===3||j===-3){
          for(const k of sides)box(x,.016,z,6.47,.014,.103,'#edb638',0,k*.307);
          for(const k of sides)box(x,.016,z+k*1.015,6.14,.013,.107,'#edb638');
        }else if(rand()<.31)car(x,z,side);
        else if(j%2===0){
          scooter(x-.9,z+.37*side,side,'#2d464d');
          scooter(x+.95,z+.37*side,side,'#963b35');
        }
        box(x+3.07,.013,z,.085,.014,2.1,'#d6d5cd');
        if(j%3===0){
          round(x,.42,side*6.48,.23,.69,.23,ink);
          round(x,2.42,side*6.48,.074,4.54,.074,'#788c92');
          round(x,4.58,side*6.48,.19,.18,.19,'#536f78');
          round(x,4.7,side*6.48,.55,.13,.55,'#e3ecf2');
          round(x,4.8,side*6.48,.51,.09,.51,'#6a9ab2');
          round(x,4.87,side*6.48,.33,.07,.33,'#527489');
        }
        if(Math.abs(j)%2===1||j%4===0){
          const tx=joints.reduce((best,v)=>Math.abs(v-x-2.5)<Math.abs(best-x-2.5)?v:best,Infinity);
          const at=Math.abs(x+2.5)<layout.width/2?tx:x+2.5;
          if(at-lastTree>5){
            lastTree=at;
            box(at,.16,side*6.91,1.35,.03,1.27,'#635e4f');
            for(const a of sides){
              box(at+.684*a,.188,side*6.91,.08,.076,1.39,'#a7a49c');
              box(at,.188,side*6.91+.655*a,1.29,.076,.08,'#a7a49c');
            }
            tree(at,side*6.91,.62+rand()*.2);
            if(Math.abs(at)<29){
              for(const a of sides){
                round(at+.32*a,1.05,side*6.91,.055,1.87,.055,'#756044',0,0,a*.25);
                box(at,1.78+a*.09,side*6.91,.41,.055,.22,'#574632');
              }
            }
          }
        }
        if(rand()<.37)pedestrian(x+.88,side*(7.25+rand()*.36));
      }
      for(let k=-1;k<=1;k++){
        const x=side*(k*36+9.7);
        if(Math.abs(x-cross)>4.4)car(x,side*1.75,side);
      }
      // 商铺后方留出院落，六层住宅与远处楼群构成街道背景。
      paving(road,0,side*20.8,139,4.7,.018,9);
      paving(pavingStone,0,side*24.8,140,3.4,.022,3.1);
      // 平顶住宅前的支路绕过树带，两端与街口相接，楼栋入口处断开路缘。
      if(side===1){
        paving(road,0,27.32,139,4.38,.035,8);
        paving(pavingStone,0,30.41,139,1.84,.04,2.2);
        for(const a of sides)paving(road,66*a,24.6,7.81,5.8,.031,8);
        for(let j=-5;j<=5;j++){
          const px=j*11.23;
          box(px,.083,25.18,11.21,.145,.22,'#c3c2b6');
          box(px,.086,29.45,10.95,.14,.17,'#c3c3b8');
          if(j%3!==0){
            const px2=px+.68;
            for(const a of sides)box(px2+a*2.79,.05,26.37,.081,.014,2.12,'#e3dfd4');
            box(px2,.05,27.42,5.6,.014,.084,'#e3dfd4');
            if(j%4!==1){
              const coat=['#aa2924','#2e3442','#ebe6dc','#646061'][(j+5)%4];
              place(j%2?'sedan':'suv',px2,.05,26.4,2.00,j%2?1.51:1.73,4.5,pi/2,coat);
              shade(px2,.056,26.4,5.91,2.75);
            }
          }
          if(j%2===0){
            box(px,.33,29.97,6.05,.58,.91,'#777a71');
            for(let a=-2;a<=2;a++)bush(px+1.2*a,.87,29.97,1.77,1.23,1.41,a?'#456037':'#576641');
          }
        }
      }
      for(let j=-10;j<=10;j++){
        const x=j*6.6;
        box(x,.23,side*23.35,5.37,.38,.18,'#b0aea7');
        for(let k=-1;k<=1;k++)bush(x+k*1.65,.57,side*23.92,2.8,1.06,1.44,k?'#658442':'#78924e');
      }
      // 从人行道连续铺到背街支路，幢间保留石板小巷。
      paving(pavingStone,0,side*13.8,124,9.4,.066,2.38);
      for(let j=-13;j<=13;j++){
        tree(4.75*j+rand(),side*(23.6+rand()*1.25),1.02+rand()*.55);
        if(rand()<.38)car(j*4.75,side*19.87,side);
        for(const a of sides)place('foliage',4.75*j+a*1.18,.61,side*(24.1+.3*Math.sin(j)),1.6,.82,1.09,j,j%2?'#697e3b':'#577348');
      }
      // 每幢住宅独立设定层数和楼间距，立面分开处理楼梯间、阳台和设备井。
      // 临街一排用实体护栏和檐口，后排保留阳台进深、端墙和分层天际线。
      parts=new Map();
      const roofBatch={map:tiles.map,tint:'#e1dccc',xyz:[],uv:[]};
      function block(x,cz,floors,level,variant){
        const h=floors*3.05,f=cz-side*5.4;
        const flanks=level===2?11.8:15.7;
        const pale=(level===2?['#b2b6b4','#b4b9bd','#a3a9a8']:['#e8e7e2','#f8f7f1','#e9eae9'])[variant%3];
        const trim=['#899396','#898781','#a1a3a1'][variant%3];
        box(x,h/2,cz,flanks*2,h,10.8,pale);
        if(!level)shade(x,.055,cz-side*5.5,flanks*2.8,7.9);
        box(x,1.41,cz,flanks*2+.13,2.82,10.91,'#757b7d');
        facade(flats,x,.12,f-side*.087,flanks*2-.54,h-.16,-side,level===2?2:2.5,floors/4);
        facade(flats,x,.12,cz+side*5.49,flanks*2-.9,h-.16,side,level===2?2:2.5,floors/4);
        box(x,h+.08,cz,flanks*2+.5,.26,11.22,ink);
        for(const a of sides){
          const sx=x+a*(flanks+.09);
          // 楼梯间竖窗与端墙粉刷分缝。
          box(sx,h*.5,cz+side*2.4,.14,h,1.25,trim);
          panel(flats,[sx+a*.1,.09,cz+side*2.4+a*.49],[0,0,-a*.98],[0,h,0],.19,floors/4);
          if(level===0){
            const z=cz-side*1.69;
            for(let k=0;k<floors;k++){
              if((k+variant)%3===0||side===1){
                box(sx,k*3.05+1.7,z,.1,1.6,1.48,'#515c62');
                box(sx+a*.06,k*3.05+1.7,z,.06,1.64,.065,'#bfc0b7');
                box(sx+a*.075,k*3.05+.86,z,.19,.115,1.7,'#afaead');
              }
            }
            round(sx+a*.039,h/2,cz-side*4.69,.105,h,.105,'#a9a8a3');
          }else panel(flats,[sx,.09,cz-side*2.1+a*1.8],[0,0,-a*3.6],[0,h,0],.3,floors/4);
          for(let k=1;k<=floors;k+=level===2?3:1){
            box(sx,3.05*k-.08,cz,.12,.125,10.77,trim);
          }
        }
        if(level===2){
          // 高层组团。机房和两翼女儿墙在远眺时打破重复的平顶。
          for(const a of sides){
            const xx=x+a*7.1;
            box(xx,h/2+.7,f-side*.52,6.6,h+1.4,1.05,pale);
            facade(flats,xx,.23,f-side*1.12,5.58,h,-side,.5,floors/4);
            box(xx,h+1.34,f-side*.52,7.1,.22,1.65,trim);
          }
          for(const a of sides)box(x+a*2.91,h/2,f-side*.34,.71,h+1.1,1.25,trim);
          box(x,h+1.6,cz,8.3,3.25,6.35,wall);
          box(x,h+3.27,cz,8.88,.15,6.92,trim);
          for(const a of sides)box(x+a*3.4,h+1.6,cz-side*3.22,.43,3.61,.27,trim);
          return;
        }
        const flatTop=level===0&&side===1;
        if(flatTop){
          box(x,h+.64,cz,14.4,1.24,6.7,wall);
          for(const a of sides){
            box(x+a*15.55,h+.54,cz,.25,.91,10.79,wall);
            box(x,h+.54,cz+a*5.3,31.43,.91,.25,wall);
            box(x+a*15.88,h/2,cz-3.42,.38,h,1.15,trim);
          }
        }else for(const a of sides){
          panel(roofBatch,[x-15.85*a,h+.25,cz+a*5.6],[a*31.7,0,0],[0,1.96,-a*5.6],5,1);
          box(x,h+1.105,cz+2.8*a,31.71,.14,5.95,'#837f77',.337*a);
        }
        for(let b=-2;b<=2;b++){
          const xx=x+b*6.2;
          box(xx-2.97,h/2,f,.36,h,1.18,'#f5f4f1');
          if(b%2===0){
            for(let k=1;k<=floors;k++){
              const y=3.05*k;
              box(xx,y,f-side*.39,5.9,.2,1.73,'#e9e9e5');
              box(xx,y-.16,f-side*1.23,5.96,.11,.09,trim);
              box(xx,y-2.14,f-side*1.22,5.79,.064,.071,'#33404a');
              if(level===0&&Math.abs(x)<90){
                for(let a=-7;a<=7;a++)box(xx+.395*a,y-2.59,f-side*1.22,.034,.91,.04,'#4c555d');
                if((variant+k+b)%3===0){
                  box(xx+1.44,y-2.72,f-side*.71,1.88,.45,.58,'#93644a');
                  for(let j=-1;j<=1;j++)bush(xx+1.44+j*.58,y-2.35,f-side*.71,.8,.57,.62,'#657f43');
                }
                if((variant+k*3+b)%5===0){
                  box(xx-.91,y-.83,f-side*.81,2.98,.075,.075,'#c7cad0');
                  for(let k=0;k<3;k++)box(xx-1.8+k*.88,y-1.4,f-side*.81,.73,1.17,.07,['#c9c4b1','#555f6d','#975a55'][k]);
                }
              }
            }
            for(const a of sides)box(xx+2.8*a,h/2,f-side*.72,.34,h,1.34,pale);
          }else{
            box(xx,h/2,f-side*.37,1.21,h,1.45,'#7c8181');
            for(let k=0;k<floors;k++){
              box(xx,k*3.05+1.55,f-side*1.12,.77,2.46,.12,'#39434a');
              box(xx+1.58,3.05*k+.58,f-side*.49,1.05,.77,.51,'#b9bdb9');
              box(xx+1.49,3.05*k+.58,f-side*.76,.72,.54,.08,'#61676a');
            }
          }
          if(flatTop){
            box(xx,h/2,f-side*1.34,.42,h+.87,.32,'#eeeeec');
            if(b%2===0)box(xx,h+.55,f-side*1.2,6.11,1.12,.23,wall);
          }else if(level===0)residence(xx,cz,h,side,b);
          else if(b%2===0){
            box(xx,h+1.25,f+side*.96,4.18,2.6,3.28,pale);
            box(xx,h+1.4,f-side*.72,3.27,1.89,.15,'#414b55');
            for(const a of sides)box(xx+a*1.19,h+2.83,f+side*.75,2.69,.26,3.55,'#6c6d67',0,0,-a*.38);
          }
        }
      }
      for(let j=-3;j<=3;j++){
        const x=j*38-3;
        block(x,side*((side===1?38:33)+Math.cos(j*2.8)*1.8)+bend(x),side===1?9+Math.abs(j)%2:5+(Math.abs(j)%3?1:0),0,4+j+side);
      }
      for(let j=-4;j<=4;j++){
        const x=j*42+13;
        block(x,side*(59+Math.sin(j)*3)+bend(x),5+Math.abs(j)%2,1,6+j+side);
      }
      for(let j=-5;j<=5;j++){
        const x=j*34;
        block(x+side*5,side*(161+Math.cos(j)*11)+bend(x)*.6,10+Math.abs(j*7+side)%4,2,j+7);
        block(x+13,side*198,13+Math.abs(j+side)%4,2,6-j);
      }
      for(let j=-4;j<=4;j++){
        const x=j*39-13;
        block(x,side*(88+Math.sin(j*1.8)*3)+bend(x),6+Math.abs(j)%2,1,5-j);
      }
      for(const a of sides)for(let j=0;j<3;j++){
        const x=a*(145+j*36),z=bend(x)+side*(35+j*3);
        block(x,z,6,1,j);
      }
      // 弯道尽头是背景林带和更远的单体楼，并非又一排虚构的铺位。
      for(let j=0;j<44;j++){
        const x=(76+j*4.6)*(j%2?1:-1),z=bend(x)+side*(23+(j%4)*.82);
        for(let k=-1;k<=1;k++)bush(x+k*3.3,3.12,z+Math.sin(k+j),6.5,5.4+Math.cos(k*j),5.6,k?'#62824b':'#839755');
      }
      for(let j=-5;j<=5;j++)block(side*(237+7*Math.sin(j)),j*37+6,7+(j+6)%5,2,6+j);
      // 距镜头更近的住宅可挡住整排商铺。各侧独立成网格，为选铺保留通视。
      const buildings=assemble(parts);
      buildings.push(textured(flats),textured(roofBatch));
      housing.push({side,buildings});
      parts=streetParts;
    }
    const shops=[],proxies=[],markerHost=host.querySelector('.sp-pins');
    const solid=(color,x,y,z,w,h,d)=>{
      const mesh=new T.Mesh(cube,new T.MeshBasicMaterial({color}));
      mesh.position.set(x,y,z);mesh.scale.set(w,h,d);world.add(mesh);return mesh;
    };
    function terrace(x,side,w,i,first,last,unit){
      const z=side*13.8,face=-side,f=z+face*4.6;
      const yaw=face===1?0:pi;
      const h=7.35+(i%4===1?.37:0),rise=1.79;
      const trim=pick(['#797975','#757a7c','#98978e','#686961']);
      const bays=w>=9?2:1;
      if(unit){
        box(x,1.42,z-face*.6,w-.005,2.84,8,wall);
        box(x,(h+2.84)/2,z,w-.005,h-2.84,9.2,wall);
      }else box(x,h/2,z,w-.005,h,9.2,wall);
      box(x,.2,f,w,.23,.68,'#c0beb6');
      box(x,.31,f,w,.12,.42,'#838481');
      shade(x,.162,f+face*.25,w*1.5,1.85);
      if(unit){
        // 实际档案区有独立的店前陈设，外围接景建筑只保留低细节外壳。
        const signX=x-face*(w*.5-.88);
        if(i%3!==2){
          place('board',signX,.155,f+face*1.04,.66,1.07,.54,yaw+.26,undefined,unit.id);
          shade(signX,.166,f+face*1.04,1.05,.95,unit.id);
        }
        if(w>6&&/茶|餐|咖啡/.test(unit.category)){
          const seatX=x+face*(w*.5-1.41);
          place('cafe',seatX,.156,f+face*.94,.79,.88,1.87,yaw+pi/2,undefined,unit.id);
          shade(seatX,.16,f+face*.94,2.66,1.46,unit.id);
        }else{
          const pot=x+face*(w/2-.67);
          round(pot,.39,f+face*.78,.52,.48,.52,i%2?'#905739':ink);
          round(pot,.62,f+face*.78,.57,.09,.57,'#a08a71');
          place('foliage',pot,.94,f+face*.78,.39,.51,.39,i,'#79a34e');
          shade(pot,.166,f+face*.78,.98,.97);
        }
      }
      const uvStart=display.uv.length/2;
      for(let j=0;j<bays;j++){
        const span=w/bays,xx=x+(j-(bays-1)/2)*span;
        // 橱窗、玻璃门、店招和二层窗套。
        if(unit){
          shopWindow({id:unit.id,xx,span,f,face,i,category:unit.category});
          facade(display,xx,.35,f-face*1.18,span-.22,2.42,face,1,.198,.001);
          facade(glass,xx,.36,f+face*.09,span-.4,2.38,face);
          place('shutter',xx,.32,f+face*.49,span-.52,2.51,.32,yaw,undefined,unit.id);
        }else{
          box(xx,1.54,f,span-.31,2.63,.22,ink);
          facade(glazing,xx,.35,f+face*.134,span-.48,2.42,face);
        }
        box(xx,2.37,f+face*.17,span-.41,.07,.11,'#a1a09a');
        for(const a of sides){
          if(!unit)box(xx+a*span*.094,1.44,f+face*.19,.06,2.12,.07,'#acaea9');
          box(xx+a*.078,1.29,f+face*.21,.029,.58,.1,'#d9d4bd');
          const px=xx+a*span*.217,ww=span*.36;
          box(px,5.36,f+face*.09,ww+.24,2.14,.33,trim);
          facade(glazing,px,4.42,f+face*.267,ww,1.89,face);
          box(px,4.35,f+face*.23,ww+.25,.13,.42,'#e7e5df');
          box(px,5.85,f+face*.28,ww,.074,.06,trim);
          box(px,5.35,f+face*.28,.067,1.91,.06,'#b7b7ad');
          for(const y of [2.15,5.47]){
            if(unit&&y===5.47&&i%3===1){
              place('window',px,y-1.02,z-face*4.72,ww+.14,2.04,.32,yaw+pi);
            }
            box(px,y,z-face*4.62,ww,1.76,.08,'#777978');
            facade(glazing,px,y-.8,z-face*4.672,ww-.12,1.6,-face);
            box(px,y,z-face*4.69,.08,1.76,.065,'#c7c8be');
            box(px,y-.91,z-face*4.72,ww+.15,.1,.33,'#d2d2c9');
          }
        }
        if(i%5===3){
          box(xx,5.3,f+face*.28,.32,2.68,.24,wall);
          box(xx,6.6,f+face*.22,span-.65,.17,.47,trim);
          box(xx,6.7,f+face*.2,span-.53,.1,.54,wall);
        }
        if(i%3!==1){
          const ax=xx+face*span*.21;
          if(unit)place('aircon',ax,4.12,f+face*.59,.91,.57,.39,yaw);
          else{
            box(ax,4.39,f+face*.54,.91,.56,.35,'#beBfb7');
            round(ax,4.39,f+face*.73,.42,.05,.42,'#666a67',pi/2);
            for(let k=-2;k<=2;k++)box(ax,4.39+k*.069,f+face*.76,.39,.014,.025,'#bcbdb8');
          }
        }
        if(i%4===2){
          box(xx,4.04,f+face*.73,span-.44,.1,1.36,trim,face*.22);
          box(xx,3.89,f+face*1.38,span-.44,.14,.11,trim);
        }
      }
      for(const a of sides){
        const px=x+a*(w/2-.14);
        box(px,3.68,f+face*.17,.31,6.86,.45,wall);
        box(px,1.81,f+face*.37,.29,3.13,.13,trim);
        box(px,6.72,f+face*.18,.52,.19,.63,trim);
        box(px,7.08,f+face*.18,.61,.13,.71,wall);
      }
      box(x,3.26,f+face*.26,w-.48,1.02,.34,ink);
      if(unit){
        box(x,2.784,f+face*.47,w-.49,.06,.094,'#ccaf79');
        box(x,3.755,f+face*.47,w-.49,.08,.094,'#887759');
        for(const a of sides)box(x+a*(w/2-.27),3.27,f+face*.47,.066,1.02,.1,'#463c32');
      }
      const board=unit&&boards.get(unit.section);
      if(unit)facade(board.signs,x,2.82,f+face*.44,w-.57,.88,face,1,.98/board.count,(board.count-1-i+.01)/board.count);
      else box(x,3.27,f+face*.45,w-.55,.83,.06,fronts[i%fronts.length]);
      const projecting=unit&&(i%4===0||i%4===3);
      if(projecting){
        const px=x+face*(w/2-.36),pz=f+face*.895;
        box(px,5.37,pz,.164,2.37,.87,ink);
        for(const a of sides){
          panel(board.blades,[px+a*.086,4.235,pz+a*.412],[0,0,-a*.824],[0,2.27,0],1,.99/board.count,0,(board.count-1-i+.005)/board.count);
          box(px,5.345+a*.89,f+face*.51,.14,.1,.84,ink);
        }
      }
      box(x,3.89,f+face*.23,w,.16,.79,'#ebeae4');
      box(x,4.03,f+face*.21,w,.07,.64,trim);
      const building={x,z,w,h,rise,first,last,unit,i,face};
      shopRoof(building);
      shopTrim(building);
      if(!unit)return;
      // 按实际斜坡和挑出墙面的店招拾取，斜向点击时不穿透到相邻铺位。
      function hitArea(cx,cy,cz,dx,dy,dz,angle=0){
        const proxy=solid('#fff',cx,cy,cz,dx,dy,dz);
        proxy.visible=false;proxy.name=unit.id;proxy.rotation.x=angle;proxies.push(proxy);
      }
      hitArea(x,h/2,z,w,h,9.48);
      hitArea(x,3.26,f+face*.31,w-.46,1.01,.31);
      if(projecting)hitArea(x+face*(w/2-.36),5.37,f+face*.895,.18,2.36,.87);
      for(const a of sides)hitArea(x,h+rise/2-.064,z+a*2.52,w,.23,Math.hypot(5.04,rise),a*Math.atan2(rise,5.04));
      // 两片色膜贴合原屋面斜率，拾取仍使用实体门面与屋顶。
      const heat=sides.map(a=>{
        const tile=solid('#fff',x,h+rise/2+.037,z+a*2.52,w-.19,.012,Math.hypot(5.04,rise)-.12);
        tile.rotation.x=a*Math.atan2(rise,5.04);
        tile.material.transparent=true;tile.material.depthWrite=false;
        tile.visible=false;return tile;
      });
      const outline=solid('#00766c',x,.179,f+face*.58,w,.045,.62);
      // 轮廓贴着实体店面和屋脊。窗下的暖光随租约生效或到期渐变。
      const frame=[];
      function edge(px,py,pz,dx,dy,dz){
        const part=solid('#79f2dd',px,py,pz,dx,dy,dz);
        part.visible=false;part.material.transparent=true;part.material.depthWrite=false;
        frame.push(part);
      }
      const edgeZ=f+face*.51;
      for(const a of sides){
        edge(x+a*(w/2-.15),2.13,edgeZ,.053,3.61,.048);
        edge(x,h+.1,z+a*5.07,w,.078,.084);
        for(const slope of sides){
          edge(x+a*(w/2-.08),h+rise/2+.115,z+slope*2.52,.084,.08,Math.hypot(5.04,rise));
          frame.at(-1).rotation.x=slope*Math.atan2(rise,5.04);
        }
      }
      edge(x,3.89,edgeZ,w-.28,.062,.045);
      edge(x,.32,edgeZ,w-.28,.055,.05);
      const glow=solid('#ffce7d',x,1.54,f+face*.114,w-.5,2.37,.008);
      glow.material.transparent=true;glow.material.depthWrite=false;
      outline.material.transparent=true;outline.material.depthWrite=false;
      const pin=document.createElement('button');pin.type='button';pin.className='sp-pin';pin.dataset.plot=unit.id;
      pin.setAttribute('aria-haspopup','dialog');
      const dot=document.createElement('i'),name=document.createElement('span');pin.append(dot,name);
      pin.addEventListener('click',()=>onPick(unit.id));markerHost.append(pin);
      shops.push({id:unit.id,i,side,x,z,w,pin,name,board,heat,outline,glow,frame,projecting,uvStart,uvEnd:display.uv.length/2,
        anchor:new T.Vector3(x,h+rise+.42,z),door:new T.Vector3(x,6.99,f)});
    }
    for(const row of layout.rows){
      if(!row.length)continue;
      for(const p of row)terrace(p.x,p.side,p.w,p.i,p.first,p.last,p.unit);
      for(const a of sides){
        const p=a<0?row[0]:row.at(-1),edge=p.x+a*(p.w/2+3.2);
        tree(edge-a*1.65,p.side*15,1.33);
        const available=62-Math.abs(edge);
        let n=0;
        while((n+1)*6.35+Math.floor(n/4)*2.8<=available)n++;
        for(let j=0;j<n;j++)terrace(edge+a*(j*6.35+3.175+Math.floor(j/4)*2.8),p.side,6.35,j,
          a<0?j%4===3||j===n-1:j%4===0,a<0?j%4===0:j%4===3||j===n-1,undefined);
      }
    }
    function textured(s){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(s.xyz,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(s.uv,2));
      g.computeVertexNormals();
      const mat=s.material||new T.MeshLambertMaterial({map:s.map,color:s.tint||0xffffff});
      const object=new T.Mesh(g,mat);
      object.receiveShadow=true;world.add(object);
      s.xyz.length=s.uv.length=0;
      return object;
    }
    assemble(streetParts);
    for(const s of surfaces){
      if(!s.xyz.length)continue;
      const object=textured(s);
      if(s===display)displayUV=object.geometry.attributes.uv;
    }
    const state=Object.assign(initial(),cameraState);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const byId=new Map(shops.map(s=>[s.id,s]));
    const raycaster=new T.Raycaster(),direction=new T.Vector3();
    const cameras=host.querySelector('.sp-cameras'),scalePicker=host.querySelector('.sp-scale');
    const toggle=host.querySelector('.sp-front'),alongButton=host.querySelector('.sp-along');
    const compass=host.querySelector('.sp-compass svg');
    const preview=host.querySelector('.sp-preview');
    let width=0,height=0,frame=0,selection,activeFilter='',closed=false,reading=false;
    let directed=null;
    let rendered=null,flight=null,hovered=null,velocity=null,previous=0,quality=0;
    let leftLimit=0,bottomLimit=0,toolsLeft=0,topLimit=0,photoLimit=0;
    let drag=null,pinch=null,arranging=false;
    const pointers=new Map();
    function targetPose(){
      const target=byId.get(selection);
      if(!adjacent||state.front||state.along)return rig.pose(state,target,width,height,layout.width,reading);
      // 默认保留单段的立面比例。缩小时逐渐把相邻段纳入画面，俯视可直接看两段。
      const first=target.board===boards.get(units[0].section);
      const span=first?layout.firstWidth:layout.secondWidth;
      const origin=first?layout.origin:(span-layout.width)/2;
      return rig.blockPose(state,target,width,height,span,origin,layout.width);
    }
    function schedule(){if(!frame&&!closed)frame=requestAnimationFrame(draw)}
    function travel(duration,continuous=false){
      clearPreview();velocity=null;
      flight=rendered&&!reduced.matches&&duration?{from:rendered,start:performance.now(),duration,continuous}:null;
      host.toggleAttribute('data-flying',!!flight);
      schedule();
    }
    function bounds(){
      leftLimit=scalePicker?.offsetWidth?scalePicker.offsetLeft+scalePicker.offsetWidth+6:0;
      bottomLimit=cameras.offsetTop-5;toolsLeft=cameras.offsetLeft;
      const photo=host.querySelector('.sp-photo');
      photoLimit=photo?.offsetHeight?photo.offsetTop-4:height-6;
      const compassBox=compass.parentElement;
      topLimit=compassBox.offsetTop+compassBox.offsetHeight+4;
      if(reading){leftLimit=width;topLimit=width<=600?50:68}
    }
    function resize(){
      if(closed)return;
      width=host.clientWidth;height=host.clientHeight;
      if(!width||!height)return;
      if(cinema){schedule();return}
      clearPreview();bounds();schedule();
    }
    function lensQuality(moving){
      // 移动期间限制超采样。镜头停下后只补绘一次全分辨率。
      const ratio=Math.min(moving?1:2,Math.max(1.4,devicePixelRatio||1),Math.sqrt((moving?1120000:3100000)/(width*height)));
      if(quality===ratio&&canvas.width===Math.floor(width*ratio)&&canvas.height===Math.floor(height*ratio))return;
      quality=ratio;
      renderer.setSize(Math.max(1,Math.floor(width*ratio)),Math.max(1,Math.floor(height*ratio)),false);
    }
    function lens(time){
      const end=targetPose();
      if(!flight)return end;
      const t=(time-flight.start)/flight.duration;
      if(t<1&&!reduced.matches){
        // 连续滚动时保留首帧速度，避免触控板每个小步都重新缓入。
        const progress=flight.continuous?Math.sqrt(Math.max(0,t)):t;
        return rig.between(flight.from,end,progress);
      }
      flight=null;host.removeAttribute('data-flying');
      return end;
    }
    function draw(time){
      frame=0;
      if(!width||!height||closed||!selection||cinema&&!directed)return;
      const dt=Math.min(64,Math.max(1,time-previous));previous=time;
      if(velocity){
        const decay=Math.exp(-dt/128);
        pull(velocity.x*128*(1-decay),velocity.y*128*(1-decay),velocity.kind);
        velocity.x*=decay;velocity.y*=decay;
        if(Math.hypot(velocity.x,velocity.y)<.014)velocity=null;
      }
      const view=rendered=directed||lens(time);
      const moving=!!(velocity||flight||drag?.moved||pinch);
      if(cinema){
        // 巡街全程锁定渲染分辨率，避免停靠时重新分配帧缓冲。
        const ratio=Math.min(1.6,Math.max(1,devicePixelRatio||1),Math.sqrt(2200000/(width*height)));
        const w=Math.floor(width*ratio),h=Math.floor(height*ratio);
        if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
      }else lensQuality(moving);
      cam.aspect=width/height;
      cam.position.set(view.x,view.y,view.z);
      cam.rotation.set(-view.pitch,view.yaw,0,'YXZ');
      cam.fov=2*Math.atan(view.lens)*180/pi;
      world.fog.near=view.near;world.fog.far=view.far;
      for(const {side,buildings} of housing){
        const visible=cam.position.z*side<(side===1?29:24)||view.pitch>1.07;
        if(visible!==buildings[0].visible)renderer.shadowMap.needsUpdate=true;
        for(const object of buildings)object.visible=visible;
      }
      const changing=animateSurfaces(time);
      if(cinema)cam.setViewOffset(width,height,-width*view.dx,-height*view.dy,width,height);
      else cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      renderer.render(world,cam);
      if(cinema)return;
      if(arranging){bounds();arranging=false}
      drawPins(view);
      if(flight||velocity||changing)schedule();
    }
    function drawPins(view){
      const {yaw,front,along,zoom}=state,target=byId.get(selection),used=[];
      const close=front||along,overview=!close&&!reading&&!state.vista;
      host.classList.toggle('sp-scenic',state.vista&&!reading);
      compass.style.transform='rotate('+(-view.yaw)+'rad)';
      function markerY(x,y,w,h){
        const min=x-w<leftLimit||x+w>width-64?topLimit:5;
        const max=x+w>toolsLeft?bottomLimit:!reading&&x-w<(width>780?280:155)?photoLimit:height-6;
        return clamp(y,min+h,max-h);
      }
      function occupied(x,y,w,h){
        return used.some(r=>Math.abs(x-r.x)<w+r.w+2&&Math.abs(y-r.y)<h+r.h+2);
      }
      const compact=width<680,named=[];
      const facing=Math.cos(view.yaw);
      const overhead=overview&&view.pitch>1.1&&Math.abs(facing)>.5;
      // 按两排屋脊中点统一判断可用空间。矮屏向街道内侧排字，避开左上角工具和底部照片。
      const roofY=side=>(1-direction.set(0,target.anchor.y,side*Math.abs(target.z)).project(cam).y)*height/2;
      const nearSide=Math.sign(facing);
      const lowerLimit=Math.min(bottomLimit,photoLimit);
      const nearY=overhead?roofY(nearSide):0,farY=overhead?roofY(-nearSide):0;
      const inward=overhead&&(farY<topLimit+42||nearY>lowerLimit-42);
      const nearShift=clamp(lowerLimit-10-nearY,-20,0),farShift=clamp(topLimit+10-farY,0,20);
      // 同一镜头下先安排选中铺和本段，再处理旁边的街段。名称贴着屋脊排列，不上下找空位。
      const others=shops.filter(s=>s!==target);
      if(overview)others.sort((a,b)=>Number(b.board===target.board)-Number(a.board===target.board));
      for(const shop of [target,...others]){
        const pin=shop.pin,active=selection===shop.id;
        const pos=direction.copy(close?shop.door:shop.anchor).project(cam);
        // 返回鸟瞰时屋脊可能短暂超出画面。优先跟随门头，并将选中标记留在可操作区域内。
        if(active&&flight&&pos.y>1)pos.copy(shop.door).project(cam);
        const px=(pos.x+1)*width/2,py=(1-pos.y)*height/2+(overhead?(shop.side===nearSide?nearShift:farShift):0);
        const item=shop.item;
        if(!item)continue;
        if(!(active&&flight)&&(pos.z<0||pos.z>1||px<7||px>width-7||py<0||py>height||front&&shop.side!==target.side)){
          pin.style.visibility='hidden';continue;
        }
        pin.style.visibility='visible';
        const full=overview||active||(!compact&&width>825&&Math.abs(Math.sin(yaw))<.46)||zoom>1.4||close;
        const title=item.tenant==='店名待核'?item.address.replace(/^[南北]街/,''):item.tenant;
        const name=item.insight?.value||(item.active||item.next||item.pending?title:item.base==='空置'?'空铺':item.address.replace(/^[南北]街/,''));
        const limit=overview?10:6;
        const short=overview&&name.length>limit?name.split(/[（(【]/,1)[0].trim()||name:name;
        const label=full?(item.insight||short.length<=limit?short:short.slice(0,limit-1)+'…'):shop.id;
        if(shop.name.textContent!==label)shop.name.textContent=label;
        const inlineHalf=(full?Math.max(label.length*6.45,19):18)+17;
        let half=overview?label.length*(active?6.5:6)+(active?12:9):inlineHalf;
        let ax=clamp(px,half+3,width-half-3);
        // 斜视时统一向上，给店招和街道留出空间。
        const below=overhead&&((shop.side===nearSide)!==inward);
        const dy=overview?(below?26:-26):active?compact?-30:-22:-10;
        let ay=markerY(ax,py+dy,half,14);
        if(along&&!active&&occupied(ax,ay,11,10)){pin.style.visibility='hidden';continue}
        const faded=activeFilter&&StreetInsights.group(item)!==activeFilter;
        // 相邻同名只省略重复文字，两处门牌的状态点、预览和档案仍各自独立。
        const repeated=overview&&!item.insight&&item.active&&named.some(other=>
          other.side===shop.side&&other.board===shop.board&&Math.abs(other.i-shop.i)===1&&other.item.active?.tenant===item.tenant);
        const aligned=overview&&Math.abs(ax-px)<2&&Math.abs(ay-py-dy)<1&&Math.abs(markerY(px,py,8,8)-py)<1;
        if(active&&overview&&!aligned){
          // 靠近工具栏或画面边缘时改回行内状态点，避免引线指向别的铺位。
          half=inlineHalf;
          ax=clamp(px,half+3,width-half-3);
          ay=markerY(ax,py-22,half,16);
        }
        const dot=!active&&(occupied(ax,ay,half,13)||!overview&&compact&&zoom<1.35&&!front||
          faded||repeated||overview&&(!aligned||occupied(px,py,8,8)));
        pin.classList.toggle('roof-label',aligned&&!dot);
        pin.classList.toggle('below',below&&!dot);
        if(dot){
          ax=clamp(px,10,width-10);
          ay=markerY(ax,py,9,9);
          if(occupied(ax,ay,8,8)){
            placeDot:for(const shift of [0,18,-18,24,-24,36,-36,46,-46,56,-56,64,-64]){
              for(const dx of [0,-10,10,-20,20,-28,28]){
                const cx=clamp(px+dx,10,width-10);
                const cy=markerY(cx,py+shift,9,9);
                if(!occupied(cx,cy,8,8)){ax=cx;ay=cy;break placeDot}
              }
            }
            if(occupied(ax,ay,8,8)){pin.style.visibility='hidden';continue}
          }
        }else if(overview){
          named.push(shop);
          if(aligned)used.push({x:px,y:py,w:6,h:6});
        }
        used.push({x:ax,y:ay,w:dot?8:half,h:dot?8:13});
        pin.classList.toggle('tiny',!!dot);
        pin.style.left=ax+'px';pin.style.top=ay+'px';
      }
    }
    // 业务状态始终立即生效，动画只改变材质表现。中途反向拖时间轴时从当前画面继续。
    function tint(mesh,tone,alpha,ms){
      const mat=mesh.material;
      if(mesh.to===alpha&&mesh.tone===tone)return;
      const duration=reduced.matches||!rendered?0:ms;
      mesh.to=alpha;mesh.tone=tone;
      if(!duration){
        mat.color.set(tone);mat.opacity=alpha;mesh.visible=alpha>0;mesh.fade=null;
      }else{
        if(!mesh.visible){mat.opacity=0;mat.color.set(tone)}
        mesh.visible=true;
        mesh.fade={time:performance.now(),duration,opacity:mat.opacity,from:mat.color.clone(),to:new T.Color(tone)};
        if(!alpha)mesh.fade.to.copy(mesh.fade.from);
      }
    }
    function styling(obj){
      const x=obj.item;
      if(!x)return;
      const hot=obj===hovered,active=obj.id===selection;
      const heat=x.insight&&(!activeFilter||activeFilter===StreetInsights.group(x));
      const tone=x.insight?.tone||StreetTime.colors[x.state];
      for(const tile of obj.heat)tint(tile,heat?tone:'#69efd6',heat?(active||hot?.68:.43):hot?.21:0,hot?115:285);
      tint(obj.outline,cinema?'#8efad9':tone,cinema?(active?.76:0):active||heat?.94:0,330);
      tint(obj.glow,hot?'#fff1c0':'#ffbe6a',x.active?(hot?.24:active&&(reading||cinema)?.14:.062):0,260);
      for(const part of obj.frame)tint(part,'#74ffe3',hot?.98:reading&&active?.35:0,135);
    }
    function animateSurfaces(time){
      let more=false;
      for(const obj of shops){
        if(!obj.flash)continue;
        const phase=clamp((time-obj.flash)/510,0,1);
        if(phase===1||reduced.matches||obj.item.insight||obj===hovered){
          obj.flash=null;
          for(const tile of obj.heat)tile.to=null;
          styling(obj);
        }else{
          for(const tile of obj.heat){
            tile.visible=true;tile.fade=null;
            tile.material.color.set(StreetTime.colors[obj.item.state]);
            tile.material.opacity=Math.sin(Math.PI*phase)*.32;
          }
          more=true;
        }
      }
      for(const o of shops)for(const part of o.dynamic){
        const f=part.fade;
        if(!f)continue;
        const t=clamp((time-f.time)/f.duration,0,1),s=t*(2-t);
        part.material.color.lerpColors(f.from,f.to,s);
        part.material.opacity=f.opacity+(part.to-f.opacity)*s;
        if(t===1){part.fade=null;part.visible=part.to>0}else more=true;
      }
      return more;
    }
    function clearPreview(){
      if(!hovered)return;
      const last=hovered;hovered=null;
      last.pin.classList.remove('lit');
      preview.hidden=true;
      canvas.style.cursor='';
      styling(last);schedule();
    }
    function hover(obj,point){
      if(!obj?.item||drag||pinch||flight||velocity)return clearPreview();
      if(hovered===obj)return;
      clearPreview();hovered=obj;
      const x=obj.item;
      canvas.style.cursor='pointer';obj.pin.classList.add('lit');
      const fact=x.insight?.note||(x.overdue?'欠缴 '+StreetTime.price(x.balance):
        x.renewal?'距到期 '+x.days+' 天':x.active?'租期至 '+x.active.end:x.base);
      preview.querySelector('b').textContent=x.tenant;
      preview.querySelector('em').textContent=StreetInsights.group(x);
      preview.querySelector('small').textContent=x.address;
      preview.querySelector('span').textContent=x.shopArea?x.shopArea+'　·　点击查看档案':(x.rent!=null&&!x.insight?'月租 '+StreetTime.price(x.rent)+'　':'')+fact;
      preview.style.setProperty('--tone',x.insight?.tone||StreetTime.colors[x.state]);
      preview.hidden=false;
      const px=point?.x??parseFloat(obj.pin.style.left),py=point?.y??parseFloat(obj.pin.style.top);
      const gap=point?19:obj.pin.offsetWidth/2+11;
      const w=preview.offsetWidth,h=preview.offsetHeight,dx=px+w+gap+8<width?gap:-w-gap;
      preview.style.left=clamp(px+dx,8,width-w-8)+'px';
      preview.style.top=clamp(py-h*.68,8,height-h-8)+'px';
      styling(obj);schedule();
    }
    function hit(e){
      const box=canvas.getBoundingClientRect();
      raycaster.setFromCamera({x:(e.clientX-box.left)*2/box.width-1,y:1-(e.clientY-box.top)*2/box.height},cam);
      const hit=raycaster.intersectObjects(proxies,false)[0];
      return hit&&byId.get(hit.object.name);
    }
    for(const obj of shops){
      obj.dynamic=[...obj.frame,...obj.heat,obj.outline,obj.glow];
      obj.pin.onpointerenter=e=>{if(e.pointerType==='mouse')hover(obj)};
      obj.pin.onpointerleave=clearPreview;
      obj.pin.onfocus=()=>{if(obj.pin.matches(':focus-visible'))hover(obj)};
      obj.pin.onblur=clearPreview;
    }
    function controls(){
      if(cinema)return;
      toggle.setAttribute('aria-pressed',String(state.front));
      toggle.lastChild.textContent=reading?'正面':state.front?'回街区':'看门头';
      alongButton.setAttribute('aria-pressed',String(state.along));
      cameras.querySelector('[data-sp=vista]').setAttribute('aria-pressed',String(state.vista));
      cameras.querySelector('[data-sp=pan]').setAttribute('aria-pressed',String(state.pan));
      canvas.classList.toggle('panning',state.pan);
      arranging=true;
    }
    function update(s,id,filter){
      clearPreview();
      const changed=selection&&selection!==id;
      if(changed)Object.assign(state,{heading:1.04,tilt:.105,slide:0,lift:0,turn:0,panX:0,panZ:0});
      selection=id;activeFilter=filter;
      if(decor.occupancy(s))renderer.shadowMap.needsUpdate=true;
      for(const item of s.items){
        const obj=byId.get(item.id),active=item.id===id;
        if(obj.item&&!reduced.matches&&!item.insight&&(obj.item.state!==item.state||obj.item.tenant!==item.tenant)){
          obj.flash=performance.now();
        }
        obj.item=item;
        obj.pin.classList.toggle('chosen',active);
        obj.pin.style.setProperty('--tone',item.insight?.tone||StreetTime.colors[item.state]);
        obj.pin.setAttribute('aria-pressed',String(active));
        obj.pin.setAttribute('aria-label',item.address+'　'+item.tenant+' · '+StreetInsights.group(item)+(item.insight?' · '+item.insight.note:''));
        dress(obj,item);letter(obj,item.active?item.tenant:item.base==='空置'&&!s.future?'招租':'');
        styling(obj);
      }
      controls();
      if(cinema)return;
      if(changed&&(state.front||state.along||state.zoom!==1))travel(reading?490:370);
      else schedule();
    }
    function remember(){
      const selected=byId.get(selection);
      return {state:{...state},...rig.focusOffset(state,selected)};
    }
    function inspect(open,saved){
      if(open===reading)return;
      reading=open;
      if(open){
        if(!saved){
          const along=state.along;
          Object.assign(state,initial(),{front:!along,along});
        }
      }else{
        Object.assign(state,saved.state);
        if(saved.sameSection&&!state.front&&!state.along){
          // 缩放中心依赖当前选铺。切换档案后抵消新旧铺位的位移，恢复进入前的街区取景。
          const now=rig.focusOffset(state,byId.get(selection));
          state.panX+=saved.x-now.x;state.panZ+=saved.z-now.z;
        }
      }
      const oldHeight=height;
      controls();resize();
      // 画布铺满或收起时先保持焦距的像素尺度，再与镜头一同过渡。
      if(rendered&&oldHeight&&height)rendered={...rendered,lens:rendered.lens*clamp(height/oldHeight,.5,2.1)};
      for(const obj of shops)styling(obj);
      travel(open?725:590);
    }
    function command(k){
      const before=state.front;
      if(k==='reset')Object.assign(state,initial(),{front:reading});
      if(k==='vista')Object.assign(state,initial(),state.vista?{}:rig.vista());
      if(k==='top')Object.assign(state,initial(),{pitch:1.559,yaw:0,zoom:adjacent?rig.wideZoom:1});
      if(k==='front')Object.assign(state,initial(),{front:reading||!before});
      if(k==='along')Object.assign(state,initial(),{along:reading||!state.along});
      if(k==='in'||k==='out')zoomBy(k==='in'?1.3:1/1.3);
      if(k==='pan'){state.pan=!state.pan;controls();return}
      if(k==='left'||k==='right'){
        const step=k==='left'?-.32:.32;
        if(state.front)state.turn=clamp(state.turn+step*13*byId.get(selection).side,-13,13);
        else if(state.along)state.heading+=step;
        else state.yaw+=step;
      }
      controls();travel(['in','out','left','right'].includes(k)?265:595);
    }
    function limitPan(){
      const bound=Math.max(16,layout.width/2+3);
      state.panX=clamp(state.panX,-bound,bound);state.panZ=clamp(state.panZ,-19,19);
      state.slide=clamp(state.slide,-bound-byId.get(selection).x,bound-byId.get(selection).x);
    }
    function zoomBy(ratio,point){
      const close=state.front||state.along;
      const previousZoom=state.zoom;
      const start=targetPose();
      const min=close?.68:adjacent&&!state.vista?rig.wideZoom:1;
      const zoom=clamp(state.zoom*ratio,min,close?1.95:rig.maxZoom);
      if(zoom===state.zoom)return false;
      state.zoom=zoom;
      if(point&&!close&&zoom>=1&&previousZoom>=1){
        const x=2*point.x/width-1,y=1-2*point.y/height;
        const a=rig.ground(start,x,y,width/height),b=rig.ground(targetPose(),x,y,width/height);
        state.panX+=a.x-b.x;state.panZ+=a.z-b.z;
        limitPan();
      }
      if(!close&&zoom===min)state.panX=state.panZ=0;
      return true;
    }
    function pull(dx,dy,kind){
      const view=targetPose(),side=byId.get(selection).side;
      if(state.front){
        const unit=view.lens*27.6/height;
        state.slide+=side*dx*unit;state.lift=clamp(state.lift+dy*unit,-3.7,5.5);
      }else if(kind==='pan'){
        if(state.along)state.slide+=(side*dx+dy)*.033/state.zoom;
        else{
          const a=rig.ground(view,0,0,width/height),b=rig.ground(view,2*dx/width,-2*dy/height,width/height);
          state.panX+=a.x-b.x;state.panZ+=a.z-b.z;
        }
      }else if(state.along){
        state.heading-=dx*.0045;state.tilt=clamp(state.tilt+dy*.003,-.31,.64);
      }else{
        state.yaw-=dx*.006;state.pitch=clamp(state.pitch+dy*.005,state.vista?.06:.34,1.559);
      }
      limitPan();
    }
    function midpoint(){
      const [a,b]=[...pointers.values()];
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(3,Math.hypot(a.x-b.x,a.y-b.y))};
    }
    function local(ev){
      const box=host.getBoundingClientRect();
      return {x:ev.clientX-box.left,y:ev.clientY-box.top};
    }
    function wheel(ev){
      if(!selection||drag||pinch)return;
      const delta=ev.deltaY*(ev.deltaMode===1?16:ev.deltaMode===2?height:1);
      if(!delta)return;
      if(zoomBy(Math.exp(-clamp(delta*(ev.ctrlKey?.009:.00165),-.46,.46)),local(ev))){
        if(!flight||flight.continuous)travel(ev.ctrlKey?85:155,true);
        ev.preventDefault();
      }else if(reading||ev.ctrlKey||host.closest('.sp-expanded'))ev.preventDefault();
    }
    canvas.addEventListener('wheel',wheel,{passive:false});
    markerHost.addEventListener('wheel',wheel,{passive:false});
    canvas.oncontextmenu=ev=>ev.preventDefault();
    canvas.onpointerdown=ev=>{
      if(!selection||ev.button>2||pointers.size>=2)return;
      clearPreview();velocity=null;
      canvas.setPointerCapture(ev.pointerId);
      const point=local(ev);
      pointers.set(ev.pointerId,point);
      if(pointers.size===2){pinch=midpoint();drag=null;return}
      drag={...point,id:ev.pointerId,kind:ev.shiftKey||ev.button!==0||state.pan?'pan':'orbit',
        moved:false,click:ev.button===0,time:performance.now(),vx:0,vy:0};
    };
    canvas.onpointermove=ev=>{
      if(!pointers.has(ev.pointerId)){
        if(ev.pointerType==='mouse'&&!ev.buttons&&!flight&&!velocity)hover(hit(ev),local(ev));
        return;
      }
      const point=local(ev);
      pointers.set(ev.pointerId,point);
      if(pinch){
        const next=midpoint();
        zoomBy(next.d/pinch.d,pinch);
        pull(next.x-pinch.x,next.y-pinch.y,'pan');
        pinch=next;schedule();return;
      }
      if(!drag||drag.id!==ev.pointerId)return;
      const dx=point.x-drag.x,dy=point.y-drag.y;
      if(!drag.moved){
        if(Math.hypot(dx,dy)<(ev.pointerType==='touch'?7:4))return;
        drag.moved=true;
      }
      const now=performance.now(),elapsed=Math.max(8,now-drag.time);
      const ratio=1-Math.exp(-elapsed/24);
      drag.vx+=(dx/elapsed-drag.vx)*ratio;drag.vy+=(dy/elapsed-drag.vy)*ratio;
      drag.x=point.x;drag.y=point.y;drag.time=now;
      pull(dx,dy,drag.kind);schedule();
    };
    canvas.onpointerleave=clearPreview;
    function release(ev){
      if(!pointers.delete(ev.pointerId))return;
      const end=drag;drag=null;pinch=null;
      if(pointers.size){
        const [id,point]=pointers.entries().next().value;
        drag={...point,id,moved:true,click:false,kind:'pan',vx:0,vy:0,time:performance.now()};
      }else if(end&&ev.type==='pointerup'){
        if(end.moved){
          const speed=Math.hypot(end.vx,end.vy);
          if(!reduced.matches&&speed>.045&&performance.now()-end.time<75){
            const scale=Math.min(.86,.78/speed);
            velocity={x:end.vx*scale,y:end.vy*scale,kind:end.kind};
          }
        }else if(end.click){
          const obj=hit(ev);
          if(obj){clearPreview();onPick(obj.id)}
        }
      }
      schedule();
    }
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release;
    const observer=new ResizeObserver(resize);observer.observe(host);resize();
    decor.finish(schedule);
    function project(pose,focus,time){
      if(!cinema||closed)return;
      if(selection!==focus){
        const last=byId.get(selection);selection=focus;
        if(last)styling(last);
        const active=byId.get(focus);
        if(active)styling(active);
      }
      directed=pose;
      cancelAnimationFrame(frame);frame=0;
      draw(time);
    }
    return {update,command,inspect,state,remember,project,contains:id=>byId.has(id),destroy(){
      canvas.removeEventListener('wheel',wheel);
      markerHost.removeEventListener('wheel',wheel);
      closed=true;observer.disconnect();cancelAnimationFrame(frame);
      const buffers=new Set([cube,leaf,cylinder]);
      world.traverse(o=>{
        if(o.isInstancedMesh)o.dispose();
        if(o.geometry)buffers.add(o.geometry);
        o.material?.dispose();
      });
      for(const g of buffers)g.dispose();
      decor.dispose();
      for(const s of surfaces)if(s.ctx)s.map.dispose();
      light.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
    }};
  }
  window.buildStreet=construct;
})();

/* 全街与单铺共用同一份档案。全景保留两条商业街，不按当前选择裁去其他街段。 */
(function(root){
  'use strict';
  const T=root.Street3D,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const initial=()=>({yaw:-.265,pitch:.723,zoom:1,x:0,z:0,pan:false});
  function buildCity(host,units,saved,enter){
    const canvas=host.querySelector('canvas');
    const gl=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
    if(!T||!gl)return null;
    const plan=streetDistrict(units),byId=new Map(plan.plots.map(p=>[p.unit.id,p]));
    const world=new T.Scene(),cam=new T.PerspectiveCamera(35,1,1,2900);
    const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,preserveDrawingBuffer:true});
    world.background=new T.Color('#d7e2e6');world.fog=new T.Fog('#cddde4',935,1600);
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
    const sun=new T.DirectionalLight('#fff3db',2.86);
    sun.position.set(-510,621,325);sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-490,right:490,top:450,bottom:-450,far:1700});
    sun.shadow.camera.updateProjectionMatrix();
    const depth=Math.min(matchMedia('(max-width: 680px)').matches?2048:4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
    sun.shadow.mapSize.set(depth,depth);sun.shadow.normalBias=.18;sun.shadow.bias=-.00009;
    world.add(sun,new T.HemisphereLight('#dcecff','#d5d1cd',1.39));
    const release=buildCityscape(world,plan);
    const state=Object.assign(initial(),saved);
    const pins=host.querySelector('.sp-pins'),preview=host.querySelector('.sp-preview');
    const compass=host.querySelector('.sp-compass svg'),pan=host.querySelector('[data-sp=pan]');
    const box=new T.BoxGeometry(),m=new T.Matrix4(),color=new T.Color();
    const bands=new T.InstancedMesh(box,new T.MeshBasicMaterial(),plan.plots.length);
    bands.frustumCulled=false;world.add(bands);
    const mark=new T.Mesh(box,new T.MeshBasicMaterial({color:'#ffcc53'}));
    world.add(mark);
    const ray=new T.Raycaster(),point=new T.Vector3();
    let snapshot,selected,filter,items,hovered,frame,alive=true,w=1,h=1,gesture;
    const pointers=new Map(),listeners=new AbortController();
    const listen=(el,event,fn,opts)=>el.addEventListener(event,fn,{...opts,signal:listeners.signal});
    const labels=plan.avenues.map((st,i)=>{
      const btn=document.createElement('button');
      btn.className='city-label';btn.type='button';btn.dataset.avenue=st.street;
      btn.innerHTML='<i></i><b>'+st.street+'</b><span>'+st.sections.reduce((n,s)=>n+s.plots.length,0)+' 铺</span>';
      btn.title='进入'+st.street+'街段';
      btn.onclick=()=>{
        const target=st.sections.flatMap(s=>s.plots).find(eligible);
        if(target)enter(byId.get(selected).unit.street===st.street&&eligible(byId.get(selected))?selected:target.unit.id);
      };
      pins.append(btn);
      const section=st.sections[Math.floor(st.sections.length*(i?.65:.3))];
      return {btn,x:section.x,z:st.z,street:st.street};
    });
    const sections=plan.segments.map(s=>{
      const btn=document.createElement('button');
      btn.type='button';btn.className='city-section';btn.dataset.segment=s.id;
      btn.textContent=s.section.replace(/^.*?·\s*/,'');
      btn.title=s.section+' · '+s.plots.length+' 铺';
      btn.onclick=()=>{
        const target=s.plots.find(eligible);
        if(target)enter(target.unit.id);
      };
      pins.append(btn);
      return {...s,btn};
    });
    function clear(){
      hovered=null;preview.hidden=true;
      canvas.style.cursor=state.pan?'move':'';
    }
    function track(){
      const p=hovered||byId.get(selected);
      mark.scale.set(p.w-.36,.38,2.2);mark.position.set(p.x,9.99,p.z);
      mark.material.color.set(hovered?'#a4ffff':'#ffd35e');
    }
    function project(x,z,y=8){
      point.set(x,y,z).project(cam);
      return [(point.x+1)*w/2,(1-point.y)*h/2];
    }
    function arrange(){
      const used=[],fine=state.zoom>1.52;
      for(const {btn,x,z,street} of [...labels,...sections]){
        const minor=btn.hasAttribute('data-segment');
        if(minor!==fine||btn.disabled||snapshot.street&&street!==snapshot.street){btn.hidden=true;continue}
        const [px,py]=project(x,z,minor?12:6),half=minor?68:w<420?40:49;
        const hide=px<half||px>w-half||py<30||py>h-55||used.some(([u,v])=>Math.abs(px-u)<half*2&&Math.abs(py-v)<(w<420?30:40));
        btn.hidden=hide;
        if(!hide){
          used.push([px,py]);
          btn.style.left=px+'px';btn.style.top=py+'px';
        }
      }
    }
    function draw(){
      frame=0;if(!alive||!snapshot)return;
      const d=910,{yaw,pitch,x,z,zoom}=state,aspect=w/h;
      const cp=Math.cos(pitch),sp=Math.sin(pitch);
      cam.position.set(x+d*cp*Math.sin(yaw),6+d*sp,z+d*cp*Math.cos(yaw));
      cam.rotation.set(-pitch,yaw,0,'YXZ');cam.aspect=aspect;
      const lens=Math.max(166,plan.length*.55/aspect)/(d*zoom);
      cam.fov=2*Math.atan(lens)*180/Math.PI;
      cam.updateProjectionMatrix();cam.updateMatrixWorld();
      const ratio=Math.min(2,Math.max(1.3,devicePixelRatio||1),Math.sqrt(3300000/(w*h)));
      const width=Math.floor(w*ratio),height=Math.floor(h*ratio);
      if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);
      track();arrange();compass.style.transform='rotate('+(-yaw)+'rad)';
      renderer.render(world,cam);
    }
    function schedule(){if(alive&&!frame)frame=requestAnimationFrame(draw)}
    function resize(){
      w=Math.max(1,host.clientWidth);h=Math.max(1,host.clientHeight);schedule();
    }
    function update(s,id,group){
      const changed=selected&&id!==selected,zone=snapshot&&s.street!==snapshot.street;
      snapshot=s;selected=id;filter=group;
      items=new Map(s.items.map(item=>[item.id,item]));
      clear();
      for(const section of sections)section.btn.disabled=!section.plots.some(eligible);
      for(const {street,btn} of labels)btn.disabled=!sections.some(s=>s.street===street&&!s.btn.disabled);
      let n=0;
      for(const shop of plan.plots){
        const item=items.get(shop.unit.id);
        if(!item||filter&&StreetInsights.group(item)!==filter)continue;
        const full=!!s.layer||!!filter;
        m.makeScale(shop.w-.16,full?.36:.17,full?3.47:.94).setPosition(shop.x,full?10.07:.24,full?shop.z:shop.z-shop.side*5.76);
        bands.setMatrixAt(n,m);bands.setColorAt(n++,color.set(item.insight?.tone||StreetTime.colors[item.state]));
      }
      bands.count=n;bands.instanceMatrix.needsUpdate=true;
      if(bands.instanceColor)bands.instanceColor.needsUpdate=true;
      if(zone){
        Object.assign(state,initial());
        if(s.street){
          state.z=s.street==='北街'?-68:68;
          state.zoom=s.street==='北街'?1.32:1.04;
        }
      }else if(changed&&state.zoom>1.25){
        const shop=byId.get(id);state.x=shop.x;state.z=shop.z;
      }
      pan.setAttribute('aria-pressed',String(state.pan));schedule();
    }
    function ground(x,y,level){
      ray.setFromCamera({x:x*2/w-1,y:1-y*2/h},cam);
      const {direction:v,origin:o}=ray.ray,t=(level-o.y)/v.y;
      return {x:o.x+t*v.x,z:o.z+t*v.z};
    }
    function eligible(shop){
      const item=items.get(shop.unit.id);
      return !!item&&(!filter||StreetInsights.group(item)===filter);
    }
    function hit(pos){
      const p=ground(pos.x,pos.y,8.9);
      const shop=plan.plots.find(s=>Math.abs(s.x-p.x)<=s.w/2&&Math.abs(s.z-p.z)<5.7);
      if(shop)return eligible(shop)?shop:null;
      // 从道路或人行道进入时，选距离点击处最近的在选街段门面。
      const g=ground(pos.x,pos.y,0);
      let best=8,result=null;
      for(const s of plan.plots){
        const d=Math.hypot(Math.max(0,Math.abs(s.x-g.x)-s.w/2),s.z-s.side*6-g.z);
        if(d<best&&eligible(s)){result=s;best=d}
      }
      return result;
    }
    function hover(pos){
      const shop=hit(pos);
      if(shop===hovered)return;
      clear();hovered=shop;schedule();
      if(!shop)return;
      const item=items.get(shop.unit.id);
      preview.querySelector('b').textContent=item.tenant;
      preview.querySelector('em').textContent=StreetInsights.group(item);
      preview.querySelector('small').textContent=item.address;
      preview.querySelector('span').textContent=(item.shopArea?item.shopArea+'　·　':'')+'点击进入该铺所在街段';
      preview.style.setProperty('--tone',item.insight?.tone||StreetTime.colors[item.state]);
      preview.hidden=false;
      preview.style.left=clamp(pos.x+20,6,w-preview.offsetWidth-6)+'px';
      preview.style.top=clamp(pos.y-preview.offsetHeight-14,6,h-preview.offsetHeight-6)+'px';
      canvas.style.cursor='pointer';
    }
    function limit(){
      state.x=clamp(state.x,-380,380);state.z=clamp(state.z,-215,215);
      state.pitch=clamp(state.pitch,.56,1.56);
      clear();schedule();
    }
    function zoom(ratio,at){
      const prev=state.zoom;
      state.zoom=clamp(prev*ratio,.75,7);
      if(state.zoom===prev)return;
      const p=at?ground(at.x,at.y,6):byId.get(selected);
      const f=1-prev/state.zoom;
      state.x+=(p.x-state.x)*f;state.z+=(p.z-state.z)*f;
      if(!at&&state.zoom<=1)state.x=state.z=0;
      limit();
    }
    function command(k){
      if(k==='in'||k==='out')return zoom(k==='in'?1.45:1/1.45);
      if(k==='pan')state.pan=!state.pan;
      if(k==='top'){state.yaw=0;state.pitch=1.56}
      if(k==='reset')Object.assign(state,initial());
      if(k==='left'||k==='right')state.yaw+=k==='left'?-.32:.32;
      pan.setAttribute('aria-pressed',String(state.pan));limit();
    }
    const local=e=>{const b=canvas.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top}};
    function pinch(){
      const [a,b]=pointers.values();
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y))};
    }
    listen(canvas,'wheel',e=>{
      e.preventDefault();zoom(Math.exp(clamp(-e.deltaY*.0017,-.42,.42)),local(e));
    },{passive:false});
    listen(canvas,'contextmenu',e=>e.preventDefault());
    listen(canvas,'pointerdown',e=>{
      if(pointers.size>=2)return;
      canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,local(e));clear();schedule();
      gesture=pointers.size===2?{...pinch(),multi:true,moved:true}:{...local(e),pan:state.pan||e.shiftKey||e.button!==0};
    });
    listen(canvas,'pointermove',e=>{
      const pt=local(e);
      if(!pointers.has(e.pointerId)){if(!gesture&&e.pointerType==='mouse')hover(pt);return}
      pointers.set(e.pointerId,pt);
      if(gesture.multi){
        const next=pinch();zoom(next.d/gesture.d,next);Object.assign(gesture,next);return;
      }
      const dx=pt.x-gesture.x,dy=pt.y-gesture.y;
      if(!gesture.moved&&Math.hypot(dx,dy)<5)return;
      gesture.moved=true;
      if(gesture.pan){
        const a=ground(gesture.x,gesture.y,6),b=ground(pt.x,pt.y,6);
        state.x+=a.x-b.x;state.z+=a.z-b.z;
      }else{state.yaw-=dx*.005;state.pitch+=dy*.005}
      Object.assign(gesture,pt);limit();
    });
    function end(e){
      if(!pointers.delete(e.pointerId))return;
      const tap=!gesture.moved&&e.type==='pointerup'&&e.button===0;
      gesture=pointers.size?{...pointers.values().next().value,moved:true,pan:true}:null;
      if(tap){
        const shop=hit(local(e));
        if(shop)enter(shop.unit.id);
      }
    }
    for(const type of ['pointerup','lostpointercapture','pointercancel'])listen(canvas,type,end);
    listen(canvas,'pointerleave',()=>{clear();schedule()});
    const observer=new ResizeObserver(resize);
    observer.observe(host);resize();
    return {city:true,state,update,command,destroy(){
      alive=false;listeners.abort();observer.disconnect();cancelAnimationFrame(frame);
      release();sun.shadow.dispose();
      const geometries=new Set();
      world.traverse(obj=>{
        if(obj.isInstancedMesh)obj.dispose();
        if(obj.geometry)geometries.add(obj.geometry);
        obj.material?.dispose();
      });
      for(const g of geometries)g.dispose();
      renderer.dispose();renderer.forceContextLoss();
    }};
  }
  root.buildCity=buildCity;
})(globalThis);
