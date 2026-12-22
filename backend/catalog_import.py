"""One-time replacement from tests.pdf. Never run as part of normal startup."""
from pathlib import Path
import hashlib,json,re,sqlite3
from store import Store,encode,verify_backup

HERE=Path(__file__).resolve().parent
SOURCE='9a2823fe7a44ab1e5b7907eedc046e074f1e06341ca4338014f5a30617009d97'
TOP=[398,475,402,420,409,404,408,408,401,407,405,403,409,406,402,407,412,400,297,404,407,405,405,470,432,406,403,403,405,406,405,404,401,401,406,405,405,402,402,405,404]
BOTTOM=[1202,1235,1090,870,780,928,875,921,1264,1220,1227,1000,1240,1250,1230,1280,1030,1000,767,1270,976,1160,1130,1077,958,873,854,995,970,932,880,842,778,1170,984,1250,850,942,973,830,979]

def ensure(value,message):
    if not value:raise ValueError(message)

def templates():
    tests=json.loads((HERE/'pdf_catalog.json').read_text(encoding='utf8'))
    ensure([t['sourcePage'] for t in tests]==list(range(1,42)),'Missing source pages')
    ensure(len({t['code'] for t in tests})==41,'Duplicate code')
    ensure(sum(len(t['parts']) for t in tests)==162,'Unexpected measurement count')
    for t in tests:
        ensure(len({r['code'] for r in t['parts']})==len(t['parts'])>0,'Duplicate subtest')
        for r in [t,*t['parts']]:
            ensure(re.fullmatch('[A-Z0-9_-]{1,20}',r['code']) and r['name'] and 'result' not in r,'Invalid template')
        ensure(not t.get('verifiedBy') and t['review'],'Unexpected verification')
    return tests

def scans():
    # Explicit, visually checked crop bounds omit names, identifiers and signatures.
    import pypdfium2 as pdf
    src=HERE.parent/'tests.pdf'
    ensure(hashlib.sha256(src.read_bytes()).hexdigest()==SOURCE,'Different PDF, check bounds again')
    folder=HERE/'private'/'catalog'
    folder.mkdir(exist_ok=True,parents=True)
    doc=pdf.PdfDocument(src)
    ensure(len(doc)==41,'Unexpected page count')
    for i,(a,b) in enumerate(zip(TOP,BOTTOM,strict=True)):
        page=doc[i]
        image=page.render(scale=2,grayscale=True).to_pil()
        ensure(image.size==(1224,1584),'Unexpected page dimensions')
        image.crop((64,a,1140,b)).save(folder/f'{i+1}.png')

def digest(db):
    h=hashlib.sha256()
    for table in ('patients','orders','invoices','payments','employees','samples','reports','requests'):
        for row in db.execute(f'SELECT * FROM {table} ORDER BY rowid'):
            for field in row:h.update(field if isinstance(field,bytes) else encode(field))
    return h.digest()

def replace(store):
    tests=templates()
    db=store.db
    prior=store.read()
    ensure(prior and not prior.get('catalogSource'),'Already imported or no site')
    before=digest(db)
    backup=store.backup()
    key,raw=verify_backup(backup,key=store.key)
    restored=Store()
    restored.key=key
    restored.db.deserialize(raw)
    ensure(restored.read()==prior and digest(restored.db)==before,'Restore mismatch')
    restored.db.close()
    if store.folder:
        path=next(p for p in sorted((store.folder/'backups').glob('*.shb'),reverse=True) if p.read_bytes()==backup)
        print('Verified pre-import backup:',path.name)
    with db:
        db.execute('BEGIN IMMEDIATE')
        ensure(store.read()==prior,'Site changed since backup')
        meta=store.unpack('meta',db.execute('select payload from meta where id=1').fetchone()[0])
        meta.update(catalogSource=SOURCE,version=meta['version']+1)
        db.execute('UPDATE meta SET payload=? WHERE id=1',(store.pack('meta',meta),))
        db.execute('DELETE FROM catalog')
        db.executemany('INSERT INTO catalog VALUES(?,?)',[(t['code'],store.pack("catalog"+t['code'],t)) for t in tests])
        store.event('system','catalog.replace','tests.pdf',dict(sha256=SOURCE,previous=len(prior['tests']),templates=len(tests),fields=162))
        store.verify()
        ensure(store.read()==dict(prior,tests=tests,catalogSource=SOURCE,version=prior['version']+1),'Import mismatch')
        ensure(digest(db)==before and db.execute('PRAGMA integrity_check').fetchone()==('ok',),'Historical data mismatch')
    store.backup()
    print('Verified',len(prior['tests']),'->',len(tests),'templates.',len(prior['orders']),'orders and',len(prior['patients']),'patients unchanged.')

if __name__=='__main__':
    import sys
    if sys.argv[1:]==['--scans']:scans()
    elif sys.argv[1:]==['--apply']:
        from main import LocalServer,Handler
        with LocalServer(('127.0.0.1',4180),Handler):
            ensure(hashlib.sha256((HERE.parent/'tests.pdf').read_bytes()).hexdigest()==SOURCE,'Unexpected PDF')
            folder=HERE/'private'
            ensure((folder/'records.sqlite').exists() and (folder/'profile.key').exists(),'Missing site')
            ensure(all((folder/'catalog'/f'{n}.png').exists() for n in range(1,42)),'Run --scans first')
            replace(Store(folder))
    else:print('Validated',len(templates()),'templates')
