from pathlib import Path
import hashlib,json,urllib.request,sys,time
root=Path(__file__).resolve().parents[1]/'public'
base=sys.argv[1].rstrip('/')
def get(path):
    sep='&' if '?' in path else '?'
    req=urllib.request.Request(base+path+sep+'release_check=r33-'+str(time.time_ns()),headers={'Cache-Control':'no-cache','User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1'})
    with urllib.request.urlopen(req,timeout=20) as r: return r.read()
for route in ['/','/central.html','/central-r33.html','/?app=farmastock-ia']:
    for attempt in range(6):
        html=get(route).decode()
        if 'revisão 33' in html: break
        time.sleep(5)
    assert 'revisão 33' in html,route
    for name in ['photo-text','ocr-fields','operations','fiscal-reader','fiscal-pdf','fiscal-receiving','central','xlsx-read','sale','device-enroll']:
        assert 'src="'+name+'-r33-'+hashlib.sha256((root/(name+'.js')).read_bytes()).hexdigest()[:16]+'.js"' in html,(route,name)
for name in ['photo-text','ocr-fields','operations','fiscal-reader','fiscal-pdf','fiscal-receiving','central','xlsx-read','sale','device-enroll']:
    path=name+'-r33-'+hashlib.sha256((root/(name+'.js')).read_bytes()).hexdigest()[:16]+'.js'
    assert hashlib.sha256(get('/'+path)).digest()==hashlib.sha256((root/path).read_bytes()).digest(),path
assert json.loads(get('/api/health?check=fiscal-r33'))['revision']=='homologacao-20261130-r33'
print('RELEASE_FISCAL_R33_PUBLICA_VERIFICADA: HTML e dez scripts por SHA-256.')

assert 'enrollment-standalone-r33.js' in get('/autorizar-r33').decode()
for path in ['enrollment-standalone-r33.js','device-enroll-r33.js']:
    assert hashlib.sha256(get('/'+path)).digest()==hashlib.sha256((root/path).read_bytes()).digest(),path
print('AUTORIZACAO_R33_PUBLICA_VERIFICADA')
