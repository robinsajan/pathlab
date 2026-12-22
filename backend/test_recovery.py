"""Exercise both recovery formats with fabricated data and a fresh temporary profile folder."""
import os,subprocess,sys,tempfile
from pathlib import Path
from store import Store,protect,verify_backup
from service import prepare
import seed

with tempfile.TemporaryDirectory() as temp:
    root=Path(temp)
    store=Store(root/'original')
    s=prepare(seed.read())
    s['patients']=[dict(id=1,name='Synthetic test only')]
    with store.db:
        store.save(s)
        store.event('fixture','restore test')
    store.backup()
    src=next((store.folder/'backups').glob('*.shb'))
    subprocess.run([sys.executable,str(Path(__file__).with_name('restore.py')),str(src),str(root/'restored')],check=True)
    copy=Store(root/'restored')
    assert copy.read()==store.read()
    assert copy.events()==store.events()
    pw=os.urandom(24).hex()
    key,data=verify_backup(store.backup(pw),pw)
    folder=root/'portable'
    folder.mkdir()
    (folder/'profile.key').write_bytes(protect(key))
    (folder/'records.sqlite').write_bytes(data)
    portable=Store(folder)
    assert portable.read()==store.read()
    for item in (store,copy,portable):item.db.close()
    print('Both on-disk recovery checks passed.')
