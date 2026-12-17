import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,renameSync,unlinkSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,dirname} from 'node:path';
import {parseEnv} from 'node:util';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';
import {createChannel} from './feishu.mjs';
import {preview} from './serve.mjs';

const configFile=join(homedir(),'.config','yl-leasing','feishu.env');
const url='http://127.0.0.1:8520/yl-leasing/';
const keys=['FEISHU_GROUP','FEISHU_WEBHOOK','FEISHU_SIGN_SECRET','FEISHU_APP_ID','FEISHU_APP_SECRET','FEISHU_BASE_TOKEN','FEISHU_TABLE_ID'];
class SetupError extends Error{}
export function tableFromUrl(value){
  let link;
  try{link=new URL(value.trim())}catch{throw new SetupError('请粘贴浏览器中目标多维表格的完整网址。')}
  const id=link.pathname.match(/^\/base\/([a-zA-Z0-9_-]+)\/?$/)?.[1];
  const table=link.searchParams.get('table');
  if(link.protocol!=='https:'||!link.hostname.endsWith('.feishu.cn')||!id||!/^tbl[a-zA-Z0-9_-]+$/.test(table||'')){
    throw new SetupError('请打开云空间内的独立多维表格，选中推送记录数据表，再复制带 /base/ 和 table=tbl… 的网址。知识库 /wiki/ 链接和普通电子表格不适用。');
  }
  return {FEISHU_BASE_TOKEN:id,FEISHU_TABLE_ID:table};
}
function read(file){
  try{return readFileSync(file,'utf8')}
  catch(err){if(err.code==='ENOENT')return '';throw new SetupError('配置文件无法读取，请检查本机文件权限。')}
}
export function saveSettings(env,file=configFile){
  const raw=keys.map(k=>{
    const value=env[k]??'';
    if(/[\x00-\x1f'\x7f]/.test(value))throw new SetupError('设置不能含换行、单引号或控制字符。');
    return k+"='"+value+"'";
  }).join('\n')+'\n';
  const parsed=parseEnv(raw);
  if(!createChannel({env:parsed}).config.enabled&&!waitingForRobot(parsed))throw new SetupError('配置不完整，未保存。');
  mkdirSync(dirname(file),{recursive:true,mode:0o700});
  const temp=file+'.'+randomUUID();
  writeFileSync(temp,raw,{mode:0o600,flag:'wx'});
  try{renameSync(temp,file)}catch(err){unlinkSync(temp);throw err}
}
function waitingForRobot(env){
  return !!(env.FEISHU_GROUP?.trim()&&!env.FEISHU_WEBHOOK&&!env.FEISHU_SIGN_SECRET&&
    /^cli_[a-zA-Z0-9_-]+$/.test(env.FEISHU_APP_ID||'')&&env.FEISHU_APP_SECRET?.trim()&&
    /^[a-zA-Z0-9_-]+$/.test(env.FEISHU_BASE_TOKEN||'')&&/^tbl[a-zA-Z0-9_-]+$/.test(env.FEISHU_TABLE_ID||''));
}
export function settingsSource(file=configFile){
  let last,channel;
  return ()=>{
    let raw;
    try{raw=read(file)}catch{raw=''}
    if(raw!==last){
      last=raw;
      try{channel=createChannel({env:parseEnv(raw)})}catch{channel=createChannel({env:{}})}
    }
    return channel;
  };
}

// 通过系统对话框取值，敏感输入仅通过子进程管道返回，不出现在命令行或终端历史里。
export const dialogScript=`on run argv
  set promptText to item 1 of argv
  set wizardInput to item 2 of argv
  set heading to "基于 AI 与 5D 空间可视化的商业街运营管理平台 · 飞书配置"
  activate
  if wizardInput is "secret" then
    return text returned of (display dialog promptText with title heading default answer "" with hidden answer)
  else if wizardInput is "text" then
    return text returned of (display dialog promptText with title heading default answer "")
  else
    set choices to items 3 thru -1 of argv
    return button returned of (display dialog promptText with title heading buttons choices default button (count choices) cancel button 1)
  end if
end run`;
function ask(prompt,kind='text',...buttons){
  try{
    return execFileSync('/usr/bin/osascript',['-e',dialogScript,prompt,kind,...buttons],{
      encoding:'utf8',stdio:['ignore','pipe','pipe']
    }).trim();
  }catch(err){
    if(String(err.stderr).includes('-128'))return null;
    throw new SetupError('无法打开系统对话框，请在 Mac 的访达中双击启动。');
  }
}
export async function wizard(prompt=ask,file=configFile,request=fetch){
  const raw=read(file);
  const old=parseEnv(raw);
  const existing=createChannel({env:old,request});
  const choose=(msg,...labels)=>prompt(msg,'choice','取消',...labels);
  if(existing.config.enabled){
    const action=choose('本机已配置接收群「'+existing.config.group+'」。'+(existing.config.table?'已配置飞书多维表格。':'当前使用本地记录。')+'\n启动或检查均不会发送群消息。','修改配置',existing.config.table?'检查并启动':'直接启动');
    if(!action)return false;
    if(action==='直接启动')return true;
    if(action==='检查并启动'){
      const check=await existing.checkTable();
      return !!choose(check.message,check.ok?'启动':'仍按原配置启动');
    }
  }
  let resume=false;
  if(waitingForRobot(old)){
    const next=choose('多维表格已配置。为「'+old.FEISHU_GROUP+'」补充机器人地址和签名密钥即可。配置过程不发消息、不写表。','重新配置','补充机器人');
    if(!next)return false;
    resume=next==='补充机器人';
  }
  const mode=resume?'同步多维表格':choose('选择推送后在哪里留存记录。\n两种方式均保留本地记录。写入飞书表格还需自建应用和表格链接。\n\n整个配置过程不发群消息、不写表。','仅本地记录','同步多维表格');
  if(!mode)return false;
  const env=resume?{...old}:{};
  const reuse=existing.config.enabled?choose('是否沿用「'+old.FEISHU_GROUP+'」的机器人设置？','更换机器人','沿用'):'更换机器人';
  if(!reuse)return false;
  if(reuse==='沿用'){
    for(const k of keys.slice(0,3))env[k]=old[k];
  }else{
    if(!resume)env.FEISHU_GROUP=prompt('填写飞书接收群名称，仅作显示。实际收件群取决于下一步的 Webhook。');
    if(env.FEISHU_GROUP===null)return false;
    if(!env.FEISHU_GROUP)throw new SetupError('请填写接收群名。');
    env.FEISHU_WEBHOOK=prompt('粘贴这个群的自定义机器人 Webhook 地址。输入会隐藏。','secret');
    if(env.FEISHU_WEBHOOK===null)return false;
    if(!createChannel({env}).config.enabled)throw new SetupError('地址格式不正确，应为 https://open.feishu.cn/open-apis/bot/v2/hook/ 开头的完整地址。');
    env.FEISHU_SIGN_SECRET=prompt('如果机器人启用了签名校验，粘贴签名密钥。只启用关键词时留空。','secret');
    if(env.FEISHU_SIGN_SECRET===null)return false;
  }
  let outcome='已检查机器人地址格式，未验证送达。推送后仅在本机留存。';
  if(mode==='同步多维表格'&&!resume){
    const link=prompt('粘贴独立多维表格的网址，包含 /base/ 和 table=tbl… 。将自动提取表格与数据表编号。','secret');
    if(link===null)return false;
    Object.assign(env,tableFromUrl(link));
    env.FEISHU_APP_ID=prompt('填写企业自建应用的 App ID，在「凭证与基础信息」中查找。');
    if(env.FEISHU_APP_ID===null)return false;
    if(!/^cli_[a-zA-Z0-9_-]+$/.test(env.FEISHU_APP_ID))throw new SetupError('请核对自建应用的 App ID，应以 cli_ 开头。');
    env.FEISHU_APP_SECRET=prompt('粘贴同一应用的 App Secret。下一步只向飞书申请访问令牌并读取表头，不会发消息或写表。','secret');
    if(env.FEISHU_APP_SECRET===null)return false;
    if(!env.FEISHU_APP_SECRET)throw new SetupError('请填写 App Secret。');
  }
  if(mode==='同步多维表格'){
    const channel=createChannel({env,request});
    for(;;){
      const checked=await channel.checkTable();
      if(checked.ok){outcome=checked.message;break}
      if(!choose(checked.message+'\n可先在飞书中修正，再重新检查。取消会放弃本次修改。','重新检查'))return false;
    }
  }
  if(!choose('接收群「'+env.FEISHU_GROUP+'」\n'+outcome+'\n\n配置保存在 ~/.config/yl-leasing/feishu.env。'+(raw?'保存会替换原配置。':''),'保存并启动'))return false;
  saveSettings(env,file);
  return true;
}

async function start(open){
  const server=preview(settingsSource(),{local:true});
  try{
    server.listen(8520,'127.0.0.1');
    await once(server,'listening');
    console.log('基于 AI 与 5D 空间可视化的商业街运营管理平台\n预览已启动。保持这个终端窗口打开，按 Control + C 可停止。');
  }catch(err){
    if(err.code!=='EADDRINUSE')throw err;
    const response=await fetch(url,{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(2500)});
    if(response.headers.get('x-yl-local-setup')!=='1')throw new SetupError('8520 端口已有其他服务。请先停止原预览再双击启动。');
    console.log('本机预览正在运行，刷新页面即可使用当前配置。');
  }
  console.log(url);
  if(open)execFileSync('/usr/bin/open',[url]);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    if(process.argv.includes('--preview'))await start(false);
    else if(await wizard())await start(true);
    else console.log('已取消，原配置保持不变。');
  }catch(err){
    const message=err instanceof SetupError?err.message:'无法完成配置或启动，请检查文件权限和 8520 端口。';
    console.error(message);
    if(!process.argv.includes('--preview'))ask(message,'choice','关闭','知道了');
    process.exitCode=1;
  }
}
