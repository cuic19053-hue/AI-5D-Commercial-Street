(function(){
  'use strict';
  const L=Lease, $=sel=>document.querySelector(sel), $$=sel=>[...document.querySelectorAll(sel)];
  const icons={
    cube:'M12 2l9 5v10l-9 5-9-5V7l9-5M3 7l9 5 9-5M12 12v10',
    map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16m6-14v16',
    file:'M6 2h8l5 5v15H5V2z M14 2v6h5 M9 12h6m-6 4h6',
    archive:'M3 8v12h18V8M2 4h20v4H2z M10 12h4',
    money:'M3 6h16a2 2 0 0 1 2 2v11a1 1 0 0 1-1 1H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h13v2 M21 11h-5a2 2 0 1 0 0 4h5',
    graph:'M3 3v18h18 M8 16v-5m5 5V5m5 11V8',
    layer:'M3 7l9-5 9 5-9 5z M3 12l9 5 9-5M3 17l9 5 9-5',
    sync:'M3 7h17l-4-4m5 14H4l4 4',
    reset:'M3 4v6h6 M3 10a9 9 0 1 1 1 7',
    search:'M19 10.5a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M16.5 16.5L22 22',
    pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    plus:'M5 12h14M12 5v14',minus:'M5 12h14',right:'M9 5l7 7-7 7',close:'M5 5l14 14M19 5L5 19',
    check:'M4 12l5 5L20 6',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l4 2',
    help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3h.01',
    store:'M3 10l2-7h14l2 7 M4 13v8h16v-8M9 21v-6h6v6 M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0 M9 10l1-7m5 7-1-7',
    table:'M3 4h18v16H3z M3 9h18M3 14h18M9 9v11',
    cash:'M3 5h18v14H3z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M6 12h.1M18 12h.1',
    warn:'M10 4a2.3 2.3 0 0 1 4 0l8 14c.6 1.4-.4 3-2 3H4c-1.6 0-2.6-1.6-2-3z M12 9v4m0 4h.01',
    mail:'M2 5h20v14H2z M2 6l10 7L22 6',
    download:'M12 3v12m-5-5 5 5 5-5 M3 15v5h18v-5',
    upload:'M12 15V3l5 5m-5-5L7 8 M3 15v5h18v-5',
    expand:'M9 4H4v5M15 4h5v5M4 15v5h5m6 0h5v-5',
    crop:'M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6',
    history:'M3 4v6h6 M3 10a9 9 0 1 1 1 7 M12 7v5l4 2',
    edit:'M4 15L16 3l5 5-12 12-6 1z M14 5l5 5',
    calendar:'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18',
    ring:'M10 3a9 9 0 1 0 11 11H10z M14 2v8h8a9 9 0 0 0-8-8z'
  };
  const icon=(k,s=18)=>`<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`;
  const e=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  const num=n=>n==null?'—':(n/100).toLocaleString('zh-CN',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2});
  const yuan=n=>n==null?'—':'¥'+num(n);
  const percent=(a,b)=>b?(a*100/b).toFixed(1)+'%':'—';
  const delta=n=>(n>0?'+':'')+num(n);
  const btn=(text,act,id='',cls='',ico='',more='')=>`<button type="button" class="${cls}" data-act="${act}" data-id="${e(id)}" ${more}>${ico?icon(ico,17):''}${text}</button>`;
  const small=(label,act,ico,id='',cls='quiet')=>btn('',act,id,cls,ico,`aria-label="${label}" title="${label}"`);
  const badge=(v,kind='')=>`<span class="badge ${kind||({'欠缴':'red','在租':'green','待签':'gold','已归档':'green','一致':'green','空置':'gray','已退回':'gray','已结清':'green','待起租':'blue'}[v]||'gold')}" >${e(v)}</span>`;
  const tabs=[['map','一铺一档'],['archive','合同档案'],['money','租金收缴'],['graph','预算执行'],['sync','业财对账'],['cube','5D 街区']];
  const sample=new URLSearchParams(location.search).get('sample');
  const directory=sample!=='demo',complete=directory&&sample!=='streets';
  const source=$('#local-shops'),local=!!source&&(!sample||sample==='local');
  const storageKey=local?'yl-leasing:local:'+source.dataset.version:complete?L.FULL_KEY:directory?L.STREET_KEY:L.KEY;
  const seed=local?()=>L.localSeed(JSON.parse(source.textContent)):complete?L.fullSeed:directory?L.directorySeed:L.seed;
  const asOf=complete?'基准日':'演示日';
  const startUnit=directory?'N-001':'A-103';
  const addr=id=>e(L.address(db,id));
  const area=u=>u.area?u.area+' ㎡'+(u.areaSource?'<small>'+e(u.areaSource)+'</small>':''):'待核';
  let zone='',mapMetric='area';
  const verticalMap=matchMedia('(max-width:680px)');
  verticalMap.addEventListener('change',()=>{
    if(page!==0||mode!=='map')return;
    scale=1;pan=[0,0];updateHome();
  });
  let db,storage=true,recovery=false;
  try{
    const raw=localStorage.getItem(storageKey);
    db=raw?JSON.parse(raw):seed();
    if(!db.units||db.units.length!==(directory?249:16)||!!db.directory!==directory||!!db.complete!==complete||!!db.localShops!==local||!db.events||!db.plans)throw Error();
    L.payload(db);
    if(raw){
      L.upgradeProfiles(db,seed);
      if(L.initArchive(db))persist();
    }
  }catch(err){db=seed();storage=false;recovery=true}
  let street=null,focusList='overdue',page=location.hash==='#ledger'?0:5, selected=startUnit, mode='map', filter='', q='', scale=1, pan=[0,0], timer, upload=null;
  const target=new URLSearchParams(location.search).get('unit');
  if(db.units.some(u=>u.id===target))selected=target;
  const main=$('#main'),dialog=$('#dialog');
  function toast(msg){
    $('#toast').textContent=msg;
    $('#toast').classList.add('visible');
    clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('visible'),3300);
  }
  function persist(){
    if(recovery)return;
    try{localStorage.setItem(storageKey,JSON.stringify(db));storage=true}catch{storage=false}
  }
  function header(){
    $('#top').innerHTML=`<div class="wrap bar"><div class="brand">
    <svg width="38" height="40" viewBox="0 0 42 44" aria-hidden="true">
      <defs><linearGradient id="yl-emblem" x1="0" y1="0" x2=".9" y2="1">
        <stop stop-color="#c6e984"/><stop offset=".52" stop-color="#51d8bd"/><stop offset="1" stop-color="#53b9ff"/>
      </linearGradient></defs>
      <g fill="url(#yl-emblem)">
        <path d="M2 12 21 1l19 11v5L21 6 2 17z"/>
        <path d="m2 20 17-10v6L7 23v10l12-7v6L2 42zM10 24l9-5v4l-9 5z"/>
        <path d="m23 10 17 10v22l-5-3V23l-3-2v16l-4-2V19l-1.5-1v16L23 32z"/>
      </g>
    </svg><span class="project-name"><small>基于 AI 与 5D 空间可视化的</small>商业街运营管理平台</span></div>
    <nav aria-label="业务模块">${[5,0,1,2,3,4].map(i=>{
      const [symbol,label]=tabs[i],short=['铺位','合同','收缴','预算','对账','街区'][i];
      return btn('<span>'+label+'</span><span class="nav-short">'+short+'</span>','nav',i,page===i?'on':'',symbol,
        'aria-label="'+label+'"'+(page===i?' aria-current="page"':''));
    }).join('')}</nav>
    <div class="tools"><select class="sample" id="dataset" aria-label="切换演示数据">
      ${source?'<option value="local" '+(local?'selected':'')+'>招商 · 南北街</option>':''}
      <option value="full" ${complete&&!local?'selected':''}>全街 · 完整版</option>
      <option value="streets" ${directory&&!complete?'selected':''}>南北街 · 原档</option>
      <option value="demo" ${directory?'':'selected'}>16 铺 · 合成</option></select>${small('使用说明与计算规则','help','help')}${btn('<span>重置示例</span>','reset','','quiet','reset','aria-label="重置示例"')}</div></div>`;
  }
  $('#top').addEventListener('change',ev=>{
    if(ev.target.id!=='dataset')return;
    const url=new URL(location.href);
    url.search=ev.target.value===(source?'local':'full')?'':'?sample='+ev.target.value;
    url.hash='';location.href=url.href;
  });
  function title(sub,controls){
    return `<div class="heading"><div class="title"><h1>${tabs[page][1]}</h1><span>${icon(page===0?'pin':'calendar',16)}${sub}</span></div><div class="actions">${controls}</div></div>`;
  }
  function search(label,placeholder=label){
    return `<label class="search">${icon('search',18)}<input type="search" id="q" aria-label="${label}" title="${label}" placeholder="${placeholder}" value="${e(q)}" maxlength="65"></label>`;
  }
  function metric(label,value,detail,ico,style='',act='',id=''){
    const tag=act?'button':'div';
    return `<${tag} class="metric ${style}" ${act?`type="button" data-act="${act}" data-id="${id}"`:''}>
    <span class="metric-icon">${icon(ico,23)}</span><span class="metric-body"><span>${label}</span><strong>${value}</strong></span>
    <span class="metric-foot">${detail}</span></${tag}>`;
  }
  function summary(){
    const t=L.totals(db);
    return `<div class="summary surface">
    ${metric(directory?'全街租约覆盖率':'铺位出租率',percent(t.count,db.units.length),t.count+' / '+db.units.length+' 铺','store','','allUnits')}
    ${metric(directory&&!complete?'模拟应收（元）':'本月应收（元）',num(t.ar),db.bills.length+' 笔','file','sky','nav',2)}
    ${metric(directory&&!complete?'模拟到账（元）':'本月到账（元）',num(t.paid),'收缴率 '+percent(t.paid,t.ar),'money','','nav',2)}
    ${metric(directory&&!complete?'模拟欠缴（元）':'逾期欠缴（元）',num(t.late),t.nLate+' 笔逾期','clock','alert','arrears')}
    </div>`;
  }
  function table(heads,rows,cls='',empty='没有符合条件的记录，请调整筛选条件'){
    return `<div class="table-wrap ${cls}"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('')||`<tr><td class="empty" colspan="${heads.length}">${empty}</td></tr>`}</tbody></table></div>`;
  }
  function checkTable(heads,rows,cls){
    return table(heads,rows.map(cells=>'<tr>'+cells.map((cell,i)=>`<td data-label="${e(heads[i])}">${cell}</td>`).join('')+'</tr>'),'check-table '+cls);
  }
  const listNote=(title,detail)=>`<div class="list-note"><b>${title}</b><span>${detail}</span></div>`;
  const noMatch=()=>`<div class="result">没有匹配「${e(q)}」的记录${btn('清除搜索','clearSearch','','link','close')}</div>`;
  const counted=(label,n)=>n?label+' '+n:label;
  const kv=(a,b)=>`<div><dt>${a}</dt><dd>${b}</dd></div>`;
  function info(items){return `<dl class="gridinfo">${items.map(([k,v])=>kv(k,v)).join('')}</dl>`}
  const bar=(a,b)=>`<div class="progress"><i style="width:${Math.max(0,Math.min(100,b?a*100/b:0))}%"></i></div>`;
  const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/幢/g,'-').replace(/[\s号]/g,'')
    .replace(/^([ns])(\d{1,3})$/,(_,street,n)=>street+'-'+n.padStart(3,'0'));
  const contains=(term,...fields)=>fields.some(x=>normalize(String(x??'')).includes(normalize(term)));
  const has=(...fields)=>contains(q,...fields);
  const unitFields=id=>{
    const u=L.unit(db,id);
    return [id,u.street,u.location,u.partyCode,...(u.aliases||[])];
  };
  const contracts=id=>db.contracts.filter(c=>c.unit===id);
  // 旧目录只保留位置写法与日期线索。名称无法证明履约关系，不能据此合档或记账。
  const scanIndex=[
    {units:['S-002'],address:'南街1-2.3',dates:['2020.5.1']},
    {units:['S-006','S-007'],address:'南街3-1.2',dates:['2022.3.1','2016.1.1–2020.12.31']},
    {units:['S-020'],address:'南街5-3',dates:['2024.12.8','2023.12.8']}
  ];
  const scanFor=id=>directory&&scanIndex.find(entry=>entry.units.includes(id));
  const scanAddress=s=>normalize(s).replace(/[.．，,]/g,'、');
  function searchUnit(u,term,date,operatingStatus){
    const scan=scanFor(u.id);
    if(scan&&scanAddress(scan.address)===scanAddress(term))return true;
    const partial=date===L.DAY?u.incomplete:null;
    const records=contracts(u.id).filter(c=>date===L.DAY||c.signed&&c.start<=date);
    return contains(term,...unitFields(u.id),u.category,L.areaText(u),operatingStatus,partial?.tenant,partial?.lessee,...records.flatMap(c=>[c.tenant,c.lessee,c.key,c.code,c.goods]));
  }
  // 进入台账和保存业务变更时，统一从基准日快照取值，供检索、展示与导出复用。
  let ledgerStatuses;
  function matches(){
    return db.units.filter(u=>(!zone||u.street===zone)&&(!filter||L.status(db,u.id)===filter)&&
      searchUnit(u,q,L.DAY,ledgerStatuses.get(u.id)));
  }
  function locationTools(shown){
    const metrics=mode==='map'&&shown.length?`<div class="map-metric" role="group" aria-label="铺位显示内容">
      ${[['area','面积'],['rent','月租'],['end','到期日']].map(([key,label])=>btn(label,'mapMetric',key,'','','aria-pressed="'+(mapMetric===key)+'"')).join('')}
    </div>`:'';
    if(!directory)return metrics?`<div class="zone-bar">${metrics}</div>`:'';
    const here=L.unit(db,selected).section;
    const ids=new Set(shown.map(u=>u.section));
    const groups=L.segments(db).filter(u=>ids.has(u.section));
    const index=groups.findIndex(g=>g.section===here);
    const step=(direction,label)=>btn('','mapStep',direction,'quiet','right',
      `aria-label="${label}" title="${label}" ${groups[index+direction]?'':'disabled'}`);
    return `<div class="zone-bar">
      <div class="zones" role="group" aria-label="筛选街道">${['','北街','南街'].map(z=>btn((z||'全街')+' '+db.units.filter(u=>!z||u.street===z).length,'zone',z,'','','aria-pressed="'+(zone===z)+'"')).join('')}</div>
      ${mode==='map'&&groups.length?`<div class="section-picker">${step(-1,'上一街段')}<select id="section" aria-label="选择街段">${groups.map(g=>option(g.section,g.section,here)).join('')}</select>${step(1,'下一街段')}</div>`:'<span class="muted">按'+asOf+'显示</span>'}
      ${metrics}
    </div>`;
  }
  function view(){
    const w=drawMap.mapWidth/scale,h=drawMap.mapHeight/scale;
    pan[0]=Math.max(0,Math.min(drawMap.mapWidth-w,pan[0]));pan[1]=Math.max(0,Math.min(drawMap.mapHeight-h,pan[1]));
    return [pan[0],pan[1],w,h].join(' ');
  }
  function mapContent(){
    const shown=matches();
    const states=db.units.filter(u=>!zone||u.street===zone).map(u=>L.status(db,u.id));
    const stateNames=['在租','欠缴','已到期','待核','待签','空置','待起租'].filter(s=>states.includes(s)||s===filter);
    const count=mode==='map'&&shown.length?'<small>本段 '+L.segment(db,selected).length+' 铺</small>':'';
    const downloadUnits=btn('<span>导出台账</span>','csv','units','link','download','aria-label="导出台账" title="导出台账"');
    return `<div class="panel-head"><h2>铺位分布${count}</h2><div class="legend">
      ${stateNames.map(s=>btn(`<i data-status="${s}"></i>${s} ${states.filter(state=>state===s).length}`,'status',s,filter===s?'on':'','','aria-pressed="'+(filter===s)+'"')).join('')}
      </div><div class="switch">${btn('地图','mode','map',mode==='map'?'on':'','map')}${btn('台账','mode','list',mode==='list'?'on':'','table')}</div></div>
      ${locationTools(shown)}
      ${q||filter?`<div class="result"><span>匹配 ${shown.length} 个铺位${q?'（含历史合同）':''}</span>${btn('清除筛选','clear','','link')}</div>`:''}
      ${mode==='map'&&!shown.length?'<p class="empty">没有符合条件的铺位</p>':mode==='map'?`<div class="map-shell"><div class="map-stage">${drawMap(db,selected,shown.map(u=>u.id),e,view(),null,{vertical:verticalMap.matches,metric:mapMetric})}
      </div><div class="map-strip"><div class="map-readout"><b></b><span></span></div>
      <div class="zoom">${small('缩小','zoom','minus','-1')}<output aria-label="地图缩放比例">${scale*100}%</output>${small('放大','zoom','plus','1')}${small('恢复全图','zoom','expand','0')}</div>
      ${downloadUnits}</div>
      </div>`:
      table(['铺位号','店铺名','承租人','合同日期','面积（㎡）','状态','经营状态'],shown.map(u=>{
        const c=L.record(db,u.id);
        return `<tr data-act="select" data-id="${u.id}" class="${u.id===selected?'chosen':''}"><td>${btn(addr(u.id),'select',u.id,'link')}${directory?'<small>'+e(u.id)+'</small>':''}</td><td>${e(c?.tenant||(c?'待核':'空置招商'))}</td><td>${e(c?.lessee||(c?'待核':'待入驻'))}</td><td>${c?(c.start||'待核')+' 至 '+(c.end||'待核'):'未签约'}${c&&!c.signed&&c.stage?'<small>拟定租期</small>':''}</td><td>${area(u)}</td><td>${badge(L.status(db,u.id))}</td><td>${e(ledgerStatuses.get(u.id))}</td></tr>`;
      }),'ledger')}
      ${mode==='list'?`<div class="map-foot"><span>${icon('calendar',15)} ${asOf} 2026 年 12 月 15 日</span>${downloadUnits}</div>`:''}`;
  }
  function contractLink(c){
    return `<button class="doc-link" data-act="detail" data-id="${c.key}"><span class="doc-icon">${icon('file',21)}</span>
      <span><b>${c.no} <em>V${c.v}</em></b><small>${c.start} 至 ${c.end}</small></span>${icon('right',16)}</button>`;
  }
  function inspector(){
    const id=selected,u=L.unit(db,id),state=L.status(db,id),c=L.current(db,id), n=L.next(db,id), t=L.record(db,id),b=L.bill(db,id);
    const balance=L.owing(b), ar=b?L.sum(b.lines.map(l=>l.amount)):0, paid=ar-balance;
    return `<div class="unit-title"><div class="avatar">${icon('store',27)}</div>
      <div><h2>${e(L.person(db,id))} ${badge(state)}</h2><p>${directory?'<b>'+id+'</b> · ':''}${addr(id)}</p></div>${small('编辑铺位资料','editUnit','edit',id)}</div>
      ${btn('经营状态 · '+e(ledgerStatuses.get(id)),'select',id,'link operating-link','right')}
      ${info([['建筑面积',area(u)],['规划业态',e(u.category)],[c?'合同月租':n?'拟定月租':t?.rent?'上期月租':'指导月租',yuan(t?.rent??u.guide)],directory?['承租人',e(t?.lessee||(t?'待核':'待入驻'))]:['租金单价',num(Math.round((t?.rent??u.guide)/u.area))+' 元/㎡·月']])}
      ${directory&&t?.lessee?related(t.lessee,id):''}
      <section class="split"><div class="line"><h3>${c?'在租合同':n?'后续合同':'合同档案'}</h3>${c?btn('编辑租约','editLease',c.key,'link'):''}${btn('全部版本 ('+contracts(id).length+')','unitHistory',id,'link')}</div>
      ${t?.key?contractLink(t):u.unknown?'<p class="muted">'+(t.start||'起租日待核')+' 至 '+(t.end||'到期日待核')+'。未生成账单。</p>':'<p class="muted">暂无有效合同，可按指导价新建报价。</p>'}
      ${c&&L.missing(c).length?btn(icon('warn',14)+' 缺少'+e(L.missing(c).join('、'))+'，去补录','detail',c.key,'notice'):''}
      ${n?btn((c?'后续版本 · ':'')+n.stage+icon('right',14),'detail',n.key,'link'):''}</section>
      ${b?`<section class="split payment"><div class="line"><h3>本月收缴</h3>${btn('查看明细','bill',id,'link')}</div>
      <div class="line"><span>已收 <b>${yuan(paid)}</b> / ${yuan(ar)}</span><b>${percent(paid,ar)}</b></div>${bar(paid,ar)}
      <div class="line"><span>${balance?'未核销余额':'本期已结清'}</span><strong class="${balance?'danger':''}">${yuan(balance)}</strong></div></section>`:''}
      <div class="inspector-actions">${u.unknown?btn('补录租约','complete',id,'primary','edit'):balance?btn('登记到账','receive',id,'primary','money')+btn('催缴草稿','draft',id,'','mail'):
      n?btn('查看'+n.stage+'流程','detail',n.key,'primary','file'):btn(c?'新建续租报价':'新建报价','quote',id,'primary','plus')}</div>`;
  }
  const sameLessee=(lessee,id)=>db.units.filter(u=>u.id!==id&&L.record(db,u.id)?.lessee===lessee);
  function related(lessee,id){
    const rest=sameLessee(lessee,id);
    return rest.length?btn('同一承租方另有 '+rest.length+' 份档案','related',lessee,'link','store'):'';
  }
  function followRow(id,description,action,tenant=L.person(db,id)){
    return `<div class="follow-row"><b>${addr(id)}　${e(tenant)}</b><span>${e(description)}</span>${action}</div>`;
  }
  function reviewSuggestions(items){
    const preview=(title,note,records,renderRow)=>listNote(title,note)+records.slice(0,5).map(renderRow).join('');
    if(focusList==='gaps'){
      return preview('材料齐全','以下按起租日降序排列，可查看各项材料编号。',archived(),c=>
        followRow(c.unit,c.key+'　'+L.docs.length+' 项材料已登记',btn('复核材料','detail',c.key,'link'),c.tenant));
    }
    if(focusList==='visits'){
      const finished=db.events.filter(event=>event.visit&&!event.visit.date);
      if(finished.length)return preview('最近办结的回访','已安排的回访均已办结。',finished,({id,visit})=>
        followRow(id,visit.topic+' · '+visit.memo,btn('查看档案','select',id,'link')));
      if(items.overdue.length)return preview('建议回访','尚未安排回访，可优先联系以下欠缴商户。',items.overdue,({id,amount})=>
        followRow(id,'待收款 '+yuan(amount),btn('安排回访','visit',id,'link')));
      return preview('建议回访','按租约到期日排列，可提前沟通续租安排。',db.contracts.filter(c=>L.current(db,c.unit)===c).sort(byEnd),c=>
        followRow(c.unit,c.end+' 到期',btn('安排回访','visit',c.unit,'link')));
    }
    if(focusList==='expiring'){
      const upcoming=renewable();
      if(upcoming.length)return preview('后续到期租约','30 天内没有待续租约，以下按到期日排列。',upcoming,c=>
        followRow(c.unit,c.end+' 到期',btn('续租报价','quote',c.unit,'link')));
      return preview('后续租约','查看已提交的后续报价和签约进度。',futureContracts(),c=>
        followRow(c.unit,c.start+' 起租 · '+c.stage,btn('查看合同','detail',c.key,'link'),c.tenant));
    }
    return preview('本期无逾期欠缴','可查看各铺本月到账及核销明细。',db.bills,b=>
      followRow(b.unit,'本月到账 '+yuan(total(b.receipts,'amount')),btn('收缴明细','bill',b.unit,'link')));
  }
  function reviewPanel(){
    const items=L.review(db),list=items[focusList];
    const options=[['overdue','欠缴'],['gaps','缺件'],['expiring','临期'],['visits','回访']];
    const rows=list.map(item=>{
      const id=item.id;
      let description,action;
      if(focusList==='visits'){
        description=item.date+' · '+item.topic+' · '+item.memo;
        action=btn('查看跟进','visitShop',id,'link');
      }else if(focusList==='overdue'){
        description='逾期 '+item.days+' 天，未核销 '+yuan(item.amount);
        action=btn('拟写催缴','draft',id,'link');
      }else if(focusList==='gaps'){
        description=item.key+' 缺少'+item.docs.join('、');
        action=btn('复核材料','detail',item.key,'link');
      }else{
        description=item.end+' 到期，剩余 '+item.days+' 天，'+(item.pending?L.version(db,item.pending).stage:'暂无后续报价');
        action=item.pending?btn('处理合同','detail',item.pending,'link'):btn('续租报价','quote',id,'link');
      }
      return followRow(id,description,action,item.key?L.version(db,item.key).tenant:L.person(db,id));
    });
    const hint={overdue:'按逾期天数、欠缴余额从高到低排列。',gaps:'比对归档材料清单，包含已到期历史合同。',expiring:'在租合同将在 30 天内到期，后续租约尚未用印。',visits:'按约定回访日排序。在店铺档案中可安排、改期或办结回访。'};
    return `<div class="panel-head"><h2>跟进清单</h2><div class="filters">${options.map(([k,v])=>btn(counted(v,items[k].length),'focusList',k,focusList===k?'on':'')).join('')}</div></div>
      ${rows.length?'<p class="explain">'+hint[focusList]+'</p>'+rows.join(''):reviewSuggestions(items)}`;
  }
  function home(){
    return title('永联商业街',search('铺位号、店名、承租人、合同号或经营状态','铺号、店名或经营状态')+btn('新建报价','quote','','primary','plus'))+summary()+
      `<div class="workspace"><section class="surface map-panel" id="map-panel">${mapContent()}</section><aside id="inspector" class="surface">${inspector()}</aside></div><section class="surface follow" id="follow">${reviewPanel()}</section>`;
  }
  const tabFilter=(list,selected)=>`<div class="filters">${list.map(([k,v])=>btn(v,'filter',k,k===selected?'on':'','','aria-pressed="'+(k===selected)+'"')).join('')}</div>`;
  const desc=c=>c.stage==='已退回'?'已退回':c.end<L.DAY?'历史到期':c.start>L.DAY?c.signed?'已签待起租':'后续报价':'当前在租';
  const byEnd=(a,b)=>a.end.localeCompare(b.end)||a.unit.localeCompare(b.unit);
  const renewable=()=>db.contracts.filter(c=>c.signed&&c.start<=L.DAY&&c.end>=L.DAY&&!L.next(db,c.unit)).sort(byEnd);
  const futureContracts=()=>db.contracts.filter(c=>c.stage!=='已退回'&&c.start>L.DAY).sort((a,b)=>a.start.localeCompare(b.start));
  const archived=()=>db.contracts.filter(c=>c.stage==='已归档').sort((a,b)=>b.start.localeCompare(a.start)||a.unit.localeCompare(b.unit));
  const goodsOf=c=>c.goods||L.unit(db,c.unit).category;
  const feeCycle=c=>c.cycle||'月付';
  const returnReason=c=>c.stage==='已退回'?(c.trail.find(t=>t.action==='退回')?.memo||c.note):'';
  const archiveTabs=[['','全部版本'],['active','当前在租'],['open','待处理'],['missing','归档缺件'],['history','历史与退回']];
  function archiveGroups(){
    const terms=q.trim().replace(/承租方\s+(?=\d)/g,'承租方').split(/\s+/).filter(Boolean);
    const list=db.contracts.filter(c=>{
      if(!terms.length)return true;
      const u=L.unit(db,c.unit),fields=[...unitFields(c.unit),u.category,L.areaText(u),u.area?u.area+'平方米':'',u.remark,
        c.tenant,c.lessee||'承租人待核',c.goods,c.key,c.code,c.start,c.end,c.rent/100,num(c.rent),feeCycle(c),
        c.deposit==null?'':c.deposit/100,c.note,c.stage,desc(c),returnReason(c),...Object.values(c.files),...(L.archiveGap(c)?L.missing(c).map(k=>'缺'+k):[])];
      return terms.every(t=>contains(t,...fields));
    });
    return L.archiveGroups(list);
  }
  function archivePanel(){
    const groups=archiveGroups();
    return `<div class="panel-head">${tabFilter(archiveTabs.map(([k,label])=>[k,label+' '+groups[k].length]),filter)}
      ${btn('导出清单','csv','contracts','link','download',groups[filter].length?'':'disabled')}</div>
      <div id="archive-list">${archiveList(groups[filter])}</div>`;
  }
  function archive(){
    return title('截至 '+L.DAY,search('店名、店品、面积、承租人')+btn('AI 识别合同','contractAI','','','file')+btn('新建报价','quote','','primary','plus'))+
      `<section class="surface panel" id="archive-panel">${archivePanel()}</section>`;
  }
  function materialList(list){
    return checkTable(['铺位 / 店铺','合同编号',...L.docs,'操作'],list.map(c=>[
      btn(addr(c.unit),'locate',c.unit,'link')+'<small>'+e(c.tenant||'店名待核')+'</small>',
      e(c.code||c.no)+'<small>'+desc(c)+' · V'+c.v+'</small>',
      ...L.docs.map(doc=>c.files[doc]?e(c.files[doc]):btn('缺件 · 补录','supplement',c.key,'link danger','',`data-doc="${doc}"`)),
      btn('查看档案','detail',c.key,'link')
    ]),'materials');
  }
  function archiveList(list){
    if(!list.length){
      if(q.trim())return noMatch();
      const empty={open:'待办已全部处理。',missing:'归档材料已补齐。',history:'暂无到期或退回的版本。',active:'暂无生效中的租约。'};
      return `<div class="result">${empty[filter]||'暂无合同版本。'}${btn('查看全部版本','filter','','link')}</div>`;
    }
    const n=list.length,returned=list.filter(c=>c.stage==='已退回').length;
    const tasks=Object.keys(L.actions).map(stage=>[stage,list.filter(c=>c.stage===stage).length])
      .filter(([,count])=>count).map(([stage,count])=>stage+' '+count).join(' · ');
    const summary={
      '':listNote(n+' 份合同版本','同一铺位可有多个版本。归档缺件是材料核查结果，不另计入总数。'),
      active:listNote(n+' 份在租合同','按生效租期统计，包含欠缴但仍在租的铺位。'),
      open:listNote(n+' 份待处理',tasks),
      missing:listNote(n+' 份合同缺件','共缺 '+L.sum(list.map(c=>L.missing(c).length))+' 件材料，点击缺件处补录编号。'),
      history:listNote(n+' 份历史与退回','历史到期 '+(n-returned)+' 份 · 已退回 '+returned+' 份')
    }[filter];
    if(filter==='missing')return summary+materialList(list);
    return summary+table(['铺位号','店铺名','店品 / 业态','承租人','面积（㎡）','合同编号 / 版本','租期','月租（元）','状态','材料','操作'],list.map(c=>{
        const u=L.unit(db,c.unit);
        return `<tr><td>${btn(addr(c.unit),'locate',c.unit,'link')}${directory?'<small>'+u.id+'</small>':''}</td>
        <td><b>${e(c.tenant||'店名待核')}</b></td><td>${e(goodsOf(c))}</td><td>${e(c.lessee||'承租人待核')}</td><td>${u.area??'待核'}${u.areaSource?'<small>'+e(u.areaSource)+'</small>':''}</td>
        <td>${btn(e(c.code||c.no),'detail',c.key,'link')}<small>${c.code?c.key:'V'+c.v}${c.stage==='已退回'?'':' · '+desc(c)}</small></td>
        <td>${c.start}<small>至 ${c.end}</small></td><td>${num(c.rent)}<small>${e(feeCycle(c))}</small></td>
        <td>${badge(c.stage)}${c.stage==='已退回'?'<small>'+e(returnReason(c))+'</small>':''}</td>
        <td class="${L.archiveGap(c)?'danger':''}">${L.archiveGap(c)?'缺 '+L.missing(c).length+' 件':c.stage==='已退回'?'未归档':Object.keys(c.files).length+' / 4 件'}</td><td>${filter==='active'&&!L.next(db,c.unit)?btn('续租报价','quote',c.unit,'link'):btn(L.actions[c.stage]?'去处理':'查看档案','detail',c.key,'link')}</td></tr>`;
      }),'archive-table');
  }
  function collections(){
    return title('2026 年 12 月',search('搜索铺号、商户或流水号')+btn('导出收缴表','csv','bills','','download'))+summary()+
      `<section class="surface panel"><div class="panel-head">${tabFilter([['','本期应收'],['late','逾期欠缴'],['done','已结清'],['draft','有草稿']],filter)}<span class="hint">${asOf} ${L.DAY} · 金额单位为元</span></div>
      <div id="bill-list">${billList()}</div></section>`;
  }
  const draftValid=b=>b.draft&&!b.draft.partyChanged&&b.draft.balance===L.owing(b);
  function billList(){
    let source=db.bills.filter(b=>!filter||filter==='late'&&L.late(b)||filter==='done'&&!L.owing(b)||filter==='draft'&&b.draft);
    let note='';
    if(!source.length){
      if(filter==='draft'){
        source=db.bills.filter(L.late);
        note=listNote('可拟催缴草稿','以下逾期账单尚未保存草稿，点击「催缴草稿」可预览和编辑。');
      }
      if(!source.length){
        source=db.bills;
        note=listNote('本期收缴明细',filter==='done'?'本期账单均有未核销余额。':'本期没有逾期账单，无需催缴。');
      }
    }
    const bs=source.filter(b=>has(...unitFields(b.unit),L.record(db,b.unit)?.lessee,L.person(db,b.unit),b.contract,...b.receipts.map(r=>r.ref))).sort((a,b)=>L.owing(b)-L.owing(a));
    if(!bs.length&&q)return noMatch();
    return note+checkTable(['铺位 / 商户','应收','已到账','未核销','到期日','状态','操作'],bs.map(b=>{
      const id=b.unit,bal=L.owing(b),ar=L.sum(b.lines.map(l=>l.amount));
      return [btn(addr(id),'locate',id,'link')+'　'+e(L.person(db,id)),num(ar),num(ar-bal),
        bal?'<span class="danger">'+num(bal)+'</span>':num(bal),b.due,
        badge(bal?'欠缴':'已结清')+(b.draft?'<small>'+(draftValid(b)?'草稿待复核':'旧草稿失效')+'</small>':''),
        `<div class="actions">${btn('明细','bill',id,'link')}${bal?btn('登记到账','receive',id,'link')+btn('催缴草稿','draft',id,'link'):''}</div>`];
    }),'bill-table');
  }
  const plans=()=>db.units.map(u=>L.plan(db,u.id));
  const total=(list,key)=>L.sum(list.map(x=>x[key]));
  function budget(){
    const ps=plans(), target=total(ps,'target'),ar=total(ps,'ar'),paid=total(ps,'paid'),base=total(ps,'base'),projected=total(ps,'projected');
    const future=filter==='future';
    return title(future?'2027 年':'2026 年 12 月',btn('导出预算','csv','plans','','download')+btn('调整测算','adjust',selected,'primary','graph'))+
      `<section class="surface summary">${future?
      metric('已签年收入（元）',num(base),'','file')+metric('调整后预测（元）',num(projected),'','graph','sky')+metric('调整增减（元）',delta(projected-base),'','sync')+metric('调整铺位',Object.keys(db.plans).length,'共 '+db.units.length+' 铺','store'):
      metric('全口径预算（元）',num(target),'','graph')+metric('应收执行（元）',num(ar),percent(ar,target),'file','sky')+metric('到账执行（元）',num(paid),percent(paid,target),'money')+metric('应收偏差（元）',delta(ar-target),'','sync','alert')}</section>
      <section class="surface panel"><div class="panel-head">${tabFilter([['','本月执行'],['future','2027 调整方案']],filter)}${btn('计算规则','help','','link','help')}</div>
      <p class="explain">${future?'按 2027 年每月已签覆盖天数折算。调整方案替换年初指定月数的收入，不改变合同和应收。':'满租预算按各铺指导月租、物业费和推广费合计。执行按已签合同的本月应收与实际到账分别计算。'}</p>
      ${future?table(['铺位','2027 签约商户','已签收入','调整月租 × 月数','预测收入','调整增减','操作'],ps.map(p=>{
        const t=db.plans[p.id];
        return `<tr><td>${addr(p.id)}</td><td>${e([...new Set(p.leases.map(c=>c.tenant))].join('、')||'未签约')}</td><td>${num(p.base)}</td><td>${t?num(t.rent)+' × '+t.months+'<small>'+e(t.note)+'</small>':'—'}</td><td>${num(p.projected)}</td><td>${delta(p.diff)}</td><td>${btn('调整测算','adjust',p.id,'link')}${t?btn('撤销','removePlan',p.id,'link danger'):''}</td></tr>`;
      })):table(['铺位 / 商户','月度预算','合同租金','物业费','推广费','应收合计','已收','应收执行率','操作'],ps.map(p=>{
        const b=L.bill(db,p.id);
        return `<tr><td>${btn(addr(p.id),'locate',p.id,'link')}　${e(L.person(db,p.id))}</td><td>${num(p.target)}</td>${Object.keys(L.types).map(k=>'<td>'+num(b?.lines.find(l=>l.type===k).amount||0)+'</td>').join('')}<td>${num(p.ar)}</td><td>${num(p.paid)}</td><td>${percent(p.ar,p.target)}${bar(p.ar,p.target)}</td><td>${btn('调整测算','adjust',p.id,'link')}</td></tr>`;
      }))}</section>`;
  }
  function matchedSummary(ar,rc){
    const groups=[];
    for(const [name,entries] of [['应收 AR',ar],['到账 RC',rc]]){
      for(const [type,label] of Object.entries(L.types)){
        const part=entries.filter(r=>r.type===type);
        if(!part.length)continue;
        groups.push([name,label,part.length,num(total(part,'amount')),num(total(part,'finance')),delta(total(part,'diff')),
          badge('一致'),btn('查看分录','filter',part[0].kind+'|'+type,'link')]);
      }
    }
    return checkTable(['类别','科目','分录数','业务 / 元','财务 / 元','差额 / 元','状态','操作'],groups,'matched');
  }
  function finance(){
    const rows=L.reconcile(db),bad=rows.filter(r=>r.state!=='一致'),ar=rows.filter(r=>r.kind==='AR'),rc=rows.filter(r=>r.kind==='RC');
    const [kind,type]=filter.split('|'),summary=!kind&&!bad.length;
    const shown=!kind?bad:kind==='all'?rows:rows.filter(r=>r.kind===kind&&(!type||type===r.type));
    const label=kind==='AR'?'应收':'到账';
    const note=summary?listNote(rows.length+' 条分录逐行核对一致','按科目汇总本月应收和到账，新增核销后需重新对账。'):
      type?listNote(label+' · '+L.types[type]+'　'+shown.length+' 条',btn('查看全部'+label,'filter',kind,'link')):
      `<p class="explain">以唯一业务键逐行匹配，差额为业务减财务。应收差额 <b>${yuan(total(ar,'diff'))}</b>　到账差额 <b>${yuan(total(rc,'diff'))}</b>　<span class="muted">独立财务快照，新增核销后需重新对账。</span></p>`;
    return title('2026 年 12 月',btn('导入财务回执','import','','','upload')+btn('导出接口 JSON','payload','','primary','download'))+
      `<div class="summary surface">${metric('业务分录',L.ledger(db).length,'条','layer')}${metric('财务分录',db.finance.length,'条','file','sky')}${metric('一致',rows.length-bad.length,'条','sync')}${metric('待核对',bad.length,'条',bad.length?'warn':'check',bad.length?'alert':'')}</div>
      <section class="surface panel"><div class="panel-head">${tabFilter([['','差异明细'],['all','全部分录'],['AR','应收 AR'],['RC','到账 RC']],kind)}${btn('接口说明','schema','','link','help')}</div>
      ${note}
      ${summary?matchedSummary(ar,rc):checkTable(['唯一业务键','铺号','科目','业务 / 元','财务 / 元','差额 / 元','状态'],shown.map(r=>[
        '<span class="key">'+e(r.key)+'</span>',r.unit?btn(addr(r.unit),'bill',r.unit,'link'):'业务缺行',L.types[r.type||r.key.split('|').at(-1)],
        num(r.amount),num(r.finance),delta(r.diff),badge(r.state,r.state==='一致'?'green':'red')
      ]),'entries')}</section>
      <div class="supplement">${btn(bad.length?'下载差异 CSV':'下载对账明细 CSV','csv',bad.length?'diff':'entries','link','download')}${btn('模拟财务按业务全额入账','align','','','sync')}</div>`;
  }
  function render(){
    street?.destroy();street=null;
    if(page===0)ledgerStatuses=new Map(StreetTime.snapshot(db,L.DAY).items.map(x=>[x.id,x.operatingStatus]));
    header();
    main.innerHTML=(storage?'':'<div class="storage">本地存储不可用或原数据异常。本次仅在内存中操作，可导出后重置。</div>')+[home,archive,collections,budget,finance,()=>'<div id="street"></div>'][page]()+`<footer><span>永联商业街 · ${local?'招商台账 · 南北街':complete?'全街台账 · 249 份档案':directory?'位置和租期已脱敏，金额为模拟':'合成数据，仅供演示'}</span>${btn('推送记录','pushHistory','','link','mail')}${btn('操作记录 ('+db.events.length+')','log','','link','history')}</footer>`;
    if(page===0)revealPlot();
    if(page===5)street=StreetPage.install({db,selected,pick:id=>selected=id,showShop,go:onAction,modal,showBrief,saveTable,searchUnit,escape:e});
  }
  function showBrief(snapshot){
    openPush({db,snapshot,modal,download,saveTable,escape:e,saveDemo(row){
      const event=L.log(db,row.street,'模拟推送',row.date+' · '+row.role+'简报，未发送');
      event.push=row;
      persist();
      $('footer [data-act="log"]').lastChild.textContent='操作记录 ('+db.events.length+')';
      return storage;
    }});
  }
  function navigate(index,f=''){
    profile=null;page=Number(index);zone='';filter=f;q='';scale=1;pan=[0,0];dialog.close();render();window.scrollTo(0,0);
  }
  // 二次确认只在提交时写入。表单预览始终基于副本。
  let submit=null,preview=null,profile=null;
  const field=(label,html,cls='')=>`<label class="field ${cls}"><span>${label}</span>${html}</label>`;
  const input=(name,value='',extra='')=>`<input name="${name}" value="${e(value)}" required ${extra}>`;
  const amount=(label,value)=>field(label,input('rent',value,'inputmode="decimal" maxlength="10"'));
  const option=(k,v,sel)=>`<option value="${e(k)}" ${k===sel?'selected':''}>${e(v)}</option>`;
  const unitPicker=(ids,id)=>field('铺位',`<select name="unit">${ids.map(s=>option(s,L.address(db,s)+'　'+L.person(db,s),id)).join('')}</select>`);
  const note=(name='note',hint='',value='',limit=120)=>`<textarea name="${name}" rows="3" placeholder="${e(hint)}" maxlength="${limit}" required>${e(value)}</textarea>`;
  const confirmBox=msg=>`<label class="confirm"><input type="checkbox" name="confirm" required><span>${msg}</span></label>`;
  const helpText=s=>`<div class="tip">${s}</div>`;
  const mini=(id,name)=>`<div class="person"><b>${e(id)}</b>${e(name)}</div>`;
  const data=()=>Object.fromEntries(new FormData($('#form')));
  function modal(title,body,action='',handler=null,extra='',large=false,side=false){
    street?.pause();submit=handler;preview=null;
    if(dialog.open&&dialog.matches(':modal')===side)dialog.close();
    dialog.className=side?'shop-profile tour-panel':large?'large':'';
    dialog.innerHTML=`<form id="form"><div class="dialog-head"><h2 id="dialog-title">${title}</h2>${small('关闭','close','close')}</div>
      <div class="dialog-content">${body}</div><div id="error" role="alert"></div>
      <div class="dialog-foot">${extra}${btn(profile?'返回档案':action?'取消':'关闭','close')}${action?`<button type="submit" class="primary">${action}</button>`:''}</div></form>`;
    if(!dialog.open)side?dialog.show():dialog.showModal();
    else{
      // 原对话框内切换铺位和表单时，旧按钮已从 DOM 移除，焦点必须留在新内容中。
      const title=$('#dialog-title');
      title.tabIndex=-1;
      title.focus({preventScroll:true});
    }
    $('.dialog-content').scrollTop=0;
  }
  function error(msg){$('#error').textContent=msg}
  function commit(msg,continuation){
    const expanded=!!$('.sp-expanded');
    persist();
    if(!profile)dialog.close();
    if(profile&&street?.touring){
      street.refresh();
      $('footer [data-act="log"]').lastChild.textContent='操作记录 ('+db.events.length+')';
    }else{
      render();
      if(expanded)street?.expand(true);
    }
    if(continuation)continuation();
    else if(profile)openProfile(profile.id,profile.scope,msg);
    else toast(msg);
  }
  function updatePreview(){
    if(!preview)return;
    try{preview(data())}catch(err){$('#preview').textContent=err.message}
  }
  function leaseExtras(c={}){
    const optional=(key,val,attrs)=>input(key,val,attrs).replace(' required','');
    return '<div class="two">'+field('合同编号（选填）',optional('code',c.code,'maxlength="48" placeholder="保留系统版本号"'))+
      field('主营店品（选填）',optional('goods',c.goods,'maxlength="32" placeholder="默认使用铺位业态"'))+
      field('付款周期','<select name="cycle">'+L.cycles.map(k=>option(k,k,feeCycle(c))).join('')+'</select>')+
      field('押金（元，选填）',optional('deposit',c.deposit==null?'':c.deposit/100,'inputmode="decimal" maxlength="10" placeholder="未登记"'))+'</div>';
  }
  function termFields(c,attrs=''){
    return '<div class="two">'+field('起租日',input('start',c.start,'type="date" '+attrs))+field('截止日',input('end',c.end,'type="date" '+attrs))+'</div>';
  }
  function editLease(key){
    const c=L.version(db,key),u=L.unit(db,c.unit),inForce=L.current(db,c.unit)===c;
    modal('编辑合同与租赁信息',mini(c.key,L.address(db,c.unit))+
      helpText(c.rentPlan?'更正租期、租金、周期请在合同详情点击「修改收款计划」。已出账及核销保持不变。':'仅填写演示资料。更正保留原版本号和操作记录。付款周期与押金仅作登记，已出账金额、缴款日及核销保持不变。')+
      '<div class="two">'+field('店铺名',input('tenant',c.tenant,'maxlength="24"'))+
      field('承租人',input('lessee',c.lessee,'maxlength="40" placeholder="请填写虚构代称"'))+
      amount('合同月租（元）',c.rent/100)+(inForce?field('建筑面积（㎡）',`<input name="area" value="${e(u.area)}" inputmode="decimal" maxlength="8" ${u.area?'required':'placeholder="待核"'}>`):'')+'</div>'+
      termFields(c)+leaseExtras(c)+field('合同条款及备注',note('note','租赁约定',c.note,240))+
      confirmBox('已核实本次更正，面积同步至铺位台账。'),'保存更正',f=>{
        L.editLease(db,key,f);q='';filter='';zone='';selected=c.unit;
        commit('合同资料已更新',profile?undefined:()=>detail(key));
      },'',true);
  }
  function quotation(id){
    const ids=db.units.filter(u=>!u.unknown&&!L.next(db,u.id)).map(u=>u.id);
    id=id||ids.find(s=>!L.current(db,s))||ids[0];
    if(!ids.length)return toast('全部铺位已有后续版本，可在合同档案继续处理');
    modal('新建报价',unitPicker(profile?[id]:ids,id)+field('店铺名',input('tenant','','maxlength="24" placeholder="填写演示店名"'))+
      field(complete?'承租人（选填）':'承租人代称（选填）','<input name="lessee" maxlength="40" placeholder="仅填写虚构代称，勿填真实姓名">')+
      `<div class="two">${amount('月租金（元）','')}${field('租期','<select name="months"><option value="12">12 个月</option><option value="24">24 个月</option><option value="36">36 个月</option><option value="custom">自定义起止日</option></select>')}</div>
      <div id="quote-term" hidden>${termFields({},'disabled')}</div>${leaseExtras()}
      <div class="tip" id="preview"></div>`+field('报价依据',note('note','如入驻装修期、同区位租金参考'))+confirmBox('已核对铺位、商户与报价，提交人工审批。'),
      '提交报价',f=>{
        const c=L.quote(db,f);selected=c.unit;filter='';q='';zone='';
        commit('报价已提交',()=>detail(c.key));
      });
    const changeUnit=()=>{
      const s=data().unit,t=L.current(db,s),old=L.latest(db,s);
      const prev=old?.stage==='已退回'?old:t;
      $('[name="tenant"]').value=prev?.tenant||'';
      $('[name="lessee"]').value=prev?.lessee||'';
      $('[name="rent"]').value=(prev?.rent??L.unit(db,s).guide)/100;
      $('[name="code"]').value='';
      $('[name="goods"]').value=prev?.goods||'';
      $('[name="cycle"]').value=feeCycle(prev||{});
      $('[name="deposit"]').value=prev?.deposit==null?'':prev.deposit/100;
      const term=L.renewalDates(t,12);
      $('[name="start"]').value=term.start;
      $('[name="end"]').value=term.end;
    };
    changeUnit();
    $('[name="unit"]').onchange=()=>{changeUnit();updatePreview()};
    preview=f=>{
      const u=L.unit(db,f.unit),t=L.current(db,f.unit);
      const custom=f.months==='custom';
      $('#quote-term').hidden=!custom;
      for(const input of document.querySelectorAll('#quote-term input'))input.disabled=!custom;
      const term=custom?data():L.renewalDates(t,Number(f.months));
      $('#preview').innerHTML=`拟租期 ${term.start} 至 ${term.end}，指导月租 ${yuan(u.guide)}。<br>${L.money(f.rent)<u.guide?'低于指导价，报价通过后须招商负责人特批。':'达到指导价，报价通过后转合同复核。'} 另收物业及推广费 ${yuan(u.service+u.promo)} / 月。`;
    };
    updatePreview();
  }
  function completeRecord(id){
    const u=L.unit(db,id),partial=u.incomplete;
    const [min,max]=StreetTime.bounds(db);
    const dates='min="'+min+'" max="'+max+'"';
    modal('补录租约 · '+addr(id),helpText('仅填写演示代称。按录入的租金与租期测算预算。未提供收款计划，不会自动出账或催缴。')+
      field('店铺名',input('tenant',partial.tenant,'maxlength="24"'))+
      field('承租人代称',input('lessee',partial.lessee,'maxlength="40" placeholder="请勿填写真实姓名"'))+
      termFields(partial,dates)+'<div class="two">'+field('建筑面积（㎡）',input('area',u.area,'inputmode="decimal" maxlength="8"'))+
      amount('合同月租（元）',u.guide/100)+'</div>'+leaseExtras()+field('合同条款及备注',note('note','','演示补录，未提供收款计划。',240))+
      confirmBox('已核实演示资料，模拟登记已签租约。'),'确认补录',f=>{
        L.completeRecord(db,id,f);filter='';q='';zone='';commit('租约已补录，未生成应收');
      });
  }
  function editUnit(id){
    const u=L.unit(db,id);
    modal('编辑铺位资料 · '+addr(id),helpText('已约定的月租、物业费、推广费及已出账金额保持不变。'+(complete?'':'未核实面积时可保留待核。'))+
      field('建筑面积（㎡）',u.area?input('area',u.area,'inputmode="decimal" maxlength="8"'):'<input name="area" inputmode="decimal" maxlength="8" placeholder="待核">')+
      field('规划业态',input('category',u.category,'maxlength="14"'))+
      field('铺位备注（选填）',note('remark','如临街朝向、设施情况',u.remark).replace(' required',''))+
      confirmBox('已核对本次基础资料变更。'),'保存资料',f=>{
        L.editUnit(db,id,f);commit('铺位资料已更新');
      });
  }
  function scanReference(id){
    const scan=scanFor(id);
    return scan?'<h3>历史扫描目录</h3>'+helpText(
      e(scan.address)+'　'+scan.dates.map(e).join('　')+'<br>'+
      (scan.units.length>1?'旧目录把两间写在一起，当前台账分别建档。':'')+
      '日期取自文件名，仅供查找原件，不计入租期或账单。'):'';
  }
  function unitHistory(id,date=L.DAY){
    const list=contracts(id),u=L.unit(db,id),reference=scanReference(id);
    if(date!==L.DAY){
      const rows=list.filter(c=>c.signed&&c.start<=date);
      return modal(addr(id)+' · 铺位履历',helpText(date+' · 只读，仅列出截至该日已起租的签约记录。')+
        (rows.map(c=>`<div class="history-item"><b>${e(c.tenant)} · ${yuan(c.rent)}/月</b><p>${c.start} 至 ${c.end}</p></div>`).join('')||
        '<p class="muted">暂无符合条件的签约记录。</p>')+reference);
    }
    modal(addr(id)+' · 铺位履历',info([['规划业态',e(u.category)],['建筑面积',area(u)],['指导月租',yuan(u.guide)],['物业 / 推广费',yuan(u.service)+' / '+yuan(u.promo)]])+
      (u.unknown?helpText('租期待核 · '+e(u.incomplete.tenant||'店名待核')+' · '+e(u.incomplete.lessee||'承租人待核')+'<br>'+(u.incomplete.start||'待核')+' 至 '+(u.incomplete.end||'待核')):'')+
      (u.remark?helpText('铺位备注　'+e(u.remark)):'')+'<h3>合同与报价记录</h3>'+(list.map(c=>`<div class="history-item"><div class="line"><b>${e(c.tenant)} · ${e(c.lessee||'承租人待核')} · ${yuan(c.rent)}/月</b>${badge(c.stage)}</div>${contractLink(c)}</div>`).join('')||'<p class="muted">尚无历史记录</p>')+reference,
      '',null,!u.unknown&&!L.next(db,id)?btn('新建报价','quote',id,'primary','plus'):'');
  }
  function planLink(c){
    const editable=c.signed||c.stage==='报价待审';
    if(!c.rentPlan)return editable?btn('生成收款计划','contractAI',c.key,'link','calendar'):'';
    const {rows}=c.rentPlan;
    return '<div class="line"><b>固定租金 · '+rows.filter(r=>r.amount).length+' 笔 '+yuan(L.sum(rows.map(r=>r.amount)))+'</b>'+
      (editable?btn('修改收款计划','contractAI',c.key,'link','calendar'):btn('导出收款计划','exportRent',c.key,'link','download'))+'</div>'+
      '<small>'+(!c.signed?'未签预览 · ':'')+'计划不计入固定月账，已出账及核销保持不变。</small>';
  }
  function detail(key){
    const c=L.version(db,key),i=L.steps.indexOf(c.stage),s=L.actions[c.stage];
    const trail=c.trail.map(a=>`<p><b>${e(a.role)} · ${e(a.action)}</b>　${e(a.memo)}</p>`).join('');
    const low=c.rent<L.unit(db,c.unit).guide;
    const checklist=L.docs.map((k,j)=>`<div class="item"><b>${k}</b>${c.files[k]?'<span>'+e(c.files[k])+'</span>':i>=j+3?btn('缺件 · 补录','supplement',key,'link danger','',`data-doc="${k}"`):'<span class="muted">待生成</span>'}</div>`).join('');
    const pre=contracts(c.unit).find(x=>x.no===c.no&&x.v===c.v-1);
    modal('合同档案 · V'+c.v,
      `<div class="line"><h3>${c.key}</h3>${badge(c.stage)}</div>
      <div class="line"><span>合同编号　${e(c.code||c.no)}</span>${c.signed||c.stage==='报价待审'?btn('编辑租约','editLease',key,'link','edit'):''}</div>
      ${info([['主营店品',e(goodsOf(c))],['付款周期 / 押金',e(feeCycle(c))+' · '+(c.deposit==null?'未登记':yuan(c.deposit))]])}
      ${info([['店铺名 / 铺位号',e(c.tenant)+' · '+addr(c.unit)],['承租人',e(c.lessee||'待核')],['建筑面积',area(L.unit(db,c.unit))],['合同月租',yuan(c.rent)],['起租日',c.start],['截止日',c.end]])}
      ${helpText(e(c.note)+(pre?'<br>较上一版本月租变化 '+delta(c.rent-pre.rent)+' 元。':'')+(low?'<br>报价低于指导月租 '+yuan(L.unit(db,c.unit).guide)+'，新报价需加签。':''))}
      ${planLink(c)}
      <div class="line"><h3>材料检查 · ${Object.keys(c.files).length} / 4</h3>${btn('全部版本','unitHistory',c.unit,'link')}</div>
      <div class="items">${checklist}</div>
      ${trail?'<div class="trail">'+trail+'</div>':''}
      ${s?`<div class="step">模拟角色　<b>${s[1]}</b>　/　${c.stage}</div>`+field(i<3?'审核意见':'凭证编号',input('memo','','maxlength="100" placeholder="'+(['填写报价复核意见','填写特批依据','填写合同审批意见','输入用印登记号','输入移交单号','输入归档回执号'][i])+'"'))+
      confirmBox(i===3?'已核对合同条款，模拟用印后将纳入对应年度已签预算。':'已人工核对，确认执行「'+s[0]+'」。'):''}`,
      s?s[0]:'', f=>{
        const updated=L.advance(db,key,L.steps[i],f.memo);
        commit(updated.stage,()=>detail(key));
      },s&&i<=2?btn('退回修改','reject',key,'danger'):c.stage==='已退回'&&!L.next(db,c.unit)?btn('重新报价','quote',c.unit,'primary'):'');
  }
  function reject(key){
    const c=L.version(db,key);
    modal('退回修改',mini(c.key,c.tenant)+helpText('退回后保留此版本，重新报价将生成新版本。')+field('退回原因',note('memo','请说明需修改的条款','',100)), '确认退回',f=>{
      L.advance(db,key,c.stage,f.memo,true);commit('已退回，原版本已保留',()=>detail(key));
    });
  }
  function supplement(key,doc){
    modal('补录'+doc,mini(key,L.version(db,key).tenant)+field('材料索引号',input('ref','','placeholder="请输入查找到的档案编号" maxlength="70"'))+confirmBox('已人工核验对应材料，本地仅登记索引，不存储原件。'),'确认补录',f=>{
      L.supplement(db,key,doc,f.ref);commit('材料已补录',()=>detail(key));
    });
  }
  const allocation=a=>a.map(x=>L.types[x.type]+' '+yuan(x.amount)).join('、');
  function leaseReminder(x,future){
    if(x.next)return (x.active?'后续合同已签，':'已签约，')+x.next.start+' 起租。';
    if(x.active){
      const remaining=x.days?'距到期 '+x.days+' 天':'合同于所选日期到期';
      if(x.pending)return remaining+'，续租报价处于「'+x.pending.stage+'」。';
      return remaining+(x.renewal?'，请跟进续租。':'。');
    }
    if(x.pending)return '报价尚未用印，未计入在租。';
    if(x.base==='待核')return '租期资料不全，需核实原租约。';
    if(x.base==='已到期')return '以上为上期租约，续签或退租待核实。';
    if(x.base==='空置'&&!future)return '暂无生效租约，可跟进入驻意向。';
    return '所选日期没有已签租约覆盖，实际状态待核实。';
  }
  function visitForm(id,finish=false){
    const pending=L.visits(db).find(v=>v.id===id),u=L.unit(db,id);
    const topic=pending?.topic||(L.late(L.bill(db,id))?'收款':u.unknown?'资料核实':L.current(db,id)?'续租':'招商');
    const settings=finish?'':`<div class="two">${field('跟进事项','<select name="topic">'+L.topics.map(t=>option(t,t,topic)).join('')+'</select>')}
      ${field('下次回访日',input('date',pending?.date||StreetTime.shift(L.DAY,1),'type="date" min="'+L.DAY+'"'))}</div>`;
    modal(finish?'办结回访':pending?'更新回访':'记录跟进',mini(L.address(db,id),L.person(db,id))+
      (pending?helpText(e(pending.date+' · '+pending.topic+' · '+pending.memo)):'')+settings+
      field(finish?'处理结果':'跟进情况',note('memo','仅填写演示内容，请勿录入真实联系方式','',200))+
      helpText(finish?'办结后从待回访清单移除，原有记录仍在档案中。租约和账单状态保持不变。':
        '每铺保留一次下次回访安排。记录只在本机保存，不发送消息。'),
      finish?'确认办结':'保存跟进',f=>{
        L.followUp(db,id,{...f,action:finish?'finish':'schedule'});
        commit(finish?'回访已办结，记录已保留。':'已安排 '+f.date+' 回访。');
      });
  }
  function profileActions(x,s){
    const id=x.id;
    if(s.date!==L.DAY)return `<div class="shop-readonly">${s.tag} · 只读${btn('查看'+asOf+'档案','currentShop',id,'link','calendar')}</div>`;
    const visit=s.visits.find(v=>v.id===id),next=x.pending||x.next;
    const lease=x.base==='待核'?btn('补录租约','complete',id,'','file'):
      next?btn(next.signed?'后续合同':'继续审批','detail',next.key,'','file'):
      btn(x.active?'续租报价':'新建报价','quote',id,'','plus');
    return `<div class="shop-actions" role="group" aria-label="本铺业务">
      ${x.balance>0?btn('登记到账','receive',id,'primary','money'):''}
      ${x.overdue?btn('催缴草稿','draft',id,'','mail'):''}
      ${lease}
      ${x.active?btn('编辑租约','editLease',x.active.key,'','edit'):''}
      ${btn(visit?'更新回访':'记录跟进','visit',id,'','calendar')}
      ${btn('经营测算','scenario',id,'sim-trigger','graph')}
      ${btn('编辑资料','editUnit',id,'','edit')}
    </div>${visit?`<div class="shop-visit"><div><b>下次回访　${visit.date} · ${e(visit.topic)}</b><p>${e(visit.memo)}</p></div>
      ${btn('办结回访','finishVisit',id,'link','check')}</div>`:''}`;
  }
  // 切换档案时同步街区或台账的选中项。保留本次打开的一组铺位，处理后仍能继续逐铺核对。
  function openProfile(id,scope,notice=''){
    if(page===5)return street.inspect(id,scope,notice);
    selected=id;
    if(!matches().some(u=>u.id===id)){
      zone='';filter='';q='';$('#q').value='';
    }
    updateHome();
    $('.shop.selected, .ledger .chosen button')?.focus({preventScroll:true});
    const s=StreetTime.snapshot(db,L.DAY);
    showShop(s.items.find(x=>x.id===id),s,scope||{label:'台账',ids:matches().map(u=>u.id)},notice);
  }
  function dismiss(){
    if(profile&&!dialog.classList.contains('shop-profile'))return openProfile(profile.id,profile.scope);
    profile=null;
    dialog.close();
    street?.exitTour();
  }
  function shopPager(id,{label,ids}){
    const index=ids.indexOf(id);
    if(index<0||ids.length<2)return '';
    return `<div class="shop-pager" role="group" aria-label="切换档案">
      ${btn('上一铺','browse',ids[index-1],'','right',index===0?'disabled':'')}
      <span>${e(label)}　${index+1} / ${ids.length}</span>
      ${btn('下一铺','browse',ids[index+1],'','right',index===ids.length-1?'disabled':'')}
    </div>`;
  }
  // 抽屉沿用完整档案。只有街景中的档案允许继续操作镜头，业务表单仍然使用模态对话框。
  function connectPanel(previous){
    const head=dialog.querySelector('.dialog-head'),scroll=dialog.querySelector('.dialog-content');
    const grip=document.createElement('button');
    grip.type='button';grip.className='tour-grip';
    const label=()=>{
      const raised=document.body.classList.contains('tour-raised');
      grip.setAttribute('aria-expanded',String(raised));
      grip.setAttribute('aria-label',raised?'收起档案':'展开档案');
    };
    function raise(value){
      document.body.classList.toggle('tour-raised',value);label();
    }
    label();head.prepend(grip);
    let dragY=0;
    head.onpointerdown=ev=>{
      if(!grip.offsetWidth||ev.target.closest('.quiet'))return;
      dragY=ev.clientY;head.setPointerCapture(ev.pointerId);
    };
    head.onpointerup=ev=>{
      if(!head.hasPointerCapture(ev.pointerId))return;
      const dy=ev.clientY-dragY;
      if(Math.abs(dy)>24)raise(dy<0);
      else if(Math.abs(dy)<6)raise(!document.body.classList.contains('tour-raised'));
    };
    grip.onclick=ev=>{if(!ev.detail)raise(!document.body.classList.contains('tour-raised'))};
    const entries=[['铺位','.shop-overview section'],['收缴','.shop-payments'],['合同','.shop-contracts'],['预算','.shop-budget'],['记录','.trail']]
      .map(([name,selector])=>({name,el:scroll.querySelector(selector)})).filter(v=>v.el);
    const nav=document.createElement('div');
    nav.className='tour-tabs';nav.setAttribute('role','group');nav.setAttribute('aria-label','跳转至档案栏目');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const offset=i=>i?entries[i].el.getBoundingClientRect().top-scroll.getBoundingClientRect().top+scroll.scrollTop-10:0;
    let active=0,pinned=null;
    const activate=i=>{
      active=i;
      entries.forEach(({button},j)=>button.setAttribute('aria-current',i===j?'location':'false'));
      nav.style.setProperty('--at',i);
    };
    function jump(i,smooth){
      pinned=i;activate(i);
      scroll.scrollTo({top:offset(i),behavior:smooth&&!reduced?'smooth':'instant'});
    }
    // 末尾几个栏目可能落在同一屏。保留点击的栏目，直到用户主动滚动。
    const unpin=()=>{pinned=null};
    for(const type of ['wheel','touchstart','pointerdown','keydown'])scroll.addEventListener(type,unpin,{passive:true});
    entries.forEach((v,i)=>{
      const b=v.button=document.createElement('button');
      b.type='button';b.textContent=v.name;nav.append(b);
      b.onclick=()=>jump(i,true);
    });
    nav.style.setProperty('--count',entries.length);
    head.after(nav);
    activate(0);
    scroll.onscroll=()=>{
      if(pinned!==null)return;
      let i=0;
      if(scroll.scrollTop>0&&Math.ceil(scroll.scrollTop+scroll.clientHeight)>=scroll.scrollHeight-1)i=entries.length-1;
      else while(i+1<entries.length&&offset(i+1)<=scroll.scrollTop+22)i++;
      if(i!==active)activate(i)
    };
    if(previous&&!reduced){
      scroll.animate([{opacity:.35},{opacity:1}],{duration:210,easing:'ease-out'});
      head.querySelector('.shop-heading').animate([{opacity:.35},{opacity:1}],{duration:190});
    }
    if(previous?.section){
      const n=entries.findIndex(v=>v.name===previous.section);
      if(n>0)jump(n,false);
    }
  }
  function operatingControls(u,current){
    const choice=name=>btn((name===current?icon('check',15):'<i></i>')+e(name),'setOperating',name,
      'operating-choice','','aria-pressed="'+(name===current)+'"');
    const custom=db.customOperatingStatuses||[];
    return `<div class="operating" role="group" aria-label="经营状态">
      <div class="operating-head"><span>经营状态</span>
        ${u.operatingStatus?btn('恢复自动','setOperating','','link'):'<span class="muted">'+(current==='未设置'?current:'自动判断')+'</span>'}
        ${btn('自定义','customOperating',u.id,'link','plus')}
      </div>
      <div class="operating-options">${L.operatingStatuses.map(choice).join('')}</div>
      ${custom.length?'<div class="operating-custom">'+custom.map(choice).join('')+'</div>':''}
    </div>`;
  }
  function chooseOperating(name,create=false){
    const {id,scope}=profile;
    if(!create&&L.unit(db,id).operatingStatus===name)return;
    L.setOperatingStatus(db,id,name,{create});
    commit('',()=>{
      openProfile(id,scope,storage?'':'本地存储不可用，经营状态仅在本次打开时有效。');
      const group=dialog.querySelector('.operating');
      const selected=group.querySelector('[aria-pressed="true"]')||group.querySelector('button');
      selected.focus({preventScroll:true});
      group.scrollIntoView({block:'nearest'});
    });
  }
  function customOperating(id){
    const custom=db.customOperatingStatuses||[];
    const list=custom.map(name=>{
      const count=db.units.filter(u=>u.operatingStatus===name).length;
      return `<div class="item"><b>${e(name)}</b>${count?'<span class="muted">'+count+' 铺使用中</span>':btn('删除','removeOperating',name,'link danger')}</div>`;
    }).join('');
    modal('自定义经营状态',mini(L.address(db,id),L.person(db,id))+
      field('状态名称',input('operatingStatus','','maxlength="12" placeholder="如 试营业，最多 12 字"'))+
      helpText('新增后立即应用于本铺，同一账套的其他铺位也可选用。标记仅供跟进，不改变租约或账款。')+
      (list?'<h3>已有自定义状态</h3><div class="items">'+list+'</div>':''),
      '添加并应用',f=>chooseOperating(f.operatingStatus,true));
    $('[name="operatingStatus"]').focus();
  }
  // 档案的租约、应收与核销共用街区快照。只有演示日能展示没有历史时间戳的业务资料。
  function showShop(x,s,scope,notice=''){
    const u=L.unit(db,x.id),today=s.date===L.DAY;
    const ref=x.active||x.next||x.pending||(x.base==='已到期'?x.prior:today?u.incomplete:null);
    const name=ref?.tenant||x.tenant;
    const title=`<span class="shop-heading"><span class="avatar">${icon('store',26)}</span>
      <span><span class="shop-name-line">${e(name)} ${badge(x.base)}${x.renewal?badge('临期'):''}</span>
      <small>${e(x.address)}${directory?'　'+e(x.id):''}</small></span></span>
      <small class="shop-date">店铺档案 · ${s.tag} ${s.date}</small>`;
    const facts=[['规划业态',e(u.category)],['建筑面积',area(u)]];
    if(ref?.goods&&ref.goods!==u.category)facts.push(['主营店品',e(ref.goods)]);
    if(ref){
      const prior=ref===x.prior,quote=ref===x.pending;
      const rate=ref.rent&&u.area&&u.areaSource!=='上期参考'?'<small>'+num(Math.round(ref.rent/u.area))+' 元/㎡·月</small>':'';
      facts.push([prior?'上期承租人':'承租人',e(ref.lessee||'待核')],
        [prior?'上期月租':quote?'报价月租':'合同月租',ref.rent==null?'待核':yuan(ref.rent)+rate],
        [quote?'拟起租日':'起租日',ref.start||'待核'],[quote?'拟到期日':'到期日',ref.end||'待核']);
    }
    const others=today&&ref?.lessee?sameLessee(ref.lessee,x.id):[];
    const versions=contracts(x.id).filter(c=>today||c.signed&&(s.future||c.start<=s.date));
    const notes=today?db.events.filter(a=>a.id===x.id):[];
    const body=(notice?'<div class="shop-saved" role="status">'+icon('check')+e(notice)+'</div>':'')+
      profileActions(x,s)+`<div class="shop-overview">
      <section><h3>${icon('pin')}铺位与租约</h3>
        ${today?operatingControls(u,x.operatingStatus):''}
        ${x.insight?`<p class="shop-hint">${e(x.insight.label)}　${e(x.insight.note)}</p>`: ''}
        ${info(facts)}
        <p class="shop-hint">${leaseReminder(x,s.future)}</p>
        ${u.remark?'<p>铺位备注　'+e(u.remark)+'</p>':''}
        ${others.length?'<p>同一承租方的其他铺位　'+others.map(v=>btn(addr(v.id),'otherShop',v.id,'link')).join('、')+'</p>':''}
      </section>
      ${shopPayments(x,s)}
    </div>
    ${versions.length?`<section class="shop-contracts"><h3>${icon('file')}${today?'合同与报价':'已签合同'}（${versions.length}）</h3>
      ${versions.map(c=>shopContract(c,x,today)).join('')}</section>`:''}
    ${today?scanReference(x.id)+shopBudget(u):'<p class="muted">铺位基础资料取自最新台账。版本流转、材料和预算请查看'+asOf+'档案。</p>'}
    ${notes.length?'<section class="trail"><h3>本铺操作记录</h3>'+notes.map(a=>`<p><b>${e(a.kind)}</b><small>${new Date(a.time).toLocaleString('zh-CN')}</small>${e(a.note)}</p>`).join('')+'</section>':''}`;
    const action=page===5?btn(today?'进入一铺一档':'进入'+asOf+'台账','locate',x.id,'primary','map'):
      btn('在街区查看','streetShop',x.id,'primary','cube');
    const side=!!street?.touring;
    const previous=side&&profile&&dialog.classList.contains('tour-panel')?{
      section:dialog.querySelector('.tour-tabs [aria-current="location"]')?.textContent
    }:null;
    profile=null;
    modal(title,body,'',null,shopPager(x.id,scope)+'<span class="shop-source">'+(complete?'':directory?'脱敏档案<span>金额模拟</span>':'合成数据<span>仅供演示</span>')+'</span>'+action,false,side);
    profile={id:x.id,scope};
    dialog.classList.add('shop-profile');
    if(side)connectPanel(previous);
  }
  function shopPayments(x,s){
    const heading='<h3>'+icon('money')+'租金收缴</h3>';
    if(x.ar===null){
      const message=s.future?'仅推演租约，未来到账未知。':!s.billing?(complete?'所选日期无对应账单。':'所选日期无模拟账单。'):x.base==='待核'?'租期待核，未生成账单。':
        x.active?'未提供收款计划，未生成应收。':'本铺无生效租约，未生成应收。';
      return '<section class="shop-payments">'+heading+'<p class="muted">'+message+'</p></section>';
    }
    const b=L.bill(db,x.id),today=s.date===L.DAY;
    const state=x.overdue?'逾期 '+StreetTime.diff(x.due,s.date)+' 天':x.balance?'待缴':'已结清';
    const diffs=today?L.reconcile(db).filter(row=>row.unit===x.id&&row.state!=='一致'):[];
    return `<section class="shop-payments"><div class="line">${heading}${badge(state,x.overdue?'red':x.balance?'blue':'green')}</div>
      <dl class="shop-totals">${kv('本期应收',yuan(x.ar))}${kv('已到账',yuan(x.paid))}${kv(x.overdue?'欠缴':'未核销',`<span class="${x.overdue?'danger':''}">${yuan(x.balance)}</span>`)}</dl>
      ${bar(x.paid,x.ar)}
      <div class="line muted"><span>缴款日 ${x.due}</span><span>已收 ${percent(x.paid,x.ar)}</span></div>
      <p>${allocation(b.lines)}</p>
      ${b.lines.find(l=>l.type==='rent')?.amount!==x.rent?'<p class="shop-hint">本期按出账时的固定租金收缴，合同更正不追溯调整账单。</p>':''}
      <h4>到账核销记录</h4>
      ${x.receipts.map(r=>`<div class="shop-receipt"><div class="line"><time>${r.date}</time><b>${yuan(r.amount)}</b></div><small>${e(r.ref)}　${allocation(r.allocations)}</small></div>`).join('')||'<p class="muted">截至所选日期暂无到账。</p>'}
      ${today?'<p class="muted">业财对账　'+(diffs.length?diffs.map(r=>`<span class="danger">${r.ref?e(r.ref):'应收'} ${L.types[r.type]} ${r.state}，差额 ${yuan(r.diff)}</span>`).join('<br>'):'本铺业务分录与财务回执一致')+'</p>':''}
      ${today&&b.draft?'<p>催缴草稿（'+(draftValid(b)?'待复核':'已失效')+'，未发送）<br>'+e(b.draft.text)+'</p>':''}
    </section>`;
  }
  function shopContract(c,x,today){
    const kind=c===x.active?'在租合同':c===x.next?'待起租':c.signed?'历史合同':'报价';
    const label=today?btn(e(c.key),'detail',c.key,'link','file'):e(c.key);
    const materials=today&&c.stage!=='已退回'?L.docs.map((doc,i)=>{
      const due=L.steps.indexOf(c.stage)>=i+3;
      return kv(doc,c.files[doc]?e(c.files[doc]):due?'<span class="danger">缺件</span>':'待生成');
    }).join(''):'';
    return `<article>
      <div class="line"><div>${label} <span class="shop-kind">${kind}</span></div>${today?badge(c.stage):''}</div>
      <p><b>${e(c.tenant)}</b>　${e(c.lessee||'承租人待核')}　${yuan(c.rent)}/月　${c.start} 至 ${c.end}</p>
      <p>${c.code?'合同编号 '+e(c.code)+'　':''}${e(goodsOf(c))} · ${e(feeCycle(c))}${c.deposit==null?'':' · 押金 '+yuan(c.deposit)}</p>
      ${today?`<small>${e(c.note)}</small>${materials?'<dl class="shop-docs">'+materials+'</dl>':''}
        ${c.trail.map(a=>`<p>${e(a.role)} · ${e(a.action)}　${e(a.memo)}</p>`).join('')}`:''}
    </article>`;
  }
  function shopBudget(u){
    const plan=L.plan(db,u.id),adjustment=db.plans[u.id];
    return `<section class="shop-budget"><div class="line"><h3>${icon('graph')}经营预算</h3>${btn('调整测算','adjust',u.id,'link','graph')}</div>
      <p>指导月租 ${yuan(u.guide)}　物业费 ${yuan(u.service)}　推广费 ${yuan(u.promo)}</p>
      <dl class="shop-totals">${kv('满租月预算',yuan(plan.target))}${kv('2027 已签收入',yuan(plan.base))}${kv('2027 预测收入',yuan(plan.projected))}</dl>
      ${adjustment?'<p>调整月租 '+yuan(adjustment.rent)+' × '+adjustment.months+' 个月　'+e(adjustment.note)+'</p>':''}
      <small>预算仅用于经营测算，不计入合同应收。</small></section>`;
  }
  function billDetail(id){
    const b=L.bill(db,id),bal=L.owing(b),ar=total(b.lines,'amount');
    modal('本月收缴明细',mini(L.address(db,id),L.person(db,id))+btn(b.contract,'detail',b.contract,'link','file')+
      info([['应收合计',yuan(ar)],['到期日',b.due],['已到账',yuan(ar-bal)],['未核销',yuan(bal)]])+
      '<h3>应收组成</h3><div class="items">'+b.lines.map(l=>`<div class="item"><span>${L.types[l.type]}</span><b>${yuan(l.amount)}</b></div>`).join('')+'</div>'+
      '<h3>到账核销记录</h3>'+(b.receipts.map(r=>`<div class="history-item"><div class="line"><b>${e(r.ref)}</b><b>${yuan(r.amount)}</b></div><p>${r.date}　${allocation(r.allocations)}</p></div>`).join('')||'<p class="muted">尚无到账</p>')+
      (b.draft?helpText((!draftValid(b)?'旧草稿已失效':'草稿待复核')+' · 未发送<br>'+e(b.draft.text)):''),'',null,
      bal?btn('催缴草稿','draft',id,'','mail')+btn('登记到账','receive',id,'primary','money'):'');
  }
  function receive(id){
    const b=L.bill(db,id),bal=L.owing(b);
    if(!bal)return toast('本月无需核销');
    modal('登记到账',mini(L.address(db,id),L.person(db,id))+
      `<div class="line"><span>未核销余额</span><strong>${yuan(bal)}</strong></div>`+
      field('本次到账（元）',input('amount','','inputmode="decimal" maxlength="10" placeholder="支持部分核销"'))+
      field('银行流水号',input('ref','','placeholder="如 YL20261215001，须全局唯一" maxlength="40"'))+
      field('到账日期',input('date',L.DAY,'type="date" min="2026-12-01" max="'+L.DAY+'"'))+
      '<div id="preview" class="tip">按固定租金、物业费、推广费的顺序核销。</div>'+confirmBox('已核实到账凭证和金额，确认核销。此操作会更新业务账。'),
      '确认核销',f=>{
        L.receive(db,id,f.amount,f.ref,f.date);commit('核销成功，剩余 '+yuan(L.owing(b))+'。请在业财对账核对新增分录。');
      });
    preview=f=>{
      if(!f.amount){$('#preview').textContent='按固定租金、物业费、推广费的顺序核销。';return}
      const val=L.money(f.amount);
      const r=L.receive(structuredClone(db),id,f.amount,f.ref||'PREVIEW_ONLY',f.date);
      $('#preview').textContent='本次分摊　'+allocation(r.allocations)+'。核销后余额 '+yuan(bal-val)+'。';
    };
  }
  function draft(id){
    const b=L.bill(db,id),bal=L.owing(b);
    if(!L.late(b))return toast('当前无逾期余额');
    const days=(Date.parse(L.DAY)-Date.parse(b.due))/86400000;
    const standard=`${L.person(db,id)}，您好！\n贵方承租的永联商业街 ${L.address(db,id)} 铺位，${L.PERIOD} 月应收 ${yuan(total(b.lines,'amount'))}，到期日 ${b.due}。截至 ${L.DAY} 尚欠 ${yuan(bal)}，已逾期 ${days} 天。烦请核实并安排支付。如已付款，请提供流水号以便核销，谢谢！\n永联商业街招商组`;
    const stale=b.draft&&!draftValid(b);
    modal('催缴草稿',mini(L.address(db,id),L.person(db,id))+helpText((stale?'旧草稿的商户或余额已变化，已按最新数据重新生成。':'')+'按到期日与欠缴余额套用固定模板。仅保存本地草稿，不会发送。')+
      field('催缴内容',note('text','',(!stale&&b.draft?.text)||standard,600).replace('rows="3"','rows="7"'))+confirmBox('已核对商户、账期和未缴余额 '+yuan(bal)+'。'),
      '保存草稿',f=>{L.saveDraft(db,id,f.text,bal);commit('草稿已保存，未发送')},btn('导出文本','draftText',id,'link','download'));
  }
  function adjustment(id){
    modal('2027 年调整测算',unitPicker(profile?[id]:db.units.map(u=>u.id),id)+`<div class="two">${amount('调整月租（元）','')}${field('调整月数',input('months',12,'type="number" min="1" max="12"'))}</div>
    <div class="tip" id="preview"></div>`+field('调整依据',note('note','如预计新铺入驻、续租调整'))+confirmBox('确认覆盖此铺原测算方案，不变更已签合同。'),'保存测算',f=>{
      L.adjust(db,f.unit,f);if(page===3)filter='future';commit('预算方案已更新');
    });
    const fill=()=>{
      const id=data().unit,p=db.plans[id];
      $('[name="rent"]').value=(p?.rent??L.plan(db,id).contract?.rent??L.unit(db,id).guide)/100;
      $('[name="months"]').value=p?.months??12;
      $('[name="note"]').value=p?.note||'';
    };
    fill();
    $('[name="unit"]').onchange=()=>{fill();updatePreview()};
    preview=f=>{
      const clone=structuredClone(db),u=L.unit(db,f.unit);
      L.adjust(clone,f.unit,{...f,note:'预览'});
      const p=L.plan(clone,f.unit);
      $('#preview').innerHTML=`原已签 ${yuan(p.base)} → 调整后 <b>${yuan(p.projected)}</b>（${delta(p.diff)} 元）<br>自 1 月起另计每月物业费 ${yuan(u.service)}、推广费 ${yuan(u.promo)}。其余月份按已签收入计算。`;
    };
    updatePreview();
  }
  function importFinance(){
    upload=null;
    modal('导入财务回执',helpText('仅接收演示用 JSON。导入后将替换独立财务快照，不修改铺位、合同和业务账。')+
      field('选择回执文件','<input type="file" id="file" accept=".json,application/json" required>')+'<div id="preview" class="tip">请选择本页导出的 JSON 或相同格式的模拟回执。</div>'+confirmBox('已核对回执来源和差异，确认替换财务快照。'),
      '确认导入',()=>{
        if(!upload)throw Error('请先选择有效的回执文件');
        db.finance=upload;L.log(db,'全场','导入财务回执',upload.length+' 条');filter='';commit('财务快照已更新');
      });
    const fileInput=$('#file');
    fileInput.onchange=async()=>{
      const file=fileInput.files[0];upload=null;
      if(!file)return;
      try{
        if(file.size>1500000)throw Error('文件须小于 1.5 MB');
        const raw=await file.text();
        if(!fileInput.isConnected||fileInput.files[0]!==file)return;
        const rows=L.readFinance(JSON.parse(raw),db);
        const diff=L.reconcile(db,rows).filter(x=>x.state!=='一致');
        upload=rows;
        $('#preview').textContent='已读取 '+rows.length+' 条，导入后有 '+diff.length+' 条差异。';
      }catch(err){
        if(fileInput.isConnected){
          $('#preview').textContent='未导入，请检查文件。';error(err instanceof SyntaxError?'JSON 解析失败':err.message);
        }
      }
    };
  }
  function help(){
    modal('演示说明与计算规则',`<div class="prose">
    <p>${local?'本机招商台账按街道和门牌匹配，联铺共用一份档案。缺项按铺型和业态补齐，空铺不生成账单。签约和收款请以原合同及财务记录为准。':complete?'全街完整版覆盖南北街 249 份档案，用独立的合成经营数据补齐面积、经营主体、租约、账款和材料索引。原到期、待核和空置铺位在此按续租或入驻情景展示，不能用来证明实际出租、收款或签约情况。原档与之前的修改可在右上角切回「南北街 · 原档」查看。':directory?'250 个位置中南街 1-2、3 号联租，合计 249 份档案。店名和承租人均为代称，面积仅少量合同可核，未提供的留空。有效租约覆盖率按档案数计算，已到期与待核不推定空置。所有金额均为模拟。':'本地合成场景。'}演示日固定为 2026 年 12 月 15 日。点击地图地块查看合同、登记到账或拟写催缴草稿。可切换台账，图例可按状态筛选。</p>
    <h3>合同与档案</h3><p>空置铺默认 2027 年 1 月起租，在租铺从原合同到期次日开始。报价低于指导月租须特批，通过合同复核后才能用印、移交并归档。审批角色为模拟，补录仅记录材料编号。</p>
    <h3>应收与催缴</h3><p>月应收由合同租金、物业费和推广费组成。核销依次冲抵这三项。到期日早于演示日且余额大于零即为欠缴。催缴按逾期天数和余额套用模板，未接入任何发送服务。</p>
    <h3>预算与业财</h3><p>本月执行率分母为全铺指导租金加物业和推广费。2027 年预测按已用印租期覆盖的自然月天数比例计算。测算自年初起替换指定月数，未签月份计零。财务按唯一键逐条比对整数分。</p>
    <h3>合同识别与收款计划</h3><p>在合同档案中提取脱敏条款，核对原文和各期金额后保存。离线版使用规则提取。按合同生成的计划独立于经营预算，不自动出账或发起催缴。</p>
    <h3>数据边界</h3><p>当前浏览器本地保存，适合单窗口演示。重置将清除当前账套的演示修改和收款计划。</p></div>`);
  }
  function schema(){
    modal('业财接口样例',`<div class="prose"><p>示意接口 <code>POST /leasing/v1/entries</code>，当前仅本地 JSON 文件交换。每行按 key 幂等匹配，金额单位为人民币分。</p>
    <h3>应收 AR</h3><p>账期、合同版本和科目共同构成应收键。</p><h3>收款 RC</h3><p>银行流水号和分摊科目共同构成到账键，against 指向应收键。财务回执沿用相同头部与 rows，仅取 key、amount。</p>
    <pre>${e(JSON.stringify({...L.payload(db),rows:L.ledger(db).filter(x=>x.unit===startUnit&&x.type==='rent'),totals:undefined,differences:undefined},null,2))}</pre></div>`);
  }
  function download(file,body,type){
    const url=URL.createObjectURL(new Blob([body],{type}));
    const a=document.createElement('a');a.href=url;a.download='永联招商_'+(complete?'全街演示_':directory?'脱敏演示_':'合成数据_')+file;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  function scenario(id){
    const current=L.current(db,id);
    const base=current?.rent?current.rent/100:'';
    // 仅作起始假设，将上调 10% 的月租向上取整到 500 元。
    const suggested=base?Math.min(9999999,Math.ceil(current.rent*11/(500*100*10))*500):'';
    const term=current?'从本期合同到期次日起，比较 12 个整月的租金。':'未取得有效月租，请输入假设月租，比较未来 12 个整月。';
    const context=current?'本期合同至 '+current.end:'本日无有效租约';
    const labels=current?['基准续租','调租续租','重新招商']:['基准出租','调租出租','重新招商'];
    const change=n=>n===0?'与基准持平':(n>0?'多收 ':'少收 ')+yuan(Math.abs(n));
    const entry=(name,value)=>input(name,value,'maxlength="10" inputmode="decimal" autocomplete="off"');
    modal('经营测算',`<div class="sim-identity"><div><b>${addr(id)}</b>　${current?e(current.tenant):e(id)}</div><small>${context}</small></div>
      <p class="sim-intro">${term}${L.next(db,id)?.signed?' 本铺已有后续签约，以下仅作假设比较。':''}</p>
      <div class="sim-inputs">
      ${field('基准月租（元）',entry('base',base))}
      ${field('调租幅度（%）',entry('rate',10))}
      ${field('新租户月租（元）',entry('offer',suggested))}
      ${field('空置期（月）','<select name="gap">'+Array.from({length:13},(_,i)=>option(i,i+' 个月',2)).join('')+'</select>')}
      </div>
      <div id="preview" class="sim-result" aria-live="polite"></div>
      <p class="sim-note">仅比较固定租金，不计物业费、免租期及成本。所有参数均为模拟，关闭即清除，不写入预算、合同或收款计划。</p>`,
      '导出对比 CSV',f=>{
        const {rows,threshold}=StreetInsights.compare(f);
        saveTable(id+'_经营测算',[
          ['档案号','铺位','测算口径','比较方案','基准月租元','调租幅度%','方案月租元','空置月数','计租月数','12个月租金元','较基准增减元','新租持平所需最低月租元'],
          ...rows.map((r,i)=>[id,L.address(db,id),context+' · 12个月模拟固定租金',labels[i],rows[0].monthly/100,i===1?Number(f.rate):'',r.monthly/100,12-r.count,r.count,r.total/100,r.diff/100,i===2?(threshold===null?'全年空置':threshold/100):''])
        ]);
      },btn('重置参数','simReset',id,'link','reset'));
    dialog.classList.add('scenario');
    preview=f=>{
      const out=$('#preview');
      if(!f.base||!f.offer){
        out.textContent='填写基准月租和新租月租后，即可查看三种方案。';return;
      }
      const {rows,best,threshold}=StreetInsights.compare(f);
      out.innerHTML=`<h3>12 个月租金对比</h3>${rows.map((r,i)=>`
        <div class="sim-row ${r.total===best?'best':''}">
          <div><b>${labels[i]}</b><small>${yuan(r.monthly)} × ${r.count} 个月</small></div>
          <div class="sim-track" aria-hidden="true"><i></i></div>
          <div><strong>${yuan(r.total)}</strong><small>${i?change(r.diff):'基准方案'}</small></div>
        </div>`).join('')}
        <p class="sim-threshold">${threshold===null?'全年空置，重新招商方案在本期没有租金收入。':
           '空置 '+f.gap+' 个月后，新月租至少要达到 <b>'+yuan(threshold)+'</b> 才能覆盖基准方案的租金。'}</p>`;
      out.querySelectorAll('.sim-track i').forEach((el,i)=>{
        const pct=rows[i].total*100/best;
        el.style.width=pct+'%';
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&el.animate)
          el.animate([{width:(last[i]??0)+'%'},{width:pct+'%'}],{duration:230,easing:'ease-out'});
        last[i]=pct;
      });
    };
    const last=[];
    updatePreview();
  }
  function csv(key){
    const partyLabel=complete?'承租人':'承租人代称',rentLabel=complete?'合同月租元':'模拟月租元';
    const receiptLabels=['应收合计元','累计到账元','缴款日','到账日期','流水号'];
    const exports={
      units:()=>['铺位台账',['街道','铺位号','店铺名',partyLabel,'合同起始日','合同截止日','面积㎡',complete?'面积口径':'面积来源','状态','档案号','业态','当前合同版本',rentLabel,complete?'欠缴元':'模拟欠缴元','后续版本','铺位备注',...(complete?receiptLabels:[]),'经营状态'],...db.units.map(u=>{
        const c=L.record(db,u.id),cur=L.current(db,u.id),bill=L.bill(db,u.id);
        const row=[u.street,u.location||u.id,c?.tenant,c?.lessee,c?.start,c?.end,u.area,u.areaSource,L.status(db,u.id),u.id,u.category,cur?.key,cur?cur.rent/100:null,L.owing(bill)/100,L.next(db,u.id)?.key??(complete?'未发起':''),u.remark];
        if(complete&&bill)row.push(total(bill.lines,'amount')/100,total(bill.receipts,'amount')/100,bill.due,
          bill.receipts.map(r=>r.date).join('、'),bill.receipts.map(r=>r.ref).join('、'));
        else if(complete)row.push(...receiptLabels.map(()=>null));
        row.push(ledgerStatuses.get(u.id));
        return row;
      })],
      contracts:()=>['合同档案',['铺位号','档案号','店铺名','主营店品','规划业态',partyLabel,'面积㎡','面积口径','合同编号','版本',rentLabel,'付款周期','押金元','起租','到期','状态','版本类型','依据','退回原因',...L.docs],...archiveGroups()[filter].map(c=>{
        const u=L.unit(db,c.unit);
        return [L.address(db,c.unit),u.id,c.tenant,goodsOf(c),u.category,c.lessee,u.area,u.areaSource,c.code||c.no,c.key,c.rent/100,feeCycle(c),c.deposit==null?'':c.deposit/100,c.start,c.end,c.stage,desc(c),c.note,returnReason(c),...L.docs.map(k=>c.files[k])];
      })],
      bills:()=>['收缴表',['铺位','商户','合同版本','到期日','应收元','已收元','余额元','流水号','催缴草稿状态'],...db.bills.map(b=>[L.address(db,b.unit),L.person(db,b.unit),b.contract,b.due,total(b.lines,'amount')/100,total(b.receipts,'amount')/100,L.owing(b)/100,b.receipts.map(r=>r.ref).join('、'),b.draft?(draftValid(b)?'已保存':'已失效'):''])],
      plans:()=>['预算',['铺位','12月预算元','应收元','已收元','2027已签元','调整月租元','月数','调整后元','增减元','依据'],...plans().map(p=>[L.address(db,p.id),p.target/100,p.ar/100,p.paid/100,p.base/100,db.plans[p.id]?db.plans[p.id].rent/100:null,db.plans[p.id]?.months,p.projected/100,p.diff/100,db.plans[p.id]?.note])],
      diff:()=>['差异',['业务键','业务分','财务分','差额分','状态'],...L.reconcile(db).filter(r=>r.state!=='一致').map(r=>[r.key,r.amount,r.finance,r.diff,r.state])],
      entries:()=>['对账明细',['业务键','铺位','科目','业务分','财务分','差额分','状态'],...L.reconcile(db).map(r=>[r.key,r.unit&&L.address(db,r.unit),L.types[r.type],r.amount,r.finance,r.diff,r.state])]
    };
    const [name,...rows]=exports[key]();
    saveTable(name,rows);
  }
  function saveTable(name,rows){
    const cell=v=>'"'+(typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'":'')+String(v??'').replace(/"/g,'""')+'"';
    download(name+'.csv','\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
  }
  function updateHome(){
    const scroll=$('.ledger')?.scrollTop;
    $('#map-panel').innerHTML=mapContent();$('#inspector').innerHTML=inspector();
    if(scroll&&$('.ledger'))$('.ledger').scrollTop=scroll;
    if(!matches().length)$('#inspector').innerHTML='<p class="muted">当前筛选无匹配铺位。</p>';
    if($('.map-stage'))revealPlot();
  }
  function revealPlot(){
    if(!$('.map-shell'))return;
    bindMapReadout($('.map-shell'));
    if(!verticalMap.matches)updateZoom();
  }
  function updateZoom(){
    const svg=$('.map-stage .site-map');
    svg.setAttribute('viewBox',view());
    svg.classList.toggle('pannable',scale>1);
    $('.zoom output').textContent=Math.round(scale*100)+'%';
    $('.zoom [data-id="-1"]').disabled=scale===1;
    $('.zoom [data-id="1"]').disabled=scale===2.5;
  }
  function centerPlot(plot){
    const center=plot.transform.baseVal.getItem(0).matrix;
    const bounds=plot.querySelector('.building').getBBox();
    pan=[center.e+(bounds.width-drawMap.mapWidth/scale)/2,center.f+(bounds.height-drawMap.mapHeight/scale)/2];
  }
  function zoom(direction,point){
    const old=scale;
    scale=direction?Math.min(2.5,Math.max(1,scale+Number(direction))):1;
    const {mapWidth:w,mapHeight:h}=drawMap;
    if(point){
      pan[0]+=point.x*w*(1/old-1/scale);pan[1]+=point.y*h*(1/old-1/scale);
    }else if(old===1&&scale>1){
      centerPlot($('.map-stage .shop.selected'));
    }else{
      pan[0]+=w/2*(1/old-1/scale);pan[1]+=h/2*(1/old-1/scale);
    }
    updateZoom();
  }
  // 触控板捏合、Ctrl / Command + 滚轮以光标为中心，普通滚动仍交给页面。
  main.addEventListener('wheel',ev=>{
    const svg=ev.target.closest('.map-stage .site-map');
    if(!svg||verticalMap.matches||!(ev.ctrlKey||ev.metaKey)||!ev.deltaY)return;
    ev.preventDefault();
    const r=svg.getBoundingClientRect();
    const delta=ev.deltaY*(ev.deltaMode?16:1);
    zoom(-Math.sign(delta)*Math.min(.5,Math.abs(delta)*.01),{x:(ev.clientX-r.left)/r.width,y:(ev.clientY-r.top)/r.height});
  },{passive:false});
  main.addEventListener('focusin',ev=>{
    const plot=ev.target.closest('.map-stage .shop');
    if(!plot||scale===1)return;
    const r=plot.querySelector('.building').getBoundingClientRect(),map=plot.ownerSVGElement.getBoundingClientRect();
    if(r.left<map.left||r.right>map.right||r.top<map.top||r.bottom>map.bottom){
      centerPlot(plot);updateZoom();
    }
  });
  let drag=null,suppress=false;
  main.addEventListener('pointerdown',ev=>{
    suppress=false;
    const el=ev.target.closest('.map-stage .site-map');
    if(!el||scale===1||ev.button!==0)return;
    drag={el,x:ev.clientX,y:ev.clientY,pan:[...pan]};
  });
  main.addEventListener('pointermove',ev=>{
    if(!drag)return;
    const {el,x,y,pan:pos}=drag;
    if(Math.abs(ev.clientX-x)+Math.abs(ev.clientY-y)<5)return;
    suppress=true;el.setPointerCapture(ev.pointerId);
    const ratio=drawMap.mapWidth/scale/el.getBoundingClientRect().width;
    pan=[pos[0]-(ev.clientX-x)*ratio,pos[1]-(ev.clientY-y)*ratio];el.setAttribute('viewBox',view());
  });
  for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{drag=null});
  main.addEventListener('keydown',ev=>{
    const el=ev.target.closest('.shop[data-act]');
    if(el&&['Enter',' '].includes(ev.key)){
      ev.preventDefault();onAction('select',el.dataset.id);
    }
  });
  function changeSection(section,direction){
    selected=matches().find(u=>u.section===section).id;
    scale=1;pan=[0,0];updateHome();
    const step=direction&&$('[data-act="mapStep"][data-id="'+direction+'"]:enabled');
    (step||$('#section')).focus({preventScroll:true});
  }
  main.addEventListener('input',ev=>{
    if(ev.target.id==='section')return changeSection(ev.target.value);
    if(ev.target.id!=='q')return;
    q=ev.target.value;
    if(page===0){
      const shown=matches();
      if(shown.length&&!shown.some(u=>u.id===selected))selected=shown[0].id;
      if(q){scale=1;pan=[0,0]}
      updateHome();
    }else if(page===1)$('#archive-panel').innerHTML=archivePanel();
    else $('#bill-list').innerHTML=billList();
  });
  function onAction(act,id='',el){
    switch(act){
      case 'nav':return navigate(id);
      case 'allUnits':mode='list';return navigate(0);
      case 'arrears':return navigate(2,'late');
      case 'locate':selected=id;mode='map';return navigate(0);
      case 'zone':zone=id;filter='';selected=matches()[0]?.id||selected;scale=1;pan=[0,0];return updateHome();
      case 'mapStep':{
        const select=$('#section');
        return changeSection(select.options[select.selectedIndex+Number(id)].value,id);
      }
      case 'related':zone='';mode='list';filter='';q=id;$('#q').value=q;updateHome();$('.ledger').scrollTop=0;return;
      case 'mode':mode=id;scale=1;pan=[0,0];return updateHome();
      case 'mapMetric':
        mapMetric=id;updateHome();
        return $('[data-act=mapMetric][aria-pressed=true]').focus({preventScroll:true});
      case 'status':filter=filter===id?'':id;selected=matches()[0]?.id||selected;scale=1;pan=[0,0];return updateHome();
      case 'clear':zone='';q='';filter='';$('#q').value='';return updateHome();
      case 'clearSearch':$('#q').value='';$('#q').dispatchEvent(new Event('input',{bubbles:true}));return $('#q').focus();
      case 'filter':filter=id;return render();
      case 'select':return openProfile(id);
      case 'visitShop':return openProfile(id,{label:'回访',ids:L.visits(db).map(v=>v.id)});
      case 'browse':return openProfile(id,profile.scope);
      case 'otherShop':{
        const lessee=L.record(db,id)?.lessee;
        return openProfile(id,{label:'同一承租方',ids:db.units.filter(u=>L.record(db,u.id)?.lessee===lessee).map(u=>u.id)});
      }
      case 'streetShop':selected=id;navigate(5);return street.today();
      case 'currentShop':street.today();return openProfile(id);
      case 'scenario':return scenario(id);
      case 'setOperating':return chooseOperating(id);
      case 'customOperating':return customOperating(id);
      case 'removeOperating':return modal('删除自定义状态',helpText('确认从当前账套删除「'+e(id)+'」？历史操作记录会保留。'),'确认删除',()=>{
        L.removeOperatingStatus(db,id);commit('已删除自定义经营状态');
      });
      case 'simReset':$('#form').reset();error('');return updatePreview();
      case 'visit':return visitForm(id);
      case 'finishVisit':return visitForm(id,true);
      case 'zoom':return zoom(Number(id)*.5);
      case 'focusList':focusList=id;$('#follow').innerHTML=reviewPanel();return;
      case 'complete':return completeRecord(id);
      case 'editUnit':return editUnit(id);
      case 'editLease':return editLease(id);
      case 'exportRent':return saveTable('收款计划_'+id,RentPlan.csv(L.version(db,id)));
      case 'contractAI':return openContractAssistant({db,key:id,modal,escape:e,yuan,saveTable,done:c=>{
        q='';filter='';selected=c.unit;
        commit('收款计划已保存',()=>detail(c.key));
      }});
      case 'quote':return quotation(id);
      case 'detail':return detail(id);
      case 'unitHistory':return unitHistory(id,el?.date);
      case 'reject':return reject(id);
      case 'supplement':return supplement(id,el.dataset.doc);
      case 'bill':return billDetail(id);
      case 'receive':return receive(id);
      case 'draft':return draft(id);
      case 'draftText':return download(id+'催缴草稿.txt','合成数据 · 待复核，未发送\n'+data().text,'text/plain;charset=utf-8');
      case 'adjust':return adjustment(id);
      case 'removePlan':return modal('撤销测算',helpText('撤销 '+id+' 的调整方案，恢复按已签合同预测。'),'确认撤销',()=>{delete db.plans[id];L.log(db,id,'撤销测算','恢复已签基准');commit('测算已撤销')});
      case 'help':return help();
      case 'schema':return schema();
      case 'pushHistory':return showBrief();
      case 'payload':return download('业财分录_'+L.PERIOD+'.json',JSON.stringify(L.payload(db),null,2),'application/json');
      case 'csv':return csv(id);
      case 'import':return importFinance();
      case 'align':return modal('模拟财务入账',helpText('将以当前业务分录完整覆盖合成财务快照，清除原有差异。此操作仅验证接口回读流程，不代表真实财务确认。')+confirmBox('已核对差异，同意替换本地财务样例。'),'确认模拟',()=>{
        db.finance=L.readFinance(L.payload(db));L.log(db,'全场','模拟财务入账','业务全额回读');filter='';commit('已按业务分录模拟入账');
      });
      case 'log':return modal('本次示例操作记录','<div class="trail">'+(db.events.map(x=>`<p><b>${e(x.id)} · ${e(x.kind)}</b><small>${new Date(x.time).toLocaleString('zh-CN')}</small>${e(x.note)}</p>`).join('')||'尚无操作记录。')+'</div>');
      case 'reset':return modal('重置示例',helpText('只恢复当前所选的演示数据，清除该样例的报价、档案修改、经营状态标记和自定义选项、核销、催缴草稿、预算方案与财务快照。其他账套不受影响。'),'确认重置',()=>{
        const previous=page;street?.destroy();street=null;StreetPage.reset();recovery=false;db=seed();persist();focusList='overdue';mode='map';selected=startUnit;navigate(previous===5?5:0);toast('已恢复示例');
      });
      case 'close':return dismiss();
    }
  }
  document.addEventListener('click',ev=>{
    const el=ev.target.closest('[data-act]');
    if(!el)return;
    if(suppress&&ev.target.closest('.site-map')){suppress=false;return}
    try{onAction(el.dataset.act,el.dataset.id,el)}catch(err){if(dialog.open)error(err.message);else toast(err.message)}
  });
  dialog.addEventListener('submit',ev=>{
    ev.preventDefault();
    if(!submit)return;
    try{submit(data())}catch(err){error(err.message)}
  });
  dialog.addEventListener('input',()=>{error('');updatePreview()});
  dialog.addEventListener('cancel',ev=>{
    if(profile){ev.preventDefault();dismiss()}
  });
  dialog.addEventListener('keydown',ev=>{
    if(!dialog.classList.contains('shop-profile')||ev.altKey||ev.ctrlKey||ev.metaKey||ev.shiftKey)return;
    if(!['ArrowLeft','ArrowRight'].includes(ev.key))return;
    ev.preventDefault();
    const buttons=dialog.querySelectorAll('[data-act="browse"]');
    buttons[ev.key==='ArrowLeft'?0:1]?.click();
  });
  render();
})();
