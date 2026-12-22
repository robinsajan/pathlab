"""Single-process Railway API. The Next.js frontend forwards same-origin /api."""
import base64
import hmac
import json
import logging
import os
import re
from http.cookies import SimpleCookie
from pathlib import Path

from waitress import serve
from neon_store import NeonStore
from service import RuleError, Service, lock, start_backups

COOKIE = '__Host-shushrusha'

def application(store, origin, bootstrap=''):
    if not re.fullmatch(r'https://[a-zA-Z0-9.-]+', origin):
        raise ValueError('Set FRONTEND_ORIGIN to the exact HTTPS frontend origin')
    app = Service(store, development=False)

    def api(env, start):
        headers = [('Content-Type','application/json'), ('Cache-Control','no-store'),
                   ('X-Content-Type-Options','nosniff'), ('Vary','Origin')]
        def reply(status, data):
            start(status, headers)
            return [json.dumps(data).encode()]

        path, method = env['PATH_INFO'], env['REQUEST_METHOD']
        if path == '/health' and method == 'GET':
            return reply('200 OK', {'ok':True})
        if path != '/api':
            return reply('404 Not Found', {'error':'Not found'})
        if env.get('HTTP_ORIGIN') != origin:
            return reply('403 Forbidden', {'error':'Invalid frontend origin'})
        if method != 'POST' or env.get('CONTENT_TYPE','').split(';')[0] != 'application/json':
            return reply('400 Bad Request', {'error':'Expected JSON POST'})
        try:
            size = int(env.get('CONTENT_LENGTH') or 0)
            if not 0 < size < 500000:
                raise ValueError
            body = json.loads(env['wsgi.input'].read(size))
            if not isinstance(body,dict) or not isinstance(body.get('action'),str):
                raise ValueError
            cookie = SimpleCookie(env.get('HTTP_COOKIE','')).get(COOKIE)
            token = cookie.value if cookie else ''
        except (ValueError, RecursionError):
            return reply('400 Bad Request', {'error':'Invalid request'})
        action = body['action']
        try:
            with lock, store.db:
                if action == 'setup' and (len(bootstrap)<20 or not hmac.compare_digest(
                        str(body.get('password','')).encode(),bootstrap.encode())):
                    raise RuleError('Administrator setup requires the deployment temporary password')
                data, session = app.handle(body,token)
        except Exception as exc:
            try:
                with lock, store.db:
                    actor = app.sessions.get(token,('anonymous',))[0]
                    store.event(actor,'login failed' if action in ('login','enroll','setup') else 'denied')
            except Exception:
                logging.error('Database audit unavailable')
                return reply('503 Service Unavailable', {'error':'Database temporarily unavailable'})
            if not isinstance(exc,RuleError):
                logging.warning('Request failed (%s)',type(exc).__name__)
            return reply('200 OK', {'error':str(exc) if isinstance(exc,RuleError) else 'Operation failed. Reload before retrying.'})
        if session is not None:
            flags = '; Secure; HttpOnly; SameSite=Strict; Path=/'
            headers.append(('Set-Cookie', COOKIE+'='+session+flags+('' if session else '; Max-Age=0')))
        return reply('200 OK',data)
    return api

def main():
    key=base64.b64decode(os.environ['PATHLAB_KEY'],validate=True)
    folder=Path(os.environ.get('RAILWAY_VOLUME_MOUNT_PATH','/data'))
    folder.mkdir(exist_ok=True,parents=True)
    if not os.access(folder,os.W_OK):
        raise RuntimeError('Backup volume must be writable')
    store=NeonStore(hosted_key=key,backup_root=folder)
    api=application(store,os.environ['FRONTEND_ORIGIN'].rstrip('/'),os.getenv('SETUP_PASSWORD',''))
    start_backups(store)
    serve(api,host='0.0.0.0',port=int(os.environ.get('PORT','8080')),threads=4,
          max_request_body_size=500000,expose_tracebacks=False)

if __name__=='__main__':
    main()
