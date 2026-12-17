/* 自动巡街独立于经营时间轴。复用街景与快照，退出时释放全部演示资源。 */
(function(){
  'use strict';
  const B=StreetBriefing;
  const paths={
    play:'M7 4l12 8-12 8z',pause:'M8 5v14M16 5v14',replay:'M3 5v6h6M3 11a9 9 0 1 1 2 7',
    prev:'M5 5v14M19 5 9 12l10 7z',next:'M19 5v14M5 5l10 7-10 7z',
    sound:'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
    mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
    full:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',shrink:'M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5',
    close:'M5 5l14 14M19 5 5 19',pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
  };
  const icon=k=>`<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="${k==='play'?'currentColor':'none'}" stroke-width="${k==='pause'?3:1.7}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
  const button=(k,name)=>`<button type="button" data-guide="${k}" aria-label="${name}" title="${name}">${icon(k)}</button>`;
  const pad=n=>String(n).padStart(2,'0');
  const clock=ms=>pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60);
  const escape=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  function details(part,i){
    const shop=part.kind==='shop';
    const sub=shop?[part.location,part.category,part.area].filter(Boolean).map(escape).join('<i></i>'):'';
    const titleClass=part.title.length>10?'long':part.title.length>6?'medium':'';
    return `<div class="bg-info" data-tone="${part.color||'mint'}">
      <div class="bg-index"><b>${pad(i+1)}</b><i></i>${escape(part.kicker||part.label)}</div>
      <h2 class="${titleClass}">${escape(part.title)}</h2>
      ${shop?`<div class="bg-address">${icon('pin')}${sub}</div>`:''}
      <dl>${part.facts.map(([k,v])=>`<div><dt>${escape(k)}</dt><dd>${escape(v)}</dd></div>`).join('')}</dl>
      ${part.progress!=null?`<div class="bg-meter"><i style="width:${100*part.progress}%"></i></div>`:''}
      ${shop?`<div class="bg-note"><strong>${escape(part.highlight)}</strong>${escape(part.note)}</div>`:''}
      ${part.priorities?`<div class="bg-priorities">${part.priorities.map(([k,v])=>`<div><b>${escape(k)}</b><span>${escape(v)}</span></div>`).join('')}</div>`:''}
    </div>`;
  }
  function open({db,date,street,selected,work,key}){
    if(document.querySelector('#briefing'))return;
    const route=work?B.score(B.scenePlan(db,work,selected,key)):B.score(B.plan(db,date,street,selected),window.StreetNarration);
    const {chapters,total}=route,last=chapters.length-1;
    const trigger=document.activeElement;
    const dialog=document.createElement('dialog');
    dialog.id='briefing';
    dialog.setAttribute('aria-label','永联商业街自动巡街讲解');
    dialog.innerHTML=`<div class="bg-screen">
      <div class="bg-world" aria-hidden="true"></div><div class="bg-veil"></div>
      <div class="bg-top"><div class="bg-brand"></div>
        <span class="bg-date">${escape(route.scope)}<i></i>${date.replaceAll('-','.')}<i></i>演示账套</span>
        <div class="bg-actions">${button('sound','关闭旁白')}${button('full','全屏')}${button('close','退出巡街')}</div>
      </div>
      <div class="bg-content" aria-live="polite"></div>
      <p class="bg-caption"></p>
      <div class="bg-bar">
        <div class="bg-transport">${button('prev','上一站')}${button('pause','暂停')}${button('next','下一站')}</div>
        <div class="bg-rail" role="group" aria-label="巡街章节">${chapters.map((p,i)=>`<button type="button" data-step="${i}" aria-label="${p.label}"><i></i><span>${escape(p.label)}</span></button>`).join('')}</div>
        <div class="bg-clock"><b></b> / ${clock(total)}</div>
      </div>
      <audio preload="auto"></audio>
    </div>`;
    const $=s=>dialog.querySelector(s),control=k=>$('[data-guide="'+k+'"]');
    const world=$('.bg-world'),screen=$('.bg-screen'),content=$('.bg-content');
    const player=$('audio'),caption=$('.bg-caption'),counter=$('.bg-clock b');
    const steps=Array.from(dialog.querySelectorAll('[data-step]'));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const brand=document.querySelector('#top .brand')?.cloneNode(true);
    if(brand){
      brand.querySelector('defs')?.remove();
      brand.className='bg-brand';
      $('.bg-brand').replaceWith(brand);
    }else $('.bg-brand').textContent=document.title;
    document.body.append(dialog);
    dialog.showModal();
    control('pause').focus({preventScroll:true});
    const stages=new Map();
    let current,part,index=-1,origin,arrival,elapsed=0,pose,raf=0,previous;
    // 租务场景的数值随日期与铺位变化，旁白仅使用设备本地的普通话语音。
    const synth=work?window.speechSynthesis:null;
    let localVoice,spoken='',speech=null;
    let playing=true,finished=false,uttered=false,voice=!work&&!!window.StreetNarration;
    function voices(){
      if(!work)return;
      localVoice=synth?.getVoices().find(v=>v.localService&&/^zh[-_](CN|Hans)/i.test(v.lang));
      control('sound').hidden=!localVoice;
    }
    function endSpeech(){
      if(speech)synth.cancel();
      speech=null;spoken='';
    }
    function readLine(line){
      if(!voice||!playing||!localVoice||elapsed<part.cue||spoken===line)return;
      endSpeech();
      spoken=line;
      speech=new SpeechSynthesisUtterance(line.replace(/¥([\d,]+)/g,'$1元').replaceAll(' · ','，'));
      speech.voice=localVoice;speech.lang=localVoice.lang;
      synth.speak(speech);
    }
    voices();
    synth?.addEventListener('voiceschanged',voices);
    let stepToken=0,closed=false,aspect,compact,reveal=0;
    function measure(){
      aspect=world.clientWidth/Math.max(1,world.clientHeight);
      compact=aspect<1.06;
      screen.classList.toggle('portrait',compact);
    }
    function stageFor(stop){
      if(stages.has(stop.shot.key))return stages.get(stop.shot.key);
      const el=document.createElement('div');
      el.className='bg-scene';
      el.innerHTML='<canvas></canvas><div class="sp-pins" hidden></div>';
      world.append(el);
      const units=Lease.segment(db,stop.id),ids=new Set(units.map(u=>u.id));
      const scene=window.buildStreet?.(el,()=>{},null,units,true);
      if(scene){
        scene.update({items:route.items.filter(x=>ids.has(x.id)),future:date>Lease.DAY},'__all__','');
      }else{
        el.classList.add('bg-photo');
        el.innerHTML='<span>南街局部航拍</span>';
      }
      const stage={el,scene};
      stages.set(stop.shot.key,stage);
      return stage;
    }
    function setButton(k,image,label,text=''){
      const b=control(k);
      b.title=label;b.setAttribute('aria-label',label);
      b.innerHTML=icon(image)+(text?'<span>'+text+'</span>':'');
    }
    function buttons(){
      const label=finished?'重新播放':playing?'暂停':'继续播放';
      setButton('pause',finished?'replay':playing?'pause':'play',label);
      setButton('sound',voice?'sound':'mute',voice?'关闭旁白':'开启旁白',voice?'旁白':'静音');
      control('sound').setAttribute('aria-pressed',String(voice));
      control('prev').disabled=index===0;
      control('next').disabled=index===last;
      dialog.dataset.state=finished?'ended':playing?'playing':'paused';
    }
    function fullButton(){
      const on=document.fullscreenElement===screen;
      control('full').hidden=!screen.requestFullscreen||!document.fullscreenEnabled;
      setButton('full',on?'shrink':'full',on?'退出全屏':'全屏');
    }
    function speak(){
      if(!voice||!part.track||!playing||uttered||elapsed<part.cue)return;
      const t=elapsed-part.cue;
      if(t>=part.track.ms)return;
      const token=stepToken;
      uttered=true;
      player.currentTime=t/1000;
      player.play().catch(()=>{
        if(closed||token!==stepToken||!playing||!voice)return;
        voice=false;uttered=false;buttons();
      });
    }
    function render(now){
      pose=B.frame(part,origin,elapsed,arrival,aspect,compact,reduced.matches);
      current.scene?.project(pose,part.kind==='shop'?part.id:'__all__',now);
      const ratio=elapsed/part.duration;
      steps[index].style.setProperty('--played',ratio);
      const label=clock(part.start+elapsed);
      if(label!==counter.textContent)counter.textContent=label;
      speak();
      // 先转向目标店面，再渐显经营数据。暂停或手动跳站时立即可读。
      content.classList.toggle('waiting',playing&&elapsed<reveal);
      caption.classList.toggle('waiting',playing&&elapsed<Math.min(part.cue-350,reveal+680));
      const cueTime=voice&&uttered?player.currentTime*1000:elapsed-part.cue;
      const line=cueTime<(part.track?.cut??(part.duration-part.cue)/2)?part.lines[0]:part.lines[1];
      if(caption.textContent!==line)caption.textContent=line;
      if(work)readLine(line);
    }
    function enter(i,manual=false){
      if(i<0||i>last||closed)return;
      stepToken++;player.pause();uttered=false;endSpeech();
      const next=stageFor(chapters[i]),same=next===current;
      origin=same?pose:null;
      if(!same)current?.el.classList.remove('active');
      current=next;index=i;part=chapters[i];elapsed=0;finished=false;
      arrival=!playing?0:manual?(same?2900:2100):part.arrival;
      reveal=manual||reduced.matches?0:Math.round(arrival*.41);
      dialog.dataset.step=i;
      dialog.dataset.kind=part.kind;
      current.el.classList.add('active');
      content.innerHTML=details(part,index);
      if(reveal){
        content.classList.add('waiting');
        caption.classList.add('waiting');
      }
      steps.forEach((b,n)=>{
        b.setAttribute('aria-current',n===index?'step':'false');
        b.style.setProperty('--played',n<index?1:0);
      });
      if(part.track)player.src=part.track.src;
      buttons();
      previous=performance.now();
      render(previous);
    }
    function tick(now){
      if(!playing||closed)return;
      elapsed+=Math.max(0,now-previous);previous=now;
      if(elapsed>=part.duration){
        elapsed=part.duration;
        if(index===last){
          finished=true;setPlaying(false);render(now);return;
        }
        enter(index+1);
      }else render(now);
      raf=requestAnimationFrame(tick);
    }
    function setPlaying(next){
      playing=next;
      cancelAnimationFrame(raf);
      if(next){
        if(finished)enter(0);
        previous=performance.now();
        speak();raf=requestAnimationFrame(tick);
      }else{
        stepToken++;player.pause();uttered=false;endSpeech();
        content.classList.remove('waiting');
        caption.classList.remove('waiting');
        reveal=0;
      }
      buttons();
    }
    function toggleVoice(){
      if(work&&!localVoice)return;
      voice=!voice;
      if(voice)speak();
      else{stepToken++;player.pause();uttered=false;endSpeech()}
      buttons();
    }
    function visibility(){if(document.hidden)setPlaying(false)}
    function resize(){
      measure();
      if(part&&!closed)render(performance.now());
    }
    function close(){
      if(closed)return;
      closed=true;
      endSpeech();
      synth?.removeEventListener('voiceschanged',voices);
      cancelAnimationFrame(raf);
      player.pause();player.removeAttribute('src');player.load();
      if(document.fullscreenElement===screen)document.exitFullscreen().catch(()=>{});
      document.removeEventListener('fullscreenchange',fullButton);
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('resize',resize);
      for(const stage of stages.values())stage.scene?.destroy();
      dialog.close();dialog.remove();
      if(trigger?.isConnected)trigger.focus({preventScroll:true});
    }
    dialog.oncancel=ev=>{ev.preventDefault();close()};
    dialog.onkeydown=ev=>{
      if(ev.metaKey||ev.altKey||ev.ctrlKey)return;
      if(ev.key==='ArrowRight')enter(index+1,true);
      else if(ev.key==='ArrowLeft')enter(index-1,true);
      else if(ev.key===' ')setPlaying(!playing);
      else if(ev.key.toLowerCase()==='m')toggleVoice();
      else return;
      ev.preventDefault();ev.stopPropagation();
    };
    dialog.onclick=ev=>{
      const b=ev.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-step'))return enter(Number(b.dataset.step),true);
      switch(b.dataset.guide){
        case 'prev':enter(index-1,true);break;
        case 'next':enter(index+1,true);break;
        case 'pause':setPlaying(!playing);break;
        case 'sound':toggleVoice();break;
        case 'full':
          (document.fullscreenElement===screen?document.exitFullscreen():screen.requestFullscreen()).catch(fullButton);break;
        case 'close':close();break;
      }
    };
    document.addEventListener('fullscreenchange',fullButton);
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('resize',resize);
    measure();fullButton();
    // 不在移动镜头中创建下一条街的纹理或编译着色器。
    for(const stop of chapters){
      if(stages.has(stop.shot.key))continue;
      stageFor(stop).scene?.project(B.entry(stop,aspect,compact),'__all__',performance.now());
    }
    enter(0);
    raf=requestAnimationFrame(tick);
  }
  window.StreetPresentation={open};
})();
