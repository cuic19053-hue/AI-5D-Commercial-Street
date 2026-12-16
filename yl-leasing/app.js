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
  const tabs=[['map','一铺一档'],['archive','合同档案'],['money','租金收缴'],['graph','预算执行'],['sync','业财对账'],['cube','4D 街区']];
  const directory=new URLSearchParams(location.search).get('sample')!=='demo';
  const storageKey=directory?L.STREET_KEY:L.KEY,seed=directory?L.directorySeed:L.seed;
  const startUnit=directory?'N-001':'A-103';
  const addr=id=>e(L.address(db,id));
  const area=u=>u.area?u.area+' ㎡'+(u.areaSource?'<small>'+e(u.areaSource)+'</small>':''):'待核';
  let zone='';
  let db,storage=true,recovery=false;
  try{
    const raw=localStorage.getItem(storageKey);
    db=raw?JSON.parse(raw):seed();
    if(!db.units||db.units.length!==(directory?249:16)||!!db.directory!==directory||!db.events||!db.plans)throw Error();
    L.payload(db);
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
    <svg width="37" height="38" viewBox="0 0 40 40" aria-hidden="true">
    <path d="M2 12L18 3v12L2 24z" fill="#00a68e"/><path d="M2 27l16-9v11L2 38z" fill="#00766c"/>
    <path d="M21 3l8 4.5v23l-8-4.5z" fill="#006158"/><path d="M32 9l6 3.5v23L32 32z" fill="#32b99b"/>
    </svg>永联招商</div>
    <nav aria-label="业务模块">${[5,0,1,2,3,4].map(i=>btn(tabs[i][1],'nav',i,page===i?'on':'',tabs[i][0],page===i?'aria-current="page"':'')).join('')}</nav>
    <div class="tools"><select class="sample" id="dataset" aria-label="切换演示数据">
      <option value="streets" ${directory?'selected':''}>南北街 · 脱敏</option>
      <option value="demo" ${directory?'':'selected'}>16 铺 · 合成</option></select>${small('使用说明与计算规则','help','help')}${btn('<span>重置示例</span>','reset','','quiet','reset','aria-label="重置示例"')}</div></div>`;
  }
  $('#top').addEventListener('change',ev=>{
    if(ev.target.id!=='dataset')return;
    const url=new URL(location.href);
    url.search=ev.target.value==='demo'?'?sample=demo':'';
    url.hash='';location.href=url.href;
  });
  function title(sub,controls){
    return `<div class="heading"><div class="title"><h1>${tabs[page][1]}</h1><span>${icon(page===0?'pin':'calendar',16)}${sub}</span></div><div class="actions">${controls}</div></div>`;
  }
  function search(placeholder){
    return `<label class="search">${icon('search',18)}<input type="search" id="q" aria-label="${placeholder}" placeholder="${placeholder}" value="${e(q)}" maxlength="65"></label>`;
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
    ${metric(directory?'模拟应收（元）':'本月应收（元）',num(t.ar),db.bills.length+' 笔','file','sky','nav',2)}
    ${metric(directory?'模拟到账（元）':'本月到账（元）',num(t.paid),'收缴率 '+percent(t.paid,t.ar),'money','','nav',2)}
    ${metric(directory?'模拟欠缴（元）':'逾期欠缴（元）',num(t.late),t.nLate+' 笔逾期','clock','alert','arrears')}
    </div>`;
  }
  function table(heads,rows,cls='',empty='没有符合条件的记录，请调整筛选条件'){
    return `<div class="table-wrap ${cls}"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('')||`<tr><td class="empty" colspan="${heads.length}">${empty}</td></tr>`}</tbody></table></div>`;
  }
  const kv=(a,b)=>`<div><dt>${a}</dt><dd>${b}</dd></div>`;
  function info(items){return `<dl class="gridinfo">${items.map(([k,v])=>kv(k,v)).join('')}</dl>`}
  const bar=(a,b)=>`<div class="progress"><i style="width:${Math.max(0,Math.min(100,b?a*100/b:0))}%"></i></div>`;
  const normalize=s=>s.toLowerCase().replace(/幢/g,'-').replace(/[\s号]/g,'');
  const contains=(term,...fields)=>fields.some(x=>normalize(String(x??'')).includes(normalize(term)));
  const has=(...fields)=>contains(q,...fields);
  const unitFields=id=>{
    const u=L.unit(db,id);
    return [id,u.street,u.location,...(u.aliases||[])];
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
  function searchUnit(u,term){
    const scan=scanFor(u.id);
    if(scan&&scanAddress(scan.address)===scanAddress(term))return true;
    return contains(term,...unitFields(u.id),u.category,u.incomplete?.tenant,u.incomplete?.lessee,...contracts(u.id).flatMap(c=>[c.tenant,c.lessee,c.key]));
  }
  function matches(){
    return db.units.filter(u=>(!zone||u.street===zone)&&(!filter||L.status(db,u.id)===filter)&&
      searchUnit(u,q));
  }
  function locationTools(shown){
    if(!directory)return '';
    const here=L.unit(db,selected).section;
    const ids=new Set(shown.map(u=>u.section));
    const groups=L.segments(db).filter(u=>ids.has(u.section));
    return `<div class="zone-bar">
      <div class="zones" role="group" aria-label="筛选街道">${['','北街','南街'].map(z=>btn((z||'全街')+' '+db.units.filter(u=>!z||u.street===z).length,'zone',z,'','','aria-pressed="'+(zone===z)+'"')).join('')}</div>
      ${mode==='map'&&groups.length?`<div class="section-picker"><select id="section" aria-label="选择街段">${groups.map(g=>option(g.section,g.section,here)).join('')}</select></div>`:'<span class="muted">按演示日显示</span>'}
    </div>`;
  }
  function view(){
    const w=960/scale,h=560/scale;
    pan[0]=Math.max(0,Math.min(960-w,pan[0]));pan[1]=Math.max(0,Math.min(560-h,pan[1]));
    return [pan[0],pan[1],w,h].join(' ');
  }
  function mapContent(){
    const shown=matches();
    const states=db.units.filter(u=>!zone||u.street===zone).map(u=>L.status(db,u.id));
    const stateNames=['在租','欠缴','已到期','待核','待签','空置','待起租'].filter(s=>states.includes(s)||s===filter);
    return `<div class="panel-head"><h2>铺位分布</h2><div class="legend">
      ${stateNames.map(s=>btn(`<i data-status="${s}"></i>${s} ${states.filter(state=>state===s).length}`,'status',s,filter===s?'on':'','','aria-pressed="'+(filter===s)+'"')).join('')}
      </div><div class="switch">${btn('地图','mode','map',mode==='map'?'on':'','map')}${btn('台账','mode','list',mode==='list'?'on':'','table')}</div></div>
      ${locationTools(shown)}
      ${q||filter?`<div class="result"><span>匹配 ${shown.length} 个铺位${q?'（含历史合同）':''}</span>${btn('清除筛选','clear','','link')}</div>`:''}
      ${mode==='map'&&!shown.length?'<p class="empty">没有符合条件的铺位</p>':mode==='map'?`<div class="map-stage">${drawMap(db,selected,shown.map(u=>u.id),e,view())}
      <div class="zoom">${small('放大','zoom','plus','1')}${small('缩小','zoom','minus','-1')}${small('恢复全图','zoom','expand','0')}</div></div>`:
      table(['铺位号','店铺名','承租人','合同日期','面积（㎡）','状态'],shown.map(u=>{
        const c=L.record(db,u.id);
        return `<tr data-act="select" data-id="${u.id}" class="${u.id===selected?'chosen':''}"><td>${btn(addr(u.id),'select',u.id,'link')}${directory?'<small>'+e(u.id)+'</small>':''}</td><td>${e(c?.tenant||'—')}</td><td>${e(c?.lessee||(c?'待核':'—'))}</td><td>${c?(c.start||'待核')+' 至 '+(c.end||'待核'):'—'}${c&&!c.signed&&c.stage?'<small>拟定租期</small>':''}</td><td>${area(u)}</td><td>${badge(L.status(db,u.id))}</td></tr>`;
      }),'ledger')}
      <div class="map-foot"><span>${icon('calendar',15)} 演示日 2026 年 12 月 15 日</span>${btn('导出台账','csv','units','link','download')}</div>`;
  }
  function contractLink(c){
    return `<button class="doc-link" data-act="detail" data-id="${c.key}"><span class="doc-icon">${icon('file',21)}</span>
      <span><b>${c.no} <em>V${c.v}</em></b><small>${c.start} 至 ${c.end}</small></span>${icon('right',16)}</button>`;
  }
  function inspector(){
    const id=selected,u=L.unit(db,id),state=L.status(db,id),c=L.current(db,id), n=L.next(db,id), t=L.record(db,id),b=L.bill(db,id);
    const balance=L.owing(b), ar=b?L.sum(b.lines.map(l=>l.amount)):0, paid=ar-balance;
    return `<div class="unit-title"><div class="avatar">${icon('store',27)}</div>
      <div><h2>${addr(id)} ${badge(state)}</h2><p>${state==='已到期'?'上期 · ':''}${e(L.person(db,id))}</p></div>${small('编辑铺位资料','editUnit','edit',id)}</div>
      ${info([['建筑面积',area(u)],['规划业态',e(u.category)],[c?'合同月租':n?'拟定月租':t?.rent?'上期月租':'指导月租',yuan(t?.rent??u.guide)],directory?['承租人',e(t?.lessee||(t?'待核':'—'))]:['租金单价',num(Math.round((t?.rent??u.guide)/u.area))+' 元/㎡·月']])}
      ${directory&&t?.lessee?related(t.lessee,id):''}
      <section class="split"><div class="line"><h3>${c?'在租合同':n?'后续合同':'合同档案'}</h3>${btn('全部版本 ('+contracts(id).length+')','unitHistory',id,'link')}</div>
      ${t?.key?contractLink(t):u.unknown?'<p class="muted">'+(t.start||'起租日待核')+' 至 '+(t.end||'到期日待核')+'。未生成账单。</p>':'<p class="muted">暂无有效合同，可按指导价新建报价。</p>'}
      ${c&&L.missing(c).length?btn(icon('warn',14)+' 缺少'+e(L.missing(c).join('、'))+'，去补录','detail',c.key,'notice'):''}
      ${n?btn((c?'后续版本 · ':'')+n.stage+icon('right',14),'detail',n.key,'link'):''}</section>
      ${b?`<section class="split payment"><div class="line"><h3>本月收缴</h3>${btn('查看明细','bill',id,'link')}</div>
      <div class="line"><span>已收 <b>${yuan(paid)}</b> / ${yuan(ar)}</span><b>${percent(paid,ar)}</b></div>${bar(paid,ar)}
      <div class="line"><span>${balance?'未核销余额':'本期已结清'}</span><strong class="${balance?'danger':''}">${yuan(balance)}</strong></div></section>`:''}
      <div class="inspector-actions">${u.unknown?btn('补录租约','complete',id,'primary','edit'):balance?btn('登记到账','receive',id,'primary','money')+btn('催缴草稿','draft',id,'','mail'):
      n?btn('查看'+n.stage+'流程','detail',n.key,'primary','file'):btn(c?'新建续租报价':'新建报价','quote',id,'primary','plus')}</div>`;
  }
  function related(lessee,id){
    const rest=db.units.filter(u=>u.id!==id&&L.record(db,u.id)?.lessee===lessee);
    return rest.length?btn('同一承租方另有 '+rest.length+' 份档案','related',lessee,'link','store'):'';
  }
  function reviewPanel(){
    const items=L.review(db),list=items[focusList];
    const options=[['overdue','欠缴 '+items.overdue.length],['gaps','缺件 '+items.gaps.length],['expiring','临期 '+items.expiring.length]];
    const rows=list.map(item=>{
      const id=item.id;
      let description,action;
      if(focusList==='overdue'){
        description='逾期 '+item.days+' 天，未核销 '+yuan(item.amount);
        action=btn('拟写催缴','draft',id,'link');
      }else if(focusList==='gaps'){
        description=item.key+' 缺少'+item.docs.join('、');
        action=btn('复核材料','detail',item.key,'link');
      }else{
        description=item.end+' 到期，剩余 '+item.days+' 天，'+(item.pending?L.version(db,item.pending).stage:'暂无后续报价');
        action=item.pending?btn('处理合同','detail',item.pending,'link'):btn('续租报价','quote',id,'link');
      }
      return `<div class="follow-row"><b>${addr(id)}　${e(item.key?L.version(db,item.key).tenant:L.person(db,id))}</b><span>${e(description)}</span>${action}</div>`;
    });
    const hint={overdue:'按逾期天数、欠缴余额从高到低排列。',gaps:'比对归档材料清单，包含已到期历史合同。',expiring:'在租合同将在 30 天内到期，后续租约尚未用印。'};
    return `<div class="panel-head"><h2>跟进清单</h2><div class="filters">${options.map(([k,v])=>btn(v,'focusList',k,focusList===k?'on':'')).join('')}</div></div>
      <p class="explain">${hint[focusList]}</p>${rows.join('')||'<div class="empty">当前没有此类待办</div>'}`;
  }
  function home(){
    return title('永联商业街',search('铺位号、店名、承租人或合同号')+btn('新建报价','quote','','primary','plus'))+summary()+
      `<div class="workspace"><section class="surface map-panel" id="map-panel">${mapContent()}</section><aside id="inspector" class="surface">${inspector()}</aside></div><section class="surface follow" id="follow">${reviewPanel()}</section>`;
  }
  const tabFilter=(list,selected)=>`<div class="filters">${list.map(([k,v])=>btn(v,'filter',k,k===selected?'on':'')).join('')}</div>`;
  const signedMissing=c=>c.signed&&L.missing(c).length>0&&c.stage==='已归档';
  const desc=c=>c.end<L.DAY?'历史到期':c.stage==='已退回'?'已退回':c.start>L.DAY?'后续版本':'当前在租';
  function archive(){
    return title('截至 '+L.DAY,search('铺号、店名、承租人或材料号')+btn('新建报价','quote','','primary','plus'))+
      `<section class="surface panel"><div class="panel-head">${tabFilter([['','全部版本 '+db.contracts.length],['open','待处理 '+db.contracts.filter(c=>L.actions[c.stage]).length],['missing','归档缺件 '+db.contracts.filter(signedMissing).length],['history','历史与退回']],filter)}
      ${btn('导出清单','csv','contracts','link','download')}</div>
      <div id="archive-list">${archiveList()}</div></section>`;
  }
  function archiveList(){
    const list=db.contracts.filter(c=>has(...unitFields(c.unit),c.tenant,c.lessee,c.key,...Object.values(c.files))&&(!filter||filter==='open'&&L.actions[c.stage]||filter==='missing'&&signedMissing(c)||filter==='history'&&(c.stage==='已退回'||c.end<L.DAY)));
    return table(['铺号','商户 / 合同版本','租期','月租 / 元','状态','材料检查','操作'],list.map(c=>
      `<tr><td>${btn(addr(c.unit),'locate',c.unit,'link')}</td><td><b>${e(c.tenant)}</b><small>${e(c.lessee||'承租人待核')} · ${c.key}</small></td><td>${c.start} 至 ${c.end}<small>${desc(c)}</small></td><td>${num(c.rent)}</td><td>${badge(c.stage)}</td>
      <td class="${signedMissing(c)?'danger':''}">${signedMissing(c)?'缺 '+L.missing(c).length+' 件':c.stage==='已退回'?'—':Object.keys(c.files).length+' / 4 件'}</td><td>${btn(L.actions[c.stage]?'去处理':'查看档案','detail',c.key,'link')}</td></tr>`));
  }
  function collections(){
    return title('2026 年 12 月',search('搜索铺号、商户或流水号')+btn('导出收缴表','csv','bills','','download'))+summary()+
      `<section class="surface panel"><div class="panel-head">${tabFilter([['','本期应收'],['late','逾期欠缴'],['done','已结清'],['draft','有草稿']],filter)}<span class="hint">演示日 ${L.DAY} · 金额单位为元</span></div>
      <div id="bill-list">${billList()}</div></section>`;
  }
  function billList(){
    const bs=db.bills.filter(b=>has(...unitFields(b.unit),L.record(db,b.unit)?.lessee,L.person(db,b.unit),b.contract,...b.receipts.map(r=>r.ref))&&(!filter||filter==='late'&&L.late(b)||filter==='done'&&!L.owing(b)||filter==='draft'&&b.draft)).sort((a,b)=>L.owing(b)-L.owing(a));
    return table(['铺位 / 商户','应收','已到账','未核销','到期日','状态','操作'],bs.map(b=>{
      const id=b.unit,bal=L.owing(b),ar=L.sum(b.lines.map(l=>l.amount));
      return `<tr><td>${btn(addr(id),'locate',id,'link')}　${e(L.person(db,id))}</td><td>${num(ar)}</td><td>${num(ar-bal)}</td><td class="${bal?'danger':''}">${num(bal)}</td><td>${b.due}</td>
      <td>${badge(bal?'欠缴':'已结清')}${b.draft?'<small>'+(b.draft.balance===bal?'草稿待复核':'旧草稿失效')+'</small>':''}</td>
      <td><div class="actions">${btn('明细','bill',id,'link')}${bal?btn('登记到账','receive',id,'link')+btn('催缴草稿','draft',id,'link'):''}</div></td></tr>`;
    }));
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
  function finance(){
    const rows=L.reconcile(db),bad=rows.filter(r=>r.state!=='一致'),ar=rows.filter(r=>r.kind==='AR'),rc=rows.filter(r=>r.kind==='RC');
    return title('2026 年 12 月',btn('导入财务回执','import','','','upload')+btn('导出接口 JSON','payload','','primary','download'))+
      `<div class="summary surface">${metric('业务分录',L.ledger(db).length,'条','layer')}${metric('财务分录',db.finance.length,'条','file','sky')}${metric('一致',rows.length-bad.length,'条','sync')}${metric('待核对',bad.length,'条','warn','alert')}</div>
      <section class="surface panel"><div class="panel-head">${tabFilter([['','差异明细'],['all','全部分录'],['AR','应收 AR'],['RC','到账 RC']],filter)}${btn('接口说明','schema','','link','help')}</div>
      <p class="explain">以唯一业务键逐行匹配，差额为业务减财务。应收差额 <b>${yuan(total(ar,'diff'))}</b>　到账差额 <b>${yuan(total(rc,'diff'))}</b>　<span class="muted">独立财务快照，新增核销后需重新对账。</span></p>
      ${table(['唯一业务键','铺号','科目','业务 / 元','财务 / 元','差额 / 元','状态'],rows.filter(r=>!filter?r.state!=='一致':filter==='all'||filter===r.kind).map(r=>
      `<tr><td class="key">${e(r.key)}</td><td>${r.unit?btn(addr(r.unit),'bill',r.unit,'link'):'—'}</td><td>${L.types[r.type]||'—'}</td><td>${num(r.amount)}</td><td>${num(r.finance)}</td><td>${delta(r.diff)}</td><td>${badge(r.state,r.state==='一致'?'green':'red')}</td></tr>`),'','逐行核对一致，未发现差异')}</section>
      <div class="supplement">${btn('下载差异 CSV','csv','diff','link','download')}${btn('模拟财务按业务全额入账','align','','','sync')}</div>`;
  }
  function render(){
    street?.destroy();street=null;
    header();
    main.innerHTML=(storage?'':'<div class="storage">本地存储不可用或原数据异常。本次仅在内存中操作，可导出后重置。</div>')+[home,archive,collections,budget,finance,()=>'<div id="street"></div>'][page]()+`<footer><span>永联商业街 · ${directory?'位置和租期已脱敏，金额为模拟':'合成数据，仅供演示'}</span>${btn('操作记录 ('+db.events.length+')','log','','link','history')}</footer>`;
    if(page===0)revealPlot();
    if(page===5)street=StreetPage.install({db,selected,pick:id=>selected=id,go:onAction,modal,download,searchUnit,escape:e});
  }
  function navigate(index,f=''){
    page=Number(index);zone='';filter=f;q='';scale=1;pan=[0,0];dialog.close();render();window.scrollTo(0,0);
  }
  // 二次确认只在提交时写入。表单预览始终基于副本。
  let submit=null,preview=null;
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
  function modal(title,body,action='',handler=null,extra='',large=false){
    street?.pause();submit=handler;preview=null;
    dialog.className=large?'large':'';
    dialog.innerHTML=`<form id="form"><div class="dialog-head"><h2 id="dialog-title">${title}</h2>${small('关闭','close','close')}</div>
      <div class="dialog-content">${body}</div><div id="error" role="alert"></div>
      <div class="dialog-foot">${extra}${btn(action?'取消':'关闭','close')}${action?`<button type="submit" class="primary">${action}</button>`:''}</div></form>`;
    if(!dialog.open)dialog.showModal();
    $('.dialog-content').scrollTop=0;
  }
  function error(msg){$('#error').textContent=msg}
  function commit(msg,continuation){
    persist();dialog.close();render();if(continuation)continuation();if(!dialog.open)toast(msg);
  }
  function updatePreview(){
    if(!preview)return;
    try{preview(data())}catch(err){$('#preview').textContent=err.message}
  }
  function quotation(id){
    const ids=db.units.filter(u=>!u.unknown&&!L.next(db,u.id)).map(u=>u.id);
    id=id||ids.find(s=>!L.current(db,s))||ids[0];
    if(!ids.length)return toast('全部铺位已有后续版本，可在合同档案继续处理');
    modal('新建报价',unitPicker(ids,id)+field('店铺名',input('tenant','','maxlength="24" placeholder="填写演示店名"'))+
      field('承租人代称（选填）','<input name="lessee" maxlength="24" placeholder="仅填写虚构代称，勿填真实姓名">')+
      `<div class="two">${amount('月租金（元）','')}${field('租期','<select name="months"><option value="12">12 个月</option><option value="24">24 个月</option><option value="36">36 个月</option></select>')}</div>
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
    };
    changeUnit();
    $('[name="unit"]').onchange=()=>{changeUnit();updatePreview()};
    preview=f=>{
      const u=L.unit(db,f.unit),t=L.current(db,f.unit);
      const term=L.renewalDates(t,Number(f.months));
      $('#preview').innerHTML=`拟租期 ${term.start} 至 ${term.end}，指导月租 ${yuan(u.guide)}。<br>${L.money(f.rent)<u.guide?'低于指导价，报价通过后须招商负责人特批。':'达到指导价，报价通过后转合同复核。'} 另收物业及推广费 ${yuan(u.service+u.promo)} / 月。`;
    };
    updatePreview();
  }
  function completeRecord(id){
    const u=L.unit(db,id),partial=u.incomplete;
    const [min,max]=StreetTime.bounds(db);
    const dates='type="date" min="'+min+'" max="'+max+'"';
    modal('补录租约 · '+addr(id),helpText('仅填写演示代称。确认后计入租约覆盖，按指导价模拟预算。未提供收款计划，不会自动出账或催缴。')+
      field('店铺名',input('tenant',partial.tenant,'maxlength="24"'))+
      field('承租人代称',input('lessee',partial.lessee,'maxlength="24" placeholder="请勿填写真实姓名"'))+
      '<div class="two">'+field('起租日',input('start',partial.start,dates))+field('截止日',input('end',partial.end,dates))+'</div>'+
      field('建筑面积（㎡）',input('area',u.area,'inputmode="decimal" maxlength="8"'))+
      confirmBox('已核实演示资料，模拟登记已签租约。'),'确认补录',f=>{
        L.completeRecord(db,id,f);filter='';q='';zone='';commit('租约已补录，未生成应收');
      });
  }
  function editUnit(id){
    const u=L.unit(db,id);
    modal('编辑铺位资料 · '+addr(id),helpText('已约定的月租、物业费、推广费及已出账金额保持不变。未核实面积时可保留待核。')+
      field('建筑面积（㎡）',u.area?input('area',u.area,'inputmode="decimal" maxlength="8"'):'<input name="area" inputmode="decimal" maxlength="8" placeholder="待核">')+
      field('规划业态',input('category',u.category,'maxlength="14"'))+
      field('铺位备注（选填）',note('remark','如临街朝向、设施情况',u.remark).replace(' required',''))+
      confirmBox('已核对本次基础资料变更。'),'保存资料',f=>{
        L.editUnit(db,id,f);commit('铺位资料已更新');
      });
  }
  function unitHistory(id){
    const list=contracts(id),u=L.unit(db,id),scan=scanFor(id);
    const reference=scan?'<h3>历史扫描目录</h3>'+helpText(
      e(scan.address)+'　'+scan.dates.map(e).join('　')+'<br>'+
      (scan.units.length>1?'旧目录把两间写在一起，当前台账分别建档。':'')+
      '日期取自文件名，仅供查找原件，不计入租期或账单。'):'';
    modal(addr(id)+' · 铺位履历',info([['规划业态',e(u.category)],['建筑面积',area(u)],['指导月租',yuan(u.guide)],['物业 / 推广费',yuan(u.service)+' / '+yuan(u.promo)]])+
      (u.unknown?helpText('租期待核 · '+e(u.incomplete.tenant||'店名待核')+' · '+e(u.incomplete.lessee||'承租人待核')+'<br>'+(u.incomplete.start||'待核')+' 至 '+(u.incomplete.end||'待核')):'')+
      (u.remark?helpText('铺位备注　'+e(u.remark)):'')+'<h3>合同与报价记录</h3>'+(list.map(c=>`<div class="history-item"><div class="line"><b>${e(c.tenant)} · ${e(c.lessee||'承租人待核')} · ${yuan(c.rent)}/月</b>${badge(c.stage)}</div>${contractLink(c)}</div>`).join('')||'<p class="muted">尚无历史记录</p>')+reference,
      '',null,!u.unknown&&!L.next(db,id)?btn('新建报价','quote',id,'primary','plus'):'');
  }
  function detail(key){
    const c=L.version(db,key),i=L.steps.indexOf(c.stage),s=L.actions[c.stage];
    const trail=c.trail.map(a=>`<p><b>${e(a.role)} · ${e(a.action)}</b>　${e(a.memo)}</p>`).join('');
    const low=c.rent<L.unit(db,c.unit).guide;
    const checklist=L.docs.map((k,j)=>`<div class="item"><b>${k}</b>${c.files[k]?'<span>'+e(c.files[k])+'</span>':i>=j+3?btn('缺件 · 补录','supplement',key,'link danger','',`data-doc="${k}"`):'<span class="muted">待生成</span>'}</div>`).join('');
    const pre=contracts(c.unit).find(x=>x.no===c.no&&x.v===c.v-1);
    modal('合同档案 · V'+c.v,
      `<div class="line"><h3>${c.key}</h3>${badge(c.stage)}</div>
      ${info([['店铺名 / 铺位号',e(c.tenant)+' · '+addr(c.unit)],['承租人',e(c.lessee||'待核')],['建筑面积',area(L.unit(db,c.unit))],['合同月租',yuan(c.rent)],['起租日',c.start],['截止日',c.end]])}
      ${helpText(e(c.note)+(pre?'<br>较上一版本月租变化 '+delta(c.rent-pre.rent)+' 元。':'')+(low?'<br>报价低于指导月租 '+yuan(L.unit(db,c.unit).guide)+'，新报价需加签。':''))}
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
  function billDetail(id){
    const b=L.bill(db,id),bal=L.owing(b),ar=total(b.lines,'amount');
    modal('本月收缴明细',mini(L.address(db,id),L.person(db,id))+btn(b.contract,'detail',b.contract,'link','file')+
      info([['应收合计',yuan(ar)],['到期日',b.due],['已到账',yuan(ar-bal)],['未核销',yuan(bal)]])+
      '<h3>应收组成</h3><div class="items">'+b.lines.map(l=>`<div class="item"><span>${L.types[l.type]}</span><b>${yuan(l.amount)}</b></div>`).join('')+'</div>'+
      '<h3>到账核销记录</h3>'+(b.receipts.map(r=>`<div class="history-item"><div class="line"><b>${e(r.ref)}</b><b>${yuan(r.amount)}</b></div><p>${r.date}　${allocation(r.allocations)}</p></div>`).join('')||'<p class="muted">尚无到账</p>')+
      (b.draft?helpText((b.draft.balance!==bal?'旧草稿已失效':'草稿待复核')+' · 未发送<br>'+e(b.draft.text)):''),'',null,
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
      if(!f.amount)return;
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
    const stale=b.draft&&b.draft.balance!==bal;
    modal('催缴草稿',mini(L.address(db,id),L.person(db,id))+helpText((stale?'旧草稿余额已变化，已按最新数据重新生成。':'')+'按到期日与欠缴余额套用固定模板。仅保存本地草稿，不会发送。')+
      field('催缴内容',note('text','',(!stale&&b.draft?.text)||standard,600).replace('rows="3"','rows="7"'))+confirmBox('已核对商户、账期和未缴余额 '+yuan(bal)+'。'),
      '保存草稿',f=>{L.saveDraft(db,id,f.text,bal);commit('草稿已保存，未发送')},btn('导出文本','draftText',id,'link','download'));
  }
  function adjustment(id){
    modal('2027 年调整测算',unitPicker(db.units.map(u=>u.id),id)+`<div class="two">${amount('调整月租（元）','')}${field('调整月数',input('months',12,'type="number" min="1" max="12"'))}</div>
    <div class="tip" id="preview"></div>`+field('调整依据',note('note','如预计新铺入驻、续租调整'))+confirmBox('确认覆盖此铺原测算方案，不变更已签合同。'),'保存测算',f=>{
      L.adjust(db,f.unit,f);filter='future';commit('预算方案已更新');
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
    <p>${directory?'250 个位置中南街 1-2、3 号联租，合计 249 份档案。店名和承租人均为代称，面积仅少量合同可核，未提供的留空。有效租约覆盖率按档案数计算，已到期与待核不推定空置。所有金额均为模拟。':'本地合成场景。'}演示日固定为 2026 年 12 月 15 日。点击地图地块查看合同、登记到账或拟写催缴草稿。可切换台账，图例可按状态筛选。</p>
    <h3>合同与档案</h3><p>空置铺默认 2027 年 1 月起租，在租铺从原合同到期次日开始。报价低于指导月租须特批，通过合同复核后才能用印、移交并归档。审批角色为模拟，补录仅记录材料编号。</p>
    <h3>应收与催缴</h3><p>月应收由合同租金、物业费和推广费组成。核销依次冲抵这三项。到期日早于演示日且余额大于零即为欠缴。催缴按逾期天数和余额套用模板，未接入任何发送服务。</p>
    <h3>预算与业财</h3><p>本月执行率分母为全铺指导租金加物业和推广费。2027 年预测按已用印租期覆盖的自然月天数比例计算。测算自年初起替换指定月数，未签月份计零。财务按唯一键逐条比对整数分。</p>
    <h3>数据边界</h3><p>均为确定性规则，无在线模型。当前浏览器本地保存，适合单窗口演示。重置将清除本应用的演示修改，不影响其他应用。</p></div>`);
  }
  function schema(){
    modal('业财接口样例',`<div class="prose"><p>示意接口 <code>POST /leasing/v1/entries</code>，当前仅本地 JSON 文件交换。每行按 key 幂等匹配，金额单位为人民币分。</p>
    <h3>应收 AR</h3><p>账期、合同版本和科目共同构成应收键。</p><h3>收款 RC</h3><p>银行流水号和分摊科目共同构成到账键，against 指向应收键。财务回执沿用相同头部与 rows，仅取 key、amount。</p>
    <pre>${e(JSON.stringify({...L.payload(db),rows:L.ledger(db).filter(x=>x.unit===startUnit&&x.type==='rent'),totals:undefined,differences:undefined},null,2))}</pre></div>`);
  }
  function download(file,body,type){
    const url=URL.createObjectURL(new Blob([body],{type}));
    const a=document.createElement('a');a.href=url;a.download='永联招商_'+(directory?'脱敏演示_':'合成数据_')+file;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  function csv(key){
    const exports={
      units:()=>['铺位台账',['街道','铺位号','店铺名','承租人代称','合同起始日','合同截止日','面积㎡','面积来源','状态','档案号','业态','当前合同版本','模拟月租元','模拟欠缴元','后续版本','铺位备注'],...db.units.map(u=>{
        const c=L.record(db,u.id),cur=L.current(db,u.id);
        return [u.street,u.location||u.id,c?.tenant,c?.lessee,c?.start,c?.end,u.area,u.areaSource,L.status(db,u.id),u.id,u.category,cur?.key,cur?cur.rent/100:null,L.owing(L.bill(db,u.id))/100,L.next(db,u.id)?.key,u.remark];
      })],
      contracts:()=>['合同档案',['铺位号','店铺名','承租人代称','版本','模拟月租元','起租','到期','状态','依据',...L.docs],...db.contracts.map(c=>[L.address(db,c.unit),c.tenant,c.lessee,c.key,c.rent/100,c.start,c.end,c.stage,c.note,...L.docs.map(k=>c.files[k])])],
      bills:()=>['收缴表',['铺位','商户','合同版本','到期日','应收元','已收元','余额元','流水号','催缴草稿状态'],...db.bills.map(b=>[L.address(db,b.unit),L.person(db,b.unit),b.contract,b.due,total(b.lines,'amount')/100,total(b.receipts,'amount')/100,L.owing(b)/100,b.receipts.map(r=>r.ref).join('、'),b.draft?(b.draft.balance===L.owing(b)?'已保存':'已失效'):''])],
      plans:()=>['预算',['铺位','12月预算元','应收元','已收元','2027已签元','调整月租元','月数','调整后元','增减元','依据'],...plans().map(p=>[L.address(db,p.id),p.target/100,p.ar/100,p.paid/100,p.base/100,db.plans[p.id]?db.plans[p.id].rent/100:null,db.plans[p.id]?.months,p.projected/100,p.diff/100,db.plans[p.id]?.note])],
      diff:()=>['差异',['业务键','业务分','财务分','差额分','状态'],...L.reconcile(db).filter(r=>r.state!=='一致').map(r=>[r.key,r.amount,r.finance,r.diff,r.state])]
    };
    const [name,...rows]=exports[key]();
    const cell=v=>'"'+(typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'":'')+String(v??'').replace(/"/g,'""')+'"';
    download(name+'.csv','\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
  }
  function updateHome(){
    const scroll=$('.ledger')?.scrollTop, x=$('.map-stage')?.scrollLeft;
    $('#map-panel').innerHTML=mapContent();$('#inspector').innerHTML=inspector();
    if(scroll&&$('.ledger'))$('.ledger').scrollTop=scroll;
    if(!matches().length)$('#inspector').innerHTML='<p class="muted">当前筛选无匹配铺位。</p>';
    if($('.map-stage')){
      if(x)$('.map-stage').scrollLeft=x;
      if(scale>1)$('.site-map').classList.add('pannable');
      revealPlot();
    }
  }
  function revealPlot(){
    const map=$('.map-stage'),plot=$('.shop.selected:not(.dimmed)');
    if(!plot||!map||map.clientWidth===map.scrollWidth)return;
    const area=map.getBoundingClientRect(),shop=plot.getBoundingClientRect();
    if(shop.left<area.left||shop.right>area.right)map.scrollLeft+=(shop.left+shop.right-area.left-area.right)/2;
  }
  function zoom(direction){
    const old=scale;
    scale=direction?Math.min(2.5,Math.max(1,scale+.5*Number(direction))):1;
    pan[0]+=480/old-480/scale;pan[1]+=280/old-280/scale;
    $('.site-map').setAttribute('viewBox',view());
    $('.site-map').classList.toggle('pannable',scale>1);
  }
  let drag=null,suppress=false;
  main.addEventListener('pointerdown',ev=>{
    suppress=false;
    const el=ev.target.closest('.site-map');
    if(!el||scale===1)return;
    drag={el,x:ev.clientX,y:ev.clientY,pan:[...pan]};
  });
  main.addEventListener('pointermove',ev=>{
    if(!drag)return;
    const {el,x,y,pan:pos}=drag;
    if(Math.abs(ev.clientX-x)+Math.abs(ev.clientY-y)<5)return;
    suppress=true;el.setPointerCapture(ev.pointerId);
    const ratio=960/scale/el.getBoundingClientRect().width;
    pan=[pos[0]-(ev.clientX-x)*ratio,pos[1]-(ev.clientY-y)*ratio];el.setAttribute('viewBox',view());
  });
  for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{drag=null});
  main.addEventListener('keydown',ev=>{
    const el=ev.target.closest('.shop[data-act]');
    if(el&&['Enter',' '].includes(ev.key)){
      ev.preventDefault();onAction('select',el.dataset.id);
      $('.shop.selected')?.focus({preventScroll:true});
    }
  });
  main.addEventListener('input',ev=>{
    if(ev.target.id==='section'){
      selected=matches().find(u=>u.section===ev.target.value).id;scale=1;pan=[0,0];updateHome();return;
    }
    if(ev.target.id!=='q')return;
    q=ev.target.value;
    if(page===0){
      const shown=matches();
      if(shown.length&&!shown.some(u=>u.id===selected))selected=shown[0].id;
      if(q){scale=1;pan=[0,0]}
      updateHome();
    }else if(page===1)$('#archive-list').innerHTML=archiveList();
    else $('#bill-list').innerHTML=billList();
  });
  function onAction(act,id='',el){
    switch(act){
      case 'nav':return navigate(id);
      case 'allUnits':mode='list';return navigate(0);
      case 'arrears':return navigate(2,'late');
      case 'locate':selected=id;mode='map';return navigate(0);
      case 'zone':zone=id;filter='';selected=matches()[0]?.id||selected;scale=1;pan=[0,0];return updateHome();
      case 'related':zone='';mode='list';filter='';q=id;$('#q').value=q;updateHome();$('.ledger').scrollTop=0;return;
      case 'mode':mode=id;scale=1;pan=[0,0];return updateHome();
      case 'status':filter=filter===id?'':id;selected=matches()[0]?.id||selected;scale=1;pan=[0,0];return updateHome();
      case 'clear':zone='';q='';filter='';$('#q').value='';return updateHome();
      case 'filter':filter=id;return render();
      case 'select':
        selected=id;
        if(!matches().some(u=>u.id===id)){filter='';q='';$('#q').value=''}
        updateHome();
        if(innerWidth<900)$('#inspector').scrollIntoView({block:'nearest'});
        return;
      case 'zoom':return zoom(id==='0'?0:id);
      case 'focusList':focusList=id;$('#follow').innerHTML=reviewPanel();return;
      case 'complete':return completeRecord(id);
      case 'editUnit':return editUnit(id);
      case 'quote':return quotation(id);
      case 'detail':return detail(id);
      case 'unitHistory':return unitHistory(id);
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
      case 'payload':return download('业财分录_'+L.PERIOD+'.json',JSON.stringify(L.payload(db),null,2),'application/json');
      case 'csv':return csv(id);
      case 'import':return importFinance();
      case 'align':return modal('模拟财务入账',helpText('将以当前业务分录完整覆盖合成财务快照，清除原有差异。此操作仅验证接口回读流程，不代表真实财务确认。')+confirmBox('已核对差异，同意替换本地财务样例。'),'确认模拟',()=>{
        db.finance=L.readFinance(L.payload(db));L.log(db,'全场','模拟财务入账','业务全额回读');filter='';commit('已按业务分录模拟入账');
      });
      case 'log':return modal('本次示例操作记录','<div class="trail">'+(db.events.map(x=>`<p><b>${e(x.id)} · ${e(x.kind)}</b><small>${new Date(x.time).toLocaleString('zh-CN')}</small>${e(x.note)}</p>`).join('')||'尚无操作记录。')+'</div>');
      case 'reset':return modal('重置示例',helpText('只恢复当前所选的演示数据，清除该样例的报价、档案修改、核销、催缴草稿、预算方案与财务快照。另一套数据不受影响。'),'确认重置',()=>{
        const previous=page;street?.destroy();street=null;StreetPage.reset();recovery=false;db=seed();persist();focusList='overdue';mode='map';selected=startUnit;navigate(previous===5?5:0);toast('已恢复示例');
      });
      case 'close':return dialog.close();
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
  render();
})();
