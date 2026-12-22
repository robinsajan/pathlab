"""Single-site encrypted record store. Legacy files are read only at first import."""
import base64,ctypes,hashlib,hmac,json,os,secrets,sqlite3,time
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.argon2 import Argon2id

def now(): return int(time.time()*1000)
def encode(x): return json.dumps(x,ensure_ascii=False,separators=(',',':'),sort_keys=True).encode()
def derive(password,salt):
    return Argon2id(salt=salt,length=32,iterations=3,lanes=1,memory_cost=65536).derive(password.encode())

def protect(data,reverse=False):
    # DPAPI confines the wrapping key to the current Windows profile.
    class Blob(ctypes.Structure):
        _fields_=[('size',ctypes.c_uint32),('ptr',ctypes.c_void_p)]
    buf=ctypes.create_string_buffer(data)
    src=Blob(len(data),ctypes.addressof(buf))
    dst=Blob()
    api=ctypes.windll.crypt32
    call=api.CryptUnprotectData if reverse else api.CryptProtectData
    if not call(ctypes.byref(src),None,None,None,None,1,ctypes.byref(dst)):
        raise ctypes.WinError()
    try: return ctypes.string_at(dst.ptr,dst.size)
    finally: ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(dst.ptr))

def seal(key,data,aad):
    nonce=os.urandom(12)
    return nonce+AESGCM(key).encrypt(nonce,data,aad)
def unseal(key,data,aad): return AESGCM(key).decrypt(data[:12],data[12:],aad)

