import {createHash,createHmac} from 'node:crypto';
import {mkdirSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import S from '../timeline.js';
import F from '../feishu-report.js';

const base='https://open.feishu.cn/open-apis';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const datasets={full:'全街完整版',streets:'南北街原档',demo:'16 铺合成'};
const fingerprint=value=>createHash('sha256').update(value).digest('hex');
const root=fileURLToPath(new URL('../private/feishu/',import.meta.url));
class Refused extends Error{}
export const pushColumns=['推送编号','推送时间','账套','业务日期','街道','岗位','接收群','推送状态','简报内容'];
async function authorize(request,app,password){
  const auth=await post(request,base+'/auth/v3/tenant_access_token/internal',{app_id:app,app_secret:password});
  if(!auth.tenant_access_token)throw Error('未取得应用授权');
  return auth.tenant_access_token;
}
async function post(request,url,body,token){
  const headers={'Content-Type':'application/json; charset=utf-8'};
  if(token)headers.Authorization='Bearer '+token;
  const response=await request(url,{method:'POST',redirect:'error',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(9000)});
  const result=await response.json();
  const code=result.code??result.StatusCode;
  if(Number.isInteger(code)&&code!==0)throw new Refused('飞书返回错误码 '+code);
  if(!response.ok||code!==0)throw Error('未收到有效回执');
  return result;
}

export function createChannel({env=process.env,request=fetch,dir=root}={}){
  const {FEISHU_WEBHOOK:hook,FEISHU_SIGN_SECRET:secret,FEISHU_GROUP:group,
    FEISHU_APP_ID:app,FEISHU_APP_SECRET:password,FEISHU_BASE_TOKEN:baseToken,FEISHU_TABLE_ID:tableId}=env;
  const table=!!(app&&password&&baseToken&&tableId);
  const partial=[app,password,baseToken,tableId].some(Boolean)&&!table;
  const validTable=table&&[baseToken,tableId].every(v=>/^[a-zA-Z0-9_-]+$/.test(v));
  const enabled=!!(group?.trim()&&/^https:\/\/open\.feishu\.cn\/open-apis\/bot\/v2\/hook\/[a-zA-Z0-9_-]+$/.test(hook)&&!partial&&
    (!table||validTable));
  const config={enabled,group:enabled?group:'',table,partial};
  const tableUrl=base+'/bitable/v1/apps/'+baseToken+'/tables/'+tableId;
  // 仅在本机配置向导中调用。只获取令牌和字段列表，不向群或表写入测试数据。
  async function checkTable(){
    if(!validTable)return {ok:false,message:'请先填完多维表格配置。'};
    let step='获取应用凭证失败，请核对 App ID 与 App Secret';
    try{
      const token=await authorize(request,app,password);
      step='读取字段失败，请核对表格链接、获取字段信息权限，以及目标表的文档应用授权';
      const columns=new Map();
      let cursor='';
      do{
        const url=new URL(tableUrl+'/fields');
        url.searchParams.set('page_size','100');
        if(cursor)url.searchParams.set('page_token',cursor);
        const response=await request(url.href,{method:'GET',headers:{Authorization:'Bearer '+token},
          redirect:'error',signal:AbortSignal.timeout(9000)});
        const result=await response.json();
        if(!response.ok||result.code!==0||!Array.isArray(result.data?.items)){
          if(Number.isInteger(result.code)&&result.code!==0)throw new Refused('飞书错误码 '+result.code);
          throw Error();
        }
        for(const f of result.data.items)columns.set(f.field_name,f.type);
        const next=result.data.has_more?result.data.page_token:'';
        if(result.data.has_more&&(!next||cursor===next))throw Error();
        cursor=next;
      }while(cursor&&columns.size<1000);
      const missing=pushColumns.filter(k=>!columns.has(k));
      const wrong=pushColumns.filter(k=>columns.has(k)&&columns.get(k)!==1);
      const problems=[missing.length?'缺少列 '+missing.join('、'):'',wrong.length?'请改为文本列 '+wrong.join('、'):''].filter(Boolean);
      return {ok:!problems.length,message:problems.join('。')||'已验证应用凭证，目标表的九个文本字段均匹配。未验证机器人送达及写入权限。'};
    }catch(err){return {ok:false,message:step+(err instanceof Refused?'（'+err.message+'）':'，并检查网络连接。')}}
  }
  const destination=fingerprint([hook,baseToken,tableId].join('|'));
  const pending=new Set();
  const folder=dataset=>join(dir,dataset);
  const file=r=>join(folder(r.dataset),r.id+'.json');
  function save(r){
    const path=file(r);
    writeFileSync(path+'.tmp',JSON.stringify(r),{mode:0o600});
    renameSync(path+'.tmp',path);
  }
  function read(dataset,id){
    try{return JSON.parse(readFileSync(file({dataset,id}),'utf8'))}
    catch(err){if(err.code!=='ENOENT')throw err;return null}
  }
  const result=({target,...r})=>({...r,retry:enabled&&table&&r.status==='已推送'&&r.sheet==='待补写'&&target===destination});
  async function writeTable(r){
    const token=await authorize(request,app,password);
    const values=[r.id,r.time,datasets[r.dataset],r.date,r.street,r.role,r.group,r.status,r.content];
    const fields=Object.fromEntries(pushColumns.map((name,i)=>[name,values[i]]));
    const response=await post(request,tableUrl+'/records?client_token='+r.id,{fields},token);
    const recordId=response.data?.record?.record_id;
    if(!recordId)throw Error('未获得表格记录编号');
    return recordId;
  }
  async function sync(r){
    try{
      r.recordId=await writeTable(r);
      r.sheet='已写入';r.message='';
    }catch(err){
      r.sheet='待补写';r.message=err instanceof Refused?err.message:'表格未确认写入，请核对权限、字段和网络';
    }
    save(r);
    return result(r);
  }
  async function handle(data){
    const {action,dataset,id,role,street,date,report}=data;
    if(typeof dataset!=='string'||!Object.hasOwn(datasets,dataset))throw Error('账套无效');
    if(action==='history'){
      let names;
      try{names=readdirSync(folder(dataset))}catch(err){if(err.code==='ENOENT')return [];throw err}
      return names.filter(n=>n.endsWith('.json')&&uuid.test(n.slice(0,-5))).map(n=>result(read(dataset,n.slice(0,-5))))
        .sort((a,b)=>b.time.localeCompare(a.time));
    }
    if(!enabled||typeof id!=='string'||!uuid.test(id)||data.confirm!==true||!['send','sync'].includes(action))throw Error('无效推送请求');
    const prior=read(dataset,id);
    if(pending.has(id))throw Error('该推送正在处理');
    pending.add(id);
    try{
      if(action==='sync'){
        if(!prior||!result(prior).retry)throw Error('记录不能补写');
        return await sync(prior);
      }
      // 不接收客户端拼好的卡片。服务端由同一个报表对象生成群消息与归档文本。
      const content=report?F.archive(report):data.content;
      if(report&&data.content!==undefined&&data.content!==content)throw Error('简报与归档内容不一致');
      if(prior){
        if(prior.content!==content||prior.date!==date||prior.street!==street||prior.role!==role||
          JSON.stringify(prior.report)!==JSON.stringify(report))throw Error('推送编号冲突');
        return result(prior);
      }
      if(!S.ROLES.includes(role)||!['南街','北街','全街'].includes(street)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||
        S.shift(date,0)!==date||typeof content!=='string'||!content.startsWith('永联商业街｜'+role+'简报 · '+date+'（')||
        /<at\b/i.test(content))throw Error('简报格式无效');
      const payload=report?{msg_type:'interactive',card:F.card(report)}:{msg_type:'text',content:{text:content}};
      if(secret){
        payload.timestamp=String(Math.floor(Date.now()/1000));
        payload.sign=createHmac('sha256',payload.timestamp+'\n'+secret).digest('base64');
      }
      if(Buffer.byteLength(JSON.stringify(payload))>20000)throw Error('简报过长');
      const r={id,dataset,role,street,date,content,...(report?{report}:{}),group,time:new Date().toISOString(),target:destination,
        status:'待核实',sheet:'未写入',message:'未确认送达，请先核对群消息'};
      // 先落盘占用请求编号。网络超时或进程意外退出都不能自动再次发群。
      mkdirSync(folder(dataset),{recursive:true,mode:0o700});
      save(r);
      try{
        await post(request,hook,payload);
      }catch(err){
        if(err instanceof Refused){r.status='推送失败';r.message=err.message;save(r)}
        return result(r);
      }
      r.status='已推送';r.sheet=table?'待补写':'仅本地';r.message='';
      save(r);
      return table?await sync(r):result(r);
    }finally{pending.delete(id)}
  }
  return {config,handle,checkTable};
}
