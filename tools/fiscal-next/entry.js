import {PaddleOCR} from '@paddleocr/paddleocr-js';
// Fully local inference. Assets served from the same origin, not remote OCR.
const base=new URL('/ocr-next/',location.origin);
function rows(items){
 const boxes=items.flatMap(i=>{const p=i.poly;if(!Array.isArray(p)||p.length<4||!Number.isFinite(i.score)||i.score<.45||!i.text?.trim())return [];const xs=p.map(a=>Number(a[0])),ys=p.map(a=>Number(a[1]));if(!xs.every(Number.isFinite)||!ys.every(Number.isFinite))return [];const x=Math.min(...xs),y=(Math.min(...ys)+Math.max(...ys))/2,h=Math.max(...ys)-Math.min(...ys);return h>0?[{x,y,h,text:i.text.trim()}]:[]});
 const hs=boxes.map(x=>x.h).sort((a,b)=>a-b),tol=Math.max(2,(hs[Math.floor(hs.length/2)]||6)*.48),lines=[];
 for(const b of boxes.sort((a,b)=>a.y-b.y||a.x-b.x)){let r=lines.find(x=>Math.abs(x.y-b.y)<=tol);if(!r){r={y:b.y,boxes:[]};lines.push(r)}r.boxes.push(b);r.y=r.boxes.reduce((sum,x)=>sum+x.y,0)/r.boxes.length}
 return lines.sort((a,b)=>a.y-b.y).map(r=>r.boxes.sort((a,b)=>a.x-b.x).map(x=>x.text).join(' ')).join('\n');
}
export async function recognize(image,{signal,progress=()=>{}}={}){
 if(signal?.aborted)throw Error('Leitura cancelada.');
 let ocr;let closed=false;const stop=()=>{closed=true;if(ocr){const instance=ocr;ocr=null;Promise.resolve(instance.dispose()).catch(()=>{})}};signal?.addEventListener('abort',stop,{once:true});
 try{progress('Inicializando reconhecimento neural local…');const instance=await PaddleOCR.create({textDetectionModelName:'PP-OCRv6_tiny_det',textRecognitionModelName:'PP-OCRv6_tiny_rec',textDetectionModelAsset:{url:new URL('models/det.tar',base).href},textRecognitionModelAsset:{url:new URL('models/rec.tar',base).href},worker:true,ortOptions:{backend:'wasm',wasmPaths:{wasm:new URL('runtime/ort-wasm-simd-threaded.wasm',base).href,mjs:new URL('runtime/ort-wasm-simd-threaded.mjs',base).href},numThreads:1,simd:true},textDetectionBatchSize:1,textRecognitionBatchSize:4});if(closed){await instance.dispose();throw Error('Leitura cancelada.')}ocr=instance;progress('Identificando campos e linhas por coordenadas…');const [r]=await ocr.predict(image,{textDetLimitSideLen:2400,textDetLimitType:'max',textDetMaxSideLimit:3200,textRecScoreThresh:.45});if(closed)throw Error('Leitura cancelada.');const text=rows(r.items||[]);if(!text.trim())throw Error('Motor neural não identificou texto.');progress('Reconhecimento neural concluído',100);return text;}finally{signal?.removeEventListener('abort',stop);stop()}
}
export {rows};