SCHEMA="""
PRAGMA foreign_keys=ON;
PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS meta(id INTEGER PRIMARY KEY CHECK(id=1),payload BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS employees(login TEXT PRIMARY KEY,payload BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS patients(id INTEGER PRIMARY KEY,payload BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS catalog(code TEXT PRIMARY KEY,payload BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,patient INTEGER NOT NULL REFERENCES patients(id),payload BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS invoices(id TEXT PRIMARY KEY,order_id INTEGER UNIQUE NOT NULL REFERENCES orders(id),total INTEGER NOT NULL CHECK(total>=0),payload BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS payments(order_id INTEGER REFERENCES orders(id),seq INTEGER,amount INTEGER NOT NULL,payload BLOB NOT NULL,PRIMARY KEY(order_id,seq));
CREATE TABLE IF NOT EXISTS samples(id TEXT PRIMARY KEY,order_id INTEGER REFERENCES orders(id),payload BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS reports(order_id INTEGER REFERENCES orders(id),version INTEGER,verification TEXT UNIQUE NOT NULL,payload BLOB NOT NULL,PRIMARY KEY(order_id,version));
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,payload BLOB NOT NULL,mac BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS requests(actor TEXT,request_id TEXT,PRIMARY KEY(actor,request_id));
PRAGMA user_version=1;
"""
class Store:
    ordering={'patients':'rowid','catalog':'rowid','orders':'rowid'}
    keys={'employees':'login','patients':'id','catalog':'code'}
    def __init__(self,folder=None):
        self.folder=folder
        self.health='No backup yet'
        if folder:
            folder.mkdir(parents=True,exist_ok=True)
            path=folder/'records.sqlite'
            k=folder/'profile.key'
            if not k.exists():
                if path.exists(): raise RuntimeError('Missing profile key. Restore before starting.')
                with k.open('xb') as f:f.write(protect(os.urandom(32)))
            self.key=protect(k.read_bytes(),True)
        else:
            self.key=os.urandom(32)
            path=':memory:'
        self.db=sqlite3.connect(path,check_same_thread=False)
        self.db.executescript(SCHEMA)
        for table in ['events','reports','payments','invoices']:
            for op in ('UPDATE','DELETE'):
                self.db.execute(f"CREATE TRIGGER IF NOT EXISTS stop_{op}_{table} BEFORE {op} ON {table} BEGIN SELECT RAISE(ABORT,'append only'); END")
        self.verify()
    def pack(self,label,val):return seal(self.key,encode(val),label.encode())
    def unpack(self,label,data):return json.loads(unseal(self.key,data,label.encode()))
    def event(self,user,action,ref='',details=None):
        last=self.db.execute('SELECT id,mac FROM events ORDER BY id DESC LIMIT 1').fetchone()
        idx,prev=last or (0,b'')
        idx+=1
        payload=self.pack('event'+str(idx),dict(actor=user,action=action,ref=ref,date=now(),site='Shushrusha',details=details or {}))
        mac=hmac.digest(self.key,prev+payload,'sha256')
        self.db.execute('INSERT INTO events VALUES(?,?,?)',(idx,payload,mac))
    def verify(self):
        prev=b''
        for i,p,m in self.db.execute('SELECT * FROM events ORDER BY id'):
            if not hmac.compare_digest(m,hmac.digest(self.key,prev+p,'sha256')):raise RuntimeError('Audit chain invalid')
            self.unpack('event'+str(i),p)
            prev=m
    def events(self,limit=150):
        return [self.unpack('event'+str(i),p) for i,p in self.db.execute('SELECT id,payload FROM events ORDER BY id DESC LIMIT ?',(limit,))]
    def read(self):
        row=self.db.execute('SELECT payload FROM meta').fetchone()
        if not row:return None
        s=self.unpack('meta',row[0])
        for table,field,key in [('patients','patients','id'),('catalog','tests','code'),('orders','orders','id')]:
            s[field]=[self.unpack(table+str(i),p) for i,p in self.db.execute(f'SELECT {key},payload FROM {table} ORDER BY {self.ordering[table]}')]
        s['orders'].sort(key=lambda x:-x['id'])
        s['accounts']={u:self.unpack('employees'+u,p) for u,p in self.db.execute('SELECT * FROM employees')}
        return s
    def save(self,s):
        db=self.db
        meta={k:v for k,v in s.items() if k not in ('accounts','orders','patients','tests','audit')}
        db.execute('INSERT INTO meta VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',(self.pack('meta',meta),))
        for table,rows in [('employees',s['accounts'].items()),('patients',[(p['id'],p) for p in s['patients']]),('catalog',[(t['code'],t) for t in s['tests']])]:
            for i,x in rows:
                db.execute(f'INSERT INTO {table} VALUES(?,?) ON CONFLICT({self.keys[table]}) DO UPDATE SET payload=excluded.payload',(i,self.pack(table+str(i),x)))
        for o in s['orders']:
            i=o['id']
            db.execute('INSERT INTO orders VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',(i,o['patient'],self.pack('orders'+str(i),o)))
            db.execute('INSERT INTO invoices VALUES(?,?,?,?) ON CONFLICT DO NOTHING',(o['invoice'],i,o['total'],self.pack(o['invoice'],{k:o.get(k) for k in ['items','snapshot','discount','date']})))
            for j,p in enumerate(o['payments']):
                db.execute('INSERT INTO payments VALUES(?,?,?,?) ON CONFLICT DO NOTHING',(i,j,p['amount'],self.pack(f'payment{i}/{j}',p)))
            for a in o['samples']:
                db.execute('INSERT INTO samples VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',(a['id'],i,self.pack(a['id'],a)))
    def archive(self,o,pdf):
        self.db.execute('INSERT INTO reports VALUES(?,?,?,?)',(o['id'],o['revision'],o['verification'],self.pack(o['verification'],dict(snapshot=o,pdf=base64.b64encode(pdf).decode()))))
    def fetch(self,i,rev):
        row=self.db.execute('SELECT verification,payload FROM reports WHERE order_id=? AND version=?',(i,rev)).fetchone()
        if not row:raise ValueError('No archived version')
        return self.unpack(*row)
    def backup(self,password=None):
        if self.db.in_transaction: raise RuntimeError('Commit before backup')
        self.verify()
        raw=self.db.serialize()
        salt=os.urandom(16)
        key=derive(password,salt) if password else self.key
        data=(b'SHP1' if password else b'SHL1')+salt+seal(key,self.key+raw,b'Shushrusha backup 1')
        verify_backup(data,password,self.key)
        if self.folder and not password:
            dest=self.folder/'backups'
            dest.mkdir(exist_ok=True)
            final=dest/f'{now()}.shb'
            temp=final.with_suffix('.tmp')
            temp.write_bytes(data)
            temp.replace(final)
            self.health='Verified '+time.strftime('%d %b %Y %H:%M')
        return data

def verify_backup(data,password=None,key=None):
    if data[:4] not in (b'SHP1',b'SHL1'):raise ValueError('Unknown archive')
    if data[:4]==b'SHP1':key=derive(password,data[4:20])
    plain=unseal(key,data[20:],b'Shushrusha backup 1')
    test=Store()
    test.key=plain[:32]
    test.db.deserialize(plain[32:])
    if test.db.execute('PRAGMA integrity_check').fetchone()!=('ok',) or test.db.execute('PRAGMA foreign_key_check').fetchone():raise ValueError('Integrity check failed')
    test.verify()
    if not test.read():raise ValueError('Missing data')
    for i,v in test.db.execute('SELECT order_id,version FROM reports'): test.fetch(i,v)
    test.db.close()
    return plain[:32],plain[32:]
