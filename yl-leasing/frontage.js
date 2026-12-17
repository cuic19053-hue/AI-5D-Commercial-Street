/* 沿街排布只用于检索。按幢分组，优先在幢间换排，不由面积推算实测面宽。 */
(function(root){
  'use strict';
  function frontage(units){
    const plots=units.map((unit,i)=>{
      const address=unit.location||unit.id;
      const block=address.match(/^(.+?\d+)(?:幢|-)/)?.[1]||(!unit.location?unit.id[0]:'');
      const span=address.match(/幢(\d+)[-、](\d+)号/);
      const count=span?Math.min(3,Number(span[2])-Number(span[1])+1):unit.id==='S-002'?2:1;
      const half=/半间|[东西]间?$/.test(address.split('及')[0])&&!/半间及.*半间/.test(address);
      const w=half?4.2:count===3?12.6:count===2?10.4:6.5;
      return {unit,block,w,i};
    });
    const gap=2.8;
    const start=(p,prev)=>!prev||p.block!==prev.block;
    function measure(row){
      let length=0;
      row.forEach((p,i)=>{
        if(i&&start(p,row[i-1]))length+=gap;
        length+=p.w;
      });
      return length;
    }
    let best=Infinity,split=1;
    for(let i=1;i<plots.length;i++){
      const penalty=plots[i].block&&!start(plots[i],plots[i-1])?18:0;
      const score=Math.abs(measure(plots.slice(0,i))-measure(plots.slice(i)))+penalty;
      if(score<best){best=score;split=i}
    }
    const rows=[plots.slice(0,split),plots.slice(split)];
    const width=Math.max(...rows.map(measure));
    rows.forEach((row,r)=>{
      let x=-measure(row)/2;
      row.forEach((p,i)=>{
        p.first=start(p,row[i-1]);
        p.last=start(p,row[i+1]);
        if(i&&p.first)x+=gap;
        p.x=x+p.w/2;p.side=r?1:-1;
        x+=p.w;
      });
    });
    return {plots,rows,width};
  }
  // 街段视图在同一街口内并排展示相邻两段。保留各段原有的分排、幢间距和店招序号。
  function pair(first,next){
    const a=frontage(first),b=frontage(next),gap=4;
    const width=a.width+b.width+gap,origin=(b.width+gap)/2;
    for(const p of a.plots)p.x+=origin;
    // 将相邻段的两排门面靠街口排齐，避免短排一侧的巷子断开整片店面。
    for(const row of b.rows){
      if(!row.length)continue;
      const end=row.at(-1),offset=origin-a.width/2-gap-end.x-end.w/2;
      for(const p of row)p.x+=offset;
    }
    const rows=a.rows.map((row,i)=>[...b.rows[i],...row]);
    return {rows,plots:rows.flat(),width,origin,firstWidth:a.width,secondWidth:b.width};
  }
  // 街区示意布局。横向沿街，负 Z 为北。
  const space=5;
  const span=group=>group.reduce((w,s)=>w+s.width+space,0)-space;
  function district(units){
    const groups=new Map();
    for(const u of units){
      if(!groups.has(u.section))groups.set(u.section,[]);
      groups.get(u.section).push(u);
    }
    const segments=Array.from(groups.values(),list=>{
      const {id,street,section}=list[0];
      return {id,street,section,...frontage(list)};
    });
    // 两条街的幢数不同。以路口分组，先取较宽的一侧，再给另一侧留出街角绿地。
    const avenues=[{street:'北街',z:-68,counts:[0,2,2,2,2,0]},{street:'南街',z:68,counts:[1,3,2,3,2,2]}];
    for(const street of avenues){
      street.sections=segments.filter(s=>s.street===street.street);
      let start=0;
      street.blocks=street.counts.map((n,i)=>{
        const list=street.sections.slice(start,i===street.counts.length-1?undefined:start+n);
        start+=n;return list;
      });
    }
    const roads=[16,12,16,28,16,12,16].map((w,i)=>({w,i,x:0}));
    for(let i=1;i<roads.length;i++){
      const a=roads[i-1],b=roads[i];
      b.x=a.x+(a.w+b.w)/2+10+Math.max(52,...avenues.map(st=>span(st.blocks[i-1])));
    }
    const length=roads.at(-1).x;
    for(const a of roads)a.x-=length/2;
    const plots=[];
    for(const st of avenues)st.blocks.forEach((block,i)=>{
      const left=roads[i].x+roads[i].w/2,right=roads[i+1].x-roads[i+1].w/2;
      const gap=block.length>1?Math.min(12,space+(right-left-span(block)-10)/block.length):0;
      let x=(left+right-span(block)-(block.length-1)*(gap-space))/2;
      for(const s of block){
        s.x=x+s.width/2;s.z=st.z;
        for(const p of s.plots){
          p.x+=s.x;p.z=s.z+14.3*p.side;
          p.section=s.id;
          plots.push(p);
        }
        x+=s.width+gap;
      }
    });
    return {segments,avenues,roads,plots,length};
  }
  frontage.pair=pair;
  root.streetFrontage=frontage;
  root.streetDistrict=district;
  if(typeof module!=='undefined'){
    module.exports=frontage;
    module.exports.district=district;
  }
})(globalThis);
