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
  </defs>`;
  const use=(name,x,y,s=1,rotation=0)=>`<use href="#${name}" transform="translate(${x} ${y}) scale(${s}) rotate(${rotation})"/>`;
  function landscape(){
    const details=[];
    for(const y of [31,529]){
      for(let x=16;x<960;x+=49)details.push(use('tree',x,y,1.25),use('lightTree',x+20,y+4,1.1));
    }
    for(const x of [110,303,666,859]){
      details.push(use('garden',x,201),use('garden',x,359));
      details.push(use('bench',x+53,201),use('bench',x-53,359));
    }
    for(const x of [33,880])details.push(`<rect x="${x}" y="224" width="42" height="112" fill="url(#walk)"/>`);
    for(let x=106;x<868;x+=57){
      for(const y of [234,326]){
        details.push(`<path d="M${x} ${y-10}v20" stroke="#fffa" stroke-width="1.6"/>`);
        if((x+y)%5<2)details.push(`<g color="${(x+y)%2?'#f4f6f5':'#374652'}">${use('car',x+26,y)}</g>`);
      }
    }
    return `<rect width="960" height="560" fill="#eeeae3"/>
      <rect width="960" height="560" fill="url(#pavers)"/>
      <path d="M0 0h960v49H0zM0 511h960v49H0z" fill="#cfdfc7"/>
      <rect y="221" width="960" height="118" fill="#8b969d" stroke="#fff" stroke-width="3"/>
      <path d="M0 246h960M0 314h960" stroke="#ffffffab" stroke-width="1.6"/>
      <path d="M0 280h960" stroke="#f6de8a" stroke-width="2.5" stroke-dasharray="24 15"/>
      <path d="M302 261h-25l8-6m-8 6 8 6M642 299h25l-8-6m8 6-8 6" stroke="#fffd" fill="none" stroke-width="2.5"/>
      <g color="#fdfcf7">${use('car',220,298,1.2)}${use('car',790,263,1.2)}</g>
      <g color="#435662">${use('car',527,299,1.2)}${use('car',148,263,1.2)}</g>
      <g fill="#f6f7f5" font-size="14" letter-spacing="3">
        <rect x="391" y="261" width="178" height="38" rx="18" fill="#697781"/>
        <text x="480" y="285">双向车道 · 示意</text>
      </g>${details.join('')}`;
  }
  const bg=landscape();
  window.drawMap=function(db,selected,shown,escape,view){
    const layout=streetFrontage(Lease.segment(db,selected));
    const scale=888/Math.max(layout.width,33);
    const shops=layout.plots.map(({unit:u,x:cx,w:span,side})=>{
      const w=span*scale-6,h=109,x=480+cx*scale-w/2,y=side<0?65:386;
      const d=`M4 0H${w-4}Q${w} 0 ${w} 4V${h-4}Q${w} ${h} ${w-4} ${h}H4Q0 ${h} 0 ${h-4}V4Q0 0 4 0Z`;
      const name=Lease.person(db,u.id);
      const active=u.id===selected, match=shown.includes(u.id);
      const state=Lease.status(db,u.id);
      const label=escape(name.length>6?name.slice(0,5)+'…':name);
      const addr=escape(u.location||u.id);
      const compact=(u.location||u.id).replace(/^[南北]街/,'').replace(/幢/g,'-').replace(/号|半间/g,'');
      return `<g transform="translate(${x} ${y})" class="shop ${active?'selected':''} ${match?'':'dimmed'}" data-status="${state}" data-act="select" data-id="${u.id}" role="button" tabindex="0" aria-pressed="${active}" aria-label="${u.id} ${escape(name)} ${state}">
      <title>${addr} · ${escape(name)} · ${Lease.areaText(u)} · ${state}</title>
      <path d="${d}" transform="translate(0 4)" class="depth"/>
      <path d="${d}" class="building"/>
      <path d="M${w/2-12} ${side<0?h:0}h24" stroke="#fff" stroke-width="4"/>
      <text x="${w/2}" y="${h/2-3}" class="shop-id" style="font-size:${Math.min(18,(w-5)/Math.min(6,compact.length))}px">${escape(compact.length>7?compact.slice(0,5)+'…':compact)}</text>
      <text x="${w/2}" y="${h/2+20}" class="shop-name" style="font-size:${Math.min(16,(w-5)/6)}px">${label}</text>
      ${active?`<g transform="translate(${w/2} -6)"><path d="M0 14C-3 10-15 0-15-9a15 15 0 1 1 30 0C15 0 3 10 0 14" fill="#006f64" stroke="#fff" stroke-width="3"/><circle cy="-9" r="5" fill="white"/></g>`:''}
      </g>`;
    });
    return `<svg class="site-map" viewBox="${view}" role="group" aria-label="永联商业街铺位图" text-anchor="middle" xmlns="http://www.w3.org/2000/svg">${defs}${bg}${shops.join('')}</svg>`;
  };
})();
