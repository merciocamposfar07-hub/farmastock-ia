async function leafletProcessing(box,blob,doc,row,v){
 if(!has('pharma.manage'))return;
 const panel=document.createElement('section');box.append(panel);
 const live=()=>v===viewVersion&&panel.isConnected;
 const message=t=>{if(live())panel.textContent=t};
 const registration=String(row[4]||'').replace(/\D/g,''),presentation=row[0]==='C'?row[7]:'',holder=row[3]||'';
 if(!presentation||!/^\d{13}$/.test(registration)){message('Para vincular posologias à calculadora, selecione a apresentação comercial exata no catálogo CMED.');return}
 if(doc&&(doc.registration!==registration||FarmaAnvisa.norm(doc.presentation)!==FarmaAnvisa.norm(presentation)||FarmaAnvisa.norm(doc.holder)!==FarmaAnvisa.norm(holder))){message('O PDF arquivado não corresponde à apresentação selecionada.');return}
 let extracted,sections,stored=doc;
 message('Extraindo indicações e posologias do PDF…');
 try{
 extracted=await FarmaFiscalPDF.read(blob,message,{leaflet:true});sections=FarmaBulaSections.split(extracted.text);
 if(sections.some(x=>!x.text))throw Error('Seção vazia ou leitura incompleta.');
 if(stored?.sha256&&stored.sha256!==extracted.sha256)throw Error('Hash do PDF divergente.');
 }catch(err){message('Extração automática indisponível: '+err.message+' Consulte o documento integral.');return}
 if(!live())return;
 panel.innerHTML='<h3>Processamento clínico da bula</h3><p>'+e(extracted.pages)+' página(s) · '+e(extracted.ocrPages)+' por OCR · 10 seções reconhecidas.</p><details><summary>Conferir texto extraído com PDF original</summary>'+sections.map(x=>'<h4>'+e(x.title)+'</h4><p style="white-space:pre-wrap">'+e(x.text)+'</p>').join('')+'</details><label class="check">Conferi titular, apresentação, expediente e texto integral, inclusive tabelas e unidades, contra o PDF profissional.<input data-leaf-confirm type="checkbox"></label><button data-leaf-review class="wide">Validar transcrição e selecionar esquemas</button><div data-leaf-review-out></div>';
 const button=panel.querySelector('[data-leaf-review]'),out=panel.querySelector('[data-leaf-review-out]');
 button.onclick=run(async()=>{if(!panel.querySelector('[data-leaf-confirm]').checked)throw Error('Conferência profissional obrigatória.');button.disabled=true;try{
 if(!stored){const form=new FormData();for(const [k,value] of Object.entries({registration,presentation,holder,expedient:box.dataset.leafExpedient,source:'https://consultas.anvisa.gov.br/#/bulario/',confirmed:'yes'}))form.append(k,value||'');form.append('pdf',blob,'bula-profissional.pdf');
 const r=await fetch('/api/bulario/archive',{method:'POST',credentials:'same-origin',headers:{'X-Farma-Mode':modeState.mode,'X-Farma-Generation':String(modeState.generation)},body:form});const j=await r.json();if(!r.ok)throw Error(j.error||'Falha no arquivo da bula.');stored={id:j.id,sha256:extracted.sha256,registration,presentation,holder};}
 // Reuse existing reviewed transcription if identical; otherwise a new review invalidates linked schemes.
 let trans=await api('bulario/sections?id='+encodeURIComponent(stored.id));
 if(!trans.available||JSON.stringify(trans.sections)!==JSON.stringify(sections)){await api('bulario/sections',{id:stored.id,sha256:extracted.sha256,text:extracted.text,confirmed:true});trans=await api('bulario/sections?id='+encodeURIComponent(stored.id));}
 if(!live())return;showCandidates(out,trans,stored,row,live);
 }finally{button.disabled=false}});
}
function showCandidates(out,trans,doc,row,live){
 const data=FarmaLeafletClinical.candidates(trans.sections),options=(arr,label)=>'<option value="">'+label+'</option>'+arr.map((x,i)=>'<option value="'+i+'">'+e(typeof x==='string'?x:x.evidence)+'</option>').join('');
 if(!data.indications.length||!data.regimens.length){out.textContent='Não foi possível separar trechos clínicos sem ambiguidade. Consulte a bula original.';return}
 out.innerHTML='<h3>Indicações e esquemas extraídos</h3><label>Indicação<select data-ind>'+options(data.indications,'Selecionar indicação')+'</select></label><label>Posologia literal<select data-reg>'+options(data.regimens,'Selecionar trecho correspondente')+'</select></label><label>População / condições (trecho da posologia)<select data-pop>'+options(data.regimens,'Não identificada')+'</select></label><label>Alimentação<select data-food>'+options(data.food,'Não identificada')+'</select></label><div data-quote></div><label class="check">Conferi que os trechos correspondem entre si, à apresentação, à população e à indicação, e revisei contraindicações e ajustes no PDF.<input data-confirm type="checkbox"></label><button data-save>Publicar esquema conferido</button><p data-status role="status"></p>';
 const get=k=>out.querySelector('[data-'+k+']'),pick=(k,arr)=>get(k).value===''?null:arr[Number(get(k).value)],pack=FarmaLeafletClinical.packFromPresentation(row[7]);
 function quote(){const r=pick('reg',data.regimens),fixed=r?.fixed;get('quote').innerHTML=fixed&&pack&&pick('pop',data.regimens)&&pick('food',data.food)?'<p class="ok">Parâmetros extraídos: '+e(fixed.dose)+' unidade(s) · '+e(fixed.interval)+'/'+e(fixed.interval)+' h · '+e(fixed.days)+' dias · embalagem de '+e(pack)+'.</p><label class="check">Confirmar cálculo automático para este esquema fixo<input data-fixed type="checkbox"></label>':'<p class="muted">Sem parâmetros fixos suficientes para cálculo automático. A informação literal pode ser publicada sem cálculo.</p>';get('confirm').checked=false}
 for(const k of ['ind','reg','pop','food'])get(k).onchange=quote;quote();
 get('save').onclick=run(async()=>{const indication=pick('ind',data.indications),regimen=pick('reg',data.regimens),population=pick('pop',data.regimens)?.evidence||'',food=pick('food',data.food)||'';if(!indication||!regimen||!get('confirm').checked)throw Error('Selecione os trechos e confirme a correspondência clínica.');
 const b=get('save');b.disabled=true;try{const r=await api('bulario/clinical',{id:doc.id,sha256:trans.sha256,transcriptionAt:trans.createdAt,drug:row[1]+' · '+row[7],active:row[2],indication,regimen:regimen.evidence,population,food,fixed:!!get('fixed')?.checked,start:6,confirmed:true});if(live()){get('status').textContent=r.duplicate?'Esquema já registrado.':'Esquema conferido disponível no guia e na calculadora.';get('confirm').checked=false}}finally{b.disabled=false}});
}
