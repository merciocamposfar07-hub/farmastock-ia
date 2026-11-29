#!/usr/bin/env python3
"""Extract a professional leaflet for human clinical review. Never generates a dose.
Usage: python tools/prepare-bula.py bula.pdf --source URL --out directory
Requires pdftotext. Review original PDF and supplements before creating guide records.
"""
import argparse, hashlib, json, pathlib, re, subprocess, datetime
p=argparse.ArgumentParser();p.add_argument('pdf');p.add_argument('--source',required=True);p.add_argument('--out',required=True);a=p.parse_args();f=pathlib.Path(a.pdf);out=pathlib.Path(a.out)
if not a.source.startswith(('https://consultas.anvisa.gov.br/','https://www.gov.br/anvisa/')):raise SystemExit('Informe fonte oficial Anvisa.')
raw=f.read_bytes()
if not raw.startswith(b'%PDF-'):raise SystemExit('Esperado PDF original')
text=subprocess.run(['pdftotext','-layout',str(f),'-'],check=True,capture_output=True,text=True).stdout
if len(text.strip())<100:raise SystemExit('Texto insuficiente; revisar PDF manualmente.')
# A heading match is only a navigation aid; no paragraph becomes a clinical instruction automatically.
headings=[]
for i,l in enumerate(text.splitlines(),1):
 if re.match(r'^\s*\d{1,2}\.\s*(INDICAÇ(?:ÕES|ÃO)|POSOLOGIA|CONTRAINDICAÇ(?:ÕES|ÃO)|ADVERTÊNCIAS|INTERAÇÕES|REAÇÕES ADVERSAS|SUPERDOSE|CARACTERÍSTICAS FARMACOLÓGICAS)',l,re.I):headings.append({'line':i,'heading':l.strip()})
out.mkdir(parents=True,exist_ok=False)
(out/'bula-texto.txt').write_text(text,encoding='utf-8')
(out/'fonte.json').write_text(json.dumps({'source':a.source,'file':f.name,'sha256':hashlib.sha256(raw).hexdigest(),'extracted':datetime.date.today().isoformat(),'reviewed':False,'headings':headings},ensure_ascii=False,indent=2),encoding='utf-8')
(out/'rascunho-nao-validado.json').write_text(json.dumps([dict(drug='',active='',brand='',lab='',strength='',form='',classification='',indication='',population='',regimen='',food='',source=a.source,reviewDate='',contraindications='',interactions='',warnings='',adverse='',renalHepatic='',dispensing='',fixed=False)],ensure_ascii=False,indent=2),encoding='utf-8')
print('Texto e rascunho vazios de posologia gerados; confira a bula original. Não importar sem preencher e validar.')
