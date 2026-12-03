// Shared bounded retry for photographic label analysis only.
// Do not convert a provider outage into a successful but empty recognition.
export const photoModels=['gemini-3.1-flash-lite','gemini-flash-lite-latest'];
export async function requestGeminiPhoto(env,parts,fetcher=fetch,{models=photoModels,maxOutputTokens=8192,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),attempts=4}={}){
 const schedule=[0,1200,5000,12000];let last=null,model=null;
 for(let attempt=0;attempt<attempts;attempt++){
  if(attempt)await wait(schedule[attempt]??12000);
  model=models[attempt%models.length];
  try{last=await fetcher('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},body:JSON.stringify({contents:[{parts}],generationConfig:{responseMimeType:'application/json',maxOutputTokens}}),signal:AbortSignal.timeout(25000)});}catch{last=null;}
  if(last?.ok)return {response:last,model};
  if(last&&![404,408,429,500,502,503,504].includes(last.status))break;
 }
 const upstreamStatus=last?.status??null;
 const messages={400:'Requisição Gemini inválida',401:'Credencial Gemini recusada',403:'Acesso Gemini não autorizado',404:'Modelo Gemini indisponível',429:'Limite ou cota Gemini atingida',503:'Serviço Gemini temporariamente indisponível'};
 throw Object.assign(Error((messages[upstreamStatus]||'Gemini sem resposta após tentativas em modelos alternativos')+(upstreamStatus?' (HTTP '+upstreamStatus+').':'.')+' Nenhuma entrada foi registrada.'),{status:503,upstreamStatus,retryable:!last||[408,429,500,502,503,504].includes(upstreamStatus)});
}
