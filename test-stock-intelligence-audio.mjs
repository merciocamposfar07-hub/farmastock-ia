import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {interpretStock} from './src/stock-intelligence.mjs';
const audio=readFileSync(process.argv[2]);assert.equal(audio.toString('ascii',0,4),'RIFF');
const x=await interpretStock(process.env,{nonConfidential:true,audio:{mimeType:'audio/wav',data:audio.toString('base64')}});
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
assert.ok(x.requests.some(q=>/dipirona/.test(norm(q.name))&&/500\s*mg/.test(norm(q.name+' '+q.strength+' '+q.presentation))),'Dosagem de dipirona não confirmada.');
assert.ok(x.requests.some(q=>/losartana/.test(norm(q.name))&&/50\s*mg/.test(norm(q.name+' '+q.strength+' '+q.presentation))),'Dosagem de losartana não confirmada.');
console.log('STOCK_INTELLIGENCE_AUDIO_REAL_API=true; synthesized speech, real audio bytes, live Gemini, both products and strengths verified.');
