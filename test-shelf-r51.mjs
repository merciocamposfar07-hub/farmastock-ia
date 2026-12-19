import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeProductPhotoBatch,geminiProductMetadata} from './src/gemini-product-metadata.mjs';
import {stockPackSnapshot} from './src/core.mjs';
import './public/product-identity.js';
const F=globalThis.FarmaIdentity,field=(value,photo)=>({value,photos:[photo]});
const descriptions=[['SALBUTAMOL','25 mcg/jato','spray nasal 120 doses','LAB A','A1','Genérico'],['SALBUTAMOL','25 mcg/jato','spray nasal 120 doses','LAB B','B1','Genérico'],['CREME HIDRATANTE','','creme 50 g','Marca C','C1','Cosméticos'],['FRALDA G','','G 32 unidades','Marca D','D1','Fralda'],['DIPIRONA','500 mg/mL','gotas 20 mL','LAB E','E1','Genérico']];
const groups=descriptions.map(([name,strength,form,lab,lot,classification],i)=>({photos:[i+1],fields:Object.fromEntries(Object.entries({name,strength,form,lab,lot,classification}).filter(([,v])=>v).map(([k,v])=>[k,field(v,i+1)])),conflicts:[]}));
const result=await geminiProductMetadata({GEMINI_API_KEY:'synthetic'},{mode:'batch',nonConfidential:true,images:Array(5).fill({mimeType:'image/jpeg',data:'YWJj'})},async(url,req)=>{const prompt=JSON.parse(req.body).contents[0].parts[0].text;assert.match(prompt,/não medicamentosos/);assert.match(prompt,/sprays/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({groups})}]}}]});});
assert.equal(result.groups.length,5);
assert.deepEqual(result.groups.map(g=>g.fields.lab.value),descriptions.map(x=>x[3]));
assert.equal(result.groups[2].fields.strength,undefined);
assert.equal(result.groups[3].fields.form.value,'G 32 unidades');
assert.deepEqual(normalizeProductPhotoBatch({groups:groups.slice(0,2)},5).unassignedPhotos,[3,4,5]);
const base={id:'a',name:'Salbutamol',active:'Salbutamol',strength:'100 mcg/jato',form:'Spray 120 doses',lab:'A',lot:'A1',expiry:'2028-12-31',classification:'Genérico',shelf:20,closed:0,open:0,loose:0,strips:0,depotStrips:0,min:3,target:15,perBox:50};
const q={...base,id:'b',lab:'B',lot:'B1',shelf:2};
for(const [form,strength] of [['Spray 120 doses','100 mcg/jato'],['Gotas 20 mL','500 mg/mL'],['Creme 30 g','10 mg/g'],['Solução oral 100 mL','10 mg/mL'],['Ampola 2 mL','25 mg/mL'],['Xarope 100 mL','3 mg/mL'],['20 sachês','20 mg']]){
 const p={...base,form,strength},r={...q,form,strength};const fs=F.familyStock([p,r],stockPackSnapshot,'2026-12-19');assert.equal(fs.length,1,form);assert.equal(fs[0].stock,22,form);assert.equal(fs[0].labs[1].critical,true,form);
}
assert.equal(F.familyStock([base,{...q,form:'Spray 200 doses'}],stockPackSnapshot,'2026-12-19').length,0);
assert.equal(F.photoPresentationCompatible({form:'Spray 200 doses'},base),false);
assert.equal(F.photoPresentationCompatible({form:'Gotas 30 mL'},{form:'Gotas 20 mL'}),false);
assert.equal(F.photoPresentationCompatible({form:'Solução nasal 20 mL'},{form:'Solução oftálmica 20 mL'}),false);
assert.equal(F.photoPresentationCompatible({form:'Creme 50 g'},{form:'Creme 100 g'}),false);
assert.equal(F.photoPresentationCompatible({form:'G 32 unidades'},{form:'G 40 unidades'}),false);
assert.equal(F.photoPresentationCompatible({form:'30 comprimidos'},{form:'Comprimido c/30'}),true);
assert.equal(F.family({...base,classification:'Cosméticos'}),null);
assert.equal(F.family({...base,active:''}),null); // spray identity requires explicit active
const ui=readFileSync('public/central.js','utf8');assert.match(ui,/vision\/ethical-product',\{nonConfidential:true,images,mode:'batch'\}/);assert.match(ui,/vision\/product-metadata',\{nonConfidential:true,images,mode:'batch'\}/);
console.log('SHELF_R51_OK: photo groups for mixed pharmaceutical forms and non-medicines; independent manufacturers and sizes; oral, spray, topical, liquid, injection and sachet family totals; no inferred identities.');
