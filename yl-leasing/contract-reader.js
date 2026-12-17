/* 只从原文提取候选值。识别器不能选择入档方式、确认签章或写业务账。 */
(function(root){
  'use strict';
  const P=typeof module!=='undefined'?require('./rent-plan.js'):root.RentPlan;
  const labels={unit:'铺位号',tenant:'店铺名',lessee:'承租人',code:'合同编号',start:'起租日',end:'截止日',
    basis:'计价单位',price:'租金金额',cycle:'付款周期',firstDue:'首次应付日',freeStart:'免租起日',freeEnd:'免租止日'};
  const date=/\d{4}[-.年/]\d{1,2}[-.月/]\d{1,2}日?/g;
  function clean(s){
    return String(s??'').normalize('NFKC').replace(/[ \t　]+/g,'').replace(/(?<=\d),(?=\d{3}(?!\d))/g,'')
      .replace(date,d=>d.match(/\d+/g).map(n=>n.padStart(2,'0')).join('-'))
      .replace(/(\d+(?:\.\d{1,4})?)万(?=元)/g,(_,v)=>String(Math.round(Number(v)*10000)));
  }
  // 服务端与浏览器共用同一组字段和原文校验，额外字段一律丢弃。
  function candidates(source,model){
    const s=clean(source),termText=s.replace(/免租[^。;\n,]*/g,''),values={};
    for(const k of Object.keys(labels)){
      // 模型返回的文字、金额和日期必须能在输入中找到，不猜测缺项。
      const value=clean(model?.[k]);
      if(!value||value.length>48||/[\n\r]/.test(value)||Object.values(labels).includes(value))continue;
      if(k==='unit'&&!/^[A-Z]-\d{3}$/.test(value))continue;
      if(['start','end','firstDue','freeStart','freeEnd'].includes(k)&&!P.valid(value))continue;
      if(['start','end','firstDue'].includes(k)&&!termText.includes(value))continue;
      if(k.startsWith('free')&&(!s.includes('免租')||/(?:不设|无|没有)免租|免租期[:为]?无/.test(s)))continue;
      if(k==='cycle'&&!['一次性','半年付','年付','季付','月付'].includes(value))continue;
      if(k==='basis'&&!['年租','月租'].includes(value))continue;
      if(k==='price'&&(!/^\d{1,7}(\.\d{1,2})?$/.test(value)||!s.match(/\d+(?:\.\d+)?/g)?.includes(value)))continue;
      if(!s.includes(value))continue;
      values[k]=value;
    }
    return values;
  }
  function extract(source,model={}){
    const s=clean(source);
    const fields={},warnings=[],fromAI=[];
    const termText=s.replace(/免租[^。;\n,]*/g,'');
    const pair=termText.match(/(?:租赁期限|租赁期|租期|合同期限|租赁时间|起租日|租赁自|自)[:为从自]*(\d{4}-\d\d-\d\d)[至到起~—\-,:止截止日]*(\d{4}-\d\d-\d\d)/);
    const free=s.match(/免租(?:期限|时段|期)?[:为从自]*(\d{4}-\d\d-\d\d)[至到起~—\-]+(\d{4}-\d\d-\d\d)/);
    const pick=re=>s.match(re)?.[1]||'';
    const rate=[...s.matchAll(/(?:每|合同|固定|首)?([年月])租(?:金|费)?(?:标准)?[:为计人民币￥¥]*(\d+(?:\.\d+)?)(?![\d.万千百])/g)];
    const per=s.match(/租金(?:标准)?[:为计人民币￥¥]*(\d+(?:\.\d+)?)元\/([年月])/);
    const paymentText=s.split(/[。;,\n]/).filter(t=>!/(?:押金|保证金|物业费|推广费)/.test(t)||t.includes('租金')).join('\n');
    const payment=[...new Set((paymentText.match(/一次性(?:付清|支付|缴清)|(?:半年度?|季度?|[年月])(?:预?付|缴纳|支付|缴付|度支付|收取)|按(?:半年|季度?|年|月)(?:结算|缴|付)/g)||[])
      .map(word=>word.startsWith('一次')?'一次性':word.includes('半年')?'半年付':word.includes('季')?'季付':word.includes('年')?'年付':'月付'))];
    const r=rate[0],bases={年:'年租',月:'月租'};
    Object.assign(fields,{
      unit:pick(/(?:商铺编号|铺位编号|铺位号?|铺号|房号|档案号)[:为]*([A-Za-z]-?\d{3})(?!\d)/).toUpperCase().replace(/^([A-Z])(\d)/,'$1-$2'),
      tenant:pick(/(?:店铺名称?|商户名称?|店名|店招)[:为]+([^\n,;。:]{1,24})/),
      lessee:pick(/(?:承租人|承租方|乙方)(?:\(乙方\)|\(承租方\))?[:为]+([^\n,;。:]{1,40})/),
      code:pick(/(?:合同编号|合同号|协议编号)[:为]+([^\n,;。:]{1,48})/),
      start:pair?.[1]||termText.match(/(?:起租日|租赁开始日|租期自)[:为]*(\d{4}-\d\d-\d\d)/)?.[1]||'',
      end:pair?.[2]||termText.match(/(?:截止日|到期日|租期至|终止日)[:为]*(\d{4}-\d\d-\d\d)/)?.[1]||'',
      basis:bases[r?.[1]||per?.[2]]||'',price:r?.[2]||per?.[1]||'',cycle:payment[0]||'',
      firstDue:pick(/(?:首[期次]?(?:租金)?(?:应付(?:日期?)?|付[款租]?(?:日期?)?|缴[款租](?:日期?)?|于)|缴款日|首个应付日)[:为在于]*(\d{4}-\d\d-\d\d)/),
      freeStart:free?.[1]||'',freeEnd:free?.[2]||''
    });
    for(const [k,value] of Object.entries(candidates(source,model))){
      if(!fields[k]){fields[k]=value;fromAI.push(k)}
      else if(fields[k]!==value&&!(k==='price'&&Number(fields[k])===Number(value)))
        warnings.push(labels[k]+'有不同识别结果，请核实');
    }
    for(const k of ['start','end','firstDue','freeStart','freeEnd'])if(!P.valid(fields[k]))fields[k]='';
    const prefix=s.match(/(?:起租(?:之)?日?起|自起租日起|租期前|^|[。;\n,])(?:前)?([一二两三四五六七八九十]|\d{1,2})个月免租|(?:起租后|起租日起|前)免租([一二两三四五六七八九十]|\d{1,2})个月/);
    if(!free&&prefix&&fields.start){
      const n=prefix[1]||prefix[2],months=Number(n)||'零一二三四五六七八九十'.indexOf(n.replace('两','二'));
      if(months>0){fields.freeStart=fields.start;fields.freeEnd=P.iso(P.shift(fields.start,months)-86400000)}
    }
    if(/免租/.test(s)&&!/(?:不设|无|没有)免租|免租期[:为]?无/.test(s)&&!(fields.freeStart&&fields.freeEnd))
      warnings.push('请核对免租条款并补全日期');
    if(payment.length>1){fields.cycle='';warnings.push('有多种付款周期，请确认租金周期')}
    if(new Set(rate.map(x=>x[1]+x[2])).size>1||/递增|阶梯租金|分段计租/.test(s)){
      fields.price='';warnings.push('有多档租金，请核对各期金额并逐期修正');
    }
    if(/押金|保证金/.test(s)&&!r&&!per&&fields.price)warnings.push('请核实金额是否为租金');
    if(/免租/.test(s)&&new Set(s.match(/免租[^。;\n]*\d{4}-\d\d-\d\d/g)).size>1)
      warnings.push('有多段免租，请逐期核实减免');
    return {fields,warnings:[...new Set(warnings)],fromAI};
  }
  const api={labels,extract,candidates};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ContractReader=api;
})(globalThis);
