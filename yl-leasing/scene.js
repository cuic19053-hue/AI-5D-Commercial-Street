/* 参考南街局部航拍的离线街景。坐标为示意米数，X 沿街，Y 向上，Z 跨街。 */
(function(){
  'use strict';
  const T=window.Street3D,pi=Math.PI;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const initial=()=>({yaw:-.245,pitch:.57,zoom:1,front:false});
  function construct(host,onPick,cameraState,units){
    const canvas=host.querySelector('canvas');
    const gl=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
    if(!gl||!T)return null;
    const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,preserveDrawingBuffer:true});
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    const world=new T.Scene(),cam=new T.PerspectiveCamera(32,1,.25,370);
    world.background=new T.Color('#c6dff5');
    world.fog=new T.Fog('#dce8f4',116,215);
    const light=new T.DirectionalLight('#fff4de',2.25);
    light.position.set(-39,67,33);light.castShadow=true;
    Object.assign(light.shadow.camera,{left:-50,right:50,top:46,bottom:-46,far:150});
    light.shadow.mapSize.set(2048,2048);light.shadow.normalBias=.035;light.shadow.bias=-.00014;
    world.add(light,new T.HemisphereLight('#e7f2ff','#ded5c9',2.04));
    const layout=streetFrontage(units);
    // 静态几何合并渲染。街道、瓦面和窗格按材质分别合批，门头共用一张动态纹理。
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
    const road=surface(512,512,c=>{
      c.fillStyle='#65676b';c.fillRect(0,0,512,512);
      for(let i=0;i<240;i++){
        c.fillStyle=pick(['#00000005','#ffffff06']);
        c.fillRect(rand()*512,rand()*512,90,1+rand()*8);
      }
      noise(c,30);
    });
    const pavingStone=surface(256,256,c=>{
      c.fillStyle='#818686';c.fillRect(0,0,256,256);
      for(let i=0;i<8;i++)for(let j=-1;j<4;j++){
        c.fillStyle=pick(['#b3b1aa','#bcbab2','#c6c3bb','#bdbdba']);
        c.fillRect(j*64+i%2*32,i*32,63,31);
      }
      noise(c,22);
    });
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
    const display=surface(512,1024,c=>{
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
        c.globalAlpha=.6;
        c.drawImage(glazing.ctx.canvas,0,0);
        c.globalAlpha=1;
        c.fillStyle='#fbdeac';
        for(let j=0;j<5;j++)c.fillRect(24+j*103,74,39,2);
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
    const signs=surface(512,128*units.length,()=>{});
    const fronts=['#7f2727','#214344','#263340','#8c2520','#775435','#25586a','#343637','#9c381d'];
    function letter(shop,name){
      if(shop.caption===name)return;
      shop.caption=name;
      const c=signs.ctx,y=shop.i*128;
      c.fillStyle=fronts[shop.i%fronts.length];c.fillRect(0,y,512,128);
      c.fillStyle='#ffffff66';c.fillRect(8,y+9,496,2);c.fillRect(8,y+117,496,2);
      c.fillStyle=shop.i%3?'#fffbeb':'#ffda82';c.textAlign='center';c.textBaseline='middle';
      c.font='bold 76px "PingFang SC","Microsoft YaHei",sans-serif';
      c.save();c.translate(256,y+64);
      c.scale(Math.min(1,5.1/shop.w),1);
      c.fillText(name,0,0,453);
      c.restore();
      signs.map.needsUpdate=true;
    }
    // 两侧人行道、停车带和双向车道。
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
      const color=pick(['#eae9e4','#2b343c','#efefed','#87939a','#8c2929','#333539','#dadcdd']);
      box(x,.55,z,4.02,.59,1.79,color);
      box(x,.55,z,4.17,.48,1.57,color);
      box(x,.8,z,3.86,.24,1.71,color);
      box(x-.12*s,1.11,z,1.83,.51,1.57,'#21323d');
      for(const a of sides){
        box(x-.12*s+1.07*a,1.12,z,.73,.08,1.54,'#42535f',0,0,-a*.79);
        box(x-.12*s+1.05*a,.98,z,.48,.19,1.56,'#27343b');
        box(x+s*.82,.99,z+a*.93,.24,.12,.17,color);
        box(x-.08*s,1.14,z+a*.81,.085,.47,.04,color);
        box(x, .34,z+a*.88,2.4,.07,.06,ink);
        for(const b of sides){
          round(x+b*1.33,.34,z+a*.82,.65,.24,.65,'#1e2528',pi/2);
          round(x+b*1.33,.34,z+a*.95,.39,.02,.39,'#a2abb0',pi/2);
          box(x+b*2.1,.65,z+a*.61,.035,.14,.45,b===s?'#fbf5dc':'#ad2725');
        }
      }
      box(x-.12*s,1.395,z,1.74,.09,1.53,color);
      box(x+2.1*s,.48,z,.04,.17,.39,'#385a87');
    }
    function scooter(x,z,s,color){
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
      const c=pick(['#823738','#edf1e8','#1e3545','#395172','#bc996e']);
      for(const a of sides){
        box(x+a*.09,.52,z+a*.06,.13,.75,.16,'#313943',a*.16);
        box(x+a*.205,1.16,z-a*.06,.096,.53,.13,c,-a*.22);
      }
      box(x,1.16,z,.36,.61,.26,c);
      bush(x,1.61,z,.27,.32,.29,'#d1a788');
      bush(x,1.72,z,.29,.2,.31,'#2f2a25');
    }
    box(0,-.32,0,360,.5,320,'#728663');
    paving(road,0,0,300,12,0,8);
    const cross=-layout.width*.34;
    for(let x=-112;x<112;x+=5)if(Math.abs(x-cross)>2.8)box(x,.012,0,2.4,.014,.13,'#e6c259');
    for(let j=-6;j<=6;j++)box(cross,.019,j*.87,3.2,.02,.41,'#efece2');
    for(const side of sides){
      box(0,.03,side*7.6,250,.22,3.2,'#969c98');
      paving(pavingStone,0,side*7.62,250,3.16,.15,3.7);
      box(0,.116,side*6.05,250,.11,.16,'#e1ddd2');
      box(0,.011,side*3.78,250,.016,.115,'#e6e3dc');
      const joints=layout.rows[side===1?1:0].map(p=>p.x-p.w/2);
      let lastTree=-Infinity;
      for(let j=-11;j<12;j++){
        const x=cross+j*6.2;
        if(!j)continue;
        const z=side*4.9;
        if(j===3){
          for(const k of sides)box(x,.016,z,6.47,.014,.085,'#dfc768',0,k*.307);
        }else if(rand()<.57)car(x,z,side);
        else if(j%2===0){
          scooter(x-.9,z+.37*side,side,'#2d464d');
          scooter(x+.95,z+.37*side,side,'#963b35');
        }
        box(x+3.07,.013,z,.085,.014,2.1,'#d6d5cd');
        if(j%3===0){
          round(x,.42,side*6.48,.23,.69,.23,ink);
          round(x,2.42,side*6.48,.074,4.54,.074,'#788c92');
          round(x,4.7,side*6.48,.55,.13,.55,'#d4e4ef');
          round(x,4.8,side*6.48,.47,.09,.47,'#697c88');
        }
        if(j%2===side||j%4===0){
          const tx=joints.reduce((best,v)=>Math.abs(v-x-2.5)<Math.abs(best-x-2.5)?v:best,Infinity);
          const at=Math.abs(x+2.5)<layout.width/2?tx:x+2.5;
          if(at-lastTree>5){
            lastTree=at;
            box(at,.16,side*6.91,1.35,.03,1.27,'#635e4f');
            tree(at,side*6.91,.62+rand()*.2);
          }
        }
        if(rand()<.55)pedestrian(x+1.1,side*(7.35+rand()*.75));
      }
      for(let k=-3;k<=3;k++){
        const x=side*(k*20+6);
        if(Math.abs(x-cross)>3.7)car(x,side*1.9,side);
      }
      // 商铺后方留出院落，六层住宅与远处楼群构成街道背景。
      paving(road,0,side*20.8,200,4.7,.018,9);
      for(let j=-16;j<=16;j++){
        tree(4.75*j+rand(),side*(23.6+rand()*1.25),1.05+rand()*.75);
        if(rand()<.48)car(j*4.75,side*19.87,side);
      }
      const start=points.length;
      for(let row=0;row<3;row++){
        const cz=side*(32+row*25),floors=[6,7,16][row],h=floors*3.05;
        for(let j=-3;j<=3;j++){
          const x=j*38+(row%2?13:-3),f=cz-side*5.4;
          box(x,h/2,cz,31.4,h,10.8,'#e5e5e1');
          facade(flats,x,.05,f-side*.06,30.8,h,-side,3,floors/4);
          box(x,h+.08,cz,31.9,.26,11.2,ink);
          if(row>0)continue;
          for(let b=-2;b<=2;b++){
            const xx=x+b*6.2;
            box(xx-2.97,h/2,f,.36,h,.86,'#f5f4f1');
            if(b%2===0){
              for(let k=1;k<=floors;k++)box(xx,3.05*k,f,5.9,.22,1.1,'#dddcd6');
            }else{
              box(xx,h/2,f,.95,h,.76,'#7c8181');
            }
            box(xx,h+.63,cz,5.94,1.25,8.5,wall);
            for(const s of sides)box(xx,h+1.73,cz+s*2.4,6.17,.24,5.11,'#565b5d',s*.3);
            box(xx,h+2.57,cz+1,2.3,.13,2.15,'#374e5c',.44);
            round(xx,h+3.11,cz, .42,2.54,.42,'#bdc6c6',0,0,pi/2);
          }
          for(const a of sides){
            for(let k=1;k<=floors;k++)box(x+a*15.72,k*3.05,cz,.09,.16,10.75,'#899192');
          }
        }
      }
      // 距镜头更近的住宅可挡住整排商铺。各侧独立成网格，为选铺保留通视。
      const body=mesh(points.splice(start),new T.MeshLambertMaterial({vertexColors:true}),tints.splice(start));
      const windows=mesh(flats.xyz.splice(0),new T.MeshLambertMaterial({map:flats.map}),null,flats.uv.splice(0));
      housing.push({side,body,windows});
    }
    const shops=[],proxies=[],markerHost=host.querySelector('.sp-pins');
    const solid=(color,x,y,z,w,h,d)=>{
      const mesh=new T.Mesh(cube,new T.MeshBasicMaterial({color}));
      mesh.position.set(x,y,z);mesh.scale.set(w,h,d);world.add(mesh);return mesh;
    };
    function terrace(x,side,w,i,first,last,unit){
      const z=side*13.8,face=-side,f=z+face*4.6;
      const h=7.35+(i%4===1?.37:0),rise=1.79;
      const trim=pick(['#797975','#757a7c','#98978e','#686961']);
      const bays=w>=9?2:1;
      box(x,h/2,z,w-.02,h,9.2,wall);
      box(x,.2,f,w,.23,.68,'#c0beb6');
      box(x,.31,f,w,.12,.42,'#838481');
      for(let j=0;j<bays;j++){
        const span=w/bays,xx=x+(j-(bays-1)/2)*span;
        // 橱窗、玻璃门、店招和二层窗套。
        box(xx,1.54,f,span-.31,2.63,.22,ink);
        facade(display,xx,.35,f+face*.134,span-.48,2.42,face,1,.249,(i%4)*.25);
        box(xx,2.37,f+face*.17,span-.41,.07,.11,'#a1a09a');
        for(const a of sides){
          box(xx+a*span*.094,1.44,f+face*.19,.06,2.12,.07,'#acaea9');
          box(xx+a*.078,1.29,f+face*.21,.029,.58,.1,'#d9d4bd');
          const px=xx+a*span*.217,ww=span*.36;
          box(px,5.36,f+face*.09,ww+.24,2.14,.33,trim);
          facade(glazing,px,4.42,f+face*.267,ww,1.89,face);
          box(px,4.35,f+face*.23,ww+.25,.13,.42,'#e7e5df');
          box(px,5.85,f+face*.28,ww,.074,.06,trim);
          box(px,5.35,f+face*.28,.067,1.91,.06,'#b7b7ad');
          for(const y of [2.15,5.47]){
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
          box(ax,4.39,f+face*.54,.91,.56,.35,'#beBfb7');
          round(ax,4.39,f+face*.73,.42,.05,.42,'#666a67',pi/2);
          for(let k=-2;k<=2;k++)box(ax,4.39+k*.069,f+face*.76,.39,.014,.025,'#bcbdb8');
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
        if(a===-1||last){
          // 连排屋脊间的白色阶梯山墙。
          for(let k=0;k<3;k++){
            const y=h+.43+k*.82,d=9.58-k*2.98;
            box(px,y,z,.34,.92,d,wall);
            box(px,y+.48,z,.43,.1,d+.14,ink);
          }
        }
        if(a<0?first:last){
          box(x+a*w/2,3.9,z,.07,.21,9.14,trim);
          box(x+a*w/2,1.88,z,.075,3.4,.62,'#606767');
          for(let j=0;j<3;j++)for(let k=0;k<3;k++)box(x+a*w/2,5+j*.36,z+2.9+k*.31,.08,.15,.12,ink);
        }
      }
      box(x,3.26,f+face*.26,w-.48,1.02,.34,ink);
      if(unit)facade(signs,x,2.82,f+face*.44,w-.57,.88,face,1,.98/units.length,(units.length-1-i+.01)/units.length);
      else box(x,3.27,f+face*.45,w-.55,.83,.06,fronts[i%fronts.length]);
      if(i%4===0||i%4===3){
        const px=x+face*(w/2-.42);
        box(px,4.96,f+face*.63,.17,2.51,.95,'#8f2822');
        for(let k=0;k<4;k++)box(px+face*.093,4.14+k*.54,f+face*.7,.022,.29,.33,'#e6c182');
      }
      box(x,3.89,f+face*.23,w,.16,.79,'#ebeae4');
      box(x,4.03,f+face*.21,w,.07,.64,trim);
      box(x,h-.45,f+face*.12,w,.24,.49,'#deded6');
      box(x,h-.19,f+face*.13,w,.12,.57,ink);
      // 屋脊、双坡瓦面及瓦口。
      for(const a of sides){
        const slope=Math.hypot(5.04,rise);
        box(x,h+rise/2-.11,z+a*2.52,w,.2,slope,ink,a*Math.atan2(rise,5.04));
        panel(tiles,[x-w/2,h+(a===1?0:rise),z+(a===1?5.04:0)],[w,0,0],[0,a*rise,-5.04],w/2.8,2.4);
        box(x,h-.12,z+a*5.03,w,.22,.15,ink);
      }
      box(x,h+rise,z,w,.23,.25,'#4a4d4d');
      if(i%3===1){
        box(x-.24,h+rise-.49,z-side*1.83,.44,.84,.49,'#787d7b');
        box(x-.24,h+rise-.06,z-side*1.83,.53,.09,.59,ink);
      }
      if(i%5===2){
        box(x,h-.12,f+face*.2,w-.51,.9,.22,wall);
        box(x,h+.33,f+face*.23,w-.34,.13,.38,ink);
        box(x,h-.04,f+face*.34,w*.65,.27,.14,'#9a9b94');
      }
      if(!unit)return;
      const proxy=solid('#fff',x,h/2+.56,z,w,h+1.12,9.65);
      proxy.visible=false;proxy.name=unit.id;proxies.push(proxy);
      const outline=solid('#00766c',x,.179,f+face*.58,w,.045,.62);
      const pin=document.createElement('button');pin.type='button';pin.className='sp-pin';pin.dataset.plot=unit.id;
      const dot=document.createElement('i'),name=document.createElement('span');pin.append(dot,name);
      pin.addEventListener('click',()=>onPick(unit.id));markerHost.append(pin);
      shops.push({id:unit.id,i,side,x,z,w,pin,name,outline,anchor:new T.Vector3(x,h+rise+.42,z),door:new T.Vector3(x,6.99,f)});
    }
    for(const row of layout.rows){
      if(!row.length)continue;
      for(const p of row)terrace(p.x,p.side,p.w,p.i,p.first,p.last,p.unit);
      for(const a of sides){
        const p=a<0?row[0]:row.at(-1),edge=p.x+a*(p.w/2+3.2);
        tree(edge-a*1.65,p.side*15,1.33);
        for(let j=0;j<9;j++)terrace(edge+a*(j*6.5+3.25+Math.floor(j/5)*3),p.side,6.5,j,j%5===0,j%5===4);
      }
    }
    function mesh(coords,material,tints,uv){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
      if(tints)g.setAttribute('color',new T.Float32BufferAttribute(tints,3));
      if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.computeVertexNormals();
      const object=new T.Mesh(g,material);
      object.castShadow=!!tints;object.receiveShadow=true;world.add(object);
      coords.length=0;return object;
    }
    mesh(points,new T.MeshLambertMaterial({vertexColors:true}),tints);
    tints.length=0;
    for(const s of surfaces){
      if(!s.xyz.length)continue;
      mesh(s.xyz,new T.MeshLambertMaterial({map:s.map}),null,s.uv);
      s.uv.length=0;
    }
    const state=Object.assign(initial(),cameraState);
    let width=0,height=0,frame=0,selection,values,activeFilter='',moving=false,drag=null,closed=false;
    const raycaster=new T.Raycaster();
    function draw(){
      frame=0;
      if(!width||!height||closed||!selection)return;
      const {yaw,pitch,zoom,front}=state;
      const target=shops.find(s=>s.id===selection);
      cam.aspect=width/height;
      if(front){
        const {side,x,w}=target;
        const shift=Math.min(2.5,w/4)*side;
        cam.position.set(x+shift,4.5,-side*4.6);
        cam.lookAt(x,4.3,side*9.2);
        cam.fov=2*Math.atan(Math.max(5.9,(w/2+1.4)/cam.aspect)/(13.8*zoom))*180/pi;
        world.fog.near=22;world.fog.far=95;
      }else{
        const sine=Math.abs(Math.sin(yaw)),cosine=Math.abs(Math.cos(yaw));
        const span=Math.max(layout.width,25);
        const fit=Math.max((span*cosine+33*sine+6)*1.14/width,
          ((30*cosine+span*sine)*Math.sin(pitch)+10*Math.cos(pitch)+5+Math.max(0,pitch-1)*22)/height);
        const focus=1-1/zoom;
        const x=target.x*focus,z=target.z*focus,y=6.3;
        const distance=110/zoom;
        cam.position.set(x+distance*Math.sin(yaw)*Math.cos(pitch),y+distance*Math.sin(pitch),z+distance*Math.cos(yaw)*Math.cos(pitch));
        cam.lookAt(x,y,z);cam.fov=2*Math.atan(fit*height/220)*180/pi;
        world.fog.near=distance+10;world.fog.far=distance+113;
      }
      for(const {side,body,windows} of housing){
        body.visible=windows.visible=cam.position.z*side<23||pitch>1.07;
      }
      cam.updateProjectionMatrix();cam.updateMatrixWorld();
      renderer.render(world,cam);
      const used=[];
      const cameras=host.querySelector('.sp-cameras'),stamp=host.querySelector('.sp-corner');
      const leftLimit=stamp.offsetLeft+stamp.offsetWidth+6;
      const bottomLimit=cameras.offsetTop-5,toolsLeft=cameras.offsetLeft;
      const stampHeight=stamp.offsetTop+stamp.offsetHeight+8;
      function markerY(x,y,w,h){
        const min=x-w<leftLimit||x+w>width-64?stampHeight:5;
        const max=x+w>toolsLeft?bottomLimit:x-w<155?bottomLimit-35:height-6;
        return clamp(y,min+h,max-h);
      }
      function occupied(x,y,w,h){
        return used.some(r=>Math.abs(x-r.x)<w+r.w+2&&Math.abs(y-r.y)<h+r.h+2);
      }
      const compact=width<680;
      host.querySelector('.sp-compass svg').style.transform='rotate('+(front?(target.side===1?pi:0):-yaw)+'rad)';
      const toggle=host.querySelector('.sp-front');
      toggle.setAttribute('aria-pressed',String(front));
      toggle.lastChild.textContent=front?'回街区':'看门头';
      for(const shop of [...shops].sort((a,b)=>Number(b.id===selection)-Number(a.id===selection))){
        const pos=(front?shop.door:shop.anchor).clone().project(cam);
        const px=(pos.x+1)*width/2,py=(1-pos.y)*height/2;
        const pin=shop.pin,active=selection===shop.id;
        const item=values?.items.find(i=>i.id===shop.id);
        if(!item)continue;
        if(pos.z<0||pos.z>1||px<7||px>width-7||py<7||py>height||front&&shop.side!==target.side){
          pin.style.visibility='hidden';continue;
        }
        pin.style.visibility='visible';
        const full=active||(!compact&&width>825&&Math.abs(Math.sin(yaw))<.46)||zoom>1.4||front;
        const name=item.active||item.next||item.pending?item.tenant:item.address.replace(/^[南北]街/,'');
        const label=full?(name.length>6?name.slice(0,5)+'…':name):shop.id;
        if(shop.name.textContent!==label)shop.name.textContent=label;
        const half=(full?Math.max(label.length*6.45,19):18)+17;
        let ax=clamp(px,half+3,width-half-3);
        let ay=markerY(ax,py-(active?compact?30:22:10),half,14);
        const dot=!active&&(occupied(ax,ay,half,13)||compact&&zoom<1.35&&!front||activeFilter&&item.state!==activeFilter);
        if(dot){
          ax=clamp(px,10,width-10);
          ay=markerY(ax,py,9,9);
          if(occupied(ax,ay,8,8)){
            for(const shift of [18,-18,32,-32,48,-48]){
              const candidate=markerY(ax,py+shift,9,9);
              if(!occupied(ax,candidate,8,8)){ay=candidate;break}
            }
          }
        }
        used.push({x:ax,y:ay,w:dot?8:half,h:dot?8:13});
        pin.classList.toggle('tiny',!!dot);
        pin.style.left=ax+'px';pin.style.top=ay+'px';
      }
    }
    function schedule(){if(!frame&&!closed)frame=requestAnimationFrame(draw)}
    function resize(){
      width=host.clientWidth;height=host.clientHeight;
      renderer.setPixelRatio(Math.min(2,Math.max(1.4,window.devicePixelRatio||1)));
      renderer.setSize(width,height,false);schedule();
    }
    function update(s,id,filter){
      values=s;selection=id;activeFilter=filter;
      for(const item of s.items){
        const obj=shops.find(x=>x.id===item.id);
        const active=item.id===id;
        const tone=StreetTime.colors[item.state];
        obj.pin.classList.toggle('chosen',active);
        obj.pin.style.setProperty('--tone',tone);
        obj.pin.setAttribute('aria-pressed',String(active));
        obj.pin.title=item.address+'　'+item.tenant+' · '+item.state;
        obj.pin.setAttribute('aria-label',obj.pin.title);
        letter(obj,item.active?item.tenant:item.base==='空置'?'招租':'');
        obj.outline.visible=active;
        obj.outline.material.color.set(tone);
      }
      schedule();
    }
    function command(k){
      if(k==='reset')Object.assign(state,initial());
      if(k==='top')Object.assign(state,{pitch:1.559,yaw:0,zoom:1,front:false});
      if(k==='front')Object.assign(state,{front:!state.front,zoom:1});
      if(k==='in'||k==='out')state.zoom=clamp(state.zoom*(k==='in'?1.3:1/1.3),state.front ? .7 : 1,state.front?1.45:3.6);
      if(k==='left'||k==='right'){
        if(state.front)Object.assign(state,initial());
        state.yaw+=k==='left'?-.32:.32;
      }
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
      if(state.front){state.front=false;state.zoom=1}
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
      for(const s of surfaces)s.map.dispose();
      light.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
      leaf.dispose();cylinder.dispose();
    }};
  }
  window.buildStreet=construct;
})();
