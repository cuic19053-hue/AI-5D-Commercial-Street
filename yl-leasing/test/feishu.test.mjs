import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import {tmpdir} from 'node:os';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {once} from 'node:events';
import {createChannel} from '../scripts/feishu.mjs';
import {preview} from '../scripts/serve.mjs';
import S from '../timeline.js';
import F from '../feishu-report.js';
import L from '../domain.js';

const env={FEISHU_WEBHOOK:'https://open.feishu.cn/open-apis/bot/v2/hook/test-only',FEISHU_SIGN_SECRET:'demo-sign',
  FEISHU_GROUP:'演示群',FEISHU_APP_ID:'test-app',FEISHU_APP_SECRET:'test-password',FEISHU_BASE_TOKEN:'baseTest',FEISHU_TABLE_ID:'tblTest'};
const sample=()=>({action:'send',confirm:true,id:randomUUID(),dataset:'full',role:'财务',date:L.DAY,street:'北街',
  content:S.digest(S.snapshot(L.fullSeed(),L.DAY,'财务','北街'))});
const ok=body=>Response.json({code:0,...body});
function fake(t,overrides={}){
  const dir=mkdtempSync(join(tmpdir(),'yl-push-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const calls=[];
  const request=async(url,options)=>{
    const key=url===env.FEISHU_WEBHOOK?'hook':url.endsWith('/auth/v3/tenant_access_token/internal')?'auth':'table';
    calls.push({key,url,...options,body:JSON.parse(options.body)});
    if(overrides[key])return overrides[key]();
    if(key==='auth')return ok({tenant_access_token:'temporary'});
    if(key==='table')return ok({data:{record:{record_id:'rec-test'}}});
    return ok();
  };
  const open=(config=env)=>createChannel({dir,request,env:config});
  return {calls,open,handle:open().handle};
}
test('管理层预览中的续租与收租清单完整保留在模拟机器人正文和表格快照中',async t=>{
  const {calls,handle}=fake(t);
  const content=S.digest(S.snapshot(L.seed(),L.DAY));
  await handle({action:'send',confirm:true,id:randomUUID(),dataset:'demo',role:'管理层',date:L.DAY,street:'全街',content});
  assert.match(content,/待续租 · 6 铺[\s\S]*A-101｜江南食集｜禾川餐饮管理部/);
  assert.match(content,/待收租金 · 3 铺[\s\S]*C-104｜米仓食堂｜丰禾餐饮管理部｜¥7,000/);
  assert.equal(calls.find(c=>c.key==='hook').body.content.text,content);
  assert.equal(calls.find(c=>c.key==='table').body.fields.简报内容,content);
});
test('机器人签名、业务成功回执、表格内容和按账套隔离的记录，重启后不重复发送',async t=>{
  const {calls,open,handle}=fake(t),data=sample();
  const receipt=await handle(data);
  assert.equal(receipt.status,'已推送');
  assert.equal(receipt.recordId,'rec-test');
  assert.deepEqual(calls.map(c=>c.key),['hook','auth','table']);
  const [hook,auth,table]=calls;
  assert.equal(hook.body.sign,createHmac('sha256',hook.body.timestamp+'\n'+env.FEISHU_SIGN_SECRET).digest('base64'));
  assert.deepEqual(hook.body.content,{text:data.content});
  assert.equal(auth.body.app_id,env.FEISHU_APP_ID);
  assert.equal(table.headers.Authorization,'Bearer temporary');
  assert.equal(table.url,'https://open.feishu.cn/open-apis/bitable/v1/apps/baseTest/tables/tblTest/records?client_token='+data.id);
  assert.equal(table.body.fields.推送编号,data.id);
  assert.equal(table.body.fields.简报内容,data.content);
  assert.equal(table.body.fields.接收群,'演示群');
  assert.deepEqual(await open().handle(data),receipt);
  assert.deepEqual(await handle({action:'history',dataset:'full'}),[receipt]);
  assert.deepEqual(await handle({action:'history',dataset:'streets'}),[]);
  await assert.rejects(handle({...data,content:data.content+'变化'}));
  assert.equal(calls.length,3);
});
test('推送成功但写表失败，补写沿用相同编号且不重推，不跨表或跨群补写',async t=>{
  let first=true;
  const {handle,calls,open}=fake(t,{table:()=>{
    if(first){first=false;return ok({code:1254045})}
    return ok({data:{record:{record_id:'rec-retry'}}});
  }});
  const data=sample(),sync={...data,action:'sync'};
  const row=await handle(data);
  assert.equal(row.status,'已推送');
  assert.equal(row.sheet,'待补写');
  assert.ok(row.retry);
  await assert.rejects(open({...env,FEISHU_TABLE_ID:'other'}).handle(sync));
  assert.equal((await open().handle(sync)).sheet,'已写入');
  await assert.rejects(handle(sync));
  assert.deepEqual(calls.map(c=>c.key),['hook','auth','table','auth','table']);
  assert.equal(calls[2].url,calls[4].url);
});
test('机器人明确拒绝、超时或返回异常均不能当成成功，禁止盲目重发',async t=>{
  for(const [status,hook] of [['推送失败',()=>ok({code:19022})],['待核实',()=>{throw Error('timeout')}],['待核实',()=>Response.json({})]]){
    const {calls,handle}=fake(t,{hook}),data=sample();
    assert.equal((await handle(data)).status,status);
    assert.equal((await handle(data)).status,status);
    await assert.rejects(handle({...data,action:'sync'}));
    assert.equal(calls.length,1);
  }
});
test('未确认、配置不完整、越界及超大内容均不发出请求',async t=>{
  const {open,handle,calls}=fake(t),data=sample();
  for(const patch of [{confirm:false},{id:'bad'},{content:'任意文本'},{content:data.content+'<at id=all>'},{content:data.content+'甲'.repeat(8000)},{dataset:'unknown'}]){
    await assert.rejects(handle({...data,...patch}));
  }
  for(const conf of [{},{...env,FEISHU_TABLE_ID:''},{...env,FEISHU_WEBHOOK:'https://example.org'}]){
    const channel=open(conf);
    assert.equal(channel.config.enabled,false);
    await assert.rejects(channel.handle(data));
  }
  assert.equal(calls.length,0);
  assert.equal((await open({FEISHU_WEBHOOK:env.FEISHU_WEBHOOK,FEISHU_GROUP:'演示群'}).handle(data)).sheet,'仅本地');
  assert.equal(calls.length,1);
});
test('本机服务不暴露秘钥和日志文件，限制来源，浏览器只提交确认的简报',async t=>{
  const {open,calls}=fake(t);
  const server=preview(open());
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port,url=origin+'/yl-leasing/';
  const index=await (await fetch(url)).text();
  assert.doesNotMatch(index,/test-password|demo-sign|test-only|tblTest|baseTest/);
  const {csrf}=JSON.parse(decodeURIComponent(index.match(/name="yl-feishu" content="([^"]+)/)[1]));
  const data=sample(),body=JSON.stringify(data);
  const headers={'Content-Type':'application/json','X-YL-Token':csrf,Origin:origin};
  const send=h=>fetch(url+'api/feishu',{method:'POST',body,headers:h});
  assert.equal((await send({...headers,Origin:'https://example.org'})).status,403);
  assert.equal((await send({...headers,'X-YL-Token':''})).status,403);
  assert.equal(calls.length,0);
  assert.equal((await (await send(headers)).json()).recordId,'rec-test');
  for(const file of ['.env','scripts/feishu.mjs','private/feishu/full/'+data.id+'.json']){
    assert.equal((await fetch(url+file)).status,404);
  }
});

