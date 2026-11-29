#!/usr/bin/env python3
"""Validate the official PFPB elenco separately from EAN editions; fail closed."""
import datetime, hashlib, json, pathlib, re, subprocess, urllib.request, urllib.parse
ROOT=pathlib.Path(__file__).resolve().parents[1]
URL='https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular/arquivos/lista-de-medicamentos-e-insumos-pfpb.pdf/@@download/file'
def parse(pdf,old,old_rows):
 import pdfplumber,fitz
 raw=pdf.read_bytes()
 if not raw.startswith(b'%PDF-') or len(raw)>10*1024*1024:raise ValueError('Elenco inválido')
 with fitz.open(pdf) as doc:
  text='\n'.join(p.get_text() for p in doc); pages=len(doc)
 dates=set(re.findall(r'Atualizada em\s+(\d{2}/\d{2}/\d{4})',text))
 if len(dates)!=1 or 'Elenco de Medicamentos e Insumos' not in text:raise ValueError('Título/data não identificados')
 version=datetime.datetime.strptime(next(iter(dates)),'%d/%m/%Y').date().isoformat()
 rows=[]; category=None
 with pdfplumber.open(pdf) as doc:
  for page in doc.pages:
   tables=page.extract_tables()
   if len(tables)!=1:raise ValueError('Estrutura de tabela mudou')
   header=False
   for row in tables[0]:
    if len(row)!=4:raise ValueError('Colunas inesperadas')
    if row[1]=='Indicação' and row[2]=='Princípio Ativo/Insumos':header=True;continue
    if not header or not row[2]:continue
    if row[1]:category=' '.join(row[1].split())
    if not category:raise ValueError('Indicação ausente')
    product=' '.join(row[2].split())
    if product.casefold() not in ' '.join(text.split()).casefold():raise ValueError('Extração independente divergente')
    rows.append(dict(indication=category,product=product))
   if not header:raise ValueError('Cabeçalho ausente')
 if not .8*len(old_rows)<=len(rows)<=1.3*len(old_rows) or len({(r['indication'],r['product']) for r in rows})!=len(rows):raise ValueError('Contagem ou duplicidade fora do esperado')
 if version<old['elenco_version'] or version>datetime.date.today().isoformat():raise ValueError('Data inválida')
 source=dict(file='PopularMED.pdf',category='elenco',sha256=hashlib.sha256(raw).hexdigest(),pages=pages,rows=len(rows))
 if version==old['elenco_version'] and rows!=old_rows:raise ValueError('Elenco alterado sem mudança da data; revisão necessária')
 return version,rows,source

def download(target):
 class Redirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,req,fp,code,msg,headers,newurl):
   u=urllib.parse.urlparse(newurl)
   if u.scheme!='https' or u.hostname!='www.gov.br':raise ValueError('Redirecionamento externo')
   return super().redirect_request(req,fp,code,msg,headers,newurl)
 with urllib.request.build_opener(Redirect()).open(urllib.request.Request(URL,headers={'User-Agent':'FarmaStock-IA official catalogue check/1.0'}),timeout=60) as r:raw=r.read(10*1024*1024+1)
 if not raw.startswith(b'%PDF-') or len(raw)>10*1024*1024:raise ValueError('Resposta de elenco inválida')
 target.write_bytes(raw)

def update(root=ROOT):
 base=root/'data/farmacia-popular';out=root/'official-update-candidate';old=json.loads((base/'auditoria.json').read_text());old_rows=json.loads((base/'elenco.json').read_text());target=out/'popular-pdfs/PopularMED.pdf';download(target);version,rows,source=parse(target,old,old_rows)
 meta=json.loads((out/'popular-auditoria.json').read_text());records=json.loads((out/'popular-registros.json').read_text());meta.update(elenco_version=version,elenco_count=len(rows));meta['sources']=[s for s in meta['sources'] if s['category']!='elenco']+[source]
 if version==old['elenco_version']:
  # A regenerated identical-content PDF must not trigger an unnecessary release.
  meta['sources'][-1]=next(s for s in old['sources'] if s['category']=='elenco');target.write_bytes((base/'originais/PopularMED.pdf').read_bytes())
 compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
 (out/'popular-data.mjs').write_text('export const meta='+compact(meta)+';\nexport const elenco='+compact(rows)+';\nexport const records='+compact(records)+';\n');(out/'popular-auditoria.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));(out/'popular-elenco.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Elenco candidato:',version,len(rows))
if __name__=='__main__':update()
