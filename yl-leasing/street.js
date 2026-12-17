(function(){
  'use strict';
  const S=StreetTime,I=StreetInsights,O=StreetOperations;
  const paths={
    vista:'M3 6h18v12H3zM3 14l5-5 4 4 3-3 6 6M16 8h1',
    guide:'M12 3 2 8.5v7L12 21l10-5.5v-7L12 3ZM10 8.6v6.8l5.3-3.4Z',
    pan:'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
    play:'M7 4l12 8-12 8Z',pause:'M8 5v14M16 5v14',before:'M6 5v14M19 5L9 12l10 7Z',after:'M18 5v14M5 5l10 7-10 7Z',
    compass:'M12 3L5 20l7-4 7 4z',left:'M3 5v6h6M3 11a9 9 0 1 1 2 7',right:'M21 5v6h-6m6 0a9 9 0 1 0-2 7',
    along:'M9 3 3 21m12-18 6 18M12 4v2m0 4v3m0 4v4',
    plane:'M3 10L21 3l-7 18-3.5-7.5L3 10ZM11 13l10-10',
    team:'M12 12a4 4 0 1 0-1 0m-7 8a7 6 0 0 1 14 0M17 5a4 4 0 0 1 0 7m1 3a5 5 0 0 1 4 5',
    top:'M12 3 2 9l10 6 10-6zM2 14l10 6 10-6',home:'M3 12l9-9 9 9M5 10v11h14V10M10 21v-7h4v7',
    in:'M4 12h16m-8-8v16',out:'M4 12h16', arrow:'M4 12h16m-7-7 7 7-7 7',
    calendar:'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18',
    cube:'M12 2l9 5v10l-9 5-9-5V7l9-5M3 7l9 5 9-5M12 12v10',
    expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',back:'M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5',
    search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
    store:'M3 10l2-7h14l2 7M4 13v8h16v-8M9 21v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0 M9 10l1-7m5 7-1-7',
    chart:'M3 20h18M6 16V9m6 7V4m6 12v-5',
    chevron:'M9 5l7 7-7 7',locate:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    info:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0 M12 11v5m0-9v.2'
  };
  const icon=k=>`<svg width="17" height="17" viewBox="0 0 24 24" fill="${k==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
  const button=(action,label,symbol='',style='',val='')=>`<button type="button" data-sp="${action}" data-v="${val}" class="${style}">${symbol?icon(symbol):''}${label}</button>`;
  const control=(action,k,label,cls='')=>`<button type="button" data-sp="${action}" title="${label}" aria-label="${label}" class="${cls}">${icon(k)}</button>`;
  const indicator=(state,n='',tone=S.colors[state])=>`<span class="sp-state" style="--tone:${tone}"><i></i>${state} ${n}</span>`;
  const newState=()=>({date:S.TODAY,role:S.ROLES[0],layer:'status',camera:null,filter:'',expanded:false,street:''});
  let ui=newState();
  // 岗位入口只选择起始视图，不赋予任何权限，链接不携带商户资料。
  const entry=new URLSearchParams(location.search);
  const roles=new Map([['management','管理层'],['leasing','招商'],['finance','财务']]);
  ui.role=roles.get(entry.get('role'))||ui.role;
  const view=entry.get('scene');
  if(entry.get('view')==='vista')ui.camera=StreetCamera.vista();
  if(Object.hasOwn(O.scenes,view))ui.layer=view;
  if(Object.hasOwn(I.layers,entry.get('layer')))ui.layer=entry.get('layer');
  function install({db,selected,pick,showShop,go,modal,showBrief,saveTable,searchUnit,escape:e}){
    const L=Lease,[min,max]=S.bounds(db),asOf=db.complete?'基准日':'演示日';
    if(!ui.initialized){
      const d=entry.get('date');
      if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=min&&d<=max&&Number.isFinite(Date.parse(d))&&S.shift(d,0)===d)ui.date=d;
      ui.city=!!(db.directory&&(entry.get('view')==='city'||db.complete&&!db.localShops&&!['unit','view','layer','scene'].some(k=>entry.has(k))));
      ui.initialized=true;
    }
    if(ui.street&&L.unit(db,selected).street!==ui.street)ui.street='';
    const groups=L.segments(db);
    const layerSelect=`<label class="sp-layer">${icon('top')}<select id="sp-layer" aria-label="经营图层">
      ${Object.entries(I.layers).map(([key,layer])=>`<option value="${key}">${layer.name}</option>`).join('')}</select></label>`;
    const scenePicker=`<div class="sp-scenes" role="group" aria-label="租务场景">
      ${button('scene','总览','cube','','status')}${Object.entries(O.scenes).map(([id,slot])=>button('scene',slot.name,slot.icon,'',id)).join('')}</div>`;
    const zoneTools=db.directory?`<div class="zone-bar">
      <div class="zones" role="group" aria-label="统计范围">${['','北街','南街'].map(z=>button('zone',(z||'全街')+' <b>'+db.units.filter(u=>!z||u.street===z).length+'</b>','','',z)).join('')}</div>
      ${layerSelect}<div class="section-picker">${button('find','找铺','search','sp-find')}${control('previous','before','上一街段')}<select id="sp-section" aria-label="选择街段"></select>${control('following','after','下一街段')}</div>
    </div>`:`<div class="zone-bar demo-layers">${layerSelect}<span>选择图层查看经营分布</span></div>`;
    const host=document.querySelector('#street');
    const $=s=>host.querySelector(s);
    const range=S.milestones(db);
    const ticks=db.directory?[[min,'22 年'],['2024-12-01','24 年末'],['2026-03-01','26 年 3 月'],['2026-12-01','12 月出账'],['2026-12-10','缴款日'],[S.TODAY,asOf],['2027-02-28','27 年 2 月'],[max,'31 年']]:[['2025-12-15','25 年末'],['2026-04-01','4 月'],['2026-09-30','续租期'],['2026-12-01','12 月出账'],['2026-12-10','缴款日'],[S.TODAY,'演示日'],['2027-01-01','27 年初'],[max,'3 月末']];
    const photoButton=db.directory?`<button class="sp-photo" type="button" data-sp="aerial" aria-label="打开南街航拍与视频分镜">
      <img alt="" src="./examples/south-aerial.jpg"><span>照片视频 ${icon('expand')}</span></button>
      <button class="sp-photo sp-panorama" type="button" data-sp="panorama" aria-label="打开沿街远景">
      <img alt="" src="./examples/street-panorama.webp"><span>沿街远景 ${icon('expand')}</span></button>`:'';
    const scalePicker=db.directory?`<div class="sp-scale" role="group" aria-label="街景范围">
      ${button('city','全景','cube')}${button('detail','街段','store')}</div>`:'';
    const panel=`<div class="sp-title"><h1>永联商业街</h1>${scenePicker}
      <div class="sp-tools"><div class="sp-roles" role="group" aria-label="切换岗位视图">${S.ROLES.map(r=>button('role',r,'','',r)).join('')}</div>
      <button type="button" data-sp="guide" class="sp-guide" title="自动巡街讲解">${icon('guide')}自动巡街</button>
      <button type="button" data-sp="digest" class="primary" aria-label="飞书简报">${icon('plane')}<span>飞书简报</span></button></div></div>
      <section class="sp-grid">
        <div class="surface sp-stage">
          ${zoneTools}<div class="sp-resume" hidden>${button('resume','返回视频分镜','play','link')}<span>仅在本页暂存</span>${button('clearFilm','清除','','link')}</div>
          <div class="sp-viewport">
            <canvas aria-label="三维商业街，拖动旋转，按住 Shift 拖动平移，滚轮缩放，点击商铺查看档案"></canvas><div class="sp-pins"></div>
            ${scalePicker}<div class="sp-corner"><span id="sp-stamp"></span>${control('info','info','查看数据口径')}</div>
            <div class="sp-compass" aria-hidden="true"><svg viewBox="0 0 32 32" width="32" height="32"><path fill="currentColor" d="m16 2 8 26-8-6z"/><path fill="#f5fffa" d="m16 2-8 26 8-6z"/></svg></div>
            ${photoButton}
            <div class="sp-tour-top"><button type="button" data-act="close">${icon('arrow')}返回街区</button><span class="sp-place"></span></div>
            <div class="sp-plan" role="group" aria-label="当前街段，点击切换门面"></div>
            <div class="sp-preview" hidden aria-hidden="true"><div><b></b><em></em></div><small></small><span></span></div>
            <div class="sp-cameras">${button('front','看门头','home','sp-front')}${button('along','沿街','along','sp-along')}${button('vista','远眺','vista','sp-vista')}${control('pan','pan','平移街景，也可按住 Shift 拖动')}${control('left','left','向左旋转')}${control('right','right','向右旋转')}${control('in','in','拉近所选商铺')}${control('out','out','缩小')}${control('top','top','俯视街区')}${control('reset','home','恢复视角')}${control('expand','expand','放大街景')}</div>
            <div class="sp-hint">拖动旋转 · 点击商铺查看档案</div>
          </div>
          <button type="button" id="sp-focus" data-sp="profile" aria-haspopup="dialog"></button><div class="sp-legend" aria-label="按状态筛选"></div>
          <div class="sp-timeline"><div class="sp-timeline-top">
            <div class="sp-player">${control('before','before','上个业务节点')}${control('play','play','播放时间轴','sp-play')}${control('after','after','下个业务节点')}</div>
            <input id="sp-date" aria-label="查看日期" type="date" min="${min}" max="${max}" value="${ui.date}">
            <span id="sp-event"></span>
            ${button('today','回到'+asOf,'','link')}</div>
            <div class="sp-range"><input id="sp-range" type="range" min="0" max="${ticks.length-1}" step="any" aria-label="按业务节点回看">
            <div class="sp-ticks">${ticks.map(([d,l])=>`<button data-sp="date" data-v="${d}" style="left:${ticks.findIndex(t=>t[0]===d)*100/(ticks.length-1)}%">${l}</button>`).join('')}</div></div>
          </div>
        </div>
        <aside class="sp-inspector"><section class="surface" id="sp-kpis"></section>
          <section class="surface sp-dossier">
          <div class="sp-select"><label for="sp-shop">${icon('store')}商户档案</label><select id="sp-shop" aria-label="选择铺位"></select></div>
          <div id="sp-detail"></div></section></aside>
      </section>
      <section class="surface sp-follow"><div class="line"><h2 id="sp-list-title"></h2><span id="sp-source">${db.localShops?'招商台账 · 租约与账款模拟':db.complete?'合同、账款与铺位联动':db.directory?'店名与承租人已替换 · 财务模拟':'查看岗位模拟 · 合成数据'}</span>
      <button type="button" data-sp="export" class="link" hidden>导出当前清单 CSV</button></div>
      <p id="sp-note"></p><div id="sp-tasks"></div></section>`;
    host.innerHTML=panel;
    let review=null,scene=null,playTimer=null,snapshot,unitId=selected,taskIds=[];
    const viewport=$('.sp-viewport');
    // 档案展开后，画布和抽屉并列接收输入。台账和时间轴暂时移出键盘焦点顺序。
    let returnCity=false,tour=null,section=null,sectionFrame=0,renderedFilter='';
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const surroundings=[...document.querySelectorAll('#top,main>footer,#street>.sp-title,.sp-inspector,.sp-follow,.sp-stage> :not(.sp-viewport)')];
    function enterTour(camera){
      const rect=viewport.getBoundingClientRect();
      const spacer=document.createElement('div');
      spacer.style.height=rect.height+'px';spacer.style.flex='1 0 auto';viewport.before(spacer);
      tour={spacer,camera:camera||scene.remember(),section};
      surroundings.forEach(n=>n.inert=true);
      document.body.classList.add('touring');
      scene.inspect(true);
      if(!reduce.matches&&rect.top>=-40&&rect.bottom<innerHeight+40){
        const box=viewport.getBoundingClientRect();
        viewport.animate([{clipPath:'inset('+Math.max(0,rect.top)+'px '+Math.max(0,box.width-rect.right)+'px '+Math.max(0,box.height-rect.bottom)+'px '+Math.max(0,rect.left)+'px round 14px)'},{clipPath:'inset(0 round 0)'}],
          {duration:365,easing:'cubic-bezier(.2,.73,.22,1)'});
      }
      route();
    }
    function exitTour(dispose=false){
      if(!tour)return;
      const {spacer,camera,section:origin}=tour;
      tour=null;
      viewport.getAnimations().forEach(a=>a.cancel());
      spacer.remove();
      surroundings.forEach(n=>n.inert=false);
      document.body.classList.remove('touring','tour-raised');
      camera.sameSection=origin===section;
      if(!camera.sameSection)Object.assign(camera.state,{panX:0,panZ:0,slide:0,lift:0,turn:0});
      scene?.inspect(false,camera);
      if(!dispose&&returnCity){
        returnCity=false;changeScale(true);$('[data-sp=city]')?.focus({preventScroll:true});
      }else if(!dispose)$('.sp-pin.chosen')?.focus({preventScroll:true});
    }
    // 直接按与三维模型相同的两排门面宽度绘制缩略选铺图。
    function route(){
      if(!tour||!scene)return;
      const plan=$('.sp-plan');
      const sectionName=L.unit(db,unitId).section||'永联商业街';
      $('.sp-place').textContent=sectionName;
      if(plan.dataset.section!==sectionName){
        plan.dataset.section=sectionName;
        const {rows,width}=streetFrontage(L.segment(db,unitId));
        plan.innerHTML=rows.map(row=>'<div>'+row.map(p=>
          '<button type="button" data-sp="nearby" data-v="'+p.unit.id+'" style="left:'+100*(.5+(p.x-p.w/2)/width)+'%;width:'+100*p.w/width+'%"></button>'
        ).join('')+'</div>').join('');
      }
      for(const b of plan.querySelectorAll('button')){
        const x=snapshot.items.find(i=>i.id===b.dataset.v);
        b.setAttribute('aria-pressed',String(x.id===unitId));
        b.title=x.address+'　'+x.tenant;b.setAttribute('aria-label',b.title);
        b.style.setProperty('--tone',x.insight?.tone||S.colors[x.state]);
      }
    }
    let streetLead=null;
    function setUnit(id,fromModel=false){
      const old=unitId;
      if(!tour&&!fromModel&&old!==id)streetLead=null;
      unitId=id;pick(id);
      const x=item();
      if(!x||snapshot.street!==ui.street||ui.filter!==renderedFilter||ui.filter&&I.group(x)!==ui.filter){
        render();
      }else if(old!==id){
        describe(snapshot,x);showMap(snapshot);
      }
      route();
    }
    function changeScale(city,id=unitId){
      if(!db.directory||viewport.classList.contains('sp-fallback'))return;
      if(ui.city===city&&unitId===id)return;
      play(true);
      ui.city=city;
      if(!city)ui.camera=null;
      if(unitId!==id||ui.filter!==renderedFilter)setUnit(id);
      else showMap(snapshot);
    }
    // 切换街段或筛选只移动视角，点中具体铺位才打开所选日期的档案。
    function inspect(id,scope,notice){
      if(scene?.city){
        returnCity=true;
        if(ui.street)ui.street=L.unit(db,id).street;
        changeScale(false,id);
      }
      const camera=!tour&&scene?.contains?.(id)?scene.remember():null;
      if(ui.street)ui.street=L.unit(db,id).street;
      setUnit(id,true);
      if(scene&&!tour)enterTour(camera);
      $('.sp-flat .shop.selected')?.focus({preventScroll:true});
      const group=scope||{
        label:ui.filter||snapshot.layer?.name||ui.street||'全街',
        ids:snapshot.layer?taskIds:snapshot.items.filter(x=>!ui.filter||x.state===ui.filter).map(x=>x.id)
      };
      showShop(item(),snapshot,group,notice);
    }
    const initialMarkup=viewport.innerHTML;
    function loadSection(units){
      let adjacent=null;
      if(db.directory&&!ui.city){
        // 查档、回看时留在当前的两段。主动跳段时从所选段起排，街尾与上一段同屏。
        const list=groups.filter(g=>g.street===units[0].street);
        const lead=streetLead&&scene?.contains?.(unitId)?streetLead:units[0];
        const i=Math.min(list.findIndex(g=>g.section===lead.section),Math.max(0,list.length-2));
        streetLead=list[i];
        units=L.segment(db,streetLead.id);
        if(list[i+1])adjacent=L.segment(db,list[i+1].id);
      }else streetLead=null;
      const key=ui.city?'@city':units[0].section||'demo';
      if(section===key)return;
      section=key;
      let still=null;
      if(scene){
        if(!reduce.matches){
          const source=$('canvas');
          still=document.createElement('canvas');
          still.width=source.width;still.height=source.height;
          still.getContext('2d').drawImage(source,0,0);
          still.className='sp-previous-frame';
        }
        if(scene.city)ui.cityCamera=scene.state;
        else ui.camera=scene.state;
        scene.destroy();scene=null;
        viewport.removeAttribute('data-flying');
        viewport.innerHTML=initialMarkup;
      }
      if(viewport.classList.contains('sp-fallback'))return;
      viewport.classList.remove('sp-scenic');
      viewport.classList.toggle('sp-city',ui.city);
      if(db.directory){
        $('[data-sp=city]').setAttribute('aria-pressed',String(ui.city));
        $('[data-sp=detail]').setAttribute('aria-pressed',String(!ui.city));
      }
      if(ui.city){
        $('canvas').setAttribute('aria-label','全街三维示意图，拖动旋转，按住 Shift 拖动平移，滚轮缩放，点击沿街商铺进入街段');
        try{scene=buildCity(viewport,db.units,ui.cityCamera,id=>changeScale(false,id))}
        catch(err){console.warn('全景加载失败，改用街段视图',err)}
        if(!scene){
          ui.city=false;section=null;
          viewport.innerHTML=initialMarkup;
          return loadSection(units);
        }
      }else{
        try{scene=buildStreet(viewport,inspect,ui.camera,units,false,adjacent)}catch(err){console.warn('无法初始化三维视图，切换为平面图',err)}
      }
      if(scene&&tour)scene.inspect(true,true);
      if(still&&scene){
        viewport.append(still);
        cancelAnimationFrame(sectionFrame);
        sectionFrame=requestAnimationFrame(()=>{sectionFrame=requestAnimationFrame(()=>{
          const fade=still.animate([{opacity:1},{opacity:0}],{duration:230,easing:'ease-out'});
          fade.onfinish=()=>still.remove();
        })});
      }
      if(!scene){
        exitTour();
        viewport.classList.add('sp-fallback');
        viewport.innerHTML=photoButton+'<div class="sp-flat"></div><div class="map-readout"><b></b><span></span></div><span class="sp-flat-info">未启用 WebGL 2 · 平面回放</span>';
      }
    }
    const item=()=>snapshot.items.find(x=>x.id===unitId);
    function showMap(s){
      const units=L.segment(db,unitId);
      loadSection(units);
      if(db.directory){
        const select=$('#sp-section');
        if(scene?.city){
          if(!select.querySelector('option[value=""]'))select.insertBefore(new Option('',''),select.firstChild);
          select.firstChild.textContent=(ui.street||'全街')+' · '+visibleGroups().length+' 个街段';
          select.value='';
          $('[data-sp=previous]').disabled=true;$('[data-sp=following]').disabled=false;
        }else{
          select.querySelector('option[value=""]')?.remove();
          const current=L.unit(db,unitId).section,list=visibleGroups();
          select.value=list.find(u=>u.section===current).id;
          $('[data-sp=previous]').disabled=current===list[0].section;
          $('[data-sp=following]').disabled=current===list.at(-1).section;
        }
      }
      if(scene){
        $('#sp-stamp').innerHTML='<i></i>'+(db.localShops?'模拟':s.tag)+'　'+s.date;
        if(scene.city)return scene.update(s,unitId,ui.filter);
        scene.update({...s,items:s.items.filter(x=>scene.contains(x.id))},unitId,ui.filter);
      }
      else{
        $('.sp-flat').innerHTML=drawMap(db,unitId,s.items.filter(x=>!ui.filter||I.group(x)===ui.filter).map(x=>x.id),e,'0 0 960 560',s);
        bindMapReadout(viewport);
        const flat=$('.sp-flat'),plot=flat.querySelector('.selected').getBoundingClientRect();
        const rect=flat.getBoundingClientRect();
        if(plot.left<rect.left||plot.right>rect.right)flat.scrollLeft+=(plot.left+plot.right-rect.left-rect.right)/2;
        for(const node of host.querySelectorAll('.shop')){
          const t=s.items.find(x=>x.id===node.dataset.id);
          const tone=t.insight?.tone||S.colors[t.state];
          node.style.setProperty('--tint',tone+(t.insight?'64':'2c'));node.style.setProperty('--edge',tone);
          node.style.setProperty('--txt',unitId===t.id?'#fff':t.insight?'#132c42':tone);node.style.setProperty('--depth','#c0d6d1');
        }
      }
    }
    function position(date){
      const index=ticks.findIndex(([d])=>d>=date);
      if(index<=0)return 0;
      return index-1+S.diff(ticks[index-1][0],date)/S.diff(ticks[index-1][0],ticks[index][0]);
    }
    let scrubFrame=0;
    function jumpTo(date){
      cancelAnimationFrame(scrubFrame);scrubFrame=0;
      if(!date)return;
      ui.filter='';ui.date=date;
      render();
    }
    function addEvent(list,date,title){
      if(date>=min&&date<=max)list.push({date,title});
    }
    function details(x,s){
      const heading=`<div class="sp-name"><strong>${e(x.tenant)}</strong>${indicator(x.state)}<button type="button" class="link" data-sp="profile" aria-haspopup="dialog">查看详情${icon('chevron')}</button></div>`;
      const links=`<div class="sp-links">${s.date===S.TODAY?button('scenario','经营测算','chart','sp-sim'):''}
        ${button('open',s.history||s.future?'进入'+asOf+'台账':'进入一铺一档','arrow','primary')}</div>`;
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
      const contract=x.active||x.next||x.pending;
      const unit=L.unit(db,x.id);
      const ref=contract||(x.base==='已到期'?x.prior:x.base==='待核'&&s.date===S.TODAY?unit.incomplete:null);
      const note=ref&&!contract?(x.prior?'上期':'台账待核')+' · '+e(ref.tenant||'店名待核')+'<br>':'';
      const rent=contract?'<span>'+(x.pending&&!x.active?'报价':'月租')+' <b>'+S.price(contract.rent)+'</b></span>':'';
      const facts=db.directory?`<div class="sp-facts">
        <div><span>${icon('locate')}${e(x.address)}</span><span>${L.areaText(unit)}</span></div>
        ${ref?note+'<div><span>'+e(ref.lessee||'承租人待核')+'</span><span>'+(ref.start||'待核')+' 至 '+(ref.end||'待核')+'</span></div>':''}</div>`:'';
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
      return `${heading}
      <div class="sp-meta"><span>${x.id}${db.directory?(contract&&!db.complete?'　模拟':''):'　'+x.area+' ㎡'}</span>${rent}</div>
      ${facts}${x.insight?`<div class="sp-reading">${indicator(I.group(x),'',x.insight.tone)}<span>${e(x.insight.note)}</span></div>`:''}${row}
      <div class="sp-history"><div class="line"><h3>铺位动态</h3>
        ${s.role==='财务'&&x.ar!==null&&!s.history?button('bill','收缴明细','','link'):button('history','合同履历','','link')}</div>${events||'<p>所选日期前暂无动态</p>'}</div>
      ${links}`;
    }
    // 环形图只展示有分母的租约覆盖率。财务金额和历史缺失值仍然按原口径展示。
    function overview(s){
      const work=O.scenes[ui.layer];
      if(work){
        const cells=O.metrics(s,ui.layer).map(([label,value])=>
          `<div><span>${label}</span><strong>${value}</strong></div>`).join('');
        return `<div class="line"><h2>${icon(work.icon)}${ui.street||'全街'}${work.name}</h2><span>演示账套 · ${s.date}</span></div>
          <div class="sp-stats sp-work">${cells}</div>`;
      }
      const title=s.role==='招商'?'招商概况':s.role==='财务'?'收缴概况':'经营概况';
      const heading=`<div class="line"><h2>${icon('chart')}${db.directory?(ui.street||'全街'):''}${title}</h2><span>${s.tag}${db.directory&&!db.complete?' · 金额模拟':''}</span></div>`;
      const metrics=S.metrics(s);
      const stat=([label,value])=>{
        const late=(label==='逾期金额'||label==='已逾期')&&s.late;
        return `<div><span>${label}</span><strong class="${late?'danger':''}">${value}</strong></div>`;
      };
      const [label,value]=metrics[0];
      if(!value.endsWith('%'))return heading+'<div class="sp-stats">'+metrics.map(stat).join('')+'</div>';
      const pct=s.count*100/s.items.length;
      return heading+`<div class="sp-coverage">
        <div class="sp-gauge">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <defs><linearGradient id="arc" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#0268b3"/><stop offset="1" stop-color="#00b1ab"/></linearGradient></defs>
            <circle cx="60" cy="60" r="54" stroke="#e7eef4" stroke-width="9"/>
            <circle cx="60" cy="60" r="54" stroke="url(#arc)" stroke-width="9" transform="rotate(-90 60 60)" pathLength="100" stroke-dasharray="${pct} 100"/>
            <circle cx="60" cy="60" r="44" pathLength="120" stroke="#b3c8d4" stroke-width="3" stroke-dasharray=".42 1.58"/>
          </svg>
          <strong>${value}</strong><span>${label}</span>
        </div><div class="sp-measures">${metrics.slice(1).map(stat).join('')}</div></div>`;
    }
    const visibleGroups=()=>groups.filter(u=>!ui.street||u.street===ui.street);
    function describe(s,x){
      const clue=ui.role!=='招商'&&x.balance!==null?(x.balance?'未收 '+S.price(x.balance):'已结清'):x.active?x.active.end+' 到期':x.pending?.stage||'';
      const focusValue=x.insight?.value===I.group(x)?'':x.insight?.value||clue;
      $('#sp-focus').innerHTML='<b>'+e(x.address)+'　'+e(x.tenant)+'</b>'+indicator(I.group(x),'',x.insight?.tone)+'<span>'+e(focusValue)+'</span>'+icon('arrow');
      $('#sp-shop').value=unitId;
      $('#sp-detail').innerHTML=details(x,s);
    }
    function render(){
      const s=snapshot=I.project(S.snapshot(db,ui.date,ui.role,ui.street),ui.layer);
      $('#sp-layer').value=ui.layer;
      host.dataset.layer=ui.layer;
      for(const btn of host.querySelectorAll('.sp-scenes button')){
        btn.setAttribute('aria-pressed',String(btn.dataset.v===ui.layer));
        btn.title=I.layers[btn.dataset.v].note||'查看岗位概况';
      }
      if(db.directory){
        const list=visibleGroups();
        for(const el of host.querySelectorAll('[data-sp=zone]'))el.setAttribute('aria-pressed',String(el.dataset.v===ui.street));
        $('#sp-section').innerHTML=list.map(u=>`<option value="${u.id}">${e(u.section)}</option>`).join('');
      }
      const x=item();
      if(ui.filter&&I.group(x)!==ui.filter)ui.filter='';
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

      $('.sp-legend').innerHTML=button('filter','全部 '+s.items.length,'',ui.filter?'':'on','')+(s.groups||s.states).map(({state,n,tone})=>button('filter',indicator(state,tone?'<b>'+n+'</b>':n,tone).replace('></i>在租 ','></i>正常 '),'',ui.filter===state?'on':'',state)).join('');
      $('#sp-kpis').innerHTML=overview(s);
      $('#sp-shop').innerHTML=s.items.map(i=>`<option value="${i.id}" ${unitId===i.id?'selected':''}>${e(i.address)}　${e(i.tenant)}</option>`).join('');
      describe(s,x);
      const actions=s.layer?[]:S.tasks(s);
      const tasks=s.layer?I.list(s,ui.filter):ui.filter?s.items.filter(i=>i.state===ui.filter).map(i=>actions.find(r=>r.id===i.id&&r.label===i.state)||{
        id:i.id,address:i.address,tenant:i.tenant,label:i.state,note:i.active?'租期至 '+i.active.end:i.pending?.stage||i.base
      }):actions;
      taskIds=[...new Set(tasks.map(t=>t.id))];
      $('#sp-list-title').textContent=(ui.filter?ui.filter+'铺位':s.layer?s.layer.name+'明细':s.role+'跟进清单')+'（'+tasks.length+'）';
      $('#sp-source').hidden=!!s.layer;
      $('[data-sp=export]').hidden=!s.layer;
      $('#sp-note').textContent=s.layer?s.layer.note+' 导出按当前筛选，每铺一行。':S.caveat(s);
      $('#sp-tasks').innerHTML=tasks.map(r=>`<button data-sp="plot" data-v="${r.id}" class="sp-task"><b>${e(r.address)}　${e(r.tenant)}</b>${indicator(r.label,'',r.tone)}<span>${e(r.note)}</span>${icon('arrow')}</button>`).join('')||`<p>${s.role==='财务'&&!s.billing?'本日暂无可核对账单':'暂无待跟进项'}</p>`;
      renderedFilter=ui.filter;
      showMap(s);route();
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
      if(snapshot.layer)return modal(snapshot.layer.name+' · 图层说明',`<div class="prose"><p>${snapshot.layer.note}</p>
        <p>图例统计所选街道和日期的档案数，点选一档可筛选并定位铺位。屋面与门前颜色表示分组，数字和位置均为演示。</p>
        <p>「经营测算」在${asOf}开放，结果不改变合同、预算和催缴。切回综合视图可查看岗位跟进清单。</p></div>`);
      if(db.localShops)return modal('招商台账说明','<div class="prose"><p>店名和门牌取自招商组南北街台账。北街 92 处，南街 158 处。南街 1-2 号和 1-3 号联租，共 249 份档案。</p><p>原表未填写的名称标为待核，明确的空铺保留空置。面积单独标注来源，缺项待核。</p><p>业态、承租人、租约、账款和标记颜色用于业务模拟，不能作为实际签约、催缴或收款依据。</p></div>');
      if(db.complete)return modal('全街账套说明',`<div class="prose"><p>以 2026 年 12 月 15 日为基准日，北街 92 份、南街 157 份。南街 1 幢 2、3 号联租，共用一份档案。</p>
        <h3>数据范围</h3><p>本账套基于脱敏目录构建，用合成资料补齐缺项，并按到期续租、空铺入驻的情景展示完整经营过程。仅用于内部演练，不代表真实签约或收款。右上角可切换「南北街 · 原档」核对原记录。</p>
        <h3>收缴与时间轴</h3><p>本期为 2026 年 12 月月账，回看只计所选日及之前的到账。预算和经营测算不会生成应收。建筑位置、店面宽度和楼层均为示意。</p></div>`);
      if(db.directory)return modal('南北街数据口径',`<div class="prose"><p>北街 92 个位置，南街 158 个位置。南街 1 幢 2、3 号为一份联租合同，合并后共 249 份档案。实景照片仅覆盖南街局部。三维视图参考照片中的联排店面和住宅，按台账分段排布，两侧位置、朝向、楼层与比例未经测绘。选街道改变统计和简报范围，切街段只移动视角。</p>
        <h3>租约覆盖率</h3><p>所选日期有有效租约的档案数除以该范围档案总数。租期不全标待核，已到期需核实续签或退租。仅明确标为空置的位置在演示日列作空置。到期前三个自然月提示续租。</p>
        <h3>演示边界</h3><p>位置、租期与部分面积来自脱敏样例，店名和承租人均为代称，面积未提供的留待核实。金额、收款、合同流转为模拟。只有 2026 年 12 月 1 至 15 日有模拟月账，到账按日期截断。简报默认在本地演练，配置飞书机器人并确认后可推送。</p></div>`);
      modal('5D 视图说明',`<div class="prose"><p>三维街区为示意模型，位置和楼层未经测绘。拖动调整视角，点选铺位，沿时间轴回看租约与收缴。节点按业务阶段分段展示，左右箭头逐日查看，跳转按钮按业务节点切换。</p>
      <h3>时间口径</h3><p>历史按已签租期和到账日期回看。2025 年末仅有三份在租档案。2026 年起按全铺演示台账计算，未覆盖有效租约的空铺可招商。仅 2026 年 12 月 1 至 15 日有月付样例账单。未来结果只按当前已用印合同推演，报价不计入出租率。</p>
      <h3>岗位口径</h3><p>管理层优先显示欠缴，其次为临期和待缴。正常表示在租且没有当前岗位的优先提醒。招商关注空置、拟签与到期前 3 个月尚未续签的租约。财务按到期日与已收余额标示待缴、欠缴。不同岗位仅切换展示重点，所有人使用同一套合成数据。</p>
      <p>商铺面积按最新资料展示。进入铺位档案或合同履历会查看完整台账。飞书简报按全街与所选日期生成，配置飞书机器人并确认后可推送。</p></div>`);
    }
    // 仅对原图做视窗平移和缩放。拍照时间与门头位置未核实，照片上不标租约状态。
    function showAerial(start=0){
      const photos=[
        {name:'南街近景',src:'south-aerial.jpg',alt:'南街局部，沿街两层白墙灰瓦商铺、双向车道与后排住宅',
          views:[['全景',1,.5,.5],['沿街门头',2.85,.47,.79],['住宅',2.1,.45,.46],['街口',2.75,.865,.64]]},
        {name:'沿街远景',src:'street-panorama.webp',alt:'沿商业街远眺，街道两侧的灰瓦商铺、行道树和远处住宅',
          views:[['全景',1,.5,.5],['沿街门头',3,.79,.79],['住宅',2.4,.63,.51],['街口',3.5,.225,.575]]}
      ];
      modal('街景照片与巡街视频',`<div class="aerial-sources" role="group" aria-label="实景素材">
          ${photos.map(({name},i)=>`<button type="button" data-photo="${i}">${name}</button>`).join('')}
          <button type="button" data-video>视频分镜</button>
          <button type="button" data-import>导入视频</button>
          <input type="file" hidden accept="video/mp4,video/webm,video/quicktime" aria-label="选择本地视频">
        </div>
        <div class="aerial-frame" tabindex="0" aria-label="航拍照片，可用方向键平移，加减键缩放">
          <img draggable="false"></div>
        <div class="aerial-tools"><div class="aerial-presets"></div>
          <div><button type="button" aria-label="缩小航拍" data-scale="-1">${icon('out')}</button><output></output><button type="button" aria-label="放大航拍" data-scale="1">${icon('in')}</button></div>
        </div>
        ${StreetFootage.markup}
        <p class="aerial-note" role="status"></p>`);
      const dialog=document.querySelector('#dialog');
      dialog.classList.add('aerial');
      const find=sel=>dialog.querySelector(sel);
      const frame=find('.aerial-frame'),img=frame.querySelector('img'),tools=find('.aerial-tools'),note=find('.aerial-note');
      const movie=find('.aerial-movie'),video=movie.querySelector('video'),file=find('input[type=file]');
      let views,scale=1,x=0,y=0,preset=0;
      function display(index){
        const playing=index===-1;
        dialog.classList.toggle('viewing-film',playing);
        movie.hidden=!playing;
        frame.hidden=tools.hidden=playing;
        video.pause();
        for(const b of dialog.querySelectorAll('[data-photo],[data-video]')){
          b.setAttribute('aria-pressed',String(playing?b.hasAttribute('data-video'):Number(b.dataset.photo)===index));
        }
        if(playing)return;
        const photo=photos[index];
        views=photo.views;
        img.alt=photo.alt;
        img.src='./examples/'+photo.src;
        scale=1;preset=0;
        find('.aerial-presets').innerHTML=views.map(([name],i)=>`<button type="button" data-view="${i}">${name}</button>`).join('');
        note.textContent='拖动平移，滚轮或双指缩放。照片仅作街景参考，门头与铺号未经核实。';
        renderPhoto();
      }
      img.onload=renderPhoto;
      find('.aerial-sources').onclick=ev=>{
        const btn=ev.target.closest('button');
        if(btn?.hasAttribute('data-import'))file.click();
        else if(btn?.hasAttribute('data-video'))footage.open();
        else if(btn)display(Number(btn.dataset.photo));
      };
      const resume=start===-1?review:null;
      if(resume){review=null;$('.sp-resume').hidden=true}
      const footage=StreetFootage.bind({
        movie,input:file,note,saveTable,resume,snapshot:resume?.snapshot||snapshot,show:()=>display(-1),
        locate(session,row){
          const base=resume?.snapshot||snapshot;
          review={...session,snapshot:base};
          dialog.close();
          ui.date=base.date;ui.street=base.street;
          unitId=row.unit||base.items.find(x=>x.id===unitId)?.id||base.items[0].id;
          pick(unitId);
          chooseLayer(row.scene||'status');
          $('.sp-resume').hidden=false;
          $('[data-sp=resume]').focus({preventScroll:true});
        }
      });
      const clamp=(n,d)=>Math.max(-d,Math.min(n,d));
      function renderPhoto(){
        const w=frame.clientWidth,h=frame.clientHeight;
        if(frame.hidden||!img.naturalWidth)return;
        const aspect=img.naturalWidth/img.naturalHeight;
        const iw=Math.min(w,h*aspect)*scale,ih=iw/aspect;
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
      dialog.addEventListener('close',()=>{observer.disconnect();footage.release();if(dialog.contains(movie))dialog.replaceChildren()},{once:true});
      if(start===-1)footage.open();else display(start);
    }
    function findShop(){
      const all=S.snapshot(db,ui.date,ui.role);
      const size=12;
      let list=[],offset=0;
      modal('全街找铺',`<div class="lookup-head">
        <input class="sp-lookup" aria-label="输入铺位号、店名、承租人或合同号${all.date===S.TODAY?'，也可输入经营状态':''}" placeholder="${all.date===S.TODAY?'铺号、店名或经营状态':'铺号、店名、承租人或合同号'}" maxlength="60" type="search" autofocus>
        <div class="muted" id="sp-hit-count" role="status"></div></div>
        <div id="sp-results"></div>`,'',null,
        '<div class="lookup-pages"><button type="button" data-page="-1">上一页</button><span></span><button type="button" data-page="1">下一页</button></div>');
      const dialog=document.querySelector('#dialog');
      dialog.classList.add('lookup-dialog');
      const input=dialog.querySelector('.sp-lookup'),results=dialog.querySelector('#sp-results');
      const pager=dialog.querySelector('.lookup-pages');
      function draw(){
        const end=Math.min(offset+size,list.length);
        dialog.querySelector('#sp-hit-count').textContent=all.date+' · '+all.tag+'　共 '+list.length+' 份档案';
        results.innerHTML=list.slice(offset,end).map(x=>{
          const ref=x.active||x.next||x.pending||x.prior||(ui.date===S.TODAY?L.unit(db,x.id).incomplete:null);
          const detail=[ref?.tenant,ref?.lessee,x.operatingStatus].filter(Boolean).join(' · ');
          return `<button type="button" data-hit="${x.id}"><span><b>${e(x.address)}</b><small>${x.id}${detail?'　'+e(detail):''}</small></span>${indicator(x.state)}</button>`;
        }).join('')||'<p class="muted">找不到匹配的铺位，请检查铺号或缩短关键词。</p>';
        pager.hidden=list.length<=size;
        pager.querySelector('span').textContent=(1+offset/size)+' / '+Math.ceil(list.length/size);
        pager.firstElementChild.disabled=offset===0;
        pager.lastElementChild.disabled=end===list.length;
        dialog.querySelector('.dialog-content').scrollTop=0;
      }
      function refresh(){
        offset=0;
        const term=input.value.trim();
        list=term?all.items.filter(x=>searchUnit(L.unit(db,x.id),term,all.date,x.operatingStatus)):all.items;
        draw();
      }
      input.oninput=refresh;
      input.onkeydown=ev=>{
        if(ev.isComposing)return;
        if(ev.key==='Enter'){ev.preventDefault();results.querySelector('button')?.click()}
        if(ev.key==='ArrowDown'){ev.preventDefault();results.querySelector('button')?.focus()}
      };
      pager.onclick=ev=>{
        const step=Number(ev.target.dataset.page);
        if(!step)return;
        offset+=step*size;draw();input.focus();
      };
      results.onkeydown=ev=>{
        if(!['ArrowDown','ArrowUp'].includes(ev.key))return;
        ev.preventDefault();
        const b=ev.target.closest('button');
        if(ev.key==='ArrowDown')b.nextElementSibling?.focus();
        else (b.previousElementSibling||input).focus();
      };
      results.onclick=ev=>{
        const hit=ev.target.closest('[data-hit]');
        if(!hit)return;
        ui.filter='';
        inspect(hit.dataset.hit,{label:'搜索',ids:list.map(x=>x.id)});
      };
      refresh();input.focus();
    }
    function chooseLayer(key){
      play(true);
      ui.layer=key;ui.filter='';render();
    }
    $('#sp-layer').onchange=ev=>chooseLayer(ev.target.value);
    if(db.directory)$('#sp-section').onchange=ev=>{
      if(!ev.target.value)return;
      play(true);ui.filter='';
      if(scene?.city)changeScale(false,ev.target.value);
      else setUnit(ev.target.value);
    };
    $('#sp-shop').onchange=ev=>{
      play(true);
      if(scene?.city)changeScale(false,ev.target.value);
      else setUnit(ev.target.value);
    };
    $('#sp-range').oninput=ev=>{
      play(true);const n=Number(ev.target.value),i=Math.floor(n);
      const date=i===ticks.length-1?max:S.shift(ticks[i][0],Math.round((n-i)*S.diff(ticks[i][0],ticks[i+1][0])));
      cancelAnimationFrame(scrubFrame);
      if(date!==ui.date)scrubFrame=requestAnimationFrame(()=>jumpTo(date));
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
      if(k==='detail'&&scene&&!scene.city)return scene.command('reset');
      if(k==='city'||k==='detail')return changeScale(k==='city');
      if(scene?.city&&['front','along','vista'].includes(k))changeScale(false);
      if(['in','out','reset','top','left','right','front','along','vista','pan'].includes(k))return scene?.command(k);
      if(k==='expand')return expand(!ui.expanded);
      play(true);
      switch(k){
        case 'scene':chooseLayer(v);break;
        case 'export':saveTable(snapshot.layer.name+'_'+(ui.street||'全街')+'_'+ui.date,O.table(snapshot,taskIds));break;
        case 'guide':StreetPresentation.open({db,date:ui.date,street:ui.street,selected:unitId,work:O.scenes[ui.layer]?snapshot:null,key:ui.layer});break;
        case 'resume':showAerial(-1);break;
        case 'clearFilm':review=null;$('.sp-resume').hidden=true;break;
        case 'aerial':showAerial(review?-1:0);break;
        case 'panorama':showAerial(review?-1:1);break;
        case 'find':findShop();break;
        case 'zone':
          ui.street=v;ui.filter='';
          setUnit(!v||L.unit(db,unitId).street===v?unitId:visibleGroups()[0].id);break;
        case 'previous':case 'following':{
          if(scene?.city){ui.filter='';changeScale(false,visibleGroups()[0].id);break}
          const list=visibleGroups(),at=list.findIndex(u=>u.section===L.unit(db,unitId).section);
          ui.filter='';setUnit(list[at+(k==='following'?1:-1)].id);break;
        }
        case 'role':ui.role=v;ui.filter='';render();break;
        case 'nearby':inspect(v);break;
        case 'profile':inspect(unitId);break;
        case 'plot':{
          const fromList=btn.classList.contains('sp-task');
          inspect(v,fromList?{label:ui.filter||snapshot.layer?.name||'跟进',ids:taskIds}:null);
          if(fromList)host.scrollIntoView({block:'start'});
          break;
        }
        case 'filter':{
          ui.filter=ui.filter===v?'':v;
          const first=snapshot.layer?I.list(snapshot,ui.filter)[0]:snapshot.items.find(x=>x.state===ui.filter);
          setUnit(ui.filter?first.id:unitId);break;
        }
        case 'today':jumpTo(S.TODAY);break;
        case 'date':jumpTo(v);break;
        case 'before':jumpTo(range.filter(d=>d<ui.date).at(-1));break;
        case 'after':jumpTo(range.find(d=>d>ui.date));break;
        case 'scenario':go('scenario',unitId);break;
        case 'open':go('locate',unitId);break;
        case 'history':go('unitHistory',unitId,{date:ui.date});break;
        case 'bill':go('bill',unitId);break;
        case 'info':explain();break;
        case 'digest':showBrief(snapshot);break;
      }
    };
    const keydown=ev=>{
      if(document.querySelector('#briefing[open]'))return;
      if(tour&&!ev.defaultPrevented&&document.querySelector('dialog.tour-panel[open]')){
        if(ev.key==='Escape'){
          ev.preventDefault();go('close');return;
        }
        if(!ev.altKey&&!ev.ctrlKey&&!ev.metaKey&&!ev.shiftKey&&['ArrowLeft','ArrowRight'].includes(ev.key)){
          const b=document.querySelectorAll('dialog [data-act="browse"]');
          ev.preventDefault();b[ev.key==='ArrowLeft'?0:1]?.click();return;
        }
      }
      if(ev.key==='Escape'&&ui.expanded&&!document.querySelector('dialog[open]'))expand(false);
      if(ev.target.closest('.sp-flat .shop')&&['Enter',' '].includes(ev.key)){
        ev.preventDefault();inspect(ev.target.closest('.shop').dataset.v);
      }
    };
    const pause=()=>play(true);
    document.addEventListener('keydown',keydown);
    document.addEventListener('visibilitychange',pause);
    render();
    if(db.directory&&!ui.viewedPhoto&&['#aerial','#panorama','#video'].includes(location.hash)){
      ui.viewedPhoto=true;showAerial(location.hash==='#video'?-1:location.hash==='#panorama'?1:0);
    }
    return {pause,inspect,expand,refresh:render,exitTour,get touring(){return !!tour},today:()=>jumpTo(S.TODAY),destroy(){
      review=null;cancelAnimationFrame(scrubFrame);cancelAnimationFrame(sectionFrame);exitTour(true);play(true);expand(false);
      if(scene){
        if(scene.city)ui.cityCamera=scene.state;
        else ui.camera=scene.state;
        scene.destroy();
      }
      document.removeEventListener('keydown',keydown);document.removeEventListener('visibilitychange',pause);
    }};
  }
  window.StreetPage={install,reset(){ui=newState()}};
})();
