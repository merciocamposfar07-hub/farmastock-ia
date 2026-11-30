#!/usr/bin/env python3
"""Derive installation icons from the exact official image approved by the owner."""
from pathlib import Path
import hashlib
import base64
import re
from PIL import Image
root=Path(__file__).resolve().parents[1]/'public'
original=root/'icon-512.png'
expected='cad59439e4f82b0dc8b5cda1453745e1321ca25ab2971f8a8e1a3bffa9eda0b2'
if hashlib.sha256(original.read_bytes()).hexdigest()!=expected:
    raise SystemExit('O ícone original não corresponde ao arquivo oficial aprovado.')
with Image.open(original) as im:
    assert im.size==(512,512) and im.format=='PNG'
    src=im.convert('RGBA')
    # iOS applies the rounded mask itself. Preserve the artwork and fill transparent
    # corners with the original navy background, not black.
    color=src.getpixel((256,40))[:3]
    opaque=Image.new('RGBA',src.size,(*color,255))
    opaque.alpha_composite(src)
    for size,name in [(180,'apple-touch-icon-v2.png'),(180,'farmastock-ios-v3.png'),(180,'apple-touch-icon-v4.png'),(180,'farmastock-touch-180-v6.png'),(192,'farmastock-install-192-v4.png'),(512,'farmastock-install-512-v4.png'),(512,'farmastock-oficial-ios-v5.png'),(167,'apple-touch-icon-167x167.png'),(152,'apple-touch-icon-152x152.png'),(192,'farmastock-install-192-v3.png'),(512,'farmastock-install-512-v3.png'),(32,'favicon-32.png')]:
        img=opaque.convert('RGB').resize((size,size),Image.Resampling.LANCZOS)
        img.save(root/name,'PNG',optimize=True)
        with Image.open(root/name) as check:
            assert check.size==(size,size) and check.mode=='RGB'
    (root/'apple-touch-icon.png').write_bytes((root/'apple-touch-icon-v2.png').read_bytes())
    (root/'apple-touch-icon-precomposed.png').write_bytes((root/'farmastock-ios-v3.png').read_bytes())
    opaque.convert('RGB').save(root/'favicon.ico',format='ICO',sizes=[(16,16),(32,32),(48,48)])
    src.resize((192,192),Image.Resampling.LANCZOS).save(root/'icon-192.png','PNG',optimize=True)
# iOS 27 installation sheet may fail a separate network fetch of the touch icon.
# Embed the exact generated PNG in the HTML at build time. Keep ordinary favicon
# and manifest URLs intact for other platforms. Idempotent on repeated builds.
touch_data='data:image/png;base64,'+base64.b64encode((root/'farmastock-touch-180-v6.png').read_bytes()).decode('ascii')
for name in ['index.html','central.html','instalar-farmastock-ios.html']:
    page=root/name
    html=page.read_text(encoding='utf-8')
    for rel in ['apple-touch-icon','apple-touch-icon-precomposed']:
        pattern=r'(<link rel="'+rel+r'" sizes="180x180" href=")[^"]+(">)'
        html,count=re.subn(pattern,lambda match:match.group(1)+touch_data+match.group(2),html)
        assert count==1,(name,rel,count)
    page.write_text(html,encoding='utf-8')
print('Apple Touch Icon incorporado diretamente ao HTML, sem requisição externa na instalação.')
(root/'instalar-farmastock.html').write_bytes((root/'central.html').read_bytes())
(root/'instalar-farmastock-v4.html').write_bytes((root/'central.html').read_bytes())
print('Ícones iOS gerados a partir do original oficial com SHA-256 conferido; 180, 167, 152 e 192 px.')
