import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import L from '../domain.js';
import P from '../rent-plan.js';
import R from '../contract-reader.js';
import {preview} from '../scripts/serve.mjs';
import {createChannel} from '../scripts/feishu.mjs';
import {recognize,contractProviders} from '../scripts/contract-reader.mjs';

const example='铺位号：N-001\n店铺名称：春山茶坊\n承租人：春山商贸经营部\n合同编号：TEST-900\n租期自2027年3月1日起至2029年2月28日止，年租金为人民币79,200元，按年支付。首期租金于2027年3月10日支付。免租期：2027年3月1日至2027年4月30日。';
const f={unit:'N-001',tenant:'春山茶坊',lessee:'春山商贸经营部',code:'TEST-900',
  start:'2027-03-01',end:'2029-02-28',basis:'年租',price:'79200',cycle:'年付',firstDue:'2027-03-10',
  freeStart:'2027-03-01',freeEnd:'2027-04-30'};
const signed={...f,ref:'SIGN-900',mode:'signed',signed:'on',confirm:'on'};
const calc=patch=>P.revise(P.schedule({...f,...patch}));

test('合同提取区分租金、押金和付款周期，金额单位与免租期可复核',()=>{
  assert.deepEqual(R.extract(example).fields,f);
  const s='租期：2027-01-01至2027-12-31，月租金8,000.25元，按季支付，押金一次性付清，前两个月免租。';
  const a=R.extract(s).fields;
  assert.deepEqual([a.freeStart,a.freeEnd,a.price,a.cycle,a.firstDue],['2027-01-01','2027-02-28','8000.25','季付','']);
  assert.equal(R.extract('年租金12万元，半年付。').fields.price,'120000');
  assert.equal(R.extract('年租金12万元，半年付。').fields.cycle,'半年付');
  assert.ok(R.extract('另有免租约定').warnings.length);
  const onlyFree=R.extract('免租期自2027年3月1日至2027年4月30日。',{start:'2027-03-01',end:'2027-04-30'});
  assert.deepEqual([onlyFree.fields.start,onlyFree.fields.end],['','']);
  assert.equal(R.extract('首年月租10000元，次年月租10500元。').fields.price,'');
});

test('模型返回缺少原文依据的金额、身份和日期不可直接套用',()=>{
  const {fields,warnings}=R.extract('经营主体为春山商贸。年租金6800元，无免租。2027-01-01',
    {lessee:'春山商贸',unit:'S-001',price:'68',start:'2027-03-01',freeStart:'2027-01-01',signed:'on',ref:'test'});
  assert.deepEqual([fields.lessee,fields.unit,fields.price,fields.start,fields.freeStart],['春山商贸','','6800','','']);
  assert.ok(!('signed' in fields)&&!('ref' in fields));
  assert.equal(warnings.length,0);
  assert.ok(R.extract(example,{tenant:f.lessee}).warnings.length);
});

test('年付只生成两笔应付，前两个月免租不生成月度催缴，年租分差无损',()=>{
  const p=calc({});
  assert.equal(p.monthly,660000);
  assert.deepEqual(p.rows.map(r=>[r.due,r.amount]),[['2027-03-10',6600000],['2028-03-10',7920000]]);
  assert.equal(p.total,14520000);
  const cents=calc({price:'100000.01',freeStart:'',freeEnd:''});
  assert.deepEqual(cents.rows.map(r=>r.amount),[10000001,10000001]);
  assert.equal(calc({cycle:'一次性'}).rows.length,1);
  assert.equal(calc({cycle:'半年付'}).rows.length,4);
});