test('原生表格按列名绑定，管理层九个铺位与多维表格逐行一致，重放不再发群',async t=>{
  const {calls,handle,open}=fake(t);
  const report=F.prepare(S.snapshot(L.seed(),L.DAY),{includeOther:false});
  const data={action:'send',id:randomUUID(),confirm:true,dataset:'demo',date:L.DAY,role:'管理层',street:'全街',report};
  const r=await handle(data),hook=calls[0].body,log=calls[2].body.fields.简报内容;
  assert.equal(hook.msg_type,'interactive');
  assert.equal(hook.card.schema,'2.0');
  assert.equal(hook.card.header.title.content,report.title);
  assert.equal(hook.sign,createHmac('sha256',hook.timestamp+'\n'+env.FEISHU_SIGN_SECRET).digest('base64'));
  const tables=hook.card.body.elements.filter(e=>e.tag==='table');
  assert.deepEqual(tables.map(t=>t.rows.length),[6,3,6]);
  assert.deepEqual(tables[1].rows[1],{unit:'A-103',shop:'栖岸咖啡',lessee:'澄桥咖啡经营部',rent:'¥10,500'});
  assert.equal(tables[1].columns.at(-1).horizontal_align,'right');
  for(const [i,table] of tables.entries()){
    assert.equal(table.row_height,'auto');
    assert.equal(table.freeze_first_column,true);
    assert.equal(table.page_size,10);
    assert.deepEqual(table.columns.map(c=>c.display_name),report.tables[i].columns);
    for(const [j,row] of table.rows.entries()){
      const cells=table.columns.map(c=>row[c.name]);
      assert.deepEqual(cells,report.tables[i].rows[j]);
      assert.ok(log.split('\n').some(line=>cells.every(value=>line.includes(value))));
    }
  }
  assert.equal(log,r.content);
  assert.match(log,/未收租金 · ¥32,000\n未收物业费及推广费 · ¥4,200\n未收款合计 · ¥36,200/);
  assert.doesNotMatch(log,/[│┌┬─]/);
  assert.deepEqual(await open().handle(data),r);
  assert.equal(calls.length,3);
});
test('拒绝列数不匹配、伪造归档和非纯文本单元格，无法注入卡片组件',async t=>{
  const {handle,calls}=fake(t);
  const report=F.prepare(S.snapshot(L.seed(),L.DAY));
  const data={action:'send',id:randomUUID(),confirm:true,dataset:'demo',date:L.DAY,role:'管理层',street:'全街',report};
  await assert.rejects(handle({...data,content:'与表格不一致'}));
  for(const cell of [{tag:'button'},'<at id=all>','商户\n换行']){
    const bad=structuredClone(data);
    bad.report.tables[0].rows[0][1]=cell;
    await assert.rejects(handle(bad));
  }
  report.tables[0].rows[0].pop();
  await assert.rejects(handle(data));
  assert.equal(calls.length,0);
});
test('表格分岗，混合日期逐行显示，长简报每个分组保留完整行并标明节选',()=>{
  const db=L.seed();
  L.current(db,'A-101').end='2027-01-10';
  L.bill(db,'A-103').due='2026-12-15';
  L.receive(db,'B-103',14500,'RENT-ONLY',L.DAY);
  const leasing=F.prepare(S.snapshot(db,L.DAY,'招商')),finance=F.prepare(S.snapshot(db,L.DAY,'财务'));
  assert.doesNotMatch(F.archive(leasing),/¥|欠缴|未收租金/);
  assert.equal(leasing.tables[0].columns.at(-1),'合同到期日');
  assert.equal(leasing.tables[0].rows.find(r=>r[0]==='A-101').at(-1),'2027-01-10');
  assert.doesNotMatch(F.archive(finance),/待续租/);
  assert.equal(finance.tables[0].rows.find(r=>r[0]==='A-103').at(-1),'2026-12-15 · 当日到期');
  assert.equal(finance.tables[1].rows[0][0],'B-103');
  assert.match(finance.tables[1].title,/仅余其他费用/);
  for(const seed of [L.fullSeed,L.directorySeed]){
    for(const day of ['2026-12-01',L.DAY]){
      const r=F.prepare(S.snapshot(seed(),day));
      assert.ok(Buffer.byteLength(JSON.stringify(F.card(r)))<=19500);
      assert.ok(r.tables.length<=5);
      if(day==='2026-12-01'){
        assert.match(r.source,/明细节选/);
        assert.ok(r.tables.some(t=>t.note.includes('展示 ')));
      }
      for(const t of r.tables)assert.ok(t.rows.length&&t.rows.every(row=>row.length===t.columns.length));
    }
  }
});

