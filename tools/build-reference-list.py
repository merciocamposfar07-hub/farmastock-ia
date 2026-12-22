"""Prepare official LMR register + concentration/form index; no inference from 'Novo'."""
import hashlib, json, pathlib, re, subprocess, tempfile, sys
from urllib.request import Request, urlopen
from time import sleep
BASE='https://www.gov.br/anvisa/pt-br/setorregulado/regularizacao/medicamentos/medicamentos-de-referencia/arquivos/'
URLS=[BASE+'lista-a-incluidos-05022025.pdf/@@display-file/file', BASE+'lista-b-incluidos-06012025.pdf/@@display-file/file']
def extract(text):
    result={}
    for line in text.splitlines():
        m=re.search(r'(?<!\d)(\d{9})(?!\d)\s+(.+?)\s+\d{2}/\d{2}/\d{4}\s*$',line)
        if not m: continue
        reg,presentation=m.groups()
        presentation=' '.join(presentation.split())
        if not re.search(r'\d',presentation): continue
        result.setdefault(reg,set()).add(presentation)
    return result
def download(url):
    for attempt in range(4):
        try:
            with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0 FarmaStock catalog validation'}),timeout=35) as res: data=res.read()
            if not data.startswith(b'%PDF-'): raise ValueError('Official LMR is not PDF')
            return data
        except Exception:
            if attempt==3: raise
            sleep(3)
def main():
    result={};sources=[]
    with tempfile.TemporaryDirectory() as tmp:
        for i,url in enumerate(URLS):
            data=download(url)
            file=pathlib.Path(tmp)/f'{i}.pdf';file.write_bytes(data)
            text=subprocess.check_output(['pdftotext','-layout',str(file),'-'],text=True)
            index=extract(text)
            if sum(map(len,index.values())) < (500 if i==0 else 100):
                raise ValueError('Official reference PDF could not be parsed safely')
            sources.append({'url':url,'sha256':hashlib.sha256(data).hexdigest(),'registers':len(index)})
            for reg,presentations in index.items():result.setdefault(reg,set()).update(presentations)
    path=pathlib.Path('public/anvisa-catalog/references.json')
    path.write_text(json.dumps({'schema':1,'sources':sources,'byRegistration':{k:sorted(v) for k,v in sorted(result.items())}},ensure_ascii=False,separators=(',',':')))
    print('LMR_INDEX_OK:',len(result),'registrations,',sum(map(len,result.values())),'presentations')
if __name__=='__main__':main()
