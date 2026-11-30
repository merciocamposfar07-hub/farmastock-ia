/* Evidence-based symptom consultation, limited pilot; no diagnosis or automatic prescription. */
(function(root){
const NICE='https://www.nice.org.uk/guidance/ng120/chapter/Recommendations';
const LMIP='https://www.gov.br/anvisa/pt-br/setorregulado/regularizacao/medicamentos/medicamentos-isentos-de-prescricao/lista-de-medicamentos-isentos-de-prescricao-lmip';
const CDC='https://www.cdc.gov/antibiotic-use/hcp/clinical-care/adult-outpatient.html';
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const protocols={
 dry:{title:'Tosse seca (sem secreção)',first:'Medidas de suporte: hidratação, mel se apropriado e evitar irritantes.',drug:'Bromidrato de dextrometorfano',presentation:'Solução oral — verificar apresentação, registro e condição de venda na LMIP.',use:'Opção sintomática quando a tosse aguda seca é incômoda, sem secreção excessiva ou tosse persistente. Evidência limitada; não é superioridade comprovada.',avoid:'Conferir medicamentos serotoninérgicos, IMAO, interações, sedação, doenças respiratórias e bula específica. Não usar para suprimir tosse produtiva importante.'},
 wet:{title:'Tosse produtiva (com catarro)',first:'Medidas de suporte: hidratação e evitar fumaça. Não suprimir rotineiramente o mecanismo de eliminação das secreções.',drug:'Guaifenesina',presentation:'Solução oral — verificar apresentação, registro e condição de venda na LMIP.',use:'Expectorante opcional em tosse aguda associada a resfriado; evidência de benefício limitada. Não implica tratamento da causa.',avoid:'Não associar automaticamente antitussígenos. Não recomendar mucolíticos de rotina para tosse aguda de resfriado ou bronquite. Catarro colorido isoladamente não indica antibiótico.'}
};
function identify(q){q=norm(q);if(!q)return null;
 if(/^(tosse seca|tosse sem catarro|tosse sem secrecao|tosse irritativa|tosse nao produtiva)[.!]?$/.test(q))return 'dry';
 if(/^(tosse produtiva|tosse com catarro|tosse com secrecao|tosse com expectoracao|tosse catarral)[.!]?$/.test(q))return 'wet';
 return null;
}
function isSymptom(q){q=norm(q);return !!identify(q)||/^(tosse|dor de |dor no |dor na |febre|coriza|nariz entupido|congestao nasal|azia|diarreia|nausea|vomito|coceira|falta de ar|sintomas?\b)/.test(q)}
function triage(t){if(t.red==='yes')return 'urgent';if(t.red!=='no')return 'incomplete';if(t.risk==='yes'||t.age==='other'||t.duration==='long')return 'refer';if(t.age!=='adult'||t.duration!=='short'||t.risk!=='no'||t.medications!=='checked'||t.context!=='yes')return 'incomplete';return 'eligible'}
root.FarmaSymptomCare={identify,isSymptom,triage,protocols,NICE,LMIP,CDC};if(typeof module!=='undefined')module.exports=root.FarmaSymptomCare;
})(globalThis);
function symptomCareView(initial=''){
 const C=FarmaSymptomCare;
 render('<h2>Atendimento sem receita</h2><p class="muted">Consulta de apoio ao farmacêutico. Não estabelece diagnóstico nem autoriza dispensação de medicamentos sujeitos a receita.</p><form id="symptomSearchForm"><label for="symptomQuery">Descreva a queixa</label><input id="symptomQuery" type="search" autocomplete="off" placeholder="Ex.: tosse seca, tosse produtiva" value="'+e(initial)+'"><button class="secondary wide" type="submit">Consultar sintoma</button></form><div id="symptomResult" role="status"></div>');
 function draw(){
 const q=val('symptomQuery'),kind=C.identify(q),out=$('symptomResult');
 if(!q.trim()){out.textContent='Informe o sintoma principal.';return}
 if(/falta de ar|dispneia|dor no peito|sangue na tosse|tosse com sangue|confusao|desmaio/i.test(q.normalize('NFD').replace(/[\u0300-\u036f]/g,''))){out.innerHTML='<p class="notice">Possível sinal de alerta. Avaliar imediatamente; se presente, encaminhar para atendimento urgente. Não sugerir tratamento de balcão.</p>';return;}
 if(!kind){out.innerHTML='<section><h3>Protocolo não identificado</h3><p>Não há protocolo revisado para a descrição informada. Não é seguro indicar medicamento automaticamente.</p><p>Se a queixa principal for tosse, esclareça se é seca ou produtiva, sem ignorar outros sintomas.</p><p class="muted">Cobertura inicial: tosse seca e tosse produtiva. Demais queixas exigem avaliação profissional e fonte específica.</p></section>';return;}
 const p=C.protocols[kind];
 out.innerHTML='<section><h3>'+e(p.title)+'</h3><p>Triagem breve — piloto para adultos de 18 a 64 anos com sintomas recentes de resfriado.</p><form id="symptomTriage">'+[
 ['age','Faixa etária',[['adult','18 a 64 anos'],['other','Outra faixa etária']]],
 ['duration','Duração e evolução',[['short','Até 7 dias, sem piora'],['long','Mais de 7 dias ou piora']]],
 ['red','Falta de ar, dor torácica, sangue no catarro, confusão, febre alta persistente ou mal-estar intenso?',[['yes','Sim / suspeita'],['no','Não']]],
 ['risk','Gestação, amamentação, doença crônica relevante, imunossupressão, asma/DPOC ou tosse recorrente?',[['yes','Sim / não sei'],['no','Não']]],
 ['context','Quadro leve compatível com resfriado, sem suspeita de outra causa?',[['yes','Sim, após avaliação'],['no','Não / incerto']]],
 ['medications','Alergias, medicamentos em uso e contraindicações foram avaliados?',[['checked','Sim, sem impedimento identificado'],['unchecked','Não / incerto']]]
 ].map(([id,label,options])=>'<label for="symptom-'+id+'">'+e(label)+'</label><select id="symptom-'+id+'" required><option value="">Selecione</option>'+options.map(([v,t])=>'<option value="'+v+'">'+e(t)+'</option>').join('')+'</select>').join('')+'<button class="wide" type="submit">Avaliar opções</button></form><div id="symptomOptions" role="status"></div></section>';
 const form=$('symptomTriage'),opts=$('symptomOptions');form.onchange=()=>opts.replaceChildren();
 form.onsubmit=ev=>{ev.preventDefault();const t=Object.fromEntries(['age','duration','red','risk','context','medications'].map(k=>[k,val('symptom-'+k)])),status=C.triage(t);
 if(status!=='eligible'){opts.innerHTML='<p class="notice">'+e(status==='urgent'?'Encaminhar para atendimento urgente. Nenhum medicamento sugerido.':status==='refer'?'Avaliação clínica individual necessária; protocolo de autocuidado não aplicável.':'Complete a triagem ou encaminhe se houver dúvida. Nenhum medicamento sugerido.')+'</p>';return;}
 opts.innerHTML='<div class="item"><b>Conduta inicial preferencial</b><p class="ok">'+e(p.first)+'</p></div><div class="item"><b>Opção farmacológica, se necessário</b><p class="ok">'+e(p.drug)+'</p><p>'+e(p.use)+'</p><p>'+e(p.presentation)+'</p><p><b>Cuidados:</b> '+e(p.avoid)+'</p><p><b>Segunda escolha:</b> não há hierarquia universal comprovada neste protocolo; reavaliar se não houver resposta.</p><button class="secondary wide" id="symptomLookup">Consultar apresentações e bula</button></div><p>Se piorar ou surgir sinal de alerta, encaminhar. Não usar antibiótico de rotina para resfriado ou bronquite aguda não complicada.</p><p><a href="'+C.NICE+'" target="_blank" rel="noopener">Diretriz clínica NICE NG120</a> · <a href="'+C.LMIP+'" target="_blank" rel="noopener">LMIP Anvisa — conferir produto</a></p><p class="muted">Posologia somente após selecionar e conferir a apresentação e a bula. Não há cálculo automático de dose a partir do sintoma.</p>';
 $('symptomLookup').onclick=()=>navOpen(()=>guide(p.drug));
 };
 }
 $('symptomSearchForm').onsubmit=ev=>{ev.preventDefault();draw()};$('symptomQuery').oninput=()=>{$('symptomResult').replaceChildren()};if(initial)draw();
}
