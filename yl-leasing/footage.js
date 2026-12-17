/* 本地视频的时间以秒为单位。镜头切点来自画面变化，经营关联只由人指定。 */
(function(root){
  'use strict';
  const O=typeof module!=='undefined'?require('./operations.js'):root.StreetOperations;
  const I=typeof module!=='undefined'?require('./insights.js'):root.StreetInsights;
  const stamp=t=>Math.round(t*1000)/1000;
  const clock=t=>{
    const n=Math.round(t*10);
    return Math.floor(n/600)+':'+String(Math.floor(n/10)%60).padStart(2,'0')+'.'+n%10;
  };
  const shot=(start,source,note='')=>({start,source,scene:'',unit:'',note});
  const shotLabel=row=>O.scenes[row.scene]?.name||row.note.slice(0,8)||'待标注';
  const end=(session,i)=>session.rows[i+1]?.start??session.duration;
  const at=(session,time)=>Math.max(0,session.rows.findLastIndex(r=>r.start<=time));
  const splitAllowed=(session,i,t)=>t-session.rows[i].start>=.25&&end(session,i)-t>=.25;
  function split(session,t){
    const i=at(session,t);
    if(!splitAllowed(session,i,t))return;
    session.rows.splice(i+1,0,shot(stamp(t),'手动'));
  }
  // 顺序采样，内存只需保留上一帧。记录缩小画面 RGB 各通道的平均绝对变化。
  function difference(a,b){
    let total=0;
    for(let j=0;j<a.length;j+=4){
      total+=Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2]);
    }
    return total*4/(3*a.length);
  }
  // 参考 PySceneDetect 的自适应阈值思路。先排除持续移动，再取局部峰值。
  // scores[i] 比较第 i、i+1 个采样格的中心，因此边界估计在第 i+1 格的起点。
  function detect(scores,step){
    const candidates=[];
    for(let i=0;i<scores.length;i++){
      const v=scores[i];
      if(v<14||v<=(scores[i-1]??0)||v<(scores[i+1]??0))continue;
      const near=scores.slice(Math.max(0,i-2),i+3);
      const motion=(near.reduce((a,b)=>a+b,0)-v)/Math.max(1,near.length-1);
      if(v<2.3*motion)continue;
      // 短暂闪白在相邻两次比较中同时出现，避免把一次闪光分成两个镜头。
      if(Math.max(scores[i-1]||0,scores[i+1]||0)>v*.8)continue;
      candidates.push({time:stamp((i+1)*step),v});
    }
    const times=[0],duration=(scores.length+1)*step;
    for(const {time} of candidates.sort((a,b)=>b.v-a.v)){
      if(duration-time>=.5&&times.every(t=>Math.abs(time-t)>=.5))times.push(time);
    }
    return times.sort((a,b)=>a-b).map(t=>shot(t,t?'自动':'片头'));
  }
  // 视频只提供镜头位置。租务信息来自打开查看器当时的同日、同街道台账。
  function context(snapshot){
    const views=new Map();
    function lookup({unit,scene}){
      if(!Object.hasOwn(O.scenes,scene))return {};
      if(!views.has(scene)){
        const s=I.project(snapshot,scene);
        views.set(scene,{byId:new Map(s.items.map(x=>[x.id,x])),metrics:O.metrics(s,scene)});
      }
      const {byId,metrics}=views.get(scene);
      const item=byId.get(unit);
      return {item,summary:item?item.insight.note:metrics.slice(0,2).map(m=>m.join(' ')).join(' · ')};
    }
    function table(session){
      return [['视频来源','镜头','切点来源','开始秒','结束秒','时长秒','观察备注','关联场景','台账截至日','统计街道','档案号','铺位','租务摘要（演示账套）'],
        ...session.rows.map((row,i)=>{
          const finish=end(session,i),{item,summary}=lookup(row);
          return [session.file?'本地视频':'5D 样片',i+1,row.source,row.start,finish,stamp(finish-row.start),row.note,
            O.scenes[row.scene]?.name,row.scene||row.unit?snapshot.date:'',row.scene||row.unit?snapshot.street||'全街':'',
            row.unit,item?.address||snapshot.items.find(x=>x.id===row.unit)?.address,summary];
        })];
    }
    return {lookup,table};
  }
  const api={stamp,clock,end,at,split,difference,detect,context};
  if(typeof module!=='undefined'){module.exports=api;return}

  const markup=`<div class="aerial-movie" hidden>
    <div class="film-grid">
      <video controls playsinline preload="metadata" aria-label="巡街视频"></video>
      <aside class="film-side" hidden>
        <div class="line"><strong data-count></strong><span data-length></span></div>
        <label>租务场景<select data-slot><option value="">选择关联场景</option>
          ${Object.entries(O.scenes).map(([id,x])=>`<option value="${id}">${x.name}</option>`).join('')}</select></label>
        <label>关联铺位<select data-unit></select></label>
        <div class="film-model"><small></small><p></p></div>
        <label>观察备注<input data-observe maxlength="100" autocomplete="off" placeholder="记录门头、招租牌或停车情况"></label>
        <div class="film-actions"><button type="button" data-export>导出分镜 CSV</button>
          <button type="button" data-locate>在 5D 查看</button></div>
      </aside>
    </div>
    <div class="film-edits"><b></b><span></span>
      <button type="button" data-cut disabled>从这里切分</button><button type="button" data-merge disabled>并入前段</button>
    </div>
    <div class="aerial-film" role="group" aria-label="视频分镜"></div>
  </div>`;

  function bind({movie,input,note,snapshot,saveTable,show,locate,resume}){
    const $=s=>movie.querySelector(s);
    const player=$('video'),film=$('.aerial-film'),panel=$('.film-side');
    const slot=$('[data-slot]'),unit=$('[data-unit]'),observe=$('[data-observe]');
    const cut=$('[data-cut]'),merge=$('[data-merge]'),jump=$('[data-locate]');
    const ctx=context(snapshot);
    unit.add(new Option(snapshot.street||'全街',''));
    for(const x of snapshot.items)unit.add(new Option(x.id+' · '+x.tenant,x.id));
    let session,source,scan,timer,index=-1,status='';
    function hint(message){
      status=message;
      if(!movie.hidden)note.textContent=message;
    }
    function release(){
      clearTimeout(timer);
      if(!source)return;
      for(const v of [scan,player]){
        v.onseeked=v.onloadedmetadata=v.ontimeupdate=v.onerror=null;
        v.pause();v.removeAttribute('src');v.load();
      }
      if(session.file)URL.revokeObjectURL(source);
      source=scan=session=null;index=-1;
      film.replaceChildren();panel.hidden=true;
      cut.disabled=merge.disabled=true;
      $('.film-edits b').textContent=$('.film-edits span').textContent='';
    }
    function drawRow(){
      const row=session.rows[index],{summary}=ctx.lookup(row);
      film.children[index].querySelector('span').textContent=shotLabel(row);
      $('.film-model small').textContent='演示账套 · '+snapshot.date+' · '+(row.unit||snapshot.street||'全街');
      $('.film-model p').textContent=summary||'可关联租务场景或选择具体铺位';
      jump.disabled=!row.scene&&!row.unit;
    }
    function sync(){
      if(!session?.rows.length||!film.childElementCount)return;
      const t=player.currentTime,i=at(session,t);
      cut.disabled=!splitAllowed(session,i,t);
      merge.disabled=i===0;
      if(index===i)return;
      film.children[index]?.removeAttribute('aria-current');
      index=i;
      const row=session.rows[i],btn=film.children[i];
      btn.setAttribute('aria-current','step');
      if(btn.offsetLeft<film.scrollLeft||btn.offsetLeft+btn.offsetWidth>film.scrollLeft+film.clientWidth){
        film.scrollLeft=btn.offsetLeft-(film.clientWidth-btn.offsetWidth)/2;
      }
      $('[data-count]').textContent='镜头 '+String(i+1).padStart(2,'0')+' / '+session.rows.length;
      $('[data-length]').textContent=clock(row.start)+' – '+clock(end(session,i));
      slot.value=row.scene;unit.value=row.unit;observe.value=row.note;
      drawRow();
    }
    for(const field of [slot,unit,observe]){
      field.onfocus=field.onpointerdown=()=>player.pause();
      field.oninput=()=>{
        player.pause();
        session.edited=true;
        Object.assign(session.rows[index],{scene:slot.value,unit:unit.value,note:observe.value});
        drawRow();
      };
    }
    function seek(t){
      player.pause();player.currentTime=t;sync();
    }
    function thumbnails(){
      clearTimeout(timer);
      scan.onseeked=null;film.replaceChildren();
      const queue=[];
      session.rows.forEach((row,i)=>{
        const btn=document.createElement('button'),canvas=document.createElement('canvas');
        btn.type='button';canvas.width=224;canvas.height=126;
        const label=document.createElement('span');
        label.textContent=shotLabel(row);
        btn.append(canvas,document.createTextNode(clock(row.start)),label);
        btn.onclick=()=>seek(row.start);
        film.append(btn);
        queue.push({canvas,time:(row.start+end(session,i))/2});
      });
      index=-1;panel.hidden=false;
      $('.film-edits b').textContent=session.file?'本地视频':'5D 样片';
      $('.film-edits span').textContent=clock(session.duration)+' · '+session.rows.length+' 段';
      player.ontimeupdate=player.onseeked=sync;
      sync();
      function next(){
        const job=queue.shift();
        if(!job){scan.onseeked=null;return}
        const {canvas,time}=job;
        scan.onseeked=()=>{
          const scale=Math.min(canvas.width/scan.videoWidth,canvas.height/scan.videoHeight);
          const w=scan.videoWidth*scale,h=scan.videoHeight*scale;
          canvas.getContext('2d').drawImage(scan,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
          next();
        };
        scan.currentTime=time;
      }
      next();
    }
    cut.onclick=()=>{
      player.pause();
      const t=stamp(player.currentTime);
      session.edited=true;
      split(session,t);thumbnails();seek(t);
    };
    merge.onclick=()=>{
      player.pause();
      const row=session.rows[index];
      if(!index||((row.scene||row.unit||row.note)&&!confirm('并入前段会清除当前镜头的场景、铺位和备注。确认合并？')))return;
      session.edited=true;
      session.rows.splice(index,1);thumbnails();
    };
    $('[data-export]').onclick=()=>saveTable('视频分镜_'+snapshot.date,ctx.table(session));
    jump.onclick=()=>{
      player.pause();session.time=player.currentTime;
      locate(session,session.rows[index]);
    };
    function load(file,saved){
      release();show();
      session=saved||{file,rows:[]};
      source=file?URL.createObjectURL(file):'./examples/walkthrough-5d.mp4';
      scan=document.createElement('video');
      scan.muted=true;scan.preload='auto';scan.playsInline=true;
      hint('正在本机读取视频，文件不会上传。');
      const fail=()=>{
        release();
        hint('视频解码失败，请选择浏览器支持的 MP4 或 WebM 文件。');
      };
      player.onerror=scan.onerror=fail;
      scan.onloadedmetadata=()=>{
        const duration=scan.duration;
        if(!Number.isFinite(duration)||duration<=0||!scan.videoWidth)return fail();
        session.duration=stamp(duration);
        if(saved||!file){
          // 内置样片是本项目渲染的四段镜头，只有这个资源附带已知标注。
          if(!saved)session.rows=['沿街远眺','商铺立面','沿街视角','街区鸟瞰'].map((note,i)=>shot(4*i,'样片预设',note));
          thumbnails();
          if(saved){
            const restore=()=>{player.currentTime=saved.time;sync()};
            if(player.readyState)restore();else player.onloadedmetadata=restore;
          }
          hint(saved?.hint||'本片为街区三维模型漫游，按镜头预标了视角。关闭后清除标注。');
          return;
        }
        const count=Math.min(240,Math.ceil(duration*4)),step=duration/count;
        const canvas=document.createElement('canvas');canvas.width=48;canvas.height=27;
        const ctx2d=canvas.getContext('2d',{willReadFrequently:true});
        ctx2d.imageSmoothingQuality='high';
        const scores=[];
        let prev,i=0;
        function finish(warning){
          session.rows=warning?[shot(0,'片头')]:detect(scores,step);
          session.hint=warning||'每 '+stamp(step)+' 秒采样，切点为估算。场景与铺位需手动标注。关闭后清除，请先导出。';
          hint(session.hint);thumbnails();
        }
        function next(){
          if(i>=count)return finish();
          hint('本机分析画面变化　'+Math.round(i/count*100)+'%');
          clearTimeout(timer);
          timer=setTimeout(()=>finish('视频定位较慢，已保留整段，可暂停后手动切分。'),8000);
          scan.currentTime=(i+.5)*step;
        }
        scan.onseeked=()=>{
          try{
            ctx2d.drawImage(scan,0,0,48,27);
            const rgb=ctx2d.getImageData(0,0,48,27).data;
            if(prev)scores.push(difference(prev,rgb));
            prev=rgb;
          }catch{return finish('浏览器无法读取画面，已保留整段，可手动切分。')}
          i++;next();
        };
        next();
      };
      player.src=scan.src=source;
    }
    input.onchange=()=>{
      const file=input.files[0];input.value='';
      if(!file)return;
      if(session?.edited&&
        !confirm('更换视频会清除本次标注，确认继续？'))return;
      load(file);
    };
    return {open(){
      if(source){show();hint(status)}
      else load(resume?.file,resume);
    },release};
  }
  root.StreetFootage={markup,bind};
})(globalThis);
