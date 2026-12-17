/* 按南街照片组织连排的屋面、挑檐、住宅和后巷构件。坐标沿街为 x，face 朝向主街。 */
(function(){
  'use strict';
  window.streetArchitecture=function({box,round,panel,tiles,place,shade}){
    const pi=Math.PI,wall='#f4f3ed',slate='#555956',edge='#474d50',stone='#b7b8b0';
    // 两层白墙、深灰双坡瓦面。铺与铺共用一道阶梯山墙，幢端另封一面。
    function shopRoof({x,z,w,h,rise,first,last,i,face}){
      const f=z+face*4.6,ink=edge,sides=[-1,1];
      for(const a of sides){
        const px=x+a*(w/2-.14);
        if(a===-1||last){
          // 连排屋脊间的白色阶梯山墙。
          for(let k=0;k<3;k++){
            const y=h+.43+k*.82,d=9.58-k*2.98;
            box(px,y,z,.34,.92,d,wall);
            box(px,y+.48,z,.43,.1,d+.14,ink);
          }
        }
        if(a<0?first:last){
          box(x+a*w/2,3.9,z,.07,.21,9.14,slate);
          box(x+a*w/2,1.88,z,.075,3.4,.62,'#606767');
          for(let j=0;j<3;j++)for(let k=0;k<3;k++)box(x+a*w/2,5+j*.36,z+2.9+k*.31,.08,.15,.12,ink);
        }
      }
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
        box(x-.24,h+rise-.49,z+face*1.83,.44,.84,.49,'#787d7b');
        box(x-.24,h+rise-.06,z+face*1.83,.53,.09,.59,ink);
      }
      if(i%5===2){
        box(x,h-.12,f+face*.2,w-.51,.9,.22,wall);
        box(x,h+.33,f+face*.23,w-.34,.13,.38,ink);
        box(x,h-.04,f+face*.34,w*.65,.27,.14,'#9a9b94');
      }
    }
    function shopTrim({x,z,w,h,i,face,first,last,unit}){
      const f=z+face*4.6,back=z-face*4.6;
      if(!unit)return;
      // 分户落水管和瓦檐底下的木托，保留台阶与门扇的净空。
      const dx=x-face*(w*.5-.097);
      round(dx,3.75,f+face*.52,.089,6.55,.089,'#83887f');
      for(const y of [.8,2.42,4.37,6.26])round(dx,y,f+face*.52,.128,.059,.128,slate);
      for(let k=.63;k<w-.45;k+=.64)box(x-w/2+k,h-.31,f+face*.21,.115,.12,.63,'#56564f');
      // 背街的雨水管、窗下线脚、护栏和外机支架，转向近侧楼排也能看到。
      box(x,.51,back-face*.044,w,.85,.11,'#888b87');
      box(x,3.79,back-face*.11,w,.18,.31,stone);
      box(x,3.63,back-face*.11,w,.08,.21,slate);
      const drain=x+w*.5-.26;
      round(drain,3.6,back-face*.19,.115,7.19,.115,'#b6b9b2');
      for(let k=0;k<5;k++)round(drain,.68+1.39*k,back-face*.19,.144,.078,.144,slate);
      if(first||last||i%3===0){
        const width=Math.min(w-.8,4.9);
        const bz=back-face*.78;
        box(x,4.31,back-face*.46,width,.17,.98,'#858783');
        box(x,4.23,back-face*.51,width+.08,.12,.97,stone);
        box(x,5.31,bz,width,.075,.075,edge);
        box(x,4.58,bz,width,.05,.05,edge);
        const slats=Math.floor(width/.22);
        for(let j=0;j<=slats;j++)box(x-width/2+width*j/slats,4.85,bz,.036,.95,.036,edge);
        for(const a of [-1,1])box(x+a*width/2,5.31,back-face*.43,.055,.055,.77,edge);
        if(i%2===0)for(const a of [-1,1]){
          box(x+width*.26*a,4.58,back-face*.48,.68,.34,.36,'#785848');
          place('foliage',x+width*.26*a,4.88,back-face*.48,.45,.29,.29,a,'#799655');
        }
      }else{
        const ax=x-w*.24;
        box(ax,4.02,back-face*.22,1.13,.64,.46,'#c0c3be');
        for(let k=0;k<5;k++)box(ax-.14,3.84+.088*k,back-face*.458,.69,.041,.051,'#5b605e');
        box(ax,3.66,back-face*.21,1.27,.085,.53,slate);
      }
      shade(x,.031,back,w*1.4,2.3);
    }
    // 按首排住宅的轮廓做顶层退台、斜屋面、太阳能集热板和储水罐。
    function residence(x,cz,h,side,b){
      const f=cz-side*5.4;
      box(x,h+.41,cz,6.18,.82,7.16,wall);

      if(b%2===0){
        box(x,h+.23,f+side*.34,6.1,.48,1.57,stone);
        box(x,h+1.19,f+side*.84,3.9,2.31,2.46,wall);
        box(x,h+1.18,f-side*.42,3.15,1.89,.145,'#32404a');
        box(x,h+.62,f-side*.52,3.24,.07,.066,stone);
        box(x,h+1.89,f-side*.52,3.24,.07,.066,stone);
        box(x,h+1.2,f-side*.5,.11,2.06,.13,wall);
        for(const a of [-1,1]){
          box(x+a*1.15,h+2.69,f+side*.93,2.59,.25,3.47,edge,0,0,-a*.42);
          box(x+a*1.15,h+2.6,f-side*.86,2.63,.23,.16,wall,0,0,-a*.42);
        }
        box(x,h+2.53,f+side*.6,1.72,.88,2.4,wall);
      }
      for(const a of [-1,1]){
        const px=x+a*1.48;
        box(px,h+2.21,cz+1.28,2.1,.15,2.31,'#333d50',.56);
        for(let j=-3;j<=3;j++)box(px+j*.298,h+2.29,cz+1.32,.028,.035,2.37,'#6f7e92',.56);
        round(px,h+3,cz+.31,.42,2.27,.42,'#dbddd9',0,0,pi/2);
      }
    }
    function shopWindow({id,xx,span,f,face,i,category}){
      const pos=(x,y,d,w,h,depth,color)=>place('case',x,y,f-face*d,w,h,depth,0,color,id);
      const dark=i%3===0?'#4d372c':'#323a3c';
      // 橱窗内退，门扇、橱柜与吊灯沿街道纵深分层。
      box(xx,.31,f-face*.47,span,.13,1.34,'#776f63');
      box(xx,2.78,f-face*.42,span,.13,1.42,'#726854');
      box(xx,.41,f+face*.13,span-.36,.09,.1,dark);
      box(xx,1.46,f+face*.11,.031,2.02,.059,stone);
      box(xx,.342,f+face*.42,span*.32,.139,.39,'#97958c');
      box(xx,.23,f+face*.64,span*.36,.111,.28,'#bab8ac');
      for(const a of [-1,1]){
        const px=xx+a*span*.087;
        box(px,1.29,f+face*.16,.029,.68,.073,'#887550');
        box(xx+a*span*.26,1.28,f+face*.115,span*.215,.04,.026,'#d4c6aa');
      }
      for(const a of [-1,1]){
        const px=xx+a*span*.28;
        const w=span*.29;
        box(xx+a*(span/2-.12),1.57,f-face*.42,.26,2.58,1.33,'#605a50');
        box(xx+a*(span/2-.14),1.59,f+face*.24,.25,2.65,.21,wall);
        box(xx+a*span*.143,1.56,f+face*.148,.074,2.45,.11,dark);
        box(xx+a*span*.142,1.54,f+face*.21,.021,2.45,.025,'#d6c29e');
        pos(px,.648,.51,w,.53,.62,dark);
        pos(px,.948,.51,w+.032,.074,.69,'#bc9865');
        for(let k=0;k<3;k++){
          const tx=px+(k-1)*w*.28;
          const y=2.17+.09*(k%2);
          pos(tx,(y+2.73)/2,.47,.018,2.73-y,.018,'#322f27');
          pos(tx,y,.47,.17,.108,.156,dark);
          place('bulb',tx,y-.064,f-face*.47,.145,.12,.142,0,'#ffe5ab',id);
        }
        if(/茶|咖啡|餐/.test(category)){
          for(let k=0;k<6;k++){
            const tx=px+w*(k-2.5)*.151,ht=.178+.046*((k+i)%3);
            pos(tx,.992+ht/2,.48,.129,ht,.12,k%3?'#a96937':'#c1b8a3');
            pos(tx,1+ht,.48,.135,.022,.127,'#dfb470');
          }
        }else if(/零售/.test(category)){
          for(let k=-1;k<=1;k++){
            const tx=px+k*w*.29;
            pos(tx,1.092,.46,.23,.21,.23,k?'#a37757':'#ccb78c');
            place('foliage',tx,1.29,f-face*.46,.217,k?.18:.31,.191,k,k?'#84a950':'#658548',id);
          }
        }else{
          for(let k=0;k<7;k++){
            const ht=.19+.036*(k%4);
            pos(px+w*(k-3)*.128,.983+ht/2,.46,.11,ht,.19,['#975744','#70867f','#c1965e','#bebaac'][k%4]);
          }
        }
      }
    }
    return {shopRoof,shopTrim,shopWindow,residence};
  };
})();
