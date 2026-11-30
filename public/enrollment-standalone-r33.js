'use strict';
// Independent enrollment controller: no stock, finance, session polling, or login view
// can replace the invitation form while a new device is being authorized.
const $=id=>document.getElementById(id),val=id=>$(id).value;
let viewVersion=0,stream=null,timer=null;
function stop(){clearInterval(timer);timer=null;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}}
function render(html){stop();viewVersion++;$('view').innerHTML=html;}
function notify(msg,error=false){$('msg').textContent=String(msg||'');$('msg').className=msg?(error?'error':'ok'):'';}
const run=fn=>async ev=>{ev?.preventDefault?.();try{await fn(ev);}catch(err){notify(err.message||'Não foi possível autorizar o aparelho.',true);}};
function bind(id,fn){if($(id))$(id).onclick=run(fn);}
async function api(path,data){if(path!=='pin/redeem')throw Error('Operação indisponível na autorização.');const r=await fetch('/api/pin/redeem',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});let b;try{b=await r.json()}catch{throw Error('Serviço de autorização indisponível. Tente novamente.');}if(!r.ok)throw Error(b.error||'Autorização recusada.');return b;}
async function dashboard(){stop();render('<h2>Aparelho autorizado</h2><p>Conferindo a sessão de acesso…</p><p id="sessionCheck" role="status"></p><button class="wide" id="continueSession">Acessar FarmaStock</button>');const go=async()=>{const out=$('sessionCheck');try{const r=await fetch('/api/me',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('Sessão não confirmada. Confira se o navegador aceita cookies deste site.');const user=await r.json();if(!user?.id)throw Error('Sessão inválida.');window.location.replace('/');}catch(err){out.textContent=err.message+' A autorização já foi consumida; não tente reutilizar o convite. Se necessário, solicite um novo convite ao administrador.';}};bind('continueSession',go);await go();}
function initEnrollment(){let token='';try{token=takeDeviceLink();renderDeviceEnroll(token);if(token)history.replaceState(null,'',window.location.pathname+window.location.search);if(!token&&window.location.hash)notify('Convite incompleto. Cole o código recebido.',true);}catch(err){notify('Falha ao abrir o convite. Recarregue a página ou cole o código em um novo acesso.',true);}}
window.addEventListener('pagehide',stop);window.addEventListener('hashchange',()=>{const token=takeDeviceLink();if(token){renderDeviceEnroll(token);history.replaceState(null,'',window.location.pathname+window.location.search);}});
initEnrollment();