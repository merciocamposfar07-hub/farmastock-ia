import importlib.util,json,pathlib,tempfile,shutil
root=pathlib.Path(__file__).resolve().parents[1];spec=importlib.util.spec_from_file_location('elenco',root/'tools/elenco-update.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);base=root/'data/farmacia-popular';old=json.loads((base/'auditoria.json').read_text());rows=json.loads((base/'elenco.json').read_text());p=base/'originais/PopularMED.pdf';date,r,s=m.parse(p,old,rows);assert date==old['elenco_version'] and r==rows and s==old['sources'][-1]
with tempfile.TemporaryDirectory() as tmp:
 p2=pathlib.Path(tmp)/'invalid.pdf';p2.write_bytes(b'<html>error</html>')
 try:m.parse(p2,old,rows);raise AssertionError('Accepted HTML')
 except ValueError:pass
 try:m.parse(p,{**old,'elenco_version':'2099-01-01'},rows);raise AssertionError('Accepted stale PDF')
 except ValueError:pass
 try:m.parse(p,old,[{**rows[0],'product':'divergente'}]+rows[1:]);raise AssertionError('Accepted same-day changed content')
 except ValueError:pass
print(f'Elenco: {len(rows)} registros, hash, versão, rejeição de HTML, regressão e alteração sem nova data OK')
with tempfile.TemporaryDirectory() as tmp:
 import subprocess
 t=pathlib.Path(tmp);(t/'tools').mkdir();(t/'src').mkdir();shutil.copy(root/'tools/stage-popular.py',t/'tools');shutil.copytree(base,t/'data/farmacia-popular');out=t/'official-update-candidate';out.mkdir();shutil.copytree(base/'originais',out/'popular-pdfs');records=json.loads((base/'registros.json').read_text());new={**old,'elenco_version':'2026-09-01'};new['sources']=[dict(x) for x in old['sources']]
 (out/'popular-auditoria.json').write_text(json.dumps(new));(out/'popular-registros.json').write_text(json.dumps(records));(out/'popular-elenco.json').write_text(json.dumps(rows));(out/'popular-data.mjs').write_text('// synthetic candidate for staging test only');subprocess.run(['python',str(t/'tools/stage-popular.py')],check=True);assert json.loads((t/'data/farmacia-popular/auditoria.json').read_text())['elenco_version']=='2026-09-01';assert (t/'src/popular-data.mjs').exists()
print('Ativação de nova edição do elenco com mesma versão EAN: OK (candidato sintético, sem publicação)')
