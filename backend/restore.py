from getpass import getpass
from pathlib import Path
import sys
from store import verify_backup,protect
source=Path(sys.argv[1])
dest=Path(sys.argv[2])
data=source.read_bytes()
if data[:4]==b'SHP1':
    key,db=verify_backup(data,getpass('Recovery passphrase: '))
else:
    key,db=verify_backup(data,key=protect((source.parent.parent/'profile.key').read_bytes(),True))
dest.mkdir(exist_ok=False)
(dest/'profile.key').write_bytes(protect(key))
(dest/'records.sqlite').write_bytes(db)
print('Verified and restored to new folder. No active records replaced.')
