#!/usr/bin/env python3
"""Extract CANDIDATE EANs from an official PDF saved locally. Review every entry,
including fraldas/insumos and the total; do not activate an unverified list.
Usage: python tools/extract-popular.py lista-oficial.pdf candidatos.txt
Requires pdftotext. Does not activate or upload any data.
"""
import re, subprocess, sys, pathlib
source,output=map(pathlib.Path,sys.argv[1:])
if output.exists(): raise SystemExit('Destino já existe.')
def valid(s):return (10-sum(int(c)*(3 if i%2==0 else 1) for i,c in enumerate(s[-2::-1]))%10)%10==int(s[-1])
text=subprocess.run(['pdftotext','-layout',str(source),'-'],check=True,capture_output=True,text=True).stdout
codes=sorted({c for c in re.findall(r'(?<!\d)(?:\d{14}|\d{13}|\d{12}|\d{8})(?!\d)',text) if valid(c)})
if not codes:raise SystemExit('Nenhum candidato encontrado. Confira o PDF original.')
output.write_text('\n'.join(codes)+'\n',encoding='utf-8')
print(f'{len(codes)} candidatos; revisar integralmente antes da ativação.')
