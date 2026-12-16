/* 商业街总平面示意。各地块使用同一铺位键，图中无任何外部瓦片。 */
(function(){
  'use strict';
  const defs=`<defs>
    <pattern id="pavers" width="18" height="12" patternUnits="userSpaceOnUse">
      <path d="M0 0h18M0 6h18M9 0v6M0 6v6" stroke="#dee3de" stroke-width=".65" fill="none"/>
    </pattern>
    <pattern id="empty" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
      <rect width="9" height="9" fill="#f0f3f6"/><path d="M1 0v9" stroke="#dbe1e7" stroke-width="1.5"/>
    </pattern>
    <pattern id="water" width="106" height="24" patternUnits="userSpaceOnUse">
      <path d="M0 6h26m4 0h8m23 9h22m3 0h12" stroke="white" opacity=".72" stroke-linecap="round" stroke-width="2.6"/>
      <path d="M9 15h10m24-4h9m16-8h22" stroke="#9dd2d8" opacity=".8" stroke-linecap="round" stroke-width="2"/>
    </pattern>
    <pattern id="walk" width="6" height="15" patternUnits="userSpaceOnUse">
      <path d="M3 0v15" stroke="#fff" stroke-width="3.5"/>
    </pattern>
    <g id="tree">
      <ellipse rx="12" ry="10" cy="4" cx="1" fill="#87a594" opacity=".20"/>
      <circle r="11.5" fill="#76af82" stroke="#fff" stroke-width="1.5"/>
      <circle r="10" cx="-1" cy="-1.4" fill="#9fce95"/>
      <path d="M-9 0q0-9 10-9q-6 3-6 7" fill="#c7e5ad"/>
      <circle r="2" cx="3" cy="2" fill="#8abc84"/>
    </g>
    <g id="lightTree"><circle cx="1" cy="2" r="9" fill="#a9bc91" opacity=".45"/><circle r="8.8" fill="#bbd99c" stroke="#fff" stroke-width="1.3"/><circle r="5" cx="-2" cy="-2" fill="#cfe7b5"/></g>
    <g id="bench"><rect width="24" height="8" x="-12" y="-4" rx="1.5" fill="#d7b990" stroke="#fff"/><path d="M-10 0h20" stroke="#fbecd5" stroke-width="1.5"/></g>
    <g id="garden"><rect x="-36" y="-10" width="72" height="20" rx="10" fill="#dbebce" stroke="white" stroke-width="2"/><use href="#lightTree" x="-22"/><use href="#tree"/><use href="#lightTree" x="22"/></g>
    <g id="car"><rect x="-15" y="-6" width="30" height="13" rx="4" fill="#96a5ae" opacity=".4"/><rect x="-15" y="-8" width="30" height="13" rx="4" fill="currentColor"/><path d="M-9-7h3V4h-3zm14 0h4V4H5z" fill="#92aab2"/></g>
    <g id="boat"><path d="M-19 0Q0-10 19 0Q0 10-19 0" fill="#fafafa" stroke="#84c3c9"/><path d="M-10 0H9" stroke="#ccab80" stroke-width="4"/><path d="M0-12L-4 12M4-11L1 13" stroke="#fff" stroke-width="1.4"/></g>
    <g id="bush"><circle cx="-7" cy="-5" r="6" fill="#b9d99b"/><use href="#tree" x="4" y="-1"/><use href="#lightTree" x="-5" y="8"/></g>
    <g id="seat"><rect x="-14" y="-6" width="28" height="12" rx="4" fill="#decab0"/><circle r="10" fill="#fff" stroke="#e7d7be"/><path d="M0 0L-7-7A9 9 0 0 1 0-10L7 7A9 9 0 0 1 0 10L0 0L7-7A9 9 0 0 1 10 0L-7 7A9 9 0 0 1-10 0Z" fill="#ebbd75"/></g>
  </defs>`;
  const use=(name,x,y,s=1,rotation=0)=>`<use href="#${name}" transform="translate(${x} ${y}) scale(${s}) rotate(${rotation})"/>`;
  function landscape(){
    const trees=[];
    for(const x of [66,180,296,407,553,664,780,894]){
      trees.push(use('bush',x,58,.93),use('bush',x-3,481,1.1,40));
    }
    for(const x of [15,945]){
      for(let y=94;y<478;y+=48)trees.push(use('tree',x,y,1.14),use('lightTree',x+(x===15?6:-6),y+22));
    }
    for(const x of [91,323,637,869]){
      trees.push(use('garden',x,200),use('garden',x,337));
      trees.push(use('bench',x+50,200),use('bench',x-50,337));
    }
    for(const x of [371,589]){
      trees.push(use('garden',x,267,1,90),use('seat',x+(x<480?32:-32),250,.92),use('seat',x+(x<480?32:-32),285,.92));
    }
    return `<rect width="960" height="560" fill="#f6f6f0"/>
      <rect width="960" height="560" fill="url(#pavers)"/>
      <path d="M0 0h960v43H0z" fill="#dbe1e4"/>
      <path d="M0 21h960" stroke="#fff" stroke-width="2" stroke-dasharray="18 10"/>
      <path d="M0 39h960" stroke="#fff" stroke-width="2"/>
      <path d="M0 0h960v3H0z" fill="#fff"/>
      <rect x="456" width="48" y="0" height="43" fill="url(#walk)"/>
      <rect x="279" width="101" height="28" rx="12" y="7" fill="#dbe1e4"/>
      <text x="330" y="27" font-size="15" fill="#748792" letter-spacing="5">永联大道</text>
      <g color="#fff">${use('car',153,13,.8)}${use('car',789,29,.85)}</g><g color="#adc1c9">${use('car',683,12,.76)}</g>
      <g fill="#e2eed6" stroke="white" stroke-width="2">
        <rect x="-15" y="50" width="461" height="16" rx="8"/><rect x="514" y="50" width="465" height="16" rx="8"/>
        <rect x="6" y="70" width="20" height="390" rx="10"/><rect x="934" y="70" width="20" height="390" rx="10"/>
      </g>
      <path d="M0 472H390Q483 472 536 489T960 494V560H0Z" fill="#daebcf"/>
      <path d="M0 499H342Q431 499 537 515T960 514V560H0Z" fill="#bae3ea" stroke="#d3d6cc" stroke-width="10"/>
      <path d="M0 499H342Q431 499 537 515T960 514V560H0Z" fill="url(#water)" stroke="#fff" stroke-width="3"/>
      <path d="M142 494v34h59v-34" fill="#dcc5a5" stroke="#fff" stroke-width="3"/>
      <path d="M146 500h51m-51 6h51m-51 6h51m-51 6h51m-51 6h51" stroke="#f3e3c9" stroke-width="2"/>
      ${use('boat',225,535,1.04,6)}${use('boat',672,541,.95,-8)}
      <text x="402" y="540" font-size="16" fill="#5595a1" letter-spacing="8">永联河</text>
      <path d="M448 55v99q0 19-14 32l-27 22M512 55v99q0 19 14 32l27 22M448 482v-98q0-19-14-32l-27-22M512 482v-98q0-19 14-32l27-22" stroke="white" stroke-width="4" fill="none"/>
      <g fill="#8c9b99" font-size="14" letter-spacing="4">
        <text x="205" y="205">西街</text><text x="753" y="205">东街</text>
        <text x="210" y="342">沿河步道</text><text x="750" y="342">沿河步道</text>
      </g>
      <g transform="translate(480 259)">
        <circle r="57" fill="#eeeae0" stroke="white" stroke-width="3"/>
        <circle r="48" fill="#f8f7ef" stroke="#deded4" stroke-dasharray="3 5" stroke-width="7"/>
        <circle r="36" fill="#aadbe1" stroke="#fff" stroke-width="4"/>
        <circle r="26" fill="none" stroke="#d8f6fb" stroke-width="2"/>
        <circle r="17" fill="#90ccd2" stroke="#fff" stroke-dasharray="2 5" stroke-width="3"/>
        <circle r="7" fill="#fff"/>
        <path d="M-21 0h42M0-21v42M-14-14l28 28m0-28l-28 28" stroke="white" opacity=".9" stroke-width="2"/>
        <text y="75" fill="#7e8c88" font-size="14" letter-spacing="2">中心广场</text>
      </g>
      ${trees.join('')}
      <g transform="translate(913 34)"><circle r="24" fill="white" opacity=".97"/><text y="-6" font-size="12" font-weight="700" fill="#4b626a">N</text><path d="M0-3L-8 14L0 10L8 14Z" fill="#37525c"/><path d="M0-3V10L8 14Z" fill="#9fadb2"/></g>`;
  }
  // [x,y,width,height,corner]. 广场入口留出倒角。
  const plots=[
    [38,78,146,100,0],[192,78,104,100,0],[304,78,132,100,1],
    [524,78,122,100,2],[654,78,113,100,0],[775,78,147,100,0],
    [38,222,174,94,0],[220,222,125,94,3],[615,222,131,94,4],[754,222,168,94,0],
    [38,360,144,100,0],[190,360,111,100,0],[309,360,127,100,5],
    [524,360,137,100,6],[669,360,107,100,0],[784,360,138,100,0]
  ];
  const outline=(w,h,k)=>{
    const tl=k===6?26:k===4?17:5, tr=k===5?26:k===3?17:5, bl=k===2?26:k===4?17:5, br=k===1?26:k===3?17:5;
    return `M${tl} 0H${w-tr}L${w} ${tr}V${h-br}L${w-br} ${h}H${bl}L0 ${h-bl}V${tl}Z`;
  };
  const bg=landscape();
  window.drawMap=function(db,selected,shown,escape,view){
    const shops=db.units.map((u,i)=>{
      const [x,y,w,h,k]=plots[i],d=outline(w,h,k),name=Lease.person(db,u.id);
      const active=u.id===selected, match=shown.includes(u.id);
      const state=Lease.status(db,u.id);
      const label=escape(name.length>6?name.slice(0,5)+'…':name);
      return `<g transform="translate(${x} ${y})" class="shop ${active?'selected':''} ${match?'':'dimmed'}" data-status="${state}" data-act="select" data-id="${u.id}" role="button" tabindex="0" aria-pressed="${active}" aria-label="${u.id} ${escape(name)} ${state}">
      <title>${u.id} · ${escape(name)} · ${u.area}㎡ · ${state}</title>
      <path d="${d}" transform="translate(0 4)" class="depth"/>
      <path d="${d}" class="building"/>
      <path d="M${w/2-12} ${i<6?h:0}h24" stroke="#fff" stroke-width="4"/>
      <text x="${w/2}" y="${h/2-3}" class="shop-id">${u.id}</text>
      <text x="${w/2}" y="${h/2+20}" class="shop-name">${label}</text>
      ${active?`<g transform="translate(${w/2} -6)"><path d="M0 14C-3 10-15 0-15-9a15 15 0 1 1 30 0C15 0 3 10 0 14" fill="#006f64" stroke="#fff" stroke-width="3"/><circle cy="-9" r="5" fill="white"/></g>`:''}
      </g>`;
    });
    return `<svg class="site-map" viewBox="${view}" role="group" aria-label="永联商业街铺位图" text-anchor="middle" xmlns="http://www.w3.org/2000/svg">${defs}${bg}${shops.join('')}</svg>`;
  };
})();
