#!/usr/bin/env python3
import pathlib,json,shutil,csv,hashlib
root=pathlib.Path(__file__).resolve().parents[1];out=root/'official-update-candidate';base=root/'data/farmacia-popular';old=json.loads((base/'auditoria.json').read_text());new=json.loads((out/'popular-auditoria.json').read_text());rows=json.loads((out/'popular-registros.json').read_text())
if old['version']==new['version']:
 if {s['category']:s['sha256'] for s in old['sources'] if s['category']!='elenco'}!={s['category']:s['sha256'] for s in new['sources'] if s['category']!='elenco'}:raise ValueError('Same-date EAN revision requires review')
if old['version']==new['version'] and old['elenco_version']==new['elenco_version']:
 if {s['category']:s['sha256'] for s in old['sources']}!={s['category']:s['sha256'] for s in new['sources']}:raise ValueError('Same-date revision requires review')
 print('PFPB unchanged');raise SystemExit(0)
if new['version']<old['version'] or new['elenco_version']<old['elenco_version']:raise ValueError('Older PFPB revision')
elenco=json.loads((out/'popular-elenco.json').read_text())
if len(elenco)!=new['elenco_count'] or len(rows)!=new['total'] or len({r['code'] for r in rows})!=new['total'] or sum(bool(r['valid']) for r in rows)!=new['valid']:raise ValueError('Candidate counts inconsistent')
for source in new['sources']:
 p=out/'popular-pdfs'/source['file']
 if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=source['sha256']:raise ValueError('Candidate PDF checksum mismatch')
shutil.copyfile(out/'popular-data.mjs',root/'src/popular-data.mjs');shutil.copyfile(out/'popular-auditoria.json',base/'auditoria.json');shutil.copyfile(out/'popular-registros.json',base/'registros.json')
shutil.copyfile(out/'popular-elenco.json',base/'elenco.json')
for p in (out/'popular-pdfs').glob('*.pdf'):shutil.copyfile(p,base/'originais'/p.name)
(base/'ean-validos.txt').write_text('\n'.join(sorted(r['code'] for r in rows if r['valid']))+'\n')
with (base/'ean-conferir.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]),delimiter=';');w.writeheader();w.writerows(r for r in rows if not r['valid'])
print('PFPB staged',new['version'])