test('季付、跨季免租与不完整租赁月按日折算，全免期不占首笔缴款日',()=>{
  const p=calc({basis:'月租',price:'3100',cycle:'季付',freeEnd:'2027-06-15',firstDue:'2027-06-30',end:'2027-09-15'});
  assert.deepEqual(p.rows.map(r=>[r.due,r.amount]),[['',0],['2027-06-30',775000],['2027-09-30',155000]]);
  assert.equal(calc({freeEnd:f.end,firstDue:''}).total,0);
  assert.throws(()=>P.revise(P.schedule({...f,freeEnd:f.end}),{0:{amount:'1',due:f.start}}),/全免/);
});

test('应付日使用原始月末日期，闰年 2 月截断后 3 月不会漂移',()=>{
  const p=calc({basis:'月租',price:'500',cycle:'月付',start:'2028-01-31',end:'2028-04-29',
    freeStart:'',freeEnd:'',firstDue:'2028-01-31'});
  assert.deepEqual(p.rows.map(r=>[r.due,r.start,r.end]),[
    ['2028-01-31','2028-01-31','2028-02-28'],['2028-02-29','2028-02-29','2028-03-30'],['2028-03-31','2028-03-31','2028-04-29']]);
  assert.equal(p.total,150000);
});

test('非法输入、未人工复核、重复入档及分期调整无说明都不会写账',()=>{
  const db=L.fullSeed(),before=structuredClone(db);
  for(const patch of [{start:'2027-02-29'},{end:'2026-12-01'},{firstDue:''},{freeEnd:''},{freeStart:'2026-12-01'},
    {price:'0'},{price:'1.009'},{cycle:'日付'},{confirm:''},{signed:''},{ref:''},{start:'2027-02-28'}])
    assert.throws(()=>P.save(db,'',{...signed,...patch}));
  for(const change of [{due:f.start,amount:'-20'},{due:'2029-01-01',amount:'0.25'},{amount:'1.111',due:f.start},{amount:'1',due:f.start}])
    assert.throws(()=>P.save(db,'',signed,{0:change}));
  assert.deepEqual(db,before);
  P.save(db,'',signed);
  const saved=structuredClone(db);
  assert.throws(()=>P.save(db,'',signed));
  assert.deepEqual(db,saved);
});

test('补录仅保留签章索引，已签计划可改期改金额，保留旧计划和财务快照',()=>{
  const db=L.fullSeed(),ledger=L.ledger(db),finance=structuredClone(db.finance);
  const c=P.save(db,'',signed);
  assert.deepEqual(c.files,{'签章合同':'SIGN-900'});
  assert.equal(L.missing(c).length,3);
  assert.equal(L.next(db,f.unit),c);
  assert.throws(()=>L.editLease(db,c.key,{...signed,rent:'9000',note:'更正'}),/收款计划/);
  assert.throws(()=>P.save(db,c.key,signed),/修改原因/);
  const updated=P.save(db,c.key,{...signed,reason:'首期补充协议'},{0:{due:'2027-04-10',amount:'61500.25'}});
  assert.equal(updated.rentPlan.rows[0].amount,6150025);
  assert.equal(db.events[0].previousPlan.rows[0].amount,6600000);
  const saved=JSON.parse(JSON.stringify(db));
  assert.equal(P.csv(L.version(saved,c.key))[1][6],'2027-04-10');
  assert.deepEqual(L.ledger(saved),ledger);
  assert.deepEqual(saved.finance,finance);
  assert.equal(L.totals(db).late,21242000);
});

test('走原有报价审核路径，未签计划不影响预算，已出账合同改周期不改账',()=>{
  const db=L.fullSeed(),before=L.plan(db,'N-001'),bill=structuredClone(L.bill(db,'N-001'));
  const offer=P.save(db,'',{...signed,mode:'quote',signed:''});
  assert.equal(offer.stage,'报价待审');assert.ok(!offer.signed);
  assert.equal(L.plan(db,'N-001').base,before.base);
  L.advance(db,offer.key,offer.stage,'已检查');
  assert.throws(()=>P.save(db,offer.key,{...signed,reason:'更正'}),/当前阶段/);
  const c=L.current(db,'N-001');
  P.save(db,c.key,{...signed,code:c.code,start:c.start,end:c.end,tenant:c.tenant,lessee:c.lessee,
    firstDue:'2026-03-01',freeStart:'',freeEnd:''});
  assert.equal(c.cycle,'年付');
  assert.deepEqual(L.bill(db,'N-001'),bill);
});

