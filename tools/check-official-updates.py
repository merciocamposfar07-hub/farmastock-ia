#!/usr/bin/env python3
"""Daily candidate generation, not automatic clinical or PFPB approval.
Run from repository root; does not modify the live public catalogue.
"""
import pathlib,urllib.request,urllib.parse,hashlib,json,subprocess,sys,datetime,html.parser,re
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'official-update-candidate';OUT.mkdir(exist_ok=False)
manifest=json.loads((ROOT/'public/anvisa-catalog/manifest.json').read_text())
allowed={'dados.anvisa.gov.br','www.gov.br'}
class Redirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  u=urllib.parse.urlparse(newurl)
  if u.scheme!='https' or u.hostname not in allowed:raise ValueError('Redirecionamento fora da fonte autorizada')
  return super().redirect_request(req,fp,code,msg,headers,newurl)
opener=urllib.request.build_opener(Redirect())
def get(url,max_bytes=100*1024*1024):
 u=urllib.parse.urlparse(url)
 if u.scheme!='https' or u.hostname not in allowed:raise ValueError('Fonte não autorizada')
 with opener.open(urllib.request.Request(url,headers={'User-Agent':'FarmaStock-IA official catalogue check/1.0'}),timeout=120) as r:
  b=r.read(max_bytes+1)
  if not b or len(b)>max_bytes:raise ValueError('Resposta vazia ou acima do limite')
  return b
class Links(html.parser.HTMLParser):
 def __init__(self):super().__init__();self.links=[]
 def handle_starttag(self,tag,attrs):
  if tag=='a':
   href=dict(attrs).get('href','')
   if href:self.links.append(href)
def links(url):
 p=Links();p.feed(get(url,5*1024*1024).decode('utf-8'));return sorted(set(urllib.parse.urljoin(url,x) for x in p.links if urllib.parse.urlparse(urllib.parse.urljoin(url,x)).hostname=='www.gov.br'))
report={'checked_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'anvisa':[],'farmacia_popular':{},'activation':'pending review/deployment'}; errors=[];changed=False; paths=[]
for source in manifest['sources']:
 try:
  raw=get(source['url']); name=source['name']; p=OUT/name;p.write_bytes(raw);paths.append(p);h=hashlib.sha256(raw).hexdigest();diff=h!=source['sha256'];changed|=diff;report['anvisa'].append({'name':name,'sha256':h,'changed':diff})
 except Exception as e:errors.append(f"{source['name']}: {type(e).__name__}: {e}")
if len(paths)==2 and changed:
 try:subprocess.run([sys.executable,str(ROOT/'tools/build-anvisa.py'),'--cmed',str(paths[0]),'--registro',str(paths[1]),'--out',str(OUT/'anvisa-catalog')],check=True);report['anvisa_candidate']='generated; review and publish separately'
 except Exception as e:errors.append('Catálogo candidato: '+str(e))
# Discover links, not an invented fixed current PDF URL. All candidates require version review.
try:
 base='https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular/codigos-de-barras'; all_links=links(base); years=[x for x in all_links if re.search(r'/codigos-de-barras/20\d{2}(?:/20\d{2})?/?$',urllib.parse.urlparse(x).path)]; year=max([int(re.search(r'/codigos-de-barras/(20\d{2})',x)[1]) for x in years]+[datetime.date.today().year]); pages=set(x for x in years if f'/{year}' in x);pages.update([f'{base}/{year}',f'{base}/{year}/{year}']);pdfs=set()
 for page in sorted(pages):
  try:pdfs.update(x for x in links(page) if '/codigos-de-barras/' in x and '.pdf' in x.lower() and any(t in x.lower() for t in ['medicamento','fralda','absorvente']))
  except Exception:continue
 if not pdfs:raise ValueError('Nenhum link de lista localizado; revisar fonte')
 report['farmacia_popular']={'year':year,'official_links':sorted(pdfs),'status':'links discovered; identify newest edition and validate PDF before activation'}
 # Fingerprint the listed URLs for comparison by the administrator. No implicit choice of a latest edition.
 report['farmacia_popular']['link_sha256']=hashlib.sha256('\n'.join(sorted(pdfs)).encode()).hexdigest()
except Exception as e:errors.append('Farmácia Popular: '+str(e))
report['errors']=errors;(OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(json.dumps(report,ensure_ascii=False,indent=2));sys.exit(1 if errors else 0)
