// 本机预览和离线副本共用同一份只读位置清单。原始清单和生成页均放在 Git 忽略目录。
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import L from '../domain.js';

const local=new URL('../private/',import.meta.url);
export function embedShops(html,rows){
  L.localSeed(rows);
  const json=JSON.stringify(rows).replaceAll('<','\\u003c');
  const version=createHash('sha256').update(json).digest('hex').slice(0,16);
  return html.replace('</head>',()=>'<script id="local-shops" type="application/json" data-version="'+version+'">'+json+'</script></head>');
}
export async function localPage(html,offline=false){
  let data;
  try{data=await readFile(new URL('shops.json',local),'utf8')}
  catch(err){if(err.code==='ENOENT'&&!offline)return html;throw err}
  if(offline)html=html.replace('<head>','<head>\n  <base href="../">');
  return embedShops(html,JSON.parse(data));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const page=await localPage(await readFile(new URL('../index.html',import.meta.url),'utf8'),true);
  await writeFile(new URL('永联商业街.html',local),page,{mode:0o600});
  console.log('本机街区已生成，双击 private/永联商业街.html 可离线打开。');
}
