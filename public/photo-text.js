/* Local OCR: bounded startup/recognition, real worker progress, no upload. */
let farmaOcrLoading;
function farmaDeadline(promise,ms,message,signal){
 return new Promise((resolve,reject)=>{
  let done=false;const finish=(fn,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);fn(value)};
  const abort=()=>finish(reject,Error('Leitura cancelada.'));
  const timer=setTimeout(()=>finish(reject,Error(message)),ms);
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  Promise.resolve(promise).then(v=>finish(resolve,v),err=>finish(reject,err));
 });
}
function loadOcrEngine(){
 if(window.Tesseract)return Promise.resolve(window.Tesseract);
 if(!farmaOcrLoading)farmaOcrLoading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/ocr/tesseract.min.js';
  let timer=setTimeout(()=>{script.remove();reject(Error('Tempo limite ao carregar o motor OCR.'));},20000);
  script.onload=()=>{clearTimeout(timer);window.Tesseract?resolve(window.Tesseract):reject(Error('Motor OCR não inicializado.'))};
  script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('Motor de leitura indisponível.'))};
  document.head.append(script);
 }).catch(err=>{farmaOcrLoading=null;throw err});
 return farmaOcrLoading;
}
// Rebuild visual rows from word bounding boxes, not OCR block reading order.
function fiscalVisualRows(tsv){
 const words=String(tsv||'').split(/\r?\n/).slice(1).flatMap(line=>{const a=line.split('\t');if(a.length<12||a[0]!=='5')return [];const [x,y,w,h,confidence]=a.slice(6,11).map(Number),text=a.slice(11).join('\t').trim();return text&&Number.isFinite(x)&&Number.isFinite(y)&&w>0&&h>0&&confidence>=25?[{x,y:y+h/2,w,h,text}]:[]});
 if(!words.length)return '';
 const heights=words.map(w=>w.h).sort((a,b)=>a-b),median=heights[Math.floor(heights.length/2)],tol=Math.max(2,median*.42),rows=[];
 for(const w of words.sort((a,b)=>a.y-b.y||a.x-b.x)){
  let r=rows.find(r=>Math.abs(r.y-w.y)<=tol);if(!r){r={y:w.y,words:[]};rows.push(r)}r.words.push(w);r.y=r.words.reduce((s,a)=>s+a.y,0)/r.words.length;
 }
 return rows.sort((a,b)=>a.y-b.y).map(r=>r.words.sort((a,b)=>a.x-b.x).map(w=>w.text).join(' ')).join('\n');
}
async function readFiscalNeural(image,options={}){
 const progress=options.progress||(()=>{}),signal=options.signal,controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 try{progress('Carregando o segundo motor fiscal…');const mod=await farmaDeadline(import('/ocr-next/reader.mjs'),25000,'Motor neural indisponível.',controller.signal);return await farmaDeadline(mod.recognize(image,{signal:controller.signal,progress}),120000,'Motor neural excedeu o tempo limite.',controller.signal);}
 finally{controller.abort();signal?.removeEventListener('abort',abort);}
}
async function readLabel(image,options={}){
 const progress=options.progress||(()=>{}),signal=options.signal;
 const report=(stage,value)=>{if(!signal?.aborted)progress(stage,value)};
 report('Carregando motor OCR…');
 const engine=await farmaDeadline(loadOcrEngine(),22000,'Motor OCR demorou a carregar.',signal);
 const path=new URL('/ocr/',location.origin).href;let worker,closed=false,creating;
 const stop=()=>{closed=true;if(worker){const w=worker;worker=null;Promise.resolve(w.terminate()).catch(()=>{})}};
 try{
  creating=engine.createWorker('por',1,{
   workerPath:path+'worker.min.js',corePath:path+'tesseract-core-lstm.js',
   langPath:path,cacheMethod:'none',workerBlobURL:false,
   logger:m=>{if(closed)return;const stages={'loading tesseract core':'Carregando motor OCR','initializing tesseract':'Inicializando motor OCR','loading language traineddata':'Carregando idioma português','initializing api':'Preparando leitura','recognizing text':'Reconhecendo texto'};
    report(stages[m.status]||'Preparando OCR',Number.isFinite(m.progress)?Math.max(0,Math.min(100,Math.round(m.progress*100))):undefined)}
  });
  creating.then(w=>{if(closed)Promise.resolve(w.terminate()).catch(()=>{})},()=>{});
  worker=await farmaDeadline(creating,60000,'O motor OCR não iniciou em 60 segundos. Tente novamente ou anexe o XML.',signal);
  if(options.psm){await farmaDeadline(worker.setParameters({tessedit_pageseg_mode:String(options.psm),preserve_interword_spaces:'1'}),10000,'Não foi possível ajustar o layout OCR.',signal);}
  report('Reconhecendo texto',0);
  const result=await farmaDeadline(worker.recognize(image,{},options.spatial?{text:true,tsv:true}:{text:true}),90000,'O reconhecimento excedeu 90 segundos. Fotografe a nota em partes mais nítidas ou anexe o XML/PDF.',signal);
  return options.spatial?(fiscalVisualRows(result?.data?.tsv)||String(result?.data?.text||'').trim()):String(result?.data?.text||'').trim();
 }finally{stop()}
}
if(typeof module!=='undefined')module.exports={farmaDeadline,fiscalVisualRows};
