"""Neon storage for the single-workstation Python service."""
import os
from contextlib import contextmanager
from pathlib import Path
import certifi
import psycopg
from psycopg import sql
from dotenv import load_dotenv
from store import Store, SCHEMA, protect

ROOT = Path(__file__).resolve().parents[1]
TABLES = ('meta','employees','patients','catalog','orders','invoices','payments','samples','reports','events','requests')

def configure():
    for name in ('.env.local', '.env'):
        load_dotenv(ROOT / name, override=False, interpolate=False)
    if not all(os.getenv(k) for k in ('DATABASE_URL','DATABASE_URL_UNPOOLED')):
        raise RuntimeError('Run neon deploy to configure both database URLs.')

def connect(key):
    return psycopg.connect(os.environ[key], connect_timeout=15, sslmode='verify-full',
                           sslrootcert=certifi.where(), prepare_threshold=None, autocommit=True)

def migrate(schema):
    with connect('DATABASE_URL_UNPOOLED') as conn, conn.transaction():
        conn.execute('SELECT pg_advisory_xact_lock(hashtext(%s))',(schema,))
        if conn.execute('SELECT to_regnamespace(%s)',(schema,)).fetchone()[0]:
            return
        conn.execute(sql.SQL('CREATE SCHEMA {}').format(sql.Identifier(schema)))
        conn.execute(sql.SQL('SET LOCAL search_path TO {}').format(sql.Identifier(schema)))
        for line in SCHEMA.splitlines():
            if line.startswith('CREATE TABLE'):
                conn.execute(line.replace(' BLOB',' BYTEA'))
        conn.execute('ALTER TABLE catalog ADD COLUMN position BIGINT GENERATED ALWAYS AS IDENTITY')
        conn.execute("""CREATE FUNCTION prevent_edits() RETURNS trigger LANGUAGE plpgsql AS
                        $$ BEGIN RAISE EXCEPTION 'append only'; END $$""")
        for table in ('events','reports','payments','invoices'):
            conn.execute(sql.SQL('CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {} '
                                 'FOR EACH ROW EXECUTE FUNCTION prevent_edits()').format(sql.Identifier(table)))

class Database:
    """Serialize site requests across processes. Never replay a failed write."""
    conn = None
    active = False

    def __init__(self,schema):
        self.schema = schema

    @contextmanager
    def transaction(self):
        if not self.conn or self.conn.closed:
            self.conn = connect('DATABASE_URL')
        try:
            with self.conn.transaction():
                self.conn.execute(sql.SQL('SET LOCAL search_path TO {}').format(sql.Identifier(self.schema)))
                self.conn.execute("SET LOCAL lock_timeout='10s'")
                self.conn.execute('SELECT pg_advisory_xact_lock(hashtext(%s))',(self.schema,))
                self.active = True
                yield self
        finally:
            self.active = False

    def __enter__(self):
        self.tx = self.transaction()
        return self.tx.__enter__()

    def __exit__(self,*args):
        return self.tx.__exit__(*args)

    def execute(self,statement,args=()):
        if not self.active:
            raise RuntimeError('Missing site transaction')
        return self.conn.execute(statement.replace('?', '%s'),args)

class NeonStore(Store):
    cookie_name='shneon'
    ordering = {'patients':'id','catalog':'position','orders':'id'}

    def __init__(self, schema='shushrusha', *, test_key=None, hosted_key=None, backup_root=None):
        if hosted_key is not None and (len(hosted_key)!=32 or test_key is not None):
            raise ValueError('Invalid hosted encryption key')
        configure()
        if test_key is not None and not schema.startswith('pathlab_test_'):
            raise ValueError('Fixture key requires an isolated schema')
        migrate(schema)
        self.db = Database(schema)
        self.health = 'No backup yet'
        self.folder = None if test_key else ROOT/'backend/private-neon'
        with self.db:
            populated = self.db.execute('SELECT EXISTS(SELECT FROM meta)').fetchone()[0]
            if hosted_key is not None:
                self.key = hosted_key
                self.folder = backup_root
            elif test_key:
                self.key = test_key
            else:
                self.folder.mkdir(exist_ok=True)
                key = self.folder/'profile.key'
                if not key.exists():
                    if populated:
                        raise RuntimeError('Missing Neon profile key. Restore it before starting.')
                    with key.open('xb') as out:
                        out.write(protect(os.urandom(32)))
                self.key = protect(key.read_bytes(),True)
            self.verify()
            if populated:
                self.read()
            else:
                from service import import_site
                import_site(self,allow_legacy=False,within_transaction=True)

    def save(self,state):
        with self.db.conn.pipeline():
            super().save(state)

    def backup(self,password=None):
        if not self.db.active:
            with self.db:
                return self.backup(password)
        # Preserve the existing encrypted, independently restorable backup format.
        copy = Store()
        copy.key, copy.folder = self.key, self.folder
        try:
            with copy.db:
                for table in TABLES:
                    cols = [row[1] for row in copy.db.execute(f'PRAGMA table_info({table})')]
                    order = ' ORDER BY position' if table=='catalog' else ''
                    rows = self.db.execute(f"SELECT {','.join(cols)} FROM {table}{order}")
                    copy.db.executemany(f"INSERT INTO {table} VALUES({','.join('?' for _ in cols)})",rows)
            data = copy.backup(password)
            self.health = copy.health
            return data
        finally:
            copy.db.close()