test('南北两街 249 铺使用百分比列宽，130 行明细与各街分项完整对应',()=>{
  const s=S.snapshot(L.fullSeed(),L.DAY);
  const report=F.prepare(s),before=structuredClone(report),card=F.card(report);
  const tables=card.body.elements.filter(e=>e.tag==='table');
  assert.deepEqual(tables.map(t=>t.rows.length),[93,37,8]);
  assert.deepEqual(tables.map(t=>Math.ceil(t.rows.length/t.page_size)),[10,4,1]);
  assert.deepEqual(tables[0].columns.map(c=>c.display_name),['商铺名 / 铺位','承租人','到期日']);
  assert.deepEqual(tables[1].columns.map(c=>c.display_name),['商铺名 / 铺位','承租人','未收租金']);
  assert.equal(tables[1].columns.at(-1).horizontal_align,'right');
  assert.equal(card.config.width_mode,'fill');
  assert.ok(card.config.style.text_size['brief-heading'].mobile);
  assert.ok(card.config.style.text_size['brief-heading'].pc);
  for(const t of tables){
    assert.ok(t.columns.every(c=>c.width.endsWith('%')));
    assert.equal(t.columns.reduce((sum,c)=>sum+parseInt(c.width,10),0),100);
    assert.equal(t.row_height,'auto');
  }
  for(const [i,list] of [s.expiring,s.overdue].entries()){
    for(const [j,x] of list.entries()){
      const row=tables[i].rows[j];
      assert.equal(row.store,x.active.tenant+'\n'+x.id+' '+x.address);
      assert.equal(row.lessee,x.active.lessee);
      if(i===0)assert.equal(row.expiry,x.active.end+(x.pending?' · 跟进报价':''));
      else assert.equal(row.rent,S.price(x.rentBalance));
    }
  }
  assert.deepEqual(report,before);
  const archive=F.archive(report);
  assert.match(archive,/南街 31 铺 · 北街 62 铺/);
  assert.match(archive,/南街 24 铺 ¥105,560 · 北街 13 铺 ¥73,660/);
  assert.match(archive,/重叠 14 铺，去重后共 116 铺/);
  assert.equal(archive.split('\n').filter(line=>line.startsWith('铺位 ')).length,130);
  assert.doesNotMatch(archive,/节选/);
  assert.ok(Buffer.byteLength(JSON.stringify(card))<=19500);
  const south=F.archive(F.prepare(S.snapshot(L.fullSeed(),L.DAY,'管理层','南街')));
  assert.doesNotMatch(south,/北街|249 铺/);
});

test('财务和混合应缴日压缩到三列仍有独立金额标签，保留真实商铺名和地址',()=>{
  const db=L.fullSeed();
  const id='N-012';
  L.bill(db,id).due='2026-12-15';
  const r=F.prepare(S.snapshot(db,L.DAY,'财务'));
  const t=F.table(r.tables[0]);
  const row=t.rows.find(x=>x.store.includes(id));
  assert.equal(t.columns.length,3);
  assert.equal(row.store,'半夏食集\nN-012 北街7幢3号');
  assert.equal(row.lessee,'禾庭餐饮管理部');
  assert.equal(row.charges,'未收租金\n¥11,500\n账单余额\n¥12,600\n应缴日及状态\n2026-12-15 · 当日到期');
});
