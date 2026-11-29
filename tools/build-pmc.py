"""Fetch official Anvisa CSV during build. Validate structure; do not invent or select a tax rate."""
import csv, re, io, json, hashlib, datetime, urllib.request, pathlib, tempfile, shutil, sys
from decimal import Decimal, InvalidOperation
from collections import defaultdict
URL='https://dados.anvisa.gov.br/dados/TA_PRECO_MEDICAMENTO.csv'
def gtin(s):
 return bool(re.fullmatch(r'\d{8}|\d{12,14}',s)) and (10-sum(int(c)*(3 if i%2==0 else 1) for i,c in enumerate(s[-2::-1]))%10)%10==int(s[-1])
def cents(value):
 s=str(value or '').strip()
 # No inference for asterisks, missing prices, or ambiguous formatted data.
 if not re.fullmatch(r'\d+(?:,\d{1,2})?',s):return None
 try:
  v=int(Decimal(s.replace(',','.'))*100)
  return v if 0<v<1000000000 else None
 except (InvalidOperation,ValueError):return None
def compile_data(raw):
 try:txt=raw.decode('utf-8-sig')
 except UnicodeDecodeError:txt=raw.decode('latin1')
 reader=csv.DictReader(io.StringIO(txt),delimiter=';')
 fields=reader.fieldnames or []
 keys={re.sub(r'\s+',' ',k.strip()):k for k in fields}
 needed=['PRODUTO','APRESENTAÇÃO','REGISTRO','EAN 1','EAN 2','EAN 3','LABORATÓRIO']
 if not all(k in keys for k in needed):raise ValueError('Cabeçalho CMED não reconhecido')
 columns=[k for k in keys if re.fullmatch(r'PMC \d+(?:[,.]\d+)?\s*%',k)]
 if 'PMC 0%' not in [k.replace(' ','').replace('PMC','PMC ') for k in columns] or len(columns)<5:raise ValueError('Colunas PMC incompletas')
 groups=defaultdict(list);count=0;valid=0
 for r in reader:
  if None in r or any(v is None for v in r.values()):raise ValueError('Linha fiscal irregular')
  count+=1
  get=lambda k:r.get(keys.get(k,''),'').strip()
  codes=sorted(set(get(k) for k in ['EAN 1','EAN 2','EAN 3'] if gtin(get(k))))
  prices={k[4:].replace(' ',''):v for k in columns if (v:=cents(get(k))) is not None}
  if not codes or not prices:continue
  valid+=len(codes)
  for code in codes:
   groups[code[:4]].append({'ean':code,'name':get('PRODUTO'),'presentation':get('APRESENTAÇÃO'),'registration':get('REGISTRO'),'lab':get('LABORATÓRIO'),'hospital':get('RESTRIÇÃO HOSPITALAR'),'tarja':get('TARJA'),'prices':prices})
 if count<1000 or valid<1000:raise ValueError('Fonte incompleta')
 return groups,count,valid
def main():
 request=urllib.request.Request(URL,headers={'User-Agent':'FarmaStock-IA/1.0 (public official data)'})
 with urllib.request.urlopen(request,timeout=25) as r:
  if not r.geturl().startswith('https://dados.anvisa.gov.br/'):raise ValueError('Origem inesperada')
  raw=r.read(30*1024*1024+1);modified=r.headers.get('Last-Modified','')
 if len(raw)>30*1024*1024:raise ValueError('Base acima do limite')
 groups,count,valid=compile_data(raw)
 dest=pathlib.Path('public/pmc-catalog')
 with tempfile.TemporaryDirectory(dir='public') as temp:
  t=pathlib.Path(temp)/'pmc';t.mkdir()
  for k,items in groups.items():
   uniq=list({json.dumps(x,ensure_ascii=False,sort_keys=True):x for x in items}.values())
   (t/(k+'.json')).write_text(json.dumps(uniq,ensure_ascii=False,separators=(',',':')),encoding='utf8')
  meta={'source':URL,'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'lastModified':modified,'sha256':hashlib.sha256(raw).hexdigest(),'rows':count,'validEANEntries':valid,'shards':sorted(groups)}
  (t/'manifest.json').write_text(json.dumps(meta,ensure_ascii=False),encoding='utf8')
  if dest.exists():shutil.rmtree(dest)
  shutil.move(t,dest)
 print('PMC_FONTE_VALIDADA=true; linhas='+str(count)+'; EAN='+str(valid))
if __name__=='__main__':
 try:main()
 except Exception as e:
  print('PMC_FONTE_VALIDADA=false; '+type(e).__name__+'; consulta manual permanece disponível.')
  sys.exit(0)
