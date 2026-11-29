#!/usr/bin/env python3
"""Validate a complete three-list government update. Only exact unambiguous new editions activate."""
import pathlib,sys,re,collections,datetime,json,hashlib,subprocess,urllib.parse,urllib.request
ROOT=pathlib.Path(__file__).resolve().parents[1]
CATEGORIES={'medicamentos':('Lista de Medicamentos','FarmaciaPopular.pdf'),'fraldas':('Lista de Fraldas Geriátricas','PopularFRALDA.pdf'),'absorventes':('Lista de Absorventes Higiênicos','PopularABS.pdf')}
def valid(s):return len(s) in (8,12,13,14) and (10-sum(int(c)*(3 if i%2==0 else 1) for i,c in enumerate(s[-2::-1]))%10)%10==int(s[-1])
def parse(pdf,category):
 import fitz
 raw=pdf.read_bytes()
 if not raw.startswith(b'%PDF-'):raise ValueError('Expected official PDF')
 text=subprocess.check_output(['pdftotext','-layout',str(pdf),'-'],text=True); doc=fitz.open(pdf); rows=[]; dates=set();counts=[]
 for i,page in enumerate([x for x in text.split('\f') if x.strip()],1):
  if CATEGORIES[category][0] not in page:raise ValueError('Wrong list category')
  matches=re.findall(r'Atualizada em\s+(\d{2}/\d{2}/\d{4})',page)
  if len(matches)!=1:raise ValueError('Ambiguous date')
  dates.add(datetime.datetime.strptime(matches[0],'%d/%m/%Y').date().isoformat()); rr=[]
  for line in page.splitlines():
   m=re.search(r'\s(\d{8,14})\s*$',line)
   if not m:continue
   parts=re.split(r'\s{2,}',line[:m.start(1)].strip()); product=parts[0]; indication=parts[1] if len(parts)>1 else ''
   if not indication and product=='DAPAGLIFLOZINA 10 MG' and 'DIABETES MELLITUS + DOENÇA' in page and 'CARDIOVASCULAR' in page:indication='DIABETES MELLITUS + DOENÇA CARDIOVASCULAR'
   if not indication or len(parts)>2:raise ValueError('Ambiguous table')
   code=m[1];rr.append(dict(code=code,product=product,indication=indication,category=category,page=i,source_file=pdf.name,valid=valid(code)))
  independent=re.findall(r'(?<!\d)\d{8,14}(?!\d)',doc[i-1].get_text())
  if not rr or collections.Counter(independent)!=collections.Counter(r['code'] for r in rr):raise ValueError('Inconsistent extraction')
  rows+=rr;counts.append(len(rr))
 if len(dates)!=1 or len(counts)!=len(doc):raise ValueError('Incomplete PDF')
 return next(iter(dates)),rows,dict(file=pdf.name,category=category,sha256=hashlib.sha256(raw).hexdigest(),pages=len(doc),rows=len(rows),valid=sum(r['valid'] for r in rows),invalid=sum(not r['valid'] for r in rows),page_counts=counts)
def build(files,old,elenco,source):
 rows=[];meta=[];dates=set()
 for cat,pdf in files.items():
  date,rr,m=parse(pdf,cat);dates.add(date);rows+=rr;meta.append(m)
  baseline=next(x['rows'] for x in old['sources'] if x['category']==cat)
  if not baseline*.8<=len(rr)<=baseline*1.3:raise ValueError('Unusual count; review required')
 if len(dates)!=1 or len(files)!=3 or len(set(x['code'] for x in rows))!=len(rows):raise ValueError('Incomplete or duplicate edition')
 date=next(iter(dates));invalid=sum(not r['valid'] for r in rows)
 if date<old['version'] or date>datetime.date.today().isoformat() or invalid>max(old['invalid']+5,20):raise ValueError('Stale edition or unusual invalid count')
 meta+= [x for x in old['sources'] if x['category']=='elenco']
 return dict(version=date,elenco_version=old['elenco_version'],source=source,total=len(rows),valid=len(rows)-invalid,invalid=invalid,sources=meta,elenco_count=len(elenco)),rows
if __name__=='__main__':
 old=json.loads((ROOT/'data/farmacia-popular/auditoria.json').read_text());elenco=json.loads((ROOT/'data/farmacia-popular/elenco.json').read_text());out=ROOT/'official-update-candidate';report=json.loads((out/'report.json').read_text());links=report['farmacia_popular']['official_links']
 # Choose only a unique complete latest month, tolerate known typo Outubrro.
 months=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];groups={}
 for url in links:
  path=urllib.parse.urlparse(url).path.lower().replace('outubrro','outubro');m=re.search(r'/codigos-de-barras/(20\d{2})/',path);cat=next((c for c in CATEGORIES if {'medicamentos':'medicamento','fraldas':'fralda','absorventes':'absorvente'}[c] in path),None);month=next((i for i,n in enumerate(months,1) if n in path),None)
  if m and cat and month:groups.setdefault((int(m[1]),month),{}).setdefault(cat,set()).add(url.split('.pdf')[0]+'.pdf')
 if not groups:raise ValueError('No recognized monthly list links')
 latest=max(groups);group=groups[latest]
 if set(group)!=set(CATEGORIES) or any(len(v)!=1 for v in group.values()):raise ValueError('Latest edition incomplete/ambiguous')
 if f'{latest[0]}-{latest[1]:02d}'<old['version'][:7]:raise ValueError('Discovered list older than active')
 class Redirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,req,fp,code,msg,headers,newurl):
   u=urllib.parse.urlparse(newurl)
   if u.scheme!='https' or u.hostname!='www.gov.br':raise ValueError('Unexpected redirect')
   return super().redirect_request(req,fp,code,msg,headers,newurl)
 opener=urllib.request.build_opener(Redirect());target=out/'popular-pdfs';target.mkdir();files={}
 for cat,urls in group.items():
  url=next(iter(urls));u=urllib.parse.urlparse(url)
  if u.scheme!='https' or u.hostname!='www.gov.br':raise ValueError('Unexpected source')
  with opener.open(urllib.request.Request(url+'/@@download/file',headers={'User-Agent':'FarmaStock-IA official catalogue check/1.0'}),timeout=60) as r:raw=r.read(10*1024*1024+1)
  if len(raw)>10*1024*1024:raise ValueError('PDF too large')
  p=target/CATEGORIES[cat][1];p.write_bytes(raw);files[cat]=p
 meta,rows=build(files,old,elenco,old['source'].rsplit('/',1)[0]+'/'+str(latest[0]))
 if meta['version'][:7]!=f'{latest[0]}-{latest[1]:02d}':raise ValueError('PDF date does not match listed month')
 compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
 (out/'popular-data.mjs').write_text('export const meta='+compact(meta)+';\nexport const elenco='+compact(elenco)+';\nexport const records='+compact(rows)+';\n')
 (out/'popular-auditoria.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)); (out/'popular-registros.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)); print('PFPB candidate',meta['version'],meta['total'])
