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
  root.streetFrontage=frontage;
  if(typeof module!=='undefined')module.exports=frontage;
})(globalThis);
