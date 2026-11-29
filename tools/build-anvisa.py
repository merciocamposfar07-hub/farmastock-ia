#!/usr/bin/env python3
"""Build searchable, immutable public regulatory catalogue; never creates clinical indications."""
import argparse,csv,hashlib,json,pathlib,re,unicodedata,collections,datetime,shutil,tempfile
p=argparse.ArgumentParser();p.add_argument('--cmed',required=True,type=pathlib.Path);p.add_argument('--registro',required=True,type=pathlib.Path);p.add_argument('--out',required=True,type=pathlib.Path);a=p.parse_args()
def normalize(s):return ''.join(c for c in unicodedata.normalize('NFKD',s.lower()) if not unicodedata.combining(c))
def keys(s):return {w[:3] for w in re.findall(r'[a-z0-9]+',normalize(s)) if len(w)>=3}
def gtin(s):return len(s) in (8,12,13,14) and s.isascii() and s.isdigit() and (10-sum(int(c)*(3 if i%2==0 else 1) for i,c in enumerate(s[-2::-1]))%10)%10==int(s[-1])
def rows(f,enc,required):
 with f.open(encoding=enc,newline='') as inp:
  reader=csv.DictReader(inp,delimiter=';');assert set(required)<=set(reader.fieldnames or []),f'Colunas ausentes: {f}'
  for r in reader:
   if None in r or any(v is None for v in r.values()):raise ValueError('Linha CSV irregular')
   yield {k:v.strip() for k,v in r.items()}
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def dump(f,x):f.write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
idx=collections.defaultdict(list); eans=collections.defaultdict(list); status=collections.defaultdict(set); regcnt=collections.Counter();n=0;cn=0;valid_eans=set(); invalid=0
regfields=['NOME_PRODUTO','PRINCIPIO_ATIVO','EMPRESA_DETENTORA_REGISTRO','NUMERO_REGISTRO_PRODUTO','CATEGORIA_REGULATORIA','SITUACAO_REGISTRO','NUMERO_PROCESSO','DATA_FINALIZACAO_PROCESSO','DATA_VENCIMENTO_REGISTRO','CLASSE_TERAPEUTICA']
for r in rows(a.registro,'latin1',regfields):
 n+=1; name,active,lab,reg,cat,st,proc,decision,expiry,cl=(r[k] for k in regfields);regcnt[st]+=1
 if reg:status[reg].add(st)
 # Keep inactive records searchable, distinct history not a claim of current validity.
 row=['R',name,active,lab,reg,cat,st,proc,decision,expiry,cl]
 for k in keys(name+' '+active):idx[k].append(row)
fields=['PRODUTO','SUBSTÂNCIA','LABORATÓRIO','REGISTRO','APRESENTAÇÃO','TIPO DE PRODUTO (STATUS DO PRODUTO)','EAN 1','EAN 2','EAN 3','CLASSE TERAPÊUTICA','TARJA','CÓDIGO GGREM']
for r in rows(a.cmed,'utf-8-sig',fields):
 cn+=1; name,active,lab,reg,form,cat,e1,e2,e3,cl,tarja,gg=(r[k] for k in fields)
 codes=sorted({s for s in [e1,e2,e3] if gtin(s)})
 invalid+=sum(s.isdigit() and not gtin(s) for s in {e1,e2,e3});valid_eans.update(codes)
 st=sorted(status.get(reg[:9],set())) if len(reg)>=9 and reg.isdigit() else []
 row=['C',name,active,lab,reg,cat,' / '.join(st) or 'Não correlacionado',form,codes,cl,tarja,gg]
 for k in keys(name+' '+active):idx[k].append(row)
 for k in {s[:4] for s in codes}:eans[k].append(row)
if n<1000 or cn<1000 or not regcnt['Ativo']:raise SystemExit('Base incompleta; interrompido')
a.out.parent.mkdir(parents=True,exist_ok=True)
if a.out.exists():raise SystemExit('Destino deve ser novo para preservar versão anterior')
with tempfile.TemporaryDirectory(dir=a.out.parent) as tmp:
 d=pathlib.Path(tmp)/'catalog';d.mkdir();(d/'name').mkdir();(d/'ean').mkdir()
 for group,folder in [(idx,'name'),(eans,'ean')]:
  for k,rr in group.items():
   # Remove exact duplicates only, retain all differing source rows.
   data=list({json.dumps(r,ensure_ascii=False,separators=(',',':')):r for r in rr}.values());f=d/folder/(k+'.json');dump(f,data)
   if f.stat().st_size>24*1024*1024:raise ValueError('Shard muito grande; não publicar')
 meta={'schema':1,'sources':[{'name':a.cmed.name,'url':'https://dados.anvisa.gov.br/dados/TA_PRECO_MEDICAMENTO.csv','sha256':sha(a.cmed),'rows':cn},{'name':a.registro.name,'url':'https://dados.anvisa.gov.br/dados/DADOS_ABERTOS_MEDICAMENTOS.csv','sha256':sha(a.registro),'rows':n}], 'registry_status':dict(regcnt),'valid_distinct_eans':len(valid_eans),'invalid_numeric_ean_fields':invalid,'name_shards':sorted(idx),'ean_shards':sorted(eans),'clinical_data':False}
 dump(d/'manifest.json',meta);shutil.move(str(d),str(a.out))
 print(json.dumps({k:v for k,v in meta.items() if not k.endswith('shards')},ensure_ascii=False,indent=2))
