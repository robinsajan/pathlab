"""Opt-in HTTP integration test. Use a disposable schema and synthetic data."""
import json, secrets, threading, urllib.request as http
from neon_store import NeonStore, connect, sql, configure
from service import Handler, Service, ThreadingHTTPServer
from store import verify_backup

def run():
    configure()
    schema='pathlab_test_'+secrets.token_hex(12)
    key=secrets.token_bytes(32)
    db=NeonStore(schema,test_key=key)
    try:
        with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
            server.app=Service(db,development=True)
            threading.Thread(target=server.serve_forever,daemon=True).start()
            host=f'http://127.0.0.1:{server.server_port}'
            client=http.build_opener(http.HTTPCookieProcessor())
            def call(action,**kw):
                body=json.dumps(dict(action=action,requestId=secrets.token_hex(16),**kw)).encode()
                req=http.Request(host+'/api',body,{'Content-Type':'application/json','Origin':host})
                with client.open(req,timeout=45) as r:
                    result=json.load(r)
                if 'error' in result:raise RuntimeError(action+' failed: '+result['error'])
                return result
            assert client.open(host).status==200
            assert call('state')['setup']
            initial=secrets.token_hex(18)
            def enroll(challenge):
                pin=str(secrets.randbelow(1000000)).zfill(6)
                return call('enroll',challenge=challenge['challenge'],password=secrets.token_hex(18),pin=pin,confirmPin=pin)
            master=enroll(call('setup',username='master',password=initial,name='Fixture'))
            assert len(master['tests'])==41
            call('employee',username='tester',job='technician',qualification='Fixture',name='Test User',
                 password=initial,version=master['version'])
            call('logout')
            user=enroll(call('login',username='tester',password=initial))
            print('HTTP 200, admin and technician enrollment, 41 templates OK',flush=True)
            order=call('save',patient=dict(name='Synthetic Fixture',age='40',sex='Female'),codes=['HB'],
                       results=['13'],discount=0,consent='Electronic',notice='test',version=user['version'])
            assert order['detail']['invoice']=='INV-000001'
            call('approve',id=1,version=order['version'])
            db.db.conn.close()
            db=NeonStore(schema,test_key=key)
            server.app.store=db
            saved=call('view',id=1)['detail']
            assert saved['results']==['13'] and saved['status']=='Completed'
            print('HTTP order, invoice, approval and result after database reconnect OK',flush=True)
            server.shutdown()
        with db.db:
            assert db.db.conn.pgconn.ssl_in_use
            for table in ['orders','invoices','reports','patients']:
                assert db.db.execute(f'SELECT count(*) FROM {table}').fetchone()==(1,)
            db.verify()
            assert db.fetch(1,saved['revision'])['pdf'].startswith('JVBER')
        verify_backup(db.backup(),key=key)
        print('Neon TLS, 1 patient, 1 order, 1 invoice, archived PDF, audit and backup verified',flush=True)
    finally:
        db.db.conn.close()
        with connect('DATABASE_URL_UNPOOLED') as conn:
            conn.execute(sql.SQL('DROP SCHEMA {} CASCADE').format(sql.Identifier(schema)))
        print('Removed disposable test schema',flush=True)

if __name__=='__main__':run()
