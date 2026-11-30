#!/usr/bin/env python3
"""Optional, removable iOS Web Clip with embedded official icon.
No MDM enrollment, certificates, VPN, permissions or other settings.
"""
from pathlib import Path
import plistlib
import hashlib
import json
root=Path(__file__).resolve().parents[1]/'public'
base='https://farmastock-ia-homologacao.merciocamposfar.workers.dev'
original=root/'icon-512.png'
assert hashlib.sha256(original.read_bytes()).hexdigest()=='cad59439e4f82b0dc8b5cda1453745e1321ca25ab2971f8a8e1a3bffa9eda0b2'
clip={
 'PayloadType':'com.apple.webClip.managed','PayloadVersion':1,
 'PayloadIdentifier':'br.farmastock.ia.webclip','PayloadUUID':'1BEE00A5-6243-4C1C-B275-34A6CBB230E9',
 'PayloadDisplayName':'FarmaStock IA','Label':'FarmaStock IA','URL':base+'/central',
 'FullScreen':True,'IsRemovable':True,'Precomposed':True,
 'Icon':(root/'farmastock-ios-v3.png').read_bytes()
}
profile={
 'PayloadType':'Configuration','PayloadVersion':1,'PayloadIdentifier':'br.farmastock.ia.install',
 'PayloadUUID':'9EF7A910-BD98-44C4-ACB3-83E82DBF5739','PayloadDisplayName':'FarmaStock IA',
 'PayloadDescription':'Somente adiciona um atalho web removível do FarmaStock IA com o ícone oficial. Não gerencia o dispositivo.',
 'PayloadRemovalDisallowed':False,'PayloadContent':[clip]
}
out=root/'FarmaStock-IA.mobileconfig'
out.write_bytes(plistlib.dumps(profile,fmt=plistlib.FMT_XML))
assert plistlib.loads(out.read_bytes())==profile
# Worker serves a fixed, public, user-authorized profile, without D1 or authentication.
module=root.parent/'src'/'webclip-payload.mjs'
module.write_text('export const webclipPayload = '+json.dumps(out.read_text(),ensure_ascii=True)+';\n',encoding='utf-8')
print('Perfil opcional Web Clip criado: apenas URL, ícone e atalho removível. Não assinado.')
