// 下载版合同原件只在浏览器中处理。解析器和识别模型在选好文件后才加载。
(function(root){
  'use strict';
  const assets=new URL('./vendor/contract/',document.currentScript.src);
  function load(name){
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=new URL(name+'.js',assets);
      script.onload=script.onerror=()=>{
        script.remove();
        if(script.files)resolve(script.files);
        else reject(Error('文件解析组件加载失败'));
      };
      document.head.append(script);
    });
  }
  // 以下函数也在 OCR 线程内执行，不依赖页面环境。
  async function unpack(data){
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }
  function moduleURL(data){
    return URL.createObjectURL(new Blob([data],{type:'text/javascript'}));
  }
  async function loadModule(source){
    const url=moduleURL(await unpack(source));
    try{return await import(url)}finally{URL.revokeObjectURL(url)}
  }

  // file:// 下不能直接创建模块线程，在普通线程内部加载随包模块。
  function launch(main){
    const code=[unpack,moduleURL,loadModule,'('+main+')();'].join('\n');
    const url=moduleURL(code);
    try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
  }
  async function exchange(worker,data,signal,transfer=[]){
    signal.throwIfAborted();
    const deadline=AbortSignal.any([signal,AbortSignal.timeout(120000)]);
    let rejectRequest;
    try{
      return await new Promise((resolve,reject)=>{
        rejectRequest=()=>reject(Error('文件解析中止'));
        deadline.addEventListener('abort',rejectRequest,{once:true});
        worker.onerror=worker.onmessageerror=rejectRequest;
        worker.onmessage=({data})=>data.error?rejectRequest():resolve(data);
        worker.postMessage(data,transfer);
      });
    }finally{
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      deadline.removeEventListener('abort',rejectRequest);
    }
  }

  // 每次导入独占一个线程，多页共用模型。关窗或处理结束即释放模型和页面像素。
  function recognizeInWorker(){
    let engine;
    self.onmessage=async({data})=>{
      try{
        if(data.assets){
          const a=data.assets;
          const [ort,ocr,wasmBinary,det,rec,dict]=await Promise.all([
            loadModule(a.runtime),loadModule(a.engine),unpack(a.wasm),
            unpack(a.detection),unpack(a.recognition),unpack(a.dictionary)
          ]);
          Object.assign(ort.env.wasm,{numThreads:1,proxy:false,wasmBinary});
          const chars=ocr.parseRecognitionDictionary(new TextDecoder().decode(dict));
          // 随模型提供的字表已包含 CTC 空白位，以全角空格标记，避免解码时重复插入一位。
          if(chars[0]==='　')chars[0]='';
          engine=await ocr.PaddleOcrService.createInstance({
            ort,modelPreset:'PP-OCRv5_mobile',detection:{modelBuffer:det,maxSideLength:1280},
            recognition:{modelBuffer:rec,charactersDictionary:chars}
          });
        }
        const items=await engine.recognize(data.image,{ordering:{sameLineThresholdRatio:0.25}});
        const {text}=engine.processRecognition(items);
        self.postMessage({text:text.trim()});
      }catch{
        self.postMessage({error:true});
      }
    };
  }
  function scanner(signal){
    let worker;
    async function read(canvas){
      signal.throwIfAborted();
      let files;
      if(!worker){
        files=await load('ocr');
        signal.throwIfAborted();
        worker=launch(recognizeInWorker);
      }
      const image=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
      const {text}=await exchange(worker,{assets:files,image},signal,[image.data.buffer]);
      return text;
    }
    return {read,stop(){worker?.terminate()}};
  }

  async function picture(file,ocr,signal){
    const url=URL.createObjectURL(file),image=new Image();
    const canvas=document.createElement('canvas');
    try{
      image.src=url;
      await image.decode();
      signal.throwIfAborted();
      const w=image.naturalWidth,h=image.naturalHeight;
      const scale=Math.min(1,2400/Math.max(w,h));
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      return await ocr.read(canvas);
    }finally{URL.revokeObjectURL(url);canvas.width=canvas.height=0}
  }

  function textLayer(items){
    let text='';
    for(const item of items){
      if(typeof item.str==='string')text+=item.str+(item.hasEOL?'\n':'');
    }
    return text.replace(/\0/g,'').trim();
  }
  let pdfBundle;
  async function pdfEngine(){
    const files=await load('pdf');
    const api=await loadModule(files.api);
    class BinaryDataFactory{
      async fetch({filename}){
        if(!Object.hasOwn(files,filename))throw Error('缺少 PDF 资源');
        return new Uint8Array(await unpack(files[filename]));
      }
    }
    return {api,worker:files.worker,BinaryDataFactory};
  }
  function parseInWorker(){
    self.onmessage=({data})=>{
      self.onmessage=null;
      loadModule(data).catch(()=>self.postMessage({error:true}));
    };
  }
  async function pdf(file,ocr,signal){
    pdfBundle??=pdfEngine().catch(error=>{pdfBundle=null;throw error});
    const {api,worker,BinaryDataFactory}=await pdfBundle;
    signal.throwIfAborted();
    const port=launch(parseInWorker);
    let parser,task;
    const cancel=()=>task?.destroy().catch(()=>{});
    try{
      const response=await exchange(port,worker,signal);
      if(response.action!=='ready')throw Error('PDF 组件未就绪');
      const data=await file.arrayBuffer();
      signal.throwIfAborted();
      parser=new api.PDFWorker({port});
      task=api.getDocument({data,worker:parser,BinaryDataFactory,
        useWorkerFetch:false,isEvalSupported:false,maxImageSize:40000000,verbosity:0});
      signal.addEventListener('abort',cancel,{once:true});
      const doc=await task.promise;
      if(doc.numPages>12)throw Error('PDF 超过 12 页');
      const pages=[];
      for(let i=1;i<=doc.numPages;i++){
        signal.throwIfAborted();
        const page=await doc.getPage(i);
        try{
          const layer=await page.getTextContent().catch(()=>null);
          let text=layer?textLayer(layer.items):'';
          // 扫描件有时带可选中的页眉或页码，不能仅以“有文字”判断整页可读。
          const sparse=text.replace(/\s/g,'').length<100&&!/租金|租期|应付日/.test(text);
          const broken=!text||/[\uFFFD\uE000-\uF8FF]/.test(text);
          if(broken||sparse&&(await page.getOperatorList()).fnArray.some(op=>
            op===api.OPS.paintImageXObject||op===api.OPS.paintInlineImageXObject)){
            const canvas=document.createElement('canvas');
            try{
              const size=page.getViewport({scale:1});
              const viewport=page.getViewport({scale:Math.min(3,2300/Math.max(size.width,size.height))});
              canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
              const render=page.render({canvas,viewport,background:'white'});
              await render.promise;
              text=await ocr.read(canvas);
            }finally{canvas.width=canvas.height=0}
          }
          if(text)pages.push(text);
        }finally{page.cleanup()}
      }
      return pages.join('\n');
    }finally{
      signal.removeEventListener('abort',cancel);
      if(!task?.destroyed)await task?.destroy().catch(()=>{});
      parser?.destroy();port.terminate();
    }
  }
  async function read(file,signal){
    const name=file.name.toLowerCase();
    if(!file.size||file.size>8*1024*1024)throw Error('文件为空或超过 8 MB');
    const ext=name.split('.').pop();
    const signatures={pdf:'25504446',jpg:'ffd8ff',jpeg:'ffd8ff',png:'89504e470d0a1a0a'};
    if(ext!=='txt'){
      const header=new Uint8Array(await file.slice(0,8).arrayBuffer());
      const hex=Array.from(header,b=>b.toString(16).padStart(2,'0')).join('');
      if(!Object.hasOwn(signatures,ext)||!hex.startsWith(signatures[ext]))throw Error('文件格式不符');
    }
    const ocr=scanner(signal);
    try{
      const text=ext==='txt'?await file.text():ext==='pdf'?await pdf(file,ocr,signal):await picture(file,ocr,signal);
      signal.throwIfAborted();
      if(!text.trim()||text.length>100000||text.includes('\0'))throw Error('无法读取合同文字');
      return text;
    }finally{ocr.stop()}
  }
  root.ContractImport={read};
})(globalThis);
