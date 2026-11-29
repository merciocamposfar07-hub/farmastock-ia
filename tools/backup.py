#!/usr/bin/env python3
"""Offline backup / restore to NEW SQLite file. Run on trusted host only.
Contains all data, including staff credential hashes. Store encrypted, never in Git.
Does not contact Cloudflare or overwrite an existing database.
"""
import argparse, hashlib, json, os, sqlite3, sys
from pathlib import Path

def check(db):
    if db.execute('PRAGMA integrity_check').fetchall() != [('ok',)]: raise ValueError('SQLite integrity check failed')
    if db.execute('PRAGMA foreign_key_check').fetchone(): raise ValueError('Foreign key violation')
    tables={r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    required={'products','movements','staff','batches','orders','order_lines','invoices','guide','popular_releases','invoice_sources'}
    if not required<=tables: raise ValueError('Schema incomplete: '+str(required-tables))
    for pid,raw,rev,code,lot in db.execute('SELECT id,data,revision,code,lot FROM products'):
        data=json.loads(raw)
        if data['id']!=pid or data['code']!=code or data['lot']!=lot: raise ValueError('Inconsistent product metadata')
        last=db.execute('SELECT after_data,expected_revision FROM movements WHERE product_id=? ORDER BY expected_revision DESC LIMIT 1',(pid,)).fetchone()
        if not last or last[0]!=raw or last[1]+1!=rev: raise ValueError('Product revision does not match audit')
        for k in ('closed','open','loose','shelf','strips','perBox','stripsPerPack','pillsPerStrip','min','target'):
            if type(data[k]) is not int or data[k]<0: raise ValueError('Invalid stock')
        if data.get('openBoxes') is not None and sum(data['openBoxes'])!=data['open']: raise ValueError('Open box sum invalid')
    for id,received in db.execute('SELECT id,received FROM order_lines'):
        total=db.execute('SELECT COALESCE(SUM(packs),0) FROM order_receipts WHERE line_id=?',(id,)).fetchone()[0]
        if received!=total: raise ValueError('Order receipt total mismatch')
    for content,expected in db.execute('SELECT content,sha256 FROM invoice_sources'):
        if hashlib.sha256(content.encode('utf-8')).hexdigest()!=expected: raise ValueError('Invoice content checksum mismatch')
    if 'leaflet_docs' in tables:
        for id,sha in db.execute('SELECT id,sha256 FROM leaflet_docs'):
            parts=db.execute('SELECT part,bytes FROM leaflet_chunks WHERE id=? ORDER BY part',(id,)).fetchall()
            if [r[0] for r in parts]!=list(range(len(parts))) or hashlib.sha256(b''.join(r[1] for r in parts)).hexdigest()!=sha: raise ValueError('Leaflet checksum mismatch')
    if 'leaflet_transcriptions' in tables:
        for stored,original,sections in db.execute('SELECT t.pdf_sha256,d.sha256,t.sections FROM leaflet_transcriptions t JOIN leaflet_docs d ON d.id=t.id'):
            if stored!=original: raise ValueError('Leaflet transcription checksum binding mismatch')
            rows=json.loads(sections)
            if [r['number'] for r in rows]!=list(range(1,11)) or any(not r['text'].strip() for r in rows): raise ValueError('Invalid leaflet transcription structure')
    return {t:db.execute(f'SELECT count(*) FROM "{t}"').fetchone()[0] for t in sorted(required)}

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('command',choices=['backup','restore','verify']);parser.add_argument('source',type=Path);parser.add_argument('destination',type=Path,nargs='?');args=parser.parse_args()
    if not args.source.is_file(): raise ValueError('Source does not exist')
    if args.command=='verify':
        with sqlite3.connect(args.source.resolve().as_uri()+'?mode=ro',uri=True) as db: print(json.dumps(check(db),indent=2));return
    if not args.destination or args.destination.exists(): raise ValueError('Destination must be a new file')
    os.umask(0o077)
    # Only a SQLite snapshot, not SQL scripts from untrusted sources.
    fd=os.open(args.destination,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.close(fd)
    try:
        with sqlite3.connect(args.source.resolve().as_uri()+'?mode=ro',uri=True) as src, sqlite3.connect(args.destination) as dest:
            check(src);src.backup(dest);result=check(dest)
        print(json.dumps({'counts':result,'sha256':hashlib.sha256(args.destination.read_bytes()).hexdigest()},indent=2))
    except BaseException:
        args.destination.unlink(missing_ok=True);raise
if __name__=='__main__':
    try: main()
    except Exception as e: print(str(e),file=sys.stderr);sys.exit(1)
