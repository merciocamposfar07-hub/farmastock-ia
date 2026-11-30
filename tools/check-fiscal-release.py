from pathlib import Path
import hashlib,json,urllib.request,sys,time
root=Path(__file__).resolve().parents[1]/'public'
base=sys.argv[1].rstrip('/')
def get(path):
    sep='&' if '?' in path else '?'
    req=urllib.request.Request(base+path+sep+'release_check=r26-'+str(time.time_ns()),headers={'Cache-Control':'no-cache','User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1'})
    with urllib.request.urlopen(req,timeout=20) as r: return r.read()
for route in ['/','/central.html','/central-r26.html','/?app=farmastock-ia']:
    for attempt in range(6):
        html=get(route).decode()
        if 'revisão 26' in html: break
        time.sleep(5)
    assert 'revisão 26' in html,route
    for name in ['photo-text','ocr-fields','operations','fiscal-reader','fiscal-pdf','fiscal-receiving','central','xlsx-read','sale']:
        assert 'src="'+name+'-r26.js"' in html,(route,name)
for name in ['photo-text','ocr-fields','operations','fiscal-reader','fiscal-pdf','fiscal-receiving','central','xlsx-read','sale']:
    path=name+'-r26.js'
    assert hashlib.sha256(get('/'+path)).digest()==hashlib.sha256((root/path).read_bytes()).digest(),path
assert json.loads(get('/api/health?check=fiscal-r26'))['revision']=='homologacao-20261130-r26'
print('RELEASE_FISCAL_R26_PUBLICA_VERIFICADA: HTML e nove scripts por SHA-256.')
