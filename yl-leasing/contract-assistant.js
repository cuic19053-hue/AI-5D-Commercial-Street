/* 复用原合同弹窗。合同摘录与模型返回值只留在当次窗口。 */
(function(root){
  'use strict';
  const L=Lease,P=RentPlan,R=ContractReader;
  const names=Object.keys(R.labels);
  // 下载版只提交脱敏文字。服务端固定识别任务，网页不持有模型凭据。
  const reviewURL='https://moblm.com/lease-review/v1/terms';
  async function review(text,signal){
    const res=await fetch(reviewURL,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',
      redirect:'error',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});
    if(res.status===429){
      const seconds=Number(res.headers.get('Retry-After'));
      return {notice:seconds>0&&seconds<=60?'请求较多，'+Math.ceil(seconds)+' 秒后可重试。':'已达到当前识别限额，请稍后再试。'};
    }
    if(!res.ok)throw Error();
    const data=await res.json();
    const values=R.candidates(text,data.values);
    if(!Object.keys(values).length)throw Error();
    return {values,reused:data.reused===true};
  }
  const pricing=['start','end','basis','price','cycle','firstDue','freeStart','freeEnd'];
  function example(db){
    const u=db.units.find(u=>!u.unknown&&!L.next(db,u.id));
    if(!u)throw Error('当前账套没有可用于演练的铺位');
    const {start,end}=L.renewalDates(L.current(db,u.id),24);
    return ['商铺租赁合同（合成演练）','合同编号：YL-SAMPLE-'+u.id,'铺位号：'+u.id,
      '店铺名：春山茶坊','承租人：春山商贸经营部','租期：'+start+' 至 '+end+'。',
      '年租金：79,200 元，年付。','首次应付日：'+P.iso(Date.parse(start)+9*86400000)+'。',
      '免租期：'+start+' 至 '+P.iso(P.shift(start,2)-86400000)+'。'].join('\n');
  }
  root.openContractAssistant=function({db,key,modal,escape:e,yuan,saveTable,done}){
    const c=key?L.version(db,key):null,stored=c?.rentPlan;
    const service=location.hostname==='127.0.0.1'&&document.querySelector('meta[name="yl-contract"]');
    const token=service?.content,remote=service?.dataset?.remote==='1';
    const download=location.protocol==='file:';
    const useAI=token&&service.dataset.offline!=='1';
    const lifetime=new AbortController();
    const tag=(label,control)=>'<label class="field"><span>'+label+'</span>'+control+'</label>';
    const input=(k,type='text',attrs='',label=R.labels[k])=>tag(label,'<input name="'+k+'" type="'+type+'" '+attrs+'>');
    const select=(k,list,label=R.labels[k])=>tag(label,'<select name="'+k+'">'+list.map(([v,l])=>'<option value="'+e(v)+'">'+e(l)+'</option>').join('')+'</select>');
    const choice=(k,items)=>select(k,[['','请核对'],...items.map(v=>[v,v])]);
    const action=(id,label,cls='link')=>'<button type="button" class="'+cls+'" data-rp="'+id+'">'+label+'</button>';
    const opts=c?[[c.unit,c.unit+' '+L.address(db,c.unit)]]:[['','请选择铺位'],...db.units.map(u=>[u.id,u.id+' '+(u.location||L.person(db,u.id))])];
    const source=`<section class="rp-source">
      <div class="line"><h3>合同原文</h3>${c?'':action('example','填入示例')}</div>
      <label class="field"><textarea data-source rows="8" aria-label="脱敏合同原文" placeholder="粘贴脱敏条款，保留租期、租金、缴款日和免租约定。也可直接在表单填写。"></textarea></label>
      <div class="line"><input type="file" hidden data-file accept=".txt${token?',.pdf,.png,.jpg,.jpeg':''}">
        ${action('file',token?'导入文件':'导入 TXT')}
        ${action('extract',useAI||download&&navigator.onLine?'AI 识别':'离线提取','primary')}</div>
      ${download?'<label class="confirm"><input type="checkbox" data-online '+(navigator.onLine?'checked':'')+'>联网识别，仅发送框内脱敏文字</label>':''}
      ${remote?'<p class="rp-caption">「AI 识别」会将框内文字发送至远端处理，原文件留在本机。</p>':''}
      <p class="rp-caption">${token?'支持 TXT、PDF、JPG、PNG。':'可粘贴文字或导入 TXT。'} 请使用脱敏资料，原文不入档。</p>
      <div data-feedback role="status"></div>
    </section>`;
    const formBody=`<div class="rp">
      <div class="rp-work">${source}
        <section><div class="line"><h3>条款复核</h3><span class="rp-caption">${c?e(c.key):'请对照原文修改'}</span></div>
          <div class="rp-fields">
          ${select('unit',opts,'关联铺位')}${input('code','text','maxlength="48"','合同编号（选填）')}
          ${input('tenant','text','maxlength="24"')}${input('lessee','text','maxlength="40"','承租人代称')}
          ${input('start','date')}${input('end','date')}
          ${choice('basis',['月租','年租'])}${input('price','text','inputmode="decimal" maxlength="10"','合同租金（元）')}
          ${choice('cycle',L.cycles)}${input('firstDue','date','','首笔租金应付日')}
          ${input('freeStart','date','','免租开始（选填）')}${input('freeEnd','date','','免租结束（含当日）')}
          </div>
        </section>
      </div>
      <div class="line rp-title"><h3>固定租金收款计划</h3>${action('reset','按条款重算')}</div>
      <div data-summary aria-live="polite"></div>
      <div data-rows></div>
      <p class="rp-caption">按起租日分期，首笔应付日对应首个非全免期。可逐期修改日期、金额。计划不含押金和附加费用，不改已出账或核销。</p>
      ${c?'':`<div class="rp-fields rp-mode">${select('mode',[['signed','补录已签合同'],['quote','提交报价审批']],'办理方式')}
        ${input('ref','text','maxlength="70" placeholder="填写已核实的签章索引"','签章合同索引')}</div>
        <label class="confirm" data-proof><input name="signed" type="checkbox">已核对线下签章及索引，确认按已签合同入档。</label>`}
      ${input('reason','text','maxlength="160" placeholder="如首期按补充协议调整"','复核说明（更正计划或手动调期时必填）')}
      <label class="confirm"><input name="confirm" type="checkbox" required>已逐项复核租期、租金、付款周期、免租约定和各期应付日及金额。</label>
      ${stored?history(db,c,e,yuan):''}
    </div>`;
    let edits={},busy=false,base=null,lastText='';
    modal(c?'收款计划与条款复核':'合同识别与复核',formBody,c?'保存复核结果':'确认入档',()=>{
      if(busy)throw Error('请等待识别完成');
      if(sourceBox.value.trim()&&sourceBox.value.trim()!==lastText)throw Error('原文已改变，请重新识别，或清空原文后手动复核条款');
      const result=P.save(db,key,values(),edits);
      done(result);
    },stored?action('export','导出已存计划'):'',true);
    const dialog=document.querySelector('#dialog'),form=dialog.querySelector('form'),find=s=>form.querySelector(s);
    dialog.classList.add('rent-assistant');
    const field=k=>form.elements.namedItem(k),sourceBox=find('[data-source]'),status=find('[data-feedback]');
    const online=find('[data-online]');
    online?.addEventListener('change',()=>{
      find('[data-rp="extract"]').textContent=online.checked?'AI 识别':'离线提取';
    });
    const rows=find('[data-rows]'),summary=find('[data-summary]'),submit=find('[type=submit]');
    const values=()=>Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
    if(c){
      const original={...c,basis:'月租',price:c.rent/100,cycle:c.cycle||'月付',...stored?.terms};
      for(const k of names)field(k).value=original[k]??'';
      for(const [i,r] of (stored?.rows||[]).entries())if(r.adjusted)edits[i]={due:r.due,amount:String(r.amount/100)};
    }
    const changed=()=>Object.keys(edits).length>0;
    function clearEdits(){
      if(changed()&&!confirm('重新计算会清除逐期修改，是否继续？'))return false;
      edits={};field('confirm').checked=false;
      return true;
    }
    function totals(){
      try{
        const plan=P.revise(base,edits);
        summary.className='rp-summary';
        summary.innerHTML='<strong>'+plan.rows.filter(r=>r.amount).length+' 笔应付　'+yuan(plan.total)+'</strong><span>免租减免 '+yuan(plan.waived)+(plan.delta?'　人工调整 '+yuan(plan.delta):'')+'</span>';
      }catch(err){
        summary.className='rp-warning';summary.textContent=err.message;
      }
    }
    function render(){
      try{
        base=P.schedule(values());totals();
        rows.innerHTML='<table><thead><tr><th>期次</th><th>计租期间</th><th>减免（元）</th><th>应付日</th><th>应付（元）</th></tr></thead><tbody>'+
          base.rows.map((r,i)=>{
            const label='第 '+(i+1)+' 期',edit=edits[i],due=edit?.due??r.due,amount=edit?.amount??String(r.amount/100);
            return '<tr data-row="'+i+'"><td>'+(i+1)+'</td><td>'+r.start+' 至 '+r.end+'</td><td>'+yuan(r.waived)+'</td>'+
              (r.amount?'<td><input aria-label="'+label+'应付日" data-due type="date" value="'+e(due)+'"></td><td><input data-amount inputmode="decimal" maxlength="14" aria-label="'+label+'应付金额" value="'+e(amount)+'"></td>':'<td>无应付</td><td>0</td>')+'</tr>';
          }).join('')+'</tbody></table>';
      }catch(err){base=null;rows.innerHTML='';summary.className='rp-caption';summary.textContent=err.message}
    }
    function mode(){
      if(c)return;
      const signed=field('mode').value==='signed';
      field('ref').closest('label').hidden=find('[data-proof]').hidden=!signed;
      field('signed').checked=false;
      submit.textContent=signed?'确认入档':'提交报价';
    }
    function lock(value){
      busy=value;
      for(const item of form.querySelectorAll('.rp input,.rp select,.rp textarea,.rp button,[type=submit]'))item.disabled=value;
    }
    async function request(body,type){
      const result=await fetch('./api/contract',{method:'POST',redirect:'error',headers:{'Content-Type':type,'X-YL-Contract':token},body,
        signal:AbortSignal.timeout(65000)});
      const data=await result.json();
      if(!result.ok)throw Error(data.message||'识别服务不可用');
      return data;
    }
    async function run(fn){
      if(busy)return;
      field('confirm').checked=false;
      if(!c)field('signed').checked=false;
      lock(true);status.className='';
      try{await fn()}catch(err){status.className='rp-warning';status.textContent=err.message}
      finally{lock(false)}
    }
    async function extract(){
      const text=sourceBox.value.trim();
      if(!text||text.length>6000)throw Error('请粘贴或截取 1 至 6000 字关键条款');
      if(changed()&&!confirm('重新提取会清除逐期修改，是否继续？'))return;
      let ai,notice='';
      if(online?.checked){
        status.textContent='正在识别合同条款…';
        try{
          const result=await review(text,AbortSignal.any([lifetime.signal,AbortSignal.timeout(65000)]));
          if(result.notice)notice=result.notice;
          else ai=result;
        }catch{notice='本次未收到 AI 结果。'}
        if(lifetime.signal.aborted)return;
      }else if(useAI){
        const provider=remote?'remote':'local';
        status.textContent='正在识别合同条款…';
        try{
          const data=await request(JSON.stringify({text,provider}),'application/json');
          if(data.provider!==provider)throw Error('识别方式已改变，请刷新页面');
          ai=data;
        }catch{
          // 仍可依据原文提取字段并人工复核。
        }
      }
      const {fields,warnings}=R.extract(text,ai?.values);
      if(c&&fields.unit&&fields.unit!==c.unit)throw Error('原文铺位号与当前合同不同，请核对铺位');
      edits={};lastText=text;
      for(const k of names){
        if(c&&k==='unit')continue;
        if(c&&['tenant','lessee','code'].includes(k)&&!fields[k])continue;
        field(k).value=fields[k]||'';
      }
      if(!field('unit').value)warnings.push('请选择对应铺位');
      const info=ai?(ai.reused?'已复用示例的 AI 识别结果。':'AI 合同条款识别完成。'):
        notice?notice+'以下为离线预填。':useAI?'':'离线规则提取。';
      status.className=warnings.length||notice?'rp-warning':info?'rp-ok':'';
      status.textContent=info+(warnings.join('，')||'请逐项复核后再保存。');
      lock(false);render();
    }
    form.addEventListener('input',ev=>{
      const item=ev.target;
      if(item.name!=='confirm')field('confirm').checked=false;
      if(item===sourceBox){
        if(!c){field('ref').value='';field('signed').checked=false}
        status.textContent=sourceBox.value?'原文已改变，重新提取将覆盖已填条款。':'可直接手工填写并复核。';return;
      }
      if(!c&&['ref','unit','code','lessee','tenant'].includes(item.name))field('signed').checked=false;
      if(item.name==='mode')mode();
      if(pricing.includes(item.name)){
        if(changed()&&!clearEdits()){item.value=base.terms[item.name];return}
        render();
      }
      const tr=item.closest('[data-row]');
      if(tr){
        const i=tr.dataset.row;
        const edit={due:tr.querySelector('[data-due]').value,amount:tr.querySelector('[data-amount]').value};
        if(edit.due===base.rows[i].due&&edit.amount===String(base.rows[i].amount/100))delete edits[i];
        else edits[i]=edit;
        totals();
      }
    });
    form.addEventListener('click',ev=>{
      const id=ev.target.closest('[data-rp]')?.dataset.rp;
      if(!id||busy)return;
      if(id==='extract')run(extract);
      if(id==='example')run(async()=>{
        sourceBox.value=example(db);field('ref').value='SIGN-'+sourceBox.value.match(/YL-SAMPLE-[A-Z]-\d+/)[0];
        await extract();
      });
      if(id==='file')find('[data-file]').click();
      if(id==='reset'&&clearEdits())render();
      if(id==='export')saveTable('收款计划_'+c.key,P.csv(c));
    });
    find('[data-file]').onchange=ev=>{
      const file=ev.target.files[0];ev.target.value='';
      if(!file)return;
      run(async()=>{
        if(file.size>8*1024*1024)throw Error('请上传 8 MB 内的脱敏文件');
        status.textContent='正在读取合同…';
        const txt=/\.txt$/i.test(file.name);
        if(!txt&&(!token||!(/\.(pdf|png|jpe?g)$/i.test(file.name))))throw Error('不支持该格式，请粘贴合同条款');
        const text=txt?await file.text():(await request(file,'application/octet-stream')).text;
        if(!c)field('ref').value='';
        sourceBox.value=text;
        status.textContent=text.length>6000?'请将原文精简到 6000 字以内，再识别。':'原文已读取，请核对后点击识别。';
      });
    };
    dialog.addEventListener('close',()=>{lifetime.abort();sourceBox.value='';if(form.isConnected)form.remove()},{once:true});
    mode();render();
  };
  function history(db,c,e,yuan){
    const previous=db.events.filter(x=>x.previousPlan&&x.note.startsWith(c.key+' · ')).map(x=>x.previousPlan);
    return '<details><summary>已保存的复核记录（'+(1+previous.length)+'）</summary>'+[c.rentPlan,...previous].map(p=>
      '<details><summary>'+e(new Date(p.reviewedAt).toLocaleString('zh-CN'))+'　'+e(p.terms.cycle)+'　'+e(p.memo||'首次复核')+'</summary>'+
      p.rows.map(r=>'<p>'+e(r.start)+' 至 '+e(r.end)+'　'+e(r.due||'无应付')+'　'+yuan(r.amount)+'</p>').join('')+'</details>').join('')+'</details>';
  }
})(globalThis);
