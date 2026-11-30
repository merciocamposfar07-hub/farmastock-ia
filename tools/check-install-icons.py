#!/usr/bin/env python3
"""Check exact deployed install assets, not merely the health endpoint."""
from pathlib import Path
from html.parser import HTMLParser
from PIL import Image
import hashlib,io,json,sys,time,urllib.request,base64
root=Path(__file__).resolve().parents[1]/'public'
icons={'/farmastock-touch-180-v6.png':180,'/farmastock-oficial-ios-v5.png':512,'/apple-touch-icon-v4.png':180,'/farmastock-install-192-v4.png':192,'/farmastock-install-512-v4.png':512,'/apple-touch-icon-v2.png':180,'/apple-touch-icon.png':180,'/apple-touch-icon-167x167.png':167,'/apple-touch-icon-152x152.png':152,'/icon-192.png':192,'/icon-512.png':512,'/farmastock-ios-v3.png':180,'/farmastock-install-192-v3.png':192,'/farmastock-install-512-v3.png':512,'/apple-touch-icon-precomposed.png':180,'/favicon-32.png':32}
class Head(HTMLParser):
    def __init__(self):
        super().__init__();self.inhead=False;self.links=[]
    def handle_starttag(self,tag,attrs):
        if tag=='head':self.inhead=True
        if self.inhead and tag=='link':self.links.append(dict(attrs))
    def handle_endtag(self,tag):
        if tag=='head':self.inhead=False
def check(read):
    expected_touch=read('/farmastock-touch-180-v6.png','image/png')
    for path in ['/', '/central','/central.html','/instalar-farmastock','/instalar-farmastock.html','/instalar-farmastock-v4','/instalar-farmastock-v4.html','/?app=farmastock-ia','/instalar-farmastock-ios','/instalar-farmastock-ios.html']:
        head=Head();head.feed(read(path,'text/html').decode())
        for rel in ['apple-touch-icon','apple-touch-icon-precomposed']:
            items=[x for x in head.links if x.get('rel')==rel]
            assert len(items)==1 and items[0].get('sizes')=='180x180',path+' tag '+rel
            href=items[0].get('href','')
            assert href.startswith('data:image/png;base64,'),path+' ícone não incorporado'
            assert base64.b64decode(href.split(',',1)[1],validate=True)==expected_touch,path+' ícone incorporado diverge do oficial'
        assert any(x.get('rel')=='icon' and x.get('href')=='/farmastock-touch-180-v6.png' for x in head.links),path+' sem favicon oficial'
        assert any(x.get('rel')=='manifest' and x.get('href')=='/manifest-farmastock-ios-v6.webmanifest' for x in head.links),path
    landing=read('/instalar-farmastock-ios','text/html').decode()
    assert '<script src=' not in landing and 'serviceWorker.register' not in landing and 'location.replace' in landing
    assert '/farmastock-touch-180-v6.png' in landing
    manifest=json.loads(read('/manifest-farmastock-ios-v6.webmanifest','manifest'))
    assert manifest==json.loads(read('/manifest.webmanifest','manifest'))
    assert manifest['name']=='FarmaStock IA' and manifest['id']=='/' and manifest['start_url']=='/?app=farmastock-ia'
    assert manifest['icons'][0]['src']=='/farmastock-oficial-ios-v5.png'
    for item in manifest['icons']:
        assert item['src'] in icons and item['sizes']==f"{icons[item['src']]}x{icons[item['src']]}"
    for path,size in icons.items():
        data=read(path,'image/png')
        assert hashlib.sha256(data).digest()==hashlib.sha256((root/path.lstrip('/')).read_bytes()).digest(),path+' diverge do pacote'
        with Image.open(io.BytesIO(data)) as image:
            image.load()
            assert image.format=='PNG' and image.size==(size,size),path+' PNG inválido'
            if path.startswith(('/apple-touch-icon','/farmastock-ios','/farmastock-install','/farmastock-oficial','/farmastock-touch')):assert image.mode=='RGB',path+' não opaco'
    assert hashlib.sha256(read('/icon-512.png','image/png')).hexdigest()=='cad59439e4f82b0dc8b5cda1453745e1321ca25ab2971f8a8e1a3bffa9eda0b2'
    with Image.open(io.BytesIO(read('/favicon.ico','ico'))) as image:assert image.format=='ICO' and (32,32) in image.ico.sizes()
    assert (root/'apple-touch-icon.png').read_bytes()==(root/'apple-touch-icon-v2.png').read_bytes()
def local(path,mime):
    return (root/('index.html' if path in ('/','/?app=farmastock-ia') else 'central.html' if path=='/central' else 'instalar-farmastock.html' if path=='/instalar-farmastock' else 'instalar-farmastock-v4.html' if path=='/instalar-farmastock-v4' else 'instalar-farmastock-ios.html' if path=='/instalar-farmastock-ios' else path.lstrip('/'))).read_bytes()
check(local)
print('Ícone oficial, tamanhos, HTML e manifesto: pacote aprovado.')
if len(sys.argv)>1:
    base=sys.argv[1].rstrip('/')
    def remote(path,mime):
        req=urllib.request.Request(base+path,headers={'User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1','Cache-Control':'no-cache'})
        with urllib.request.urlopen(req,timeout=15) as r:
            actual=r.headers.get_content_type()
            assert actual==mime or (mime=='ico' and actual in ('image/x-icon','image/vnd.microsoft.icon','application/octet-stream')) or (mime=='manifest' and actual in ('application/manifest+json','application/json')),path+' MIME '+actual
            return r.read()
    for i in range(6):
        try:
            check(remote);print('ICONES_IOS_PUBLICADOS_VERIFICADOS=true — HTML público, PNG incorporado, MIME, dimensões e SHA-256 conferidos.');break
        except Exception as err:
            print('Verificação de ícones:',type(err).__name__,str(err)[:200])
            if i==5:raise
            time.sleep(5)
