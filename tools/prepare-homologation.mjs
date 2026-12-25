import {readFileSync,writeFileSync} from 'node:fs';
const id=process.env.FARMA_HOMOLOG_D1_ID||'',real=process.env.FARMA_REAL_D1_ID||'',test=process.env.FARMA_TEST_D1_ID||'';
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('Informe o ID D1 exclusivo de homologação.');
let conf=readFileSync('wrangler.toml','utf8');
if(!conf.includes('database_id = "SUBSTITUIR_PELO_ID_D1"'))throw Error('Use o modelo original sem ID de produção.');
conf=conf.replace(/^name = "farmastock-ia"$/m,'name = "farmastock-ia-homologacao"').replace('database_name = "farmastock-ia"','database_name = "farmastock-ia-homologacao"').replace('SUBSTITUIR_PELO_ID_D1',id);
if([real,test].some(x=>!/^[0-9a-f-]{36}$/i.test(x))||new Set([id,real,test]).size!==3)throw Error('Três bancos distintos são obrigatórios.');
conf=conf.replace('[assets]','[vars]\nFARMA_SPLIT_MODE = "1"\nANVISA_PUBLIC_PDF_ENABLED = "1"\n[assets]');conf=conf.replace('[triggers]',`[[d1_databases]]\nbinding = "REAL_DB"\ndatabase_name = "farmastock-ia-real"\ndatabase_id = "${real}"\nmigrations_dir = "migrations"\n[[d1_databases]]\nbinding = "TEST_DB"\ndatabase_name = "farmastock-ia-teste-isolado"\ndatabase_id = "${test}"\nmigrations_dir = "migrations"\n[triggers]`);
// Scheduled monitoring uses REAL_DB, never TEST_DB. Full stock analyses only Mon/Fri 08:05 Recife; Admin review is checked Mon/Fri 08:00. Lightweight reminders and existing Push queue every 15 min.
conf=conf.replace(/\[triggers\]\s*crons\s*=\s*\[[^\]]*\]/,'[triggers]\ncrons = ["0 11 * * mon,fri", "5 11 * * mon,fri", "*/15 * * * *"]');
writeFileSync('wrangler.homologacao.toml',conf);
console.log('Configuração isolada criada; confira no painel que o ID é do banco de homologação.');
