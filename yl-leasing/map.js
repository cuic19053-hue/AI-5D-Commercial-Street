/* 沿街铺位索引。延用三维街段的分排与顺序，门面按阅读空间排版，不推算实测尺寸。 */
(function(){
  'use strict';
  const width=960,height=432,mid=height/2;
  const swap='matrix(0 1 1 0 0 0)';
  const defs=`<defs>
    <pattern id="map-paving" width="16" height="16" patternUnits="userSpaceOnUse">
      <path d="M0 16V0H16" fill="none" stroke="#b2c0bd" stroke-opacity=".37" stroke-width=".85"/>
    </pattern>
    <pattern id="map-empty" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
      <rect width="7" height="7" fill="#f4f6f8"/><path d="M1 0v7" stroke="#dce2e7" stroke-width="1.25"/>
    </pattern>
    <pattern id="map-crossing" width="7" height="7" patternUnits="userSpaceOnUse">
      <path d="M3.5 0v7" stroke="#fff" stroke-width="4"/>
    </pattern>
    <linearGradient id="map-blue" x2="0" y2="1">
      <stop stop-color="#1478ae"/><stop offset="1" stop-color="#075889"/>
    </linearGradient>
    <g id="map-tree">
      <circle r="14" cx="1.5" cy="2" fill="#4e7058" opacity=".15"/>
      <path d="M-13-3Q-15-10-8-11Q-4-16 2-13Q9-15 10-9Q16-6 13 0Q16 6 10 9Q8 15 1 13Q-4 16-9 11Q-15 10-13 4Q-17 1-13-3Z" fill="currentColor" stroke="#669777" stroke-width=".75"/>
      <path d="M-11 4Q-16-4-8-9Q0-17 8-8Q15-3 7 5Q-1 12-11 4Z" fill="#fff" opacity=".25"/>
      <path d="M-7-8L0 0L-4 10M-10 3L0 0L9-4M7 7L0 0L2-9M4-2L6-7M-5-5L-4-9M-6 2L-9 0M-2 6L-6 7M4 4L8 3" fill="none" stroke="#518465" stroke-opacity=".48" stroke-linecap="round" stroke-width=".85"/>
      <circle r="1.65" fill="#648669"/>
    </g>
    <g id="map-bench" stroke-linecap="round">
      <path d="M-8-4V4M8-4V4" stroke="#978a76" stroke-width="2"/>
      <path d="M-11-2H11M-11 1H11" stroke="#c89e69" stroke-width="2.1"/>
    </g>
    <path id="map-arrow" d="M-16-1.3H5V-4L17 0 5 4V1.3H-16Z" fill="white"/>
  </defs>`;
  function tree(x,y,i,size=1){
    const tone=['#a5cfaa','#89bea4','#b7d29a','#92c6a0'][i%4];
    return `<use href="#map-tree" color="${tone}" transform="translate(${x} ${y}) scale(${size}) rotate(${i*37})"/>`;
  }
  function streetPlan(length){
    const c=length/2;
    return `<rect width="${length}" height="${height}" fill="#f3f6f6"/>
      <rect y="117" width="${length}" height="198" fill="#eeefe9"/>
      <rect y="117" width="${length}" height="198" fill="url(#map-paving)"/>
      <rect y="185" width="${length}" height="62" fill="#c6d1d6"/>
      <path d="M0 189H${length}M0 243H${length}" stroke="white" stroke-width="1.3"/>
      <path d="M0 216H${c-78}M${c+78} 216H${length}" stroke="#fff" stroke-width="1.55" stroke-dasharray="15 10"/>
      <path d="M20 193h31v46H20Z M${length-51} 193h31v46h-31Z" fill="url(#map-crossing)"/>
      <use href="#map-arrow" transform="translate(${c*.53} 203) rotate(180)"/>
      <use href="#map-arrow" x="${c*1.47}" y="229"/>`;
  }
  function groupName(group){
    const first=group[0],last=group.at(-1);
    if(first.rooms){
      const start=first.unit.location.match(/^\d+/)[0],end=last.unit.location.match(/\d+(?=室$)/)[0];
      return (start===end?start:start+'–'+end)+' 室';
    }
    const block=first.block.replace(/^[南北]街/,'');
    return block?block+(/\d$/.test(block)?' 幢':' 区'):'';
  }
  // 101-102 室是联铺，不能把 101 识别成独立的楼幢。半间也要给店名预留足够位置。
  function planRow(row,length,vertical){
    const groups=[],gap=vertical?12:21;
    for(const p of row){
      const rooms=/^\d{3}.*室$/.test(p.unit.location);
      const block=rooms?'':p.block;
      const ratio=rooms?(/[-、]/.test(p.unit.location)?1.4:1):p.w<6 ? .84 : p.w>11?1.55:p.w>8?1.36:1;
      if(!groups.length||groups.at(-1)[0].block!==block)groups.push([]);
      groups.at(-1).push({...p,rooms,block,weight:vertical?1:ratio});
    }
    const spaces=gap*(groups.length-1),total=groups.flat().reduce((s,p)=>s+p.weight,0);
    const span=Math.min(vertical?102:217,(length-(vertical?24:56)-spaces)/total);
    let x=(length-spaces-span*total)/2;
    for(const group of groups){
      for(const p of group){p.x=x;p.size=span*p.weight;x+=p.size}
      x+=gap;
    }
    return groups;
  }
  function blockPlan(group,vertical,escape){
    const first=group[0],last=group.at(-1),x=first.x,w=last.x+last.size-x;
    const label=groupName(group),mid=w/2,half=label?Math.min(w/2,units(label)*7+12):0;
    const ruler=vertical?13:17;
    const guide=half&&half<w/2-7?`<path d="M0 ${ruler-3}v6m0-3H${mid-half} M${mid+half} ${ruler}H${w}m0-3v6" fill="none" stroke="#b7c7cb" stroke-width="1"/>`:'';
    const title=label?`<text class="block-label" transform="translate(${mid} ${ruler}) scale(1 ${first.side<0?1:-1}) ${vertical?'scale(1 -1)':''}" y="4.5">${escape(label)}</text>`:'';
    const y=vertical?27:34;
    // 两端的墙线与门面朝向一致。树池落在分户墙外，避开各店入口。
    const trees=group.map(p=>{
      const px=p.x-x,i=p.i+(first.side<0?0:2);
      const pair=i%3===1,bench=i%3===0;
      return `<rect x="${px-11}" y="159" width="${pair?37:22}" height="21" rx="8" fill="#bed6b2" stroke="white" stroke-width="2"/>`+
        tree(px,169,i,.88+i%3*.07)+(pair?tree(px+16,171,i+1,.68):bench?`<use href="#map-bench" x="${px+26}" y="171"/>`:'');
    }).join('');
    return `<g transform="translate(${x} ${first.side<0?0:height}) scale(1 ${-first.side})">
      ${guide}${title}
      <rect x="-2" y="${y}" width="${w+5}" height="${149-y}" rx="2" fill="#6d8589" opacity=".14"/>
      <rect x="-1.5" y="${y-1.5}" width="${w+3}" height="${146-y}" fill="#fff" stroke="#91a8ad" stroke-width="1.6"/>
      ${trees}${tree(w,169,last.i+1,.9)}
    </g>`;
  }
  function entrance(w,h,side,active){
    const c=w/2,d=10;
    return `<g transform="translate(0 ${side<0?h:0}) scale(1 ${-side})">
      <path d="M0 0H${c-d}M${c+d} 0H${w}" stroke="var(--edge)" stroke-width="4"/>
      <path d="M4 0H${c-d-3}M${c+d+3} 0H${w-4}" stroke="#fff" stroke-width="1.5"/>
      <path d="M${c-d} 0v10a10 10 0 0 0 10-10a10 10 0 0 0 10 10V0" stroke="#79949c" stroke-width="1" fill="none"/>
      <path d="M0-4v6M${w}-4v6" stroke="#7e9499" stroke-width="3"/>
      ${active?`<path d="M${c} 3l10 12h-20Z" fill="#075e96" stroke="#fff" stroke-width="1.75" stroke-linejoin="round"/>`:''}
    </g>`;
  }
  const units=s=>Array.from(s).reduce((n,c)=>n+(/[0-9., ¥-]/.test(c) ? .64 : 1),0);
  function nameLines(name,room){
    const primary=Math.min(17,Math.max(14,Math.floor(room/4)));
    const sub=name.match(/^(.+?)([（(].+[）)])$/);
    if(sub&&units(sub[1])*13<=room){
      const main={text:sub[1],size:Math.min(primary,room/units(sub[1]))};
      if(units(sub[2])*11<=room){
        return [main,{text:sub[2],size:Math.min(13,room/units(sub[2])),secondary:true}];
      }
      const note=Array.from(sub[2]),breakAt=note.findIndex(c=>/[、/+]/.test(c));
      const cut=breakAt>0?breakAt+1:Math.ceil(note.length/2);
      const lines=[note.slice(0,cut).join(''),note.slice(cut).join('')];
      if(lines.every(s=>units(s)*11<=room))return [{...main,size:13},...lines.map(text=>({text,size:11,secondary:true}))];
    }
    const chars=Array.from(name);
    if(units(name)*14<=room)return [{text:name,size:Math.min(primary,room/units(name))}];
    // 在分隔符处优先断行，括号不悬在行尾。非常长的自定义店名可在下方查看全文。
    const cuts=chars.map((c,i)=>i).slice(1).filter(i=>!/[（(]/.test(chars[i-1])&&!/[、，）)]/.test(chars[i]));
    const options=cuts.map(i=>{
      const pair=[chars.slice(0,i).join(''),chars.slice(i).join('')];
      const max=Math.max(...pair.map(units));
      const breakAt=/[（(]/.test(chars[i])||/[、/+]/.test(chars[i-1]);
      return {pair,max,score:max-(breakAt?3:0)};
    }).filter(v=>v.max*12<=room);
    if(options.length){
      const {max,pair}=options.sort((a,b)=>a.score-b.score)[0];
      return pair.map(text=>({text,size:Math.min(primary,16,room/max)}));
    }
    const step=Math.min(Math.floor(room/11),Math.ceil(chars.length/3)),lines=[];
    while(chars.length&&lines.length<3){
      let cut=step;
      if(/[（(]/.test(chars[cut-1]))cut--;
      if(/[）)]/.test(chars[cut]))cut--;
      const clip=lines.length===2&&chars.length>step;
      lines.push({text:chars.splice(0,clip?step-1:cut).join('')+(clip?'…':''),size:11});
    }
    return lines;
  }
  function lettering(w,h,id,name,value,escape){
    const room=w-10,c=w/2,lines=nameLines(name,room);
    const step=lines.length===3?15:19;
    const title=lines.map(({text,size,secondary},i)=>{
      const cy=h/2+(i-(lines.length-1)/2)*step;
      return `<tspan x="${c}" y="${cy+size*.34}" font-size="${size}"${secondary?' class="shop-subtitle"':''}>${escape(text)}</tspan>`;
    }).join('');
    const idY=lines.length===3?h*.15:h*.18;
    return `<circle cx="${c-23}" cy="${idY}" r="4.4" fill="var(--tone,var(--edge))" stroke="#fff" stroke-width="1.4"/>
      <text x="${c+6}" y="${idY+4.5}" class="shop-id">${id}</text>
      <text class="shop-name">${title}</text>
      <text x="${c}" y="${h-idY+4.5}" class="shop-area" style="font-size:${Math.min(13.5,room/units(value))}px">${escape(value)}</text>`;
  }
  function figure(db,u,metric){
    if(metric==='area')return u.area?u.area+' ㎡':'面积待核';
    const lease=Lease.current(db,u.id);
    if(!lease)return '无在租合同';
    return metric==='rent'?StreetTime.price(lease.rent):lease.end;
  }
  function drawMap(db,selected,shown,escape,view,snapshot,{vertical=false,metric='area'}={}){
    const layout=streetFrontage(Lease.segment(db,selected));
    const length=vertical?Math.max(...layout.rows.map(row=>row.length))*100+50:width;
    const blocks=layout.rows.flatMap(row=>planRow(row,length,vertical));
    const street=Lease.unit(db,selected).street;
    const back=vertical?27:34,depth=142-back;
    const shops=blocks.flat().map(({unit:u,x:start,size,side})=>{
      const pos=side<0?back:height-142;
      const [x,y,w,h]=vertical?[pos,start+1.5,depth,size-3]:[start+1.5,pos,size-3,depth];
      const t=snapshot?.items.find(x=>x.id===u.id);
      const ref=t?(t.active||t.next||t.pending||(t.base==='已到期'?t.prior:snapshot.date===Lease.DAY?u.incomplete:null)):Lease.record(db,u.id);
      const name=ref?.tenant||t?.tenant||Lease.person(db,u.id);
      const active=u.id===selected,match=shown.includes(u.id);
      const state=t?.state||Lease.status(db,u.id);
      const address=[u.id,u.location,name,state].filter(Boolean).join('　');
      const facts=[ref?.goods||u.category,Lease.areaText(u),ref?'承租人 '+(ref.lessee||'待核'):'',
        ref?.rent?(state==='已到期'?'上期月租 ':ref.signed?'月租 ':'报价 ')+StreetTime.price(ref.rent):'',
        ref?(ref.start||'待核')+' 至 '+(ref.end||'待核'):'',t?.insight?.note].filter(Boolean).join(' · ');
      const action=snapshot?'data-sp="plot" data-v="'+u.id+'"':'data-act="select"';
      return `<g transform="translate(${x} ${y})" class="shop ${active?'selected':''} ${match?'':'dimmed'}" data-status="${state}" ${action} data-id="${u.id}" role="button" tabindex="0" aria-pressed="${active}" aria-haspopup="dialog" aria-label="${escape(address+' · '+facts)}" data-address="${escape(address)}" data-facts="${escape(facts)}">
        <rect class="building" width="${w}" height="${h}"/>
        <g transform="${vertical?swap:''}">${entrance(size-3,depth,side,active)}</g>
        ${lettering(w,h,u.id,t?.insight?.value||name,figure(db,u,metric),escape)}
      </g>`;
    });
    const road=street?'永联'+street:'永联商业街';
    const box=vertical?'0 0 '+height+' '+length:view||'0 0 '+width+' '+height;
    return `<svg class="site-map" viewBox="${box}" role="group" aria-label="永联商业街铺位图" text-anchor="middle" xmlns="http://www.w3.org/2000/svg">
      ${defs}<g aria-hidden="true">
        <g transform="${vertical?swap:''}">${streetPlan(length)}${blocks.map(group=>blockPlan(group,vertical,escape)).join('')}</g>
        ${vertical?`<text class="road-title">${Array.from(road,(ch,i)=>`<tspan x="${mid}" y="${length/2+6+(i-(road.length-1)/2)*22}">${ch}</tspan>`).join('')}</text>`:
          `<text class="road-title" x="${length/2}" y="${mid+6}">${road}</text>`}
        ${vertical||snapshot?'':`<g class="road-preview" transform="translate(${length/2} ${mid})">
          <rect x="-390" y="-10" width="780" height="20" fill="#c6d1d6"/>
          <text y="5"></text></g>`}
      </g>${shops.join('')}</svg>`;
  }
  window.drawMap=Object.assign(drawMap,{mapWidth:width,mapHeight:height});
  window.bindMapReadout=function(container){
    const svg=container.querySelector('.site-map');
    const readout=container.querySelector('.map-readout');
    const selected=svg.querySelector('.selected');
    const preview=svg.querySelector('.road-preview text');
    function show(plot){
      // 在道路中线预览门牌，短屏上无需滚动，且不遮挡相邻铺位。
      if(preview){
        const address=plot?.dataset.address||'';
        preview.textContent=units(address)>46?address.slice(0,44)+'…':address;
        svg.classList.toggle('previewing',!!plot);
      }
      plot=plot||selected;
      readout.querySelector('b').textContent=plot.dataset.address;
      readout.querySelector('span').textContent=plot.dataset.facts;
    }
    for(const event of ['pointerover','focusin'])svg.addEventListener(event,ev=>show(ev.target.closest('.shop')));
    for(const event of ['pointerleave','focusout'])svg.addEventListener(event,()=>show(null));
    show(null);
  };
})();
