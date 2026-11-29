#!/usr/bin/env python3
"""Build immutable reference snapshot from the supplied official PDFs. Requires pdftotext, PyMuPDF, pdfplumber."""
import collections, hashlib, json, pathlib, re, subprocess, csv
import fitz, pdfplumber
root=pathlib.Path(__file__).resolve().parents[1]; dest=root/'data/farmacia-popular'; originals=dest/'originais'
source='https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular/codigos-de-barras/2026'
version='2026-10-16'; elenco_version='2026-08-31'
def valid(s):return len(s) in (8,12,13,14) and (10-sum(int(c)*(3 if i%2==0 else 1) for i,c in enumerate(s[-2::-1]))%10)%10==int(s[-1])
def dump(x):return json.dumps(x,ensure_ascii=False,indent=2)+'\n'
rows=[]; sources=[]
for category,name in [('medicamentos','FarmaciaPopular.pdf'),('fraldas','PopularFRALDA.pdf'),('absorventes','PopularABS.pdf')]:
 p=originals/name; t=subprocess.check_output(['pdftotext','-layout',str(p),'-'],text=True); doc=fitz.open(p); categoryrows=[]; counts=[]
 for i,page in enumerate(t.split('\f'),1):
  if not page.strip():continue
  assert 'Atualizada em 16/10/2026' in page, (name,i)
  rr=[]
  for line in page.splitlines():
   m=re.search(r'\s(\d{8,14})\s*$',line)
   if not m:continue
   code=m[1]; parts=re.split(r'\s{2,}',line[:m.start(1)].strip()); product=parts[0]; indication=parts[1] if len(parts)>1 else ''
   if not indication and product=='DAPAGLIFLOZINA 10 MG':
    # The official EAN table prints this indication on two lines above/below the product row.
    assert 'DIABETES MELLITUS + DOENÇA' in page and 'CARDIOVASCULAR' in page
    indication='DIABETES MELLITUS + DOENÇA CARDIOVASCULAR'
   assert indication and len(parts)<=2,(name,i,line)
   rr.append(dict(code=code,product=product,indication=indication,category=category,page=i,source_file=name,valid=valid(code)))
  independently=re.findall(r'(?<!\d)\d{8,14}(?!\d)',doc[i-1].get_text())
  assert collections.Counter(independently)==collections.Counter(r['code'] for r in rr),(name,i)
  counts.append(len(rr)); categoryrows.extend(rr)
 assert len(counts)==len(doc)
 sources.append(dict(file=name,category=category,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),pages=len(doc),rows=len(categoryrows),valid=sum(r['valid'] for r in categoryrows),invalid=sum(not r['valid'] for r in categoryrows),page_counts=counts)); rows.extend(categoryrows)
assert len({r['code'] for r in rows})==len(rows),'Duplicates require review'
p=originals/'PopularMED.pdf'; elenco=[]
with pdfplumber.open(p) as pdf:
 table=pdf.pages[0].extract_tables()[0]; category=''
 for row in table[2:]:
  if not row[2]:continue
  if row[1]:category=row[1]
  assert category; elenco.append(dict(indication=category,product=row[2]))
 assert 'Atualizada em 31/08/2026' in pdf.pages[0].extract_text()
sources.append(dict(file=p.name,category='elenco',sha256=hashlib.sha256(p.read_bytes()).hexdigest(),pages=1,rows=len(elenco)))
meta=dict(version=version,elenco_version=elenco_version,source=source,total=len(rows),valid=sum(r['valid'] for r in rows),invalid=sum(not r['valid'] for r in rows),sources=sources,elenco_count=len(elenco))
(dest/'auditoria.json').write_text(dump(meta)); (dest/'elenco.json').write_text(dump(elenco)); (dest/'registros.json').write_text(dump(rows)); (dest/'ean-validos.txt').write_text('\n'.join(sorted(r['code'] for r in rows if r['valid']))+'\n')
with (dest/'ean-conferir.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]),delimiter=';');w.writeheader();w.writerows(r for r in rows if not r['valid'])
# compact deterministic module for Workers; not dependent on an import request or D1 seeding.
compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
(root/'src/popular-data.mjs').write_text('// Generated from the four supplied PDFs; see data/farmacia-popular/auditoria.json.\nexport const meta='+compact(meta)+';\nexport const elenco='+compact(elenco)+';\nexport const records='+compact(rows)+';\n')
print(dump(meta))
