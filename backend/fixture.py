from service import Store,prepare,credential,pin_credential,serve
import seed,os
s=prepare(seed.read())
if os.getenv('TEST_CATALOG')=='pdf':
    from catalog_import import templates
    s['tests']=templates()
for role in ['master','technician']:
    s['accounts'][role]=dict(name='Test '+role,enabled=True,role=role,qualification='Synthetic fixture',**credential(os.environ['TEST_PASS']))
    s['accounts'][role]['pin']=pin_credential(os.environ['TEST_PIN'])
db=Store()
with db.db:db.save(s)
print('READY',flush=True)
serve(db,4199,development=True)

