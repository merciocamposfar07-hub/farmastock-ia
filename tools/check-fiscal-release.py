from pathlib import Path
import hashlib,json,urllib.request,urllib.error,sys,time
root=Path(__file__).resolve().parents[1]/'public'
base=sys.argv[1].rstrip('/')
def get(path):
    sep='&' if '?' in path else '?'
    req=urllib.request.Request(base+path+sep+'release_check=visual-r59-'+str(time.time_ns()),headers={'Cache-Control':'no-cache','User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1'})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req,timeout=20) as r: return r.read()
        except (urllib.error.URLError,TimeoutError):
            if attempt==4: raise
            time.sleep(3)
def verify_asset(path):
    expected=hashlib.sha256((root/path).read_bytes()).digest()
    last='not checked'
    for attempt in range(18):
        try:
            if hashlib.sha256(get('/'+path)).digest()==expected:
                print('Asset verificado:',path)
                return
            last='SHA-256 divergente'
        except (urllib.error.URLError,TimeoutError) as exc:
            last=str(exc)
        if attempt<17: time.sleep(5)
    raise AssertionError(f'{path}: {last}')
names=['photo-text','ocr-fields','operations','fiscal-reader','fiscal-pdf','fiscal-receiving','central','xlsx-read','sale','device-enroll','completion','core']
expected={name:'src="'+name+'-r33-'+hashlib.sha256((root/(name+'.js')).read_bytes()).hexdigest()[:16]+'.js"' for name in names}
for route in ['/','/central.html','/central-r33.html','/?app=farmastock-ia']:
    for attempt in range(18):
        html=get(route).decode()
        missing=[name for name,tag in expected.items() if tag not in html]
        if 'revisão 59' in html and '/theme.css?v=visual-r59' in html and not missing: break
        time.sleep(5)
    assert 'revisão 59' in html and '/theme.css?v=visual-r59' in html,route
    assert not missing,(route,missing)
for name in ['photo-text','ocr-fields','operations','fiscal-reader','fiscal-pdf','fiscal-receiving','central','xlsx-read','sale','device-enroll','completion','core']:
    path=name+'-r33-'+hashlib.sha256((root/(name+'.js')).read_bytes()).hexdigest()[:16]+'.js'
    verify_asset(path)
assert json.loads(get('/api/health?check=fiscal-r33'))['revision']=='homologacao-20261130-r33'
verify_asset('theme.css')
verify_asset('sw.js')
verify_asset('turnover.js')
verify_asset('product-classification.js')
verify_asset('anvisa-catalog.js')
verify_asset('anvisa-catalog/references.json')
assert set(json.loads(get('/api/pharmacy/identity')).keys())=={'name'}
print('RELEASE_VISUAL_R59_PUBLICA_VERIFICADA: HTML, CSS, PWA e doze scripts por SHA-256; compatibilidade fiscal R33.')

assert 'enrollment-standalone-r33.js' in get('/autorizar-r33').decode()
for path in ['enrollment-standalone-r33.js','device-enroll-r33.js']:
    assert hashlib.sha256(get('/'+path)).digest()==hashlib.sha256((root/path).read_bytes()).digest(),path
print('AUTORIZACAO_R33_PUBLICA_VERIFICADA')