test('本机识别接口校验来源、令牌、文件格式与大小，离线静态资源可读',async t=>{
  let calls=0;
  const server=preview(createChannel({env:{}}),{contractTools:{ai:async text=>{calls++;return {values:R.extract(text).fields}},scan:async()=>({text:example})}});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/yl-leasing/';
  const page=await (await fetch(base)).text();
  const token=page.match(/name="yl-contract" content="([^"]+)"/)[1];
  const post=(body,extra={})=>fetch(base+'api/contract',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'X-YL-Contract':token,...extra},body});
  const body=JSON.stringify({text:example});
  assert.doesNotMatch(page,/data-remote="1"/);
  assert.equal((await post(JSON.stringify({text:example,provider:'remote'}))).status,403);
  assert.equal((await post(body,{Origin:'null'})).status,403);
  assert.equal((await post(body,{'X-YL-Contract':'bad'})).status,403);
  assert.equal((await post(JSON.stringify({text:'a'.repeat(6001)}))).status,400);
  assert.equal((await post('invalid',{'Content-Type':'application/octet-stream'})).status,400);
  assert.equal(calls,0);
  assert.deepEqual((await (await post(body)).json()).values,R.candidates(example,f));
  assert.equal(calls,1);
  assert.equal((await (await post('%PDF-test',{'Content-Type':'application/octet-stream'})).json()).text,example);
  for(const file of ['rent-plan.js','contract-reader.js','contract-assistant.js','contract-assistant.css'])
    assert.equal((await fetch(base+file)).status,200);
  assert.equal((await fetch(base+'scripts/read-scan.swift')).status,404);
});

test('AI 按原文区分年租、月租与付款周期，只生成候选条款',async()=>{
  const result=await recognize(example,async ({messages,schema})=>{
    assert.equal(messages.at(-1).content,example.replace('79,200','79200'));
    assert.equal(schema.additionalProperties,false);
    assert.ok(schema.required.includes('年租金')&&schema.required.includes('月租金'));
    return {年租金:'79200',月租金:'',付款周期:'年付',signed:true,confirm:true};
  });
  assert.deepEqual(result.values,{basis:'年租',price:'79200',cycle:'年付'});
  const monthly=await recognize('每月租金6600元，年付',async()=>({月租金:'6600',付款周期:'年付'}));
  assert.deepEqual(monthly.values,{basis:'月租',price:'6600',cycle:'年付'});
  const conflict=await recognize(example,async()=>({年租金:'79200',月租金:'6600',付款周期:'年付'}));
  assert.deepEqual(conflict.values,{cycle:'年付'});
  for(const bad of [null,[],{},'invalid',{signed:true}])
    await assert.rejects(recognize(example,async()=>bad));
});

test('空配置、缺少模型、非加密远端或含凭据的网址不发起请求',async()=>{
  let calls=0;
  for(const settings of [{},{YL_AI_TOKEN:'demo'},{YL_AI_URL:'https://example.invalid'},
    {YL_AI_URL:'http://example.invalid',YL_AI_MODEL:'demo'},
    {YL_AI_URL:'https://sample@example.invalid',YL_AI_MODEL:'demo'}]){
    assert.deepEqual(contractProviders(settings,'/missing-adapter',()=>calls++),{});
  }
  assert.equal(calls,0);
  const local=contractProviders({YL_AI_URL:'http://localhost/',YL_AI_MODEL:'demo'},null,async(url,opts)=>{
    assert.equal(opts.redirect,'error');assert.ok(!opts.headers.Authorization);
    return Response.json({choices:[{finish_reason:'stop',message:{content:'{"店铺名":"春山茶坊"}'}}]});
  });
  assert.deepEqual((await local.ai(example)).values,{tenant:f.tenant});
  assert.equal(local.remote,undefined);
});

