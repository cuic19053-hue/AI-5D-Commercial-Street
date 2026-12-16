(function(){
  'use strict';
  const S=StreetTime;
  const paths={
    play:'M7 4l12 8-12 8Z',pause:'M8 5v14M16 5v14',before:'M6 5v14M19 5L9 12l10 7Z',after:'M18 5v14M5 5l10 7-10 7Z',
    compass:'M12 3L5 20l7-4 7 4z',left:'M3 5v6h6M3 11a9 9 0 1 1 2 7',right:'M21 5v6h-6m6 0a9 9 0 1 0-2 7',
    plane:'M3 10L21 3l-7 18-3.5-7.5L3 10ZM11 13l10-10',
    team:'M12 12a4 4 0 1 0-1 0m-7 8a7 6 0 0 1 14 0M17 5a4 4 0 0 1 0 7m1 3a5 5 0 0 1 4 5',
    top:'M12 3 2 9l10 6 10-6zM2 14l10 6 10-6',home:'M3 12l9-9 9 9M5 10v11h14V10M10 21v-7h4v7',
    in:'M4 12h16m-8-8v16',out:'M4 12h16', arrow:'M4 12h16m-7-7 7 7-7 7',
    calendar:'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18',
    cube:'M12 2l9 5v10l-9 5-9-5V7l9-5M3 7l9 5 9-5M12 12v10',
    expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',back:'M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5',
    search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
    info:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0 M12 11v5m0-9v.2'
  };
  const icon=k=>`<svg width="17" height="17" viewBox="0 0 24 24" fill="${k==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
  const button=(action,label,symbol='',style='',val='')=>`<button type="button" data-sp="${action}" data-v="${val}" class="${style}">${symbol?icon(symbol):''}${label}</button>`;
  const control=(action,k,label,cls='')=>`<button type="button" data-sp="${action}" title="${label}" aria-label="${label}" class="${cls}">${icon(k)}</button>`;
  const indicator=(state,n='')=>`<span class="sp-state" style="--tone:${S.colors[state]}"><i></i>${state} ${n}</span>`;
  const newState=()=>({date:S.TODAY,role:S.ROLES[0],camera:null,filter:'',expanded:false,street:''});
  let ui=newState();
  // 岗位入口只选择起始视图，不赋予任何权限，链接不携带商户资料。
  const entry=new URLSearchParams(location.search);
  const roles=new Map([['management','管理层'],['leasing','招商'],['finance','财务']]);
  ui.role=roles.get(entry.get('role'))||ui.role;
  function install({db,selected,pick,go,modal,download,searchUnit,escape:e}){
    const L=Lease,[min,max]=S.bounds(db);
    if(!ui.initialized){
      const d=entry.get('date');
      if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=min&&d<=max&&Number.isFinite(Date.parse(d))&&S.shift(d,0)===d)ui.date=d;
      ui.initialized=true;
    }
    if(ui.street&&L.unit(db,selected).street!==ui.street)ui.street='';
    const groups=L.segments(db);
    const zoneTools=db.directory?`<div class="zone-bar">
      <div class="zones" role="group" aria-label="统计范围">${['','北街','南街'].map(z=>button('zone',(z||'全街')+' '+db.units.filter(u=>!z||u.street===z).length,'','',z)).join('')}</div>
      <div class="section-picker">${button('find','找铺','search','sp-find')}${control('previous','before','上一街段')}<select id="sp-section" aria-label="选择街段"></select>${control('following','after','下一街段')}</div>
    </div>`:'';
    const host=document.querySelector('#street');
    const $=s=>host.querySelector(s);
    const range=S.milestones(db);
    const ticks=db.directory?[[min,'22 年'],['2024-12-01','24 年末'],['2026-03-01','26 年 3 月'],['2026-12-01','12 月出账'],['2026-12-10','缴款日'],[S.TODAY,'演示日'],['2027-02-28','27 年 2 月'],[max,'31 年']]:[['2025-12-15','25 年末'],['2026-04-01','4 月'],['2026-09-30','续租期'],['2026-12-01','12 月出账'],['2026-12-10','缴款日'],[S.TODAY,'演示日'],['2027-01-01','27 年初'],[max,'3 月末']];
    const photoButton=db.directory?`<button class="sp-photo" type="button" data-sp="aerial" aria-label="打开南街局部航拍">
      <img alt="" src="./examples/south-aerial.jpg"><span>南街航拍 ${icon('expand')}</span></button>`:'';
    const panel=`<div class="sp-title"><div><h1>永联商业街</h1><span class="sp-tag">${icon('cube')} 4D 经营视图</span></div>
      <div class="sp-tools"><div class="sp-roles" role="group" aria-label="切换岗位视图">${S.ROLES.map(r=>button('role',r,'','',r)).join('')}</div>
      ${button('digest','飞书简报','plane','primary')}</div></div>
      <section class="sp-grid">
        <div class="surface sp-stage">
          ${zoneTools}<div class="sp-viewport">
            <canvas aria-label="三维商业街，拖动旋转，点击商铺查看档案"></canvas><div class="sp-pins"></div>
            <div class="sp-corner"><span id="sp-stamp"></span>${control('info','info','查看数据口径')}</div>
            <div class="sp-compass" aria-hidden="true"><b>视角</b>${icon('compass')}</div>
            ${photoButton}
            <div class="sp-cameras">${button('front','看门头','home','sp-front')}${control('left','left','向左旋转')}${control('right','right','向右旋转')}${control('in','in','拉近所选商铺')}${control('out','out','缩小')}${control('top','top','俯视街区')}${control('reset','home','恢复视角')}${control('expand','expand','放大街景')}</div>
            <div class="sp-hint">拖动旋转 · 点选商铺</div>
          </div>
          <div id="sp-focus"></div><div class="sp-legend" aria-label="按状态筛选"></div>
          <div class="sp-timeline"><div class="sp-timeline-top">
            <div class="sp-player">${control('before','before','上个业务节点')}${control('play','play','播放时间轴','sp-play')}${control('after','after','下个业务节点')}</div>
            <input id="sp-date" aria-label="查看日期" type="date" min="${min}" max="${max}" value="${ui.date}">
            <span id="sp-event"></span>
            ${button('today','回到演示日','','link')}</div>
            <div class="sp-range"><input id="sp-range" type="range" min="0" max="${ticks.length-1}" step="any" aria-label="按业务节点回看">
            <div class="sp-ticks">${ticks.map(([d,l])=>`<button data-sp="date" data-v="${d}" style="left:${ticks.findIndex(t=>t[0]===d)*100/(ticks.length-1)}%">${l}</button>`).join('')}</div></div>
          </div>
        </div>
        <aside class="surface sp-inspector"><div id="sp-kpis"></div>
          <div class="sp-select"><label for="sp-shop">商户档案</label><select id="sp-shop" aria-label="选择铺位"></select></div>
          <div id="sp-detail"></div></aside>
      </section>
      <section class="surface sp-follow"><div class="line"><h2 id="sp-list-title"></h2><span>${db.directory?'店名与承租人已替换 · 财务模拟':'查看岗位模拟 · 合成数据'}</span></div>
      <p id="sp-note"></p><div id="sp-tasks"></div></section>`;
    host.innerHTML=panel;
    let scene=null,playTimer=null,snapshot,unitId=selected;
    const viewport=$('.sp-viewport');
    function setUnit(id){
      unitId=id;pick(id);
      if(ui.filter&&item()?.state!==ui.filter)ui.filter='';
      render();
    }
    let section=null;
    const initialMarkup=viewport.innerHTML;
    function loadSection(units){
      const key=units[0].section||'demo';
      if(section===key)return;
      section=key;
      if(scene){
        scene.destroy();scene=null;
        viewport.innerHTML=initialMarkup;
      }
      if(viewport.classList.contains('sp-fallback'))return;
      try{scene=buildStreet(viewport,setUnit,ui.camera,units)}catch(err){console.warn('无法初始化三维视图，切换为平面图',err)}
      if(!scene){
        viewport.classList.add('sp-fallback');
        viewport.innerHTML=photoButton+'<div class="sp-flat"></div><span class="sp-flat-info">当前设备未启用 WebGL 2，使用平面回放</span>';
      }
    }
    const item=()=>snapshot.items.find(x=>x.id===unitId);
    function showMap(s){
      const units=L.segment(db,unitId);
      loadSection(units);
      if(scene){
        $('#sp-stamp').innerHTML='<i></i>'+s.tag+'　'+s.date+'<small>街景示意</small>';
        const ids=new Set(units.map(u=>u.id));
        scene.update({...s,items:s.items.filter(x=>ids.has(x.id))},unitId,ui.filter);
      }
      else{
        const d={...db,contracts:[],bills:[]};
        $('.sp-flat').innerHTML=drawMap(d,unitId,s.items.filter(x=>!ui.filter||x.state===ui.filter).map(x=>x.id),e,'0 0 960 560');
        for(const node of host.querySelectorAll('.shop')){
          const t=s.items.find(x=>x.id===node.dataset.id);
          delete node.dataset.act;
          node.dataset.sp='plot';node.dataset.v=t.id;node.dataset.status=t.state;
          node.style.setProperty('--tint',S.colors[t.state]+'2c');node.style.setProperty('--edge',S.colors[t.state]);node.style.setProperty('--txt',unitId===t.id?'#fff':S.colors[t.state]);node.style.setProperty('--depth','#c0d6d1');
          node.querySelector('.shop-name').textContent=t.tenant.slice(0,6);
          const label=t.address+' · '+t.tenant+' · '+t.state;node.querySelector('title').textContent=label;node.setAttribute('aria-label',label);
        }
      }
    }
    function position(date){
      const index=ticks.findIndex(([d])=>d>=date);
      if(index<=0)return 0;
      return index-1+S.diff(ticks[index-1][0],date)/S.diff(ticks[index-1][0],ticks[index][0]);
    }
    function jumpTo(date){
      if(!date)return;
      ui.filter='';ui.date=date;
      render();
    }
    function addEvent(list,date,title){
      if(date>=min&&date<=max)list.push({date,title});
    }
    function details(x,s){
      const history=[];
      const commercial=s.role==='招商';
      const relevant=db.contracts.filter(c=>c.unit===x.id&&c.signed);
      for(const c of relevant){
        if(c.start<=s.date)addEvent(history,c.start,c.tenant+' 起租');
        if(c.end<s.date)addEvent(history,c.end,c.tenant+' 租期结束');
      }
      if(x.ar!==null&&!commercial){
        addEvent(history,L.PERIOD+'-01','应收 '+S.price(x.ar));
        for(const r of x.receipts)addEvent(history,r.date,'到账 '+S.price(r.amount));
        if(s.date>=x.due)addEvent(history,x.due,'本期缴款日');
        const overdueDay=S.shift(x.due,1);
        if(s.date>=overdueDay&&x.receipts.filter(r=>r.date<=overdueDay).reduce((n,r)=>n+r.amount,0)<x.ar)addEvent(history,overdueDay,'进入逾期跟进');
      }
      if(x.active&&x.renewAt<=s.date&&s.role!=='财务')addEvent(history,x.renewAt,'进入续租跟进期');
      history.sort((a,b)=>b.date.localeCompare(a.date));
      const ar=x.ar===null||commercial?null:x.ar;
      const badge=indicator(x.state);
      const contract=x.active||x.next||x.pending;
      const unit=L.unit(db,x.id);
      const ref=contract||(x.base==='已到期'?x.prior:x.base==='待核'&&s.date===S.TODAY?unit.incomplete:null);
      const note=ref&&!contract?(x.prior?'上期':'台账待核')+' · '+e(ref.tenant||'店名待核')+'<br>':'';
      const facts=db.directory?`<div class="sp-facts"><b>${e(x.address)}</b>　${L.areaText(unit)}
        ${ref?'<br>'+note+e(ref.lessee||'承租人待核')+'　'+(ref.start||'待核')+' 至 '+(ref.end||'待核'):''}</div>`:'';
      let row='';
      if(ar!==null){
        row=`<div class="sp-money"><div class="line"><span>本期已收 / 应收</span><b>${S.ratio(x.paid,ar)}</b></div>
        <div class="progress"><i style="width:${100*x.paid/ar}%"></i></div>
        <div class="line"><b>${S.price(x.paid)} / ${S.price(ar)}</b><span class="${x.overdue?'danger':''}">${x.overdue?'欠缴 '+S.price(x.balance):x.balance?'待收 '+S.price(x.balance):'已结清'}</span></div></div>`;
      }else if(x.active){
        row=`<p class="sp-tip">${s.role==='财务'?'当前日期无账单，无法确认到账。':x.renewal?'距合同到期 '+x.days+' 天，需跟进续租。':x.next?'已签后续合同，将于 '+x.next.start+' 起租。':'合同有效至 '+x.active.end+'，还剩 '+x.days+' 天。'}</p>`;
      }else if(x.base==='已到期')row=`<p class="sp-tip">上期租约已结束，续签或退租待核。</p>`;
      else if(x.base==='待核')row='<p class="sp-tip">原台账缺少完整租期，暂不计入空置或生成账单。</p>';
      else row=`<p class="sp-tip">${x.pending?'拟于 '+x.pending.start+' 起租，合同尚未用印。':x.next?'已用印，等待 '+x.next.start+' 起租。':x.base==='未覆盖'?'该日期没有足够的历史档案。':s.future?'该日暂无已签租约覆盖，实际状态待确认。':'暂无生效租约，可查看铺位历史。'}</p>`;
      // 展示租约与流水节点。若账单后续结清，仍按事件发生当日的余额记录逾期。
      if(x.active&&s.role!=='财务'&&x.ar!==null&&x.renewal)row+='<p class="sp-renew">距租约到期 '+x.days+' 天，待跟进续租</p>';
      const events=history.slice(0,3).map(t=>button('date',`<time>${t.date}</time><span>${e(t.title)}</span>`,'','sp-event',t.date)).join('');
      return `<div class="sp-name"><strong>${e(x.tenant)}</strong>${badge}</div>
      <div class="sp-meta">${db.directory?x.id+(contract?'　模拟':''):x.id+'　'+x.area+' ㎡'}${contract?'　'+(x.pending&&!x.active?'报价':'月租')+' '+S.price(contract.rent):''}</div>
      ${facts}${row}
      <div class="sp-history"><h3>铺位动态</h3>${events||'<p>所选日期前暂无动态</p>'}</div>
      <div class="sp-links">${button('open',s.history||s.future?'查看演示日档案':'查看铺位档案','arrow','primary')}
      ${s.role==='财务'&&x.ar!==null&&!s.history?button('bill','收缴明细'):button('history','合同履历')}</div>`;
    }
    const visibleGroups=()=>groups.filter(u=>!ui.street||u.street===ui.street);
    function render(){
      const s=snapshot=S.snapshot(db,ui.date,ui.role,ui.street);
      if(db.directory){
        const current=L.unit(db,unitId).section;
        const list=visibleGroups();
        for(const el of host.querySelectorAll('[data-sp=zone]'))el.setAttribute('aria-pressed',String(el.dataset.v===ui.street));
        $('#sp-section').innerHTML=list.map(u=>`<option value="${u.id}" ${u.section===current?'selected':''}>${e(u.section)}</option>`).join('');
        $('[data-sp=previous]').disabled=current===list[0].section;
        $('[data-sp=following]').disabled=current===list.at(-1).section;
      }
      if(!s.states.some(x=>x.state===ui.filter))ui.filter='';
      const x=item();
      const clue=ui.role!=='招商'&&x.balance!==null?(x.balance?'未收 '+S.price(x.balance):'已结清'):x.active?x.active.end+' 到期':x.pending?.stage||'';
      $('#sp-focus').innerHTML='<b>'+e(x.address)+'　'+e(x.tenant)+'</b>'+indicator(x.state)+'<span>'+e(clue)+'</span>';
      for(const el of host.querySelectorAll('[data-sp=role]')){
        el.setAttribute('aria-pressed',String(el.dataset.v===ui.role));
      }
      const pos=position(s.date);
      $('#sp-date').value=s.date;
      $('#sp-range').value=pos;
      $('#sp-range').style.setProperty('--played',pos*100/(ticks.length-1)+'%');
      $('#sp-range').setAttribute('aria-valuetext',s.date);
      for(const el of host.querySelectorAll('.sp-ticks button'))el.classList.toggle('on',s.date===el.dataset.v);
      $('[data-sp=before]').disabled=s.date===min;
      $('[data-sp=after]').disabled=s.date===max;
      $('[data-sp=today]').disabled=s.date===S.TODAY;
      const received=s.items.flatMap(i=>i.receipts.filter(r=>r.date===s.date));
      const start=s.items.filter(i=>i.active?.start===s.date).length;
      const end=s.items.filter(i=>i.active?.end===s.date).length;
      $('#sp-event').textContent=s.date===S.TODAY?'台账基准日':start?start+' 铺起租':end?end+' 份合同到期':received.length&&ui.role!=='招商'?'当日 '+received.length+' 笔到账':s.date==='2026-12-10'?'本期缴款日':s.date==='2026-12-11'?'逾期跟进开始':s.date==='2026-09-30'?'进入续租跟进期':s.tag;

      $('.sp-legend').innerHTML=button('filter','全部 '+s.items.length,'',ui.filter?'':'on','')+s.states.map(({state,n})=>button('filter',indicator(state,n).replace('在租 ','正常 '),'',ui.filter===state?'on':'',state)).join('');
      $('#sp-kpis').innerHTML=`<div class="line"><h2>${db.directory?(ui.street||'全街')+' · ':''}${s.role==='招商'?'招商概况':s.role==='财务'?'收缴概况':'经营概况'}</h2><span>${s.tag}${db.directory?' · 金额模拟':''}</span></div>
        <div class="sp-stats">${S.metrics(s).map(([k,val])=>`<div><span>${k}</span><strong class="${(k==='逾期金额'||k==='已逾期')&&s.late?'danger':''}">${val}</strong></div>`).join('')}</div>`;
      $('#sp-shop').innerHTML=s.items.map(i=>`<option value="${i.id}" ${unitId===i.id?'selected':''}>${e(i.address)}　${e(i.tenant)}</option>`).join('');
      $('#sp-detail').innerHTML=details(x,s);
      const actions=S.tasks(s);
      const tasks=ui.filter?s.items.filter(i=>i.state===ui.filter).map(i=>actions.find(r=>r.id===i.id&&r.label===i.state)||{
        id:i.id,address:i.address,tenant:i.tenant,label:i.state,note:i.active?'租期至 '+i.active.end:i.pending?.stage||i.base
      }):actions;
      $('#sp-list-title').textContent=(ui.filter?ui.filter+'铺位':s.role+'跟进清单')+'（'+tasks.length+'）';
      $('#sp-note').textContent=S.caveat(s);
      $('#sp-tasks').innerHTML=tasks.map(r=>`<button data-sp="plot" data-v="${r.id}" class="sp-task"><b>${e(r.address)}　${e(r.tenant)}</b>${indicator(r.label)}<span>${e(r.note)}</span>${icon('arrow')}</button>`).join('')||`<p>${s.role==='财务'&&!s.billing?'本日暂无可核对账单':'暂无待跟进项'}</p>`;
      showMap(s);
    }
    function play(stop=false){
      const btn=$('.sp-play');
      if(playTimer||stop){
        clearInterval(playTimer);playTimer=null;
        btn.innerHTML=icon('play');btn.title='播放时间轴';btn.setAttribute('aria-label',btn.title);
        return;
      }
      if(ui.date===max||ui.date===S.TODAY&&ui.role!=='财务')jumpTo(min);
      else if(ui.date===S.TODAY&&ui.role==='财务')jumpTo('2026-12-01');
      btn.innerHTML=icon('pause');btn.title='暂停播放';btn.setAttribute('aria-label',btn.title);
      playTimer=setInterval(()=>{
        const next=range.find(d=>d>ui.date);
        if(next)jumpTo(next);
        if(!next||next===max)play(true);
      },1500);
    }
    function expand(val){
      ui.expanded=val;
      $('.sp-stage').classList.toggle('sp-expanded',val);
      document.body.classList.toggle('sp-full',val);
      const btn=$('[data-sp=expand]');
      if(btn){btn.innerHTML=icon(val?'back':'expand');btn.title=val?'退出大图':'放大街景';btn.setAttribute('aria-label',btn.title)}
    }
    function explain(){
      if(db.directory)return modal('南北街数据口径',`<div class="prose"><p>北街 92 个位置，南街 158 个位置。南街 1 幢 2、3 号为一份联租合同，合并后共 249 份档案。实景照片仅覆盖南街局部。三维视图参考照片中的联排店面和住宅，按台账分段排布，两侧位置、朝向、楼层与比例未经测绘。选街道改变统计和简报范围，切街段只移动视角。</p>
        <h3>租约覆盖率</h3><p>所选日期有有效租约的档案数除以该范围档案总数。租期不全标待核，已到期需核实续签或退租。仅明确标为空置的位置在演示日列作空置。到期前三个自然月提示续租。</p>
        <h3>演示边界</h3><p>位置、租期与部分面积来自脱敏样例，店名和承租人均为代称，面积未提供的留待核实。金额、收款、合同流转为模拟。只有 2026 年 12 月 1 至 15 日有模拟月账，到账按日期截断。简报只在本地预览、下载。</p></div>`);
      modal('4D 视图说明',`<div class="prose"><p>三维街区为示意模型，位置和楼层未经测绘。拖动调整视角，点选铺位，沿时间轴回看租约与收缴。节点按业务阶段分段展示，左右箭头逐日查看，跳转按钮按业务节点切换。</p>
      <h3>时间口径</h3><p>历史按已签租期和到账日期回看。2025 年末仅有三份在租档案。2026 年起按全铺演示台账计算，未覆盖有效租约的空铺可招商。仅 2026 年 12 月 1 至 15 日有月付样例账单。未来结果只按当前已用印合同推演，报价不计入出租率。</p>
      <h3>岗位口径</h3><p>管理层优先显示欠缴，其次为临期和待缴。正常表示在租且没有当前岗位的优先提醒。招商关注空置、拟签与到期前 3 个月尚未续签的租约。财务按到期日与已收余额标示待缴、欠缴。不同岗位仅切换展示重点，所有人使用同一套合成数据。</p>
      <p>商铺面积按最新资料展示。进入铺位档案或合同履历会查看完整台账。飞书简报按全街与所选日期生成，只在本地预览和下载。</p></div>`);
    }
    // 仅对原图做视窗平移和缩放。拍照时间与门头位置未核实，照片上不标租约状态。
    function showAerial(){
      const views=[['全景',1,.5,.5],['沿街门头',2.85,.47,.79],['住宅',2.1,.45,.46],['街口',2.75,.865,.64]];
      modal('南街局部航拍',`<div class="aerial-frame" tabindex="0" aria-label="航拍原图，可用方向键平移，加减键缩放">
        <img src="./examples/south-aerial.jpg" alt="南街局部，沿街两层白墙灰瓦商铺、双向车道与后排住宅" draggable="false"></div>
        <div class="aerial-tools">
          <div>${views.map(([name],i)=>`<button type="button" data-view="${i}">${name}</button>`).join('')}</div>
          <div><button type="button" aria-label="缩小航拍" data-scale="-1">${icon('out')}</button><output></output><button type="button" aria-label="放大航拍" data-scale="1">${icon('in')}</button></div>
        </div><p class="aerial-note">拖动查看细节，滚轮或双指缩放。原图仅作街景参考，未核实门头对应铺号。</p>`);
      const dialog=document.querySelector('#dialog');
      dialog.classList.add('aerial');
      const frame=dialog.querySelector('.aerial-frame'),img=frame.querySelector('img');
      let scale=1,x=0,y=0,preset=0;
      const clamp=(n,d)=>Math.max(-d,Math.min(n,d));
      function renderPhoto(){
        const w=frame.clientWidth,h=frame.clientHeight;
        const iw=Math.min(w,h*2489/1280)*scale,ih=iw*1280/2489;
        if(preset!==null){
          x=(.5-views[preset][2])*iw;y=(.5-views[preset][3])*ih;
        }
        x=clamp(x,Math.max(0,(iw-w)/2));y=clamp(y,Math.max(0,(ih-h)/2));
        img.style.width=iw+'px';
        img.style.transform='translate('+((w-iw)/2+x)+'px,'+((h-ih)/2+y)+'px)';
        dialog.querySelector('output').textContent=Math.round(scale*100)+'%';
        dialog.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.view)===preset)));
        dialog.querySelector('[data-scale="-1"]').disabled=scale<=1;
        dialog.querySelector('[data-scale="1"]').disabled=scale>=6;
      }
      function zoom(by,px=0,py=0){
        const next=Math.min(6,Math.max(1,scale*by));
        x=px+(x-px)*next/scale;y=py+(y-py)*next/scale;
        scale=next;preset=scale===1?0:null;renderPhoto();
      }
      dialog.querySelector('.aerial-tools').onclick=ev=>{
        const btn=ev.target.closest('button');
        if(!btn)return;
        if(btn.dataset.view){preset=Number(btn.dataset.view);scale=views[preset][1];renderPhoto()}
        else zoom(1.4**Number(btn.dataset.scale));
      };
      function zoomHere(factor,ev){
        const rect=frame.getBoundingClientRect();
        zoom(factor,ev.clientX-rect.left-rect.width/2,ev.clientY-rect.top-rect.height/2);
      }
      frame.onwheel=ev=>{ev.preventDefault();zoomHere(Math.exp(-ev.deltaY*.002),ev)};
      frame.ondblclick=ev=>zoomHere(scale>1?1/scale:2.5,ev);
      const fingers=new Map();
      const distance=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      frame.onpointerdown=ev=>{fingers.set(ev.pointerId,ev);frame.setPointerCapture(ev.pointerId)};
      frame.onlostpointercapture=ev=>fingers.delete(ev.pointerId);
      frame.onpointermove=ev=>{
        const old=fingers.get(ev.pointerId);
        if(!old)return;
        const other=[...fingers.values()].find(f=>f!==old);
        if(other)zoomHere(distance(ev,other)/Math.max(1,distance(old,other)),other);
        else if(scale>1){preset=null;x+=ev.clientX-old.clientX;y+=ev.clientY-old.clientY;renderPhoto()}
        fingers.set(ev.pointerId,ev);
      };
      frame.onkeydown=ev=>{
        if(ev.key==='+'||ev.key==='=')zoom(1.4);
        else if(ev.key==='-')zoom(1/1.4);
        else if(ev.key.startsWith('Arrow')){
          preset=null;
          x+=({ArrowLeft:50,ArrowRight:-50}[ev.key]||0);
          y+=({ArrowUp:50,ArrowDown:-50}[ev.key]||0);
          renderPhoto();
        }else return;
        ev.preventDefault();
      };
      const observer=new ResizeObserver(renderPhoto);
      observer.observe(frame);
      dialog.addEventListener('close',()=>observer.disconnect(),{once:true});
      renderPhoto();
    }
    function findShop(){
      modal('全街找铺',`<input class="sp-lookup" aria-label="输入铺位号、店名或承租人" placeholder="铺位号、店名或承租人" maxlength="60" type="search" autofocus>
        <div class="muted" id="sp-hit-count" role="status"></div><div id="sp-results"></div>`);
      const dialog=document.querySelector('#dialog');
      const input=dialog.querySelector('.sp-lookup'),results=dialog.querySelector('#sp-results');
      const refresh=()=>{
        const list=db.units.filter(u=>searchUnit(u,input.value));
        dialog.querySelector('#sp-hit-count').textContent='按演示日档案查找，共 '+list.length+' 条'+(list.length>30?'，显示前 30 条':'');
        results.innerHTML=list.slice(0,30).map(u=>{
          const c=L.record(db,u.id);
          return `<button type="button" data-hit="${u.id}"><b>${e(u.location)}</b><span>${e(L.person(db,u.id))}${c?.lessee?' · '+e(c.lessee):''}</span></button>`;
        }).join('');
      };
      input.oninput=refresh;
      input.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();results.querySelector('button')?.click()}};
      results.onclick=ev=>{
        const hit=ev.target.closest('[data-hit]');
        if(!hit)return;
        const id=hit.dataset.hit;
        if(ui.street)ui.street=L.unit(db,id).street;
        dialog.close();ui.filter='';setUnit(id);
      };
      refresh();input.focus();
    }
    function showBrief(){
      const s=snapshot;
      const content=S.digest(s);
      modal('飞书简报预览',`<div class="sp-digest"><strong>${s.role} · ${s.street||'全街'}经营简报</strong><pre>${e(content)}</pre></div>
      <p class="muted">仅供人工复核，当前没有连接飞书，不会发送任何消息。</p>`,'下载草稿',()=>{
        download('商业街_'+(s.street||'全街')+'_'+s.role+'_'+s.date+'.txt',content,'text/plain;charset=utf-8');
        document.querySelector('#dialog').close();
      });
    }
    if(db.directory)$('#sp-section').onchange=ev=>{play(true);ui.filter='';setUnit(ev.target.value)};
    $('#sp-shop').onchange=ev=>{play(true);setUnit(ev.target.value)};
    $('#sp-range').oninput=ev=>{
      play(true);const n=Number(ev.target.value),i=Math.floor(n);
      jumpTo(i===ticks.length-1?max:S.shift(ticks[i][0],Math.round((n-i)*S.diff(ticks[i][0],ticks[i+1][0]))));
    };
    $('#sp-range').onkeydown=ev=>{
      if(!['ArrowLeft','ArrowRight'].includes(ev.key))return;
      ev.preventDefault();play(true);
      const d=S.shift(ui.date,ev.key==='ArrowLeft'?-1:1);
      if(d>=min&&d<=max)jumpTo(d);
    };
    $('#sp-date').onfocus=()=>play(true);
    $('#sp-date').onchange=ev=>{
      play(true);
      if(ev.target.validity.valid&&ev.target.value)jumpTo(ev.target.value);
      else{ev.target.value=ui.date;$('#sp-event').textContent='日期范围为 '+min+' 至 '+max}
    };
    host.onclick=ev=>{
      const btn=ev.target.closest('[data-sp]');
      if(!btn)return;
      const {sp:k,v}=btn.dataset;
      if(k==='play')return play();
      if(['in','out','reset','top','left','right','front'].includes(k))return scene?.command(k);
      if(k==='expand')return expand(!ui.expanded);
      play(true);
      switch(k){
        case 'aerial':showAerial();break;
        case 'find':findShop();break;
        case 'zone':
          ui.street=v;ui.filter='';
          setUnit(!v||L.unit(db,unitId).street===v?unitId:visibleGroups()[0].id);break;
        case 'previous':case 'following':{
          const list=visibleGroups(),at=list.findIndex(u=>u.section===L.unit(db,unitId).section);
          ui.filter='';setUnit(list[at+(k==='following'?1:-1)].id);break;
        }
        case 'role':ui.role=v;ui.filter='';render();break;
        case 'plot':setUnit(v);if(btn.classList.contains('sp-task'))host.scrollIntoView({block:'start'});break;
        case 'filter':ui.filter=ui.filter===v?'':v;setUnit(ui.filter?snapshot.items.find(x=>x.state===ui.filter).id:unitId);break;
        case 'today':jumpTo(S.TODAY);break;
        case 'date':jumpTo(v);break;
        case 'before':jumpTo(range.filter(d=>d<ui.date).at(-1));break;
        case 'after':jumpTo(range.find(d=>d>ui.date));break;
        case 'open':go('locate',unitId);break;
        case 'history':go('unitHistory',unitId);break;
        case 'bill':go('bill',unitId);break;
        case 'info':explain();break;
        case 'digest':showBrief();break;
      }
    };
    const keydown=ev=>{
      if(ev.key==='Escape'&&ui.expanded&&!document.querySelector('dialog[open]'))expand(false);
      if(ev.target.closest('.sp-flat .shop')&&['Enter',' '].includes(ev.key)){
        ev.preventDefault();setUnit(ev.target.closest('.shop').dataset.v);
      }
    };
    const pause=()=>play(true);
    document.addEventListener('keydown',keydown);
    document.addEventListener('visibilitychange',pause);
    render();
    if(db.directory&&!ui.viewedPhoto&&location.hash==='#aerial'){
      ui.viewedPhoto=true;showAerial();
    }
    return {pause,destroy(){
      play(true);expand(false);
      if(scene){ui.camera=scene.state;scene.destroy()}
      document.removeEventListener('keydown',keydown);document.removeEventListener('visibilitychange',pause);
    }};
  }
  window.StreetPage={install,reset(){ui=newState()}};
})();
