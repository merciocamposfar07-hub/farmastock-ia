from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import sys
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',54)
big=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',84)
faces=[
 ('front',['ANLO TESTE','BESILATO DE ANLODIPINO','5 mg','30 COMPRIMIDOS']),
 ('bottom',['ANLO TESTE','LOTE: AT123','VALIDADE: 08/2028','FABRICACAO: 08/2026']),
 ('side',['ANLO TESTE','LABORATORIO MODELO','MEDICAMENTO GENERICO']),
 ('barcode',['ANLO TESTE','CODIGO EAN COMERCIAL','7891721201806']),
 ('back',['ANLO TESTE','APRESENTACAO: COMPRIMIDOS','3 CARTELAS','10 COMPRIMIDOS POR CARTELA'])
]
for name,lines in faces:
    im=Image.new('RGB',(1200,660),'#f2f0e8');d=ImageDraw.Draw(im);d.rectangle((25,25,1175,635),fill='white',outline='#235c82',width=8)
    d.rectangle((42,42,1158,150),fill='#235c82')
    d.text((65,54),lines[0],font=big,fill='white')
    for i,line in enumerate(lines[1:]):d.text((65,202+i*108),line,font=font,fill='#172339')
    im.save(out/(name+'.jpg'),quality=95)
