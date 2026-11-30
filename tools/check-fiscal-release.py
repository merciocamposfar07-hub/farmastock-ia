from pathlib import Path
import hashlib,json,urllib.request,sys
root=Path(__file__).resolve().parents[1]/'public'
base=sys.argv[1].rstrip('/')
def get(path):
    req=urllib.request.Request(base+path,headers={'Cache-Control':'no-cache','User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1'})
    with urllib.request.urlopen(req,timeout=20) as r: return r.read()
for route in ['/','/central.html','/central-r15.html','/?app=farmastock-ia']:
    html=get(route).decode()
    assert 'revisão 15' in html,route
    for name in ['photo-text','ocr-fields','operations','fiscal-reader','fiscal-pdf','fiscal-receiving','central']:
        assert 'src="'+name+'-r15.js"' in html,(route,name)
for name in ['photo-text','ocr-fields','operations','fiscal-reader','fiscal-pdf','fiscal-receiving','central']:
    path=name+'-r15.js'
    assert hashlib.sha256(get('/'+path)).digest()==hashlib.sha256((root/path).read_bytes()).digest(),path
assert json.loads(get('/api/health?check=fiscal-r15'))['revision']=='homologacao-20261130-r15'
print('RELEASE_FISCAL_R15_PUBLICA_VERIFICADA: HTML e sete scripts por SHA-256.')
