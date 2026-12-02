"""Create unique asset URLs after source regression tests, preserving icon metadata."""
from pathlib import Path
import re,hashlib
root=Path(__file__).resolve().parents[1]/'public'
scripts=['photo-text.js','ocr-fields.js','operations.js','fiscal-reader.js','fiscal-pdf.js','fiscal-receiving.js','central.js','xlsx-read.js','sale.js','device-enroll.js','completion.js','core.js']
for name in scripts:
    original=root/name
    copy=root/(original.stem+'-r33-'+hashlib.sha256(original.read_bytes()).hexdigest()[:16]+'.js')
    copy.write_bytes(original.read_bytes())
    (root/(original.stem+'-r33.js')).write_bytes(original.read_bytes())
for name in ['index.html','central.html','instalar-farmastock.html','instalar-farmastock-v4.html']:
    page=root/name
    html=page.read_text(encoding='utf8')
    for script in scripts:
        old='<script src="'+script+'"></script>'
        filename=Path(script).stem+'-r33-'+hashlib.sha256((root/script).read_bytes()).hexdigest()[:16]+'.js'
        assert (root/filename).read_bytes()==(root/script).read_bytes()
        new='<script src="'+filename+'"></script>'
        assert html.count(old)==1,(name,script)
        html=html.replace(old,new)
    page.write_text(html,encoding='utf8')
(root/'central-r33.html').write_bytes((root/'central.html').read_bytes())
print('Fiscal r33: URLs de scripts inéditas, rodapé e página versionada.')