test('未启用 AI 时可离线提取，页面不请求模型，服务端拒绝转发摘录',async t=>{
  const server=preview(createChannel({env:{}}),{contractTools:{}});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/yl-leasing/';
  const page=await (await fetch(base)).text();
  const token=page.match(/name="yl-contract" content="([^"]+)" data-offline="1"/)[1];
  for(const provider of ['local','remote']){
    const r=await fetch(base+'api/contract',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'X-YL-Contract':token},
      body:JSON.stringify({provider,text:example})});
    assert.equal(r.status,403);
  }
});

test('AI 请求只使用服务端配置，静态文件、识别结果与错误不含连接信息',async t=>{
  const seen=[];
  const env={YL_AI_URL:'https://example.invalid/terms',YL_AI_MODEL:'fixture-model',YL_AI_TOKEN:'fixture-token'};
  const tools=contractProviders(env,null,async(url,opts)=>{
    const body=JSON.parse(opts.body),text=body.messages.at(-1).content;
    seen.push({url:String(url),redirect:opts.redirect,auth:opts.headers.Authorization,model:body.model,text});
    if(text==='错误测试')throw Error(env.YL_AI_TOKEN+text);
    if(text==='失败测试')return new Response(env.YL_AI_TOKEN,{status:500});
    const details={店铺名:f.tenant,承租人:env.YL_AI_TOKEN,合同编号:env.YL_AI_URL,签章:env.YL_AI_MODEL,signed:true};
    return Response.json({model:env.YL_AI_MODEL,choices:[{finish_reason:text==='截断测试'?'length':'stop',
      message:{content:JSON.stringify(details)}}]});
  });
  const server=preview(createChannel({env:{}}),{contractTools:{...tools,scan:async()=>({text:'扫描结果',extra:env.YL_AI_TOKEN})}});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/yl-leasing/';
  const page=await (await fetch(base)).text();
  const token=page.match(/name="yl-contract" content="([^"]+)" data-remote="1"/)[1];
  const leaks=/example\.invalid|fixture-model|fixture-token|YL_AI_|data\.model|Authorization/i;
  for(const file of ['','contract-reader.js','contract-assistant.js','app.js']){
    const result=await fetch(base+file);
    assert.doesNotMatch(await result.text(),leaks);
  }
  for(const file of ['scripts/contract-reader.mjs','contract-adapter.cjs','.env','private/contract-adapter.cjs']){
    assert.equal((await fetch(base+file)).status,404);
  }
  const post=(data,extra={})=>fetch(base+'api/contract',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'X-YL-Contract':token,...extra},
    body:typeof data==='string'?data:JSON.stringify(data)});
  const req={provider:'remote',text:example};
  assert.equal((await post(req,{Origin:'null'})).status,403);
  assert.equal((await post({...req,provider:'other'})).status,400);
  assert.equal((await post({text:example})).status,403);
  assert.deepEqual(await (await post('%PDF-test',{'Content-Type':'application/octet-stream'})).json(),{text:'扫描结果'});
  assert.deepEqual(seen,[]);
  const result=await post({...req,url:'https://other.invalid/',model:'other'});
  assert.deepEqual(await result.json(),{values:{tenant:f.tenant},provider:'remote'});
  assert.deepEqual(seen,[{url:env.YL_AI_URL,redirect:'error',auth:'Bearer '+env.YL_AI_TOKEN,model:env.YL_AI_MODEL,text:example.replace('79,200','79200')}]);
  for(const text of ['失败测试','错误测试','截断测试']){
    const failed=await post({...req,text});
    assert.equal(failed.status,502);
    const message=await failed.text();
    assert.doesNotMatch(message,leaks);assert.ok(!message.includes(text));
  }
});
