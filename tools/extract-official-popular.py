#!/usr/bin/env python3
"""Merge all three locally downloaded official lists, with provenance and audit totals.
No network, no automatic activation. pdftotext required. Inspect each original PDF.
Usage: python tools/extract-official-popular.py --med medicamentos.pdf --fraldas fraldas.pdf --absorventes absorventes.pdf --out pasta-nova
"""
import argparse, hashlib, json, pathlib, re, subprocess
p=argparse.ArgumentParser();p.add_argument('--med',required=True);p.add_argument('--fraldas',required=True);p.add_argument('--absorventes',required=True);p.add_argument('--out',required=True);a=p.parse_args();out=pathlib.Path(a.out)
def valid(s):return (10-sum(int(c)*(3 if i%2==0 else 1) for i,c in enumerate(s[-2::-1]))%10)%10==int(s[-1])
all_codes=set();audit=[]
for category,path in [('medicamentos',a.med),('fraldas',a.fraldas),('absorventes',a.absorventes)]:
 f=pathlib.Path(path);raw=f.read_bytes()
 if not raw.startswith(b'%PDF-'):raise SystemExit(f'{f}: esperado PDF original')
 text=subprocess.run(['pdftotext','-layout',str(f),'-'],check=True,capture_output=True,text=True).stdout
 rows=[];rejected=[]
 for n,line in enumerate(text.splitlines(),1):
  for code in re.findall(r'(?<!\d)(?:\d{14}|\d{13}|\d{12}|\d{8})(?!\d)',line):
   (rows if valid(code) else rejected).append({'line':n,'code':code,'context':line.strip()})
 codes=set(x['code'] for x in rows)
 if not codes:raise SystemExit(f'{f}: nenhum EAN candidato; verificar arquivo.')
 all_codes|=codes;audit.append({'category':category,'filename':f.name,'sha256':hashlib.sha256(raw).hexdigest(),'distinct':len(codes),'rows':rows,'rejected':rejected})
if len({x['sha256'] for x in audit})!=3:raise SystemExit('As três listas precisam ser arquivos distintos.')
out.mkdir(parents=True,exist_ok=False)
(out/'candidatos-ean.txt').write_text('\n'.join(sorted(all_codes))+'\n',encoding='utf-8')
(out/'auditoria.json').write_text(json.dumps({'reviewed':False,'distinct_union':len(all_codes),'sources':audit},ensure_ascii=False,indent=2),encoding='utf-8')
print(f'{len(all_codes)} candidatos distintos; conferência integral obrigatória antes de ativar.')
