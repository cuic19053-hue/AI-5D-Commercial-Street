import test from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {mkdtempSync,statSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {parseEnv} from 'node:util';
import {once} from 'node:events';
import {tableFromUrl,saveSettings,settingsSource,wizard} from '../scripts/feishu-setup.mjs';
import {createChannel,pushColumns} from '../scripts/feishu.mjs';
import {preview} from '../scripts/serve.mjs';

const sample={FEISHU_GROUP:'演示 A #1',FEISHU_WEBHOOK:'https://open.feishu.cn/open-apis/bot/v2/hook/fake-test',FEISHU_SIGN_SECRET:'fake-check'};
const url='https://example.feishu.cn/base/BASEID?view=ignored&table=tblDemo';
const app={FEISHU_APP_ID:'cli_demo',FEISHU_APP_SECRET:'test-app-secret',FEISHU_BASE_TOKEN:'BASEID',FEISHU_TABLE_ID:'tblDemo'};
const fields=pushColumns.map(field_name=>({field_name,type:1}));
function fileFor(t){
  const dir=mkdtempSync(join(tmpdir(),'yl-local-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return join(dir,'config','feishu.env');
}
function answer(...args){return ()=>{assert.ok(args.length);return args.shift()}}
function fake(calls,items=fields){
  return async(endpoint,opts)=>{
    calls.push([endpoint,opts.method]);
    if(endpoint.endsWith('/internal'))return Response.json({code:0,tenant_access_token:'temp'});
    if(!endpoint.includes('/fields?')||opts.method!=='GET')throw Error('unexpected write');
    assert.equal(opts.headers.Authorization,'Bearer temp');
    const page=new URL(endpoint).searchParams.has('page_token');
    return Response.json({code:0,data:page?{items:items.slice(4)}:{items:items.slice(0,4),has_more:true,page_token:'more'}});
  };
}
test('识别独立多维表链接，拒绝知识库、外站和缺少数据表的链接',()=>{
  assert.deepEqual(tableFromUrl(url),{FEISHU_BASE_TOKEN:'BASEID',FEISHU_TABLE_ID:'tblDemo'});
  for(const other of ['not a url',url.replace('/base/','/wiki/'),url.replace('feishu.cn','feishu.cn.example.org'),url.split('?')[0]])assert.throws(()=>tableFromUrl(other));
  assert.deepEqual(readFileSync(new URL('../examples/飞书推送记录表头.txt',import.meta.url),'utf8').trim().split('\t'),pushColumns);
});
test('本地向导只读检查九列，凭据不进入命令行，文件仅本人可读写',async t=>{
  const file=fileFor(t),calls=[];
  const prompts=answer('同步多维表格',sample.FEISHU_GROUP,sample.FEISHU_WEBHOOK,sample.FEISHU_SIGN_SECRET,url,app.FEISHU_APP_ID,app.FEISHU_APP_SECRET,'保存并启动');
  assert.equal(await wizard(prompts,file,fake(calls)),true);
  assert.deepEqual(calls.map(c=>c[1]),['POST','GET','GET']);
  assert.match(calls[0][0],/tenant_access_token\/internal$/);
  assert.match(calls[1][0],/BASEID\/tables\/tblDemo\/fields/);
  assert.deepEqual({...parseEnv(readFileSync(file,'utf8'))},{...sample,...app});
  assert.equal(statSync(file).mode&0o777,0o600);
  assert.equal(statSync(join(file,'..')).mode&0o777,0o700);
  assert.equal(await wizard(answer('修改配置','仅本地记录',null),file,fake(calls)),false);
  assert.equal(settingsSource(file)().config.table,true);
});
test('检查失败显示缺列和类型，取消不会写配置或调用机器人',async t=>{
  const file=fileFor(t),calls=[];
  const request=fake(calls,[...fields.slice(1,8),{field_name:'简报内容',type:2}]);
  const result=await createChannel({env:{...sample,...app},request}).checkTable();
  assert.equal(result.ok,false);
  assert.match(result.message,/缺少列 推送编号.*文本列 简报内容/);
  const prompts=answer('同步多维表格','测试',sample.FEISHU_WEBHOOK,'',url,app.FEISHU_APP_ID,app.FEISHU_APP_SECRET,null);
  assert.equal(await wizard(prompts,file,request),false);
  assert.equal(existsSync(file),false);
  assert.equal(calls.some(([endpoint])=>/\/hook\/|\/records/.test(endpoint)),false);
});
test('可先只读验证多维表格，补充机器人前禁止发送，取消保留进度',async t=>{
  const file=fileFor(t),calls=[],request=fake(calls);
  const draft={...app,FEISHU_GROUP:sample.FEISHU_GROUP};
  const channel=createChannel({env:draft,request});
  assert.equal(channel.config.enabled,false);
  assert.equal((await channel.checkTable()).ok,true);
  await assert.rejects(channel.handle({action:'send',confirm:true,dataset:'full',id:'22a82f74-f29c-4aac-835c-e72b56ce845a'}));
  for(const patch of [{FEISHU_WEBHOOK:'not-a-webhook'},{FEISHU_SIGN_SECRET:'orphan'},{FEISHU_TABLE_ID:'../wrong'}]){
    assert.throws(()=>saveSettings({...draft,...patch},file));
  }
  saveSettings(draft,file);
  const source=settingsSource(file);
  assert.equal(source().config.enabled,false);
  const raw=readFileSync(file,'utf8');
  assert.equal(await wizard(answer('补充机器人',null),file,request),false);
  assert.equal(readFileSync(file,'utf8'),raw);
  assert.equal(await wizard(answer('补充机器人',sample.FEISHU_WEBHOOK,sample.FEISHU_SIGN_SECRET,'保存并启动'),file,request),true);
  assert.equal(source().config.enabled,true);
  assert.deepEqual({...parseEnv(readFileSync(file,'utf8'))},{...sample,...app});
  assert.deepEqual(calls.map(c=>c[1]),['POST','GET','GET','POST','GET','GET']);
  assert.equal(calls.some(([endpoint])=>/\/hook\/|\/records/.test(endpoint)),false);
});
test('仅本地记录模式不请求飞书，切换接收群后旧页面令牌失效',async t=>{
  const file=fileFor(t),calls=[];
  const server=preview(settingsSource(file));
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const page=async()=>{
    const body=await (await fetch(origin+'/yl-leasing/')).text();
    assert.doesNotMatch(body,/fake-test|fake-check|test-app-secret/);
    return JSON.parse(decodeURIComponent(body.match(/name="yl-feishu" content="([^"]+)"/)[1]));
  };
  assert.equal((await page()).enabled,false);
  assert.equal(await wizard(answer('仅本地记录','测试',sample.FEISHU_WEBHOOK,'','保存并启动'),file,fake(calls)),true);
  assert.deepEqual(calls,[]);
  const cfg=await page();
  assert.equal(cfg.enabled,true);assert.equal(cfg.table,false);
  saveSettings(sample,file);
  const res=await fetch(origin+'/yl-leasing/api/feishu',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-YL-Token':cfg.csrf},body:JSON.stringify({action:'history',dataset:'full'})});
  assert.equal(res.status,403);
  assert.equal((await page()).group,sample.FEISHU_GROUP);
});
