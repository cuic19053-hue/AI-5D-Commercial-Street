// 本机预览和可选的飞书中转。静态资源白名单不包含服务端脚本、配置或推送日志。
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createChannel} from './feishu.mjs';
import {localPage} from './local-shops.mjs';
import {contractProviders,contractRequest} from './contract-reader.mjs';
const base=new URL('../',import.meta.url);
const assets=new Set(['index.html','style.css','street.css','presentation.css','elevation.svg','examples/south-aerial.jpg','examples/street-panorama.webp','examples/walkthrough-5d.mp4',
  'directory','domain','timeline','feishu-report','operations','footage','insights','vendor/three.min','vendor/street-assets','streetscape','frontage',
  'architecture','camera','scene','briefing','vendor/narration','presentation','street','map','push','app',
  'rent-plan','contract-reader','contract-import','vendor/contract/pdf','vendor/contract/ocr','contract-assistant','contract-assistant.css'].map(
    name=>/\.(html|css|svg|jpg|webp|mp4)$/.test(name)?name:name+'.js'));
const types={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',jpg:'image/jpeg',webp:'image/webp',mp4:'video/mp4'};
export function preview(source=createChannel(),{local=false,contractTools=local?contractProviders():{}}={}){
  const contractToken=randomUUID();
  const mode=contractTools.remote?' data-remote="1"':contractTools.ai?'':' data-offline="1"';
  const contractMeta='<meta name="yl-contract" content="'+contractToken+'"'+mode+'>';
  let channel,csrf,meta;
  return createServer(async(req,res)=>{
    const origin='127.0.0.1:'+req.socket.localPort;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    if(req.headers.host!==origin)return res.writeHead(403).end();
    const path=req.url.split('?')[0];
    if(path==='/yl-leasing/api/contract'){
      if(req.method!=='POST'||req.headers.origin!=='http://'+origin||req.headers['x-yl-contract']!==contractToken)
        return res.writeHead(403).end();
      return contractRequest(req,res,contractTools);
    }
    if(typeof source==='function')res.setHeader('X-YL-Local-Setup','1');
    if(['/yl-leasing/','/yl-leasing/index.html','/yl-leasing/api/feishu'].includes(path)){
      const current=typeof source==='function'?source():source;
      if(current!==channel){
        // 更换接收群或表格后拒绝旧页面的确认，刷新才能向新的目标推送。
        channel=current;
        csrf=randomUUID();
        meta='<meta name="yl-feishu" content="'+encodeURIComponent(JSON.stringify({...channel.config,csrf}))+'">';
      }
    }
    if(path==='/yl-leasing/api/feishu'){
      if(req.method!=='POST'||req.headers.origin!=='http://'+origin||req.headers['x-yl-token']!==csrf||
        req.headers['content-type']!=='application/json')return res.writeHead(403).end();
      try{
        let size=0;
        const chunks=[];
        for await(const part of req){
          size+=part.length;
          if(size>24000)return res.writeHead(413).end();
          chunks.push(part);
        }
        const result=await channel.handle(JSON.parse(Buffer.concat(chunks).toString()));
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));
      }catch{res.writeHead(400).end()}
      return;
    }
    if(path==='/favicon.ico')return res.writeHead(204).end();
    if(path==='/'||path==='/yl-leasing')return res.writeHead(302,{Location:'/yl-leasing/'}).end();
    const file=path.startsWith('/yl-leasing/')?path.slice(12)||'index.html':'';
    if(!assets.has(file)||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end();
    try{
      let body=await readFile(new URL(file,base));
      if(file==='index.html'){
        body=body.toString().replace('</head>',meta+contractMeta+'</head>');
        if(local){
          try{body=await localPage(body)}
          catch{return res.writeHead(422,{'Content-Type':'text/plain;charset=utf-8'}).end('本地铺位清单校验失败。请核对门牌、店名和面积。')}
        }
      }
      // 播放器与取帧器分别定位到不同时间，需要可独立读取的字节区间。
      if(file.endsWith('.mp4')){
        const size=body.length;
        res.setHeader('Accept-Ranges','bytes');
        res.setHeader('Content-Type',types.mp4);
        const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
        if(range&&req.method==='GET'){
          const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]));
          const last=range[1]&&range[2]?Math.min(size-1,Number(range[2])):size-1;
          if(start>last)return res.writeHead(416,{'Content-Range':'bytes */'+size}).end();
          return res.writeHead(206,{'Content-Range':`bytes ${start}-${last}/${size}`,'Content-Length':last-start+1})
            .end(body.subarray(start,last+1));
        }
        res.setHeader('Content-Length',size);
      }
      res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)]}).end(body);
    }catch{res.writeHead(404).end()}
  });
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  preview(undefined,{local:true}).listen(8520,'127.0.0.1',()=>console.log('基于 AI 与 5D 空间可视化的商业街运营管理平台\n本地预览 http://127.0.0.1:8520/yl-leasing/'));
}
