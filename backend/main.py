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
    with LocalServer(('127.0.0.1',4180),Handler) as server:
        folder=root/'backend/private'
        if (folder/'profile.key').exists() and not (folder/'records.sqlite').exists():
            raise RuntimeError('Database missing. Restore from a verified copy before starting.')
        store=Store(folder)
        if not store.read(): import_site(store)
        serve(store,4180,server,development='--development' in sys.argv)
