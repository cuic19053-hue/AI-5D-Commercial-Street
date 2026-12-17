/* 离线入口始终只做本地演练。真实推送只通过本地服务注入的同源通道。 */
(function(){
  'use strict';
  const meta=document.querySelector('meta[name="yl-feishu"]');
  const config=meta?JSON.parse(decodeURIComponent(meta.content)):{enabled:false};
  const send=config.enabled;
  const dialog=document.querySelector('#dialog');
  const button=(key,label,cls='')=>`<button type="button" data-push="${key}" class="${cls}">${label}</button>`;
  const time=value=>new Date(value).toLocaleString('zh-CN',{hour12:false});
  function renderCard(report,e){
    const sections=report.tables.map(section=>{
      const {columns,rows,page_size:size}=FeishuReport.table(section);
      const pages=Math.ceil(rows.length/size);
      const pager=pages>1?`<div class="brief-pages" role="group" aria-label="${e(section.title)}翻页">
        <button type="button" data-step="-1" disabled>上一页</button>
        <span aria-live="polite">1 / ${pages}</span>
        <button type="button" data-step="1">下一页</button></div>`:'';
      const cls=c=>c.horizontal_align==='right'?' class="amount"':'';
      const cell=(c,row)=>{
        const v=row[c.name];
        if(c.name!=='store')return e(v);
        const [first,second]=v.split('\n');
        return '<b>'+e(first)+'</b><small>'+e(second)+'</small>';
      };
      return `<section data-size="${size}"><h4>${e(section.title)}</h4>${section.note?'<p>'+e(section.note)+'</p>':''}
        ${pager}<div class="brief-scroll"><table aria-label="${e(section.title)}">
        <thead><tr>${columns.map(c=>'<th scope="col" style="width:'+c.width+'"'+cls(c)+'>'+e(c.display_name)+'</th>').join('')}</tr></thead>
        <tbody>${rows.map((r,i)=>'<tr'+(i>=size?' hidden':'')+'>'+columns.map(c=>'<td'+cls(c)+'>'+cell(c,r)+'</td>').join('')+'</tr>').join('')}</tbody>
        </table></div></section>`;
    }).join('');
    return `<article class="sp-digest brief-card"><strong>${e(report.title)}</strong><p>${e(report.source)}</p>${sections}<p>${e(report.footer)}</p></article>`;
  }
  function bindPreview(){
    const card=dialog.querySelector('.brief-card');
    if(!card)return;
    const modes=dialog.querySelectorAll('[data-screen]');
    for(const btn of modes)btn.onclick=()=>{
      for(const option of modes)option.setAttribute('aria-pressed',String(btn===option));
      card.classList.toggle('phone',btn.dataset.screen==='phone');
    };
    for(const pager of card.querySelectorAll('.brief-pages')){
      const section=pager.closest('section'),size=Number(section.dataset.size);
      const rows=Array.from(section.querySelectorAll('tbody tr')),pages=Math.ceil(rows.length/size);
      let page=0;
      for(const btn of pager.querySelectorAll('[data-step]'))btn.onclick=()=>{
        page=Math.min(pages-1,Math.max(0,page+Number(btn.dataset.step)));
        rows.forEach((row,i)=>row.hidden=Math.floor(i/size)!==page);
        pager.querySelector('span').textContent=(page+1)+' / '+pages;
        pager.querySelector('[data-step="-1"]').disabled=page===0;
        pager.querySelector('[data-step="1"]').disabled=page===pages-1;
      };
    }
  }
  async function api(data){
    const response=await fetch('./api/feishu',{method:'POST',headers:{'Content-Type':'application/json','X-YL-Token':config.csrf},
      body:JSON.stringify(data),signal:AbortSignal.timeout(35000)});
    if(!response.ok)throw Error();
    return response.json();
  }
  let busy=false;
  window.openPush=function({snapshot,db,modal,download,saveTable,saveDemo,escape:e}){
    const dataset=db.complete?'full':db.directory?'streets':'demo';
    const s=snapshot,street=s?.street||'全街';
    const full=s?StreetTime.digest(s):'';
    const report=s?FeishuReport.prepare(s):null;
    const context=send?`推送至 <b>${e(config.group)}</b>，${config.table?'同步写入飞书多维表格和本地记录。':'仅写入本地记录，未配置飞书多维表格。'}`:
      (config.partial?'飞书多维表格配置不完整。':config.table?'已配置多维表格，请在「飞书配置与启动」中补充群机器人。':'未连接飞书机器人。')+'当前仅在本机演练，不会发出群消息。';
    const on=(key,fn)=>{const b=dialog.querySelector('[data-push="'+key+'"]');if(b)b.onclick=fn};
    const wide=()=>{dialog.classList.add('push-dialog');bindPreview()};
    const details=report?`<div class="brief-scope"><span>${e(street)}经营简报 · 飞书表格卡片</span>
      <div role="group" aria-label="预览宽度" class="brief-screens"><button type="button" data-screen="pc" aria-pressed="true">电脑</button><button type="button" data-screen="phone" aria-pressed="false">手机</button></div></div>`+renderCard(report,e):'';
    function preview(){
      modal('飞书简报预览','<div class="tip">'+context+'</div>'+details,'下载草稿',()=>{
        download('商业街_'+street+'_'+s.role+'_'+s.date+'.txt',full,'text/plain;charset=utf-8');
        dialog.close();
      },button('history','推送记录','link')+button('prepare',send?'推送到飞书':'模拟推送','primary'));
      wide();
      on('history',()=>history());
      on('prepare',prepare);
    }
    function prepare(){
      const row={id:crypto.randomUUID(),dataset,date:s.date,street,role:s.role,report};
      modal(send?'确认推送到飞书':'模拟推送',`<div class="tip">${context}</div>${details}
        <label class="confirm"><input type="checkbox" name="confirm" required><span>${send?'已核对接收群及简报内容，确认发送这条群消息。':'仅生成一条模拟记录，不连接飞书。'}</span></label>`,
        send?'确认推送':'生成模拟记录',async()=>{
          if(busy)return;
          if(!send){
            const saved=saveDemo({...row,content:FeishuReport.archive(report),time:new Date().toISOString(),group:'本机演练',sheet:'仅本地',status:'模拟 · 未发送'});
            return history(saved?'已记录本次演练，未向飞书发送。':'本地存储不可用，演练记录仅在本次页面有效。');
          }
          await deliver({action:'send',...row,confirm:true});
        },button('back','返回预览','link'));
      wide();on('back',preview);
    }
    async function deliver(data){
      if(busy)return;
      busy=true;
      const form=dialog.querySelector('form');
      const submit=form.querySelector('[type=submit]');
      submit.disabled=true;submit.textContent='处理中…';
      let message;
      try{
        const r=await api(data);
        message=r.status+' · '+r.sheet+(r.message?' · '+r.message:'');
      }catch{
        message='未取得有效回执，请先核对推送记录与群消息，避免重复发送。';
      }finally{busy=false}
      if(dialog.open&&form.isConnected)await history(message);
    }
    async function history(message=''){
      modal('飞书推送记录',`${message?'<div class="tip" role="status">'+e(message)+'</div>':''}<div id="push-table">正在读取记录…</div>`,
        '',null,(s?button('back','返回预览','link'):'')+button('export','导出 CSV'));
      wide();on('back',preview);
      const container=dialog.querySelector('#push-table');
      const exportBtn=dialog.querySelector('[data-push=export]');
      exportBtn.disabled=true;
      let remote=[],notice='';
      if(meta){
        try{remote=await api({action:'history',dataset})}
        catch{notice='未能读取服务端记录，请检查本机服务并刷新页面。'}
      }
      if(!container.isConnected)return;
      const rows=[...remote,...db.events.filter(x=>x.push).map(x=>x.push)].sort((a,b)=>b.time.localeCompare(a.time));
      container.innerHTML=(notice?'<p class="danger">'+notice+'</p>':'')+
        (rows.length?`<div class="table-wrap"><table><thead><tr><th>推送时间</th><th>业务日期 / 范围</th><th>接收群</th><th>推送状态</th><th>多维表格</th><th>操作</th></tr></thead>
        <tbody>${rows.map((r,i)=>`<tr><td>${e(time(r.time))}</td><td>${e(r.date)}<small>${e(r.street)} · ${e(r.role)}</small></td>
          <td>${e(r.group)}</td><td class="${r.status==='已推送'?'':'muted'}">${e(r.status)}${r.message?'<small>'+e(r.message)+'</small>':''}</td>
          <td>${e(r.sheet)}${r.retry?button('sync-'+i,'补写表格','link'):''}</td><td>${button('read-'+i,'查看','link')}</td></tr>`).join('')}</tbody></table></div>`:
          '<p class="empty">当前账套暂无推送记录。</p>');
      exportBtn.disabled=!rows.length;
      on('export',()=>saveTable('飞书推送记录',[['推送编号','推送时间','业务日期','范围','岗位','接收群','推送状态','多维表格','记录编号','结果说明','简报内容'],
        ...rows.map(r=>[r.id,time(r.time),r.date,r.street,r.role,r.group,r.status,r.sheet,r.recordId,r.message,r.content])]));
      rows.forEach((r,i)=>{
        on('read-'+i,()=>{
          modal('简报记录',`<div class="tip">${e(r.group)} · ${e(r.status)} · ${e(r.sheet)}<br>推送编号　${e(r.id)}${r.recordId?'<br>表格记录　'+e(r.recordId):''}</div>${r.report?renderCard(r.report,e):'<pre>'+e(r.content)+'</pre>'}`,'',null,button('back','返回记录','link'));
          wide();on('back',()=>history());
        });
        on('sync-'+i,()=>{
          modal('补写多维表格',`<p>${e(r.date)}　${e(r.street)} · ${e(r.role)}　${e(r.group)}</p><p>只补写这次推送的原始记录，不会再次发送群消息。</p>`,
            '确认补写',()=>deliver({action:'sync',dataset,id:r.id,confirm:true}),button('back','返回记录','link'));
          on('back',()=>history());
        });
      });
    }
    if(s)preview();else history();
  };
})();
