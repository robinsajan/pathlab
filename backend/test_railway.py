"""Run locally, or opt in to a disposable Neon schema with --neon."""
import json, secrets, sys, threading
from http.client import HTTPConnection
from waitress import create_server
from railway_app import application
from neon_store import NeonStore, connect, sql
from service import Store, import_site

def test_api():
    origin = 'https://fixture.example'
    password = secrets.token_hex(20)
    schema = 'pathlab_test_' + secrets.token_hex(12)
    if '--neon' in sys.argv:
        store = NeonStore(schema, hosted_key=secrets.token_bytes(32))
    else:
        store = Store()
        import_site(store,allow_legacy=False)
    server = create_server(application(store,origin,password),host='127.0.0.1',port=0)
    threading.Thread(target=server.run,daemon=True).start()
    try:
        conn = HTTPConnection('127.0.0.1',server.effective_port,timeout=60)
        conn.request('GET','/health')
        assert json.load(conn.getresponse())=={'ok':True}
        headers={'Content-Type':'application/json','Origin':'https://wrong.example'}
        def post(action,expected=200,**data):
            conn.request('POST','/api',json.dumps(dict(action=action,**data)),headers)
            response=conn.getresponse()
            assert response.status==expected
            return json.load(response),response.getheader('Set-Cookie')
        post('state',403)
        headers['Origin']=origin
        assert post('state')[0]['setup']
        assert 'error' in post('setup',username='master',name='Test',password='incorrect')[0]
        challenge=post('setup',username='master',name='Test',password=password)[0]['challenge']
        pin=str(secrets.randbelow(1000000)).zfill(6)
        data,cookie=post('enroll',challenge=challenge,password=secrets.token_hex(20),pin=pin,confirmPin=pin)
        assert all(v in cookie for v in ('Secure','HttpOnly','SameSite=Strict','Path=/'))
        headers['Cookie']=cookie.split(';')[0]
        data=post('state')[0]
        assert data['role']=='master' and not data['demo'] and len(data['tests'])==41
        assert 'Max-Age=0' in post('logout')[1]
        print('PASS Waitress /health, origin guard, setup guard, secure session, 41 templates, production mode and logout',flush=True)
    finally:
        conn.close()
        server.close()
        if '--neon' in sys.argv:
            store.db.conn.close()
            with connect('DATABASE_URL_UNPOOLED') as db:
                db.execute(sql.SQL('DROP SCHEMA {} CASCADE').format(sql.Identifier(schema)))
            print('Removed temporary Neon test schema',flush=True)

if __name__=='__main__':test_api()
