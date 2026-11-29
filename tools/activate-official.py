#!/usr/bin/env python3
"""Validate and activate a complete candidate catalogue in a deployment checkout.
Never changes clinical information. The Cloudflare deployment is the atomic publication.
"""
import pathlib,json,hashlib,sys,shutil,re,datetime,os
ROOT=pathlib.Path(__file__).resolve().parents[1]
def check(old,new):
 m=json.loads((new/'manifest.json').read_text());o=json.loads((old/'manifest.json').read_text())
 if m.get('schema')!=o.get('schema') or m.get('clinical_data') is not False:raise ValueError('Unexpected schema')
 if len(m['sources'])!=2 or len(o['sources'])!=2:raise ValueError('Incomplete source pair')
 for a,b in zip(o['sources'],m['sources']):
  if a['url']!=b['url'] or a['name']!=b['name'] or not re.fullmatch('[a-f0-9]{64}',b['sha256']):raise ValueError('Invalid source')
  if not a['rows']*.8<=b['rows']<=a['rows']*1.3:raise ValueError('Unusual row count; review required')
 if not o['valid_distinct_eans']*.8<=m['valid_distinct_eans']<=o['valid_distinct_eans']*1.3:raise ValueError('Unusual EAN count')
 for kind in ['name','ean']:
  keys=m[kind+'_shards']; files={p.stem for p in (new/kind).glob('*.json')}
  if set(keys)!=files or len(keys)!=len(files) or not keys:raise ValueError('Incomplete index')
  for key in keys:
   if not re.fullmatch(r'[a-z0-9]{3,4}',key):raise ValueError('Invalid index key')
   f=new/kind/(key+'.json'); rows=json.loads(f.read_text())
   if not rows or any(not isinstance(r,list) or r[0] not in ('C','R') or len(r)<11 for r in rows):raise ValueError('Invalid rows')
   if f.stat().st_size>24*1024*1024:raise ValueError('Asset too large')
 return m

def activate(root=ROOT):
 out=root/'official-update-candidate'; active=root/'public/anvisa-catalog'; candidate=out/'anvisa-catalog'; report=json.loads((out/'report.json').read_text());
 if report.get('errors'):raise ValueError('Source verification failed; current data unchanged')
 if not candidate.exists():return False
 m=check(active,candidate)
 for source in m['sources']:
  f=out/source['name'];
  if hashlib.sha256(f.read_bytes()).hexdigest()!=source['sha256']:raise ValueError('Source checksum mismatch')
 stage=active.with_name('anvisa-catalog-next'); previous=out/'previous-anvisa-catalog';
 if stage.exists() or previous.exists():raise ValueError('Previous activation still staged')
 shutil.copytree(candidate,stage)
 m['activated_utc']=datetime.datetime.now(datetime.timezone.utc).isoformat();(stage/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,separators=(',',':')))
 active.rename(previous)
 try:stage.rename(active)
 except BaseException:previous.rename(active);raise
 print('New catalogue staged for deployment:',m['activated_utc']);return True
if __name__=='__main__':activate()
