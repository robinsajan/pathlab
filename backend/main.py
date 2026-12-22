"""Start exactly one local instance before opening or migrating the database."""
import socket,sys
from service import Store,import_site,serve,root,Handler,ThreadingHTTPServer

class LocalServer(ThreadingHTTPServer):
    allow_reuse_address=False
    def server_bind(self):
        if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()

if __name__=='__main__':
    port=4181 if '--neon' in sys.argv else 4180
    with LocalServer(('127.0.0.1',port),Handler) as server:
        if '--neon' in sys.argv:
            from neon_store import NeonStore
            store=NeonStore()
            print('Shushrusha connected to Neon Postgres on http://127.0.0.1:4181',flush=True)
        else:
            folder=root/'backend/private'
            if (folder/'profile.key').exists() and not (folder/'records.sqlite').exists():
                raise RuntimeError('Database missing. Restore from a verified copy before starting.')
            store=Store(folder)
            if not store.read(): import_site(store)
        serve(store,port,server,development='--development' in sys.argv)
