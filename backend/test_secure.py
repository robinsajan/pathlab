import copy,unittest,tempfile,os,secrets,time,sqlite3,base64
from service import *
from store import verify_backup
import seed
from cryptography.exceptions import InvalidTag

class Lab(unittest.TestCase):
    def setUp(self):
        self.db=Store()
        self.app=Service(self.db)
        s=prepare(seed.read())
        self.pw=secrets.token_hex(16)
        self.keys={}
        self.tokens={}
        for u in ('master','technician'):
            self.keys[u]='012345'
            s['accounts'][u]=dict(**credential(self.pw),role=u,name=u.title(),qualification='Fixture',enabled=True,pin=pin_credential(self.keys[u]))
        with self.db.db:self.db.save(s)
    def call(self,who,a,**kw):
        if who not in self.tokens:
            with self.db.db:
                v,t=self.app.handle(dict(action='login',username=who,password=self.pw,pin=self.keys[who]),'')
                self.tokens[who]=t
        b=dict(action=a,version=self.db.read()['version'],requestId=secrets.token_hex(16))
        b.update(kw)
        with lock,self.db.db:
            return self.app.handle(b,self.tokens[who])[0]
    def order(self,**kw):
        data=dict(patient=dict(name='Test Person',age='40',sex='Female'),codes=['HB'],discount=0,consent='Written',notice='test1',results=[''])
        data.update(kw)
        return self.call('technician','save',**data)
    def ready(self):
        self.order()
        t=self.db.read()['tests'][2]
        self.call('technician','catalog',**t,verified='on')
        for stage in ['Collected','Processing']:
            self.call('technician','sample',id=1,sample='SMP-000001-1',stage=stage)
        self.call('technician','save',id=1,results=['13'])
        self.call('technician','review',id=1)
    def test_permissions(self):
        self.order()
        for u in self.keys:
            v=self.call(u,'state')
            self.assertNotIn('accounts',v)
            self.assertNotIn('results',v['orders'][0])
            if u!='master':
                self.assertNotIn('audit',v)
                with self.assertRaises(ValueError):self.call(u,'timeout',minutes=10)
            if u!='technician':
                with self.assertRaises(ValueError):self.call(u,'approve',id=1)
        self.assertEqual(self.call('master','view',id=1)['detail']['results'],[''])
        with self.assertRaises(ValueError):self.call('master','save',id=1,amount=0,results=['14'])
        with self.assertRaises(ValueError):self.call('technician','approve',id=1)
        self.call('master','disable',username='technician')
        self.assertFalse(self.call('technician','state')['role'])
    def test_remove_employee(self):
        self.ready()
        self.call('technician','approve',id=1)
        self.call('technician','release',id=1)
        original=self.db.fetch(1,1)
        before=self.db.events()
        with self.assertRaises(ValueError):self.call('technician','employee.remove',username='master')
        with self.assertRaises(ValueError):self.call('master','employee.remove',username='master')
        view=self.call('master','employee.remove',username='technician')
        self.assertEqual([e['username'] for e in view['employees']],['master'])
        self.assertFalse(self.call('technician','state')['role'])
        with self.assertRaises(ValueError):self.app.handle(dict(action='login',username='technician',password=self.pw,pin=self.keys['technician']),'')
        with self.assertRaises(ValueError):self.call('master','reset',username='technician',password=self.pw)
        with self.assertRaises(ValueError):self.call('master','employee',username='technician',job='technician',name='Other',qualification='Test',password=self.pw)
        self.assertEqual(original,self.db.fetch(1,1))
        events=self.db.events()
        self.assertEqual(events[-len(before):],before)
        self.assertTrue(any(e['actor']=='master' and e['action']=='employee.remove' and e['ref']=='technician' for e in events))
        self.db.verify()
    def test_role_transition(self):
        self.assertEqual(active_role(dict(role='signatory',qualification='Verified',pin=True)),'technician')
        for role in ('user','reception','technician'):
            self.assertIsNone(active_role(dict(role=role)))
        for job in ('user','reception','signatory','master','technician'):
            with self.assertRaises(ValueError):
                self.call('master','employee',username='invalid',name='Test',job=job,password=self.pw)
    def test_finance(self):
        self.order(requestId='unique')
        with self.assertRaises(ValueError):self.order(requestId='unique')
        with self.assertRaises(ValueError):self.order(version=0)
        with self.assertRaises(ValueError):self.order(amount=50,mode='Cash')
        self.assertEqual(self.db.read()['orders'][0]['payments'],[])
        with self.assertRaises(ValueError):self.call('master','refund',id=1,mode='Cash',reason='returned',amount=45)
        self.assertEqual(self.db.db.execute('select count(*) from payments').fetchone()[0],0)
    def test_credit_directory(self):
        self.order()
        self.call('master','adjust',id=1,amount=20,reason='Adjustment')
        self.assertEqual(self.db.read()['orders'][0]['total'],100)
        self.assertEqual(self.db.db.execute('select total from invoices').fetchone()[0],120)
        self.call('master','correct',id=1,field='name',value='New name',reason='Request')
        self.assertEqual(self.db.read()['orders'][0]['snapshot']['name'],'Test Person')
        with self.assertRaises(ValueError):self.call('technician','adjust',id=1,amount=30,reason='Denied')
    def test_consultant(self):
        import io
        from PIL import Image
        img=io.BytesIO()
        Image.new('RGB',(100,32),'navy').save(img,format='PNG')
        data=dict(name='Dr Fixture',username='technician',qualification='Fixture',signature=base64.b64encode(img.getvalue()).decode())
        with self.assertRaises(ValueError):self.call('technician','consultant.configure',**data)
        with self.assertRaises(ValueError):self.call('master','consultant.configure',**dict(data,signature='bad'))
        self.call('master','consultant.configure',**data)
        self.ready()
        self.assertNotIn('signature',self.call('technician','state')['consultant'])
        s=self.db.read()
        s['accounts']['other']=dict(s['accounts']['technician'])
        self.keys['other']=self.keys['technician']
        with self.db.db:self.db.save(s)
        with self.assertRaises(ValueError):self.call('other','approve',id=1)
        signed=self.call('technician','approve',id=1)['detail']
        self.assertEqual(signed['signedBy'],'Dr Fixture')
        self.assertTrue(signed['signature'])
        archive=self.db.fetch(1,1)
        self.assertGreaterEqual(base64.b64decode(archive['pdf']).count(b'/Subtype /Image'),2)
        self.call('master','consultant.configure',**dict(data,name='Dr Updated'))
        self.assertEqual(self.db.fetch(1,1),archive)
        self.assertNotIn('signature',self.call('technician','amend',id=1,reason='test')['detail'])
    def test_direct_entry(self):
        self.order(results=['0'])
        order=self.db.read()['orders'][0]
        self.assertEqual(order['status'],'Pending verification')
        self.assertEqual([h['stage'] for h in order['samples'][0]['history']],['Processing'])
        self.call('technician','save',id=1,results=['13'])
        self.assertEqual(len(self.db.read()['orders'][0]['samples'][0]['history']),1)
        self.order(results=['  '])
        self.assertEqual(self.db.read()['orders'][0]['samples'][0]['state'],'Ordered')
        self.call('technician','save',id=2,results=['14'])
        self.assertEqual(self.db.read()['orders'][0]['samples'][0]['state'],'Processing')
    def test_samples(self):
        self.order()
        def step(stage,**kw):return self.call('technician','sample',id=1,sample='SMP-000001-1',stage=stage,**kw)
        with self.assertRaises(ValueError):step('Processing')
        step('Collected')
        with self.assertRaises(ValueError):step('Received')
        with self.assertRaises(ValueError):step('Rejected')
        step('Rejected',reason='invalid')
        with self.assertRaises(ValueError):self.call('technician','save',id=1,results=['13'])
        self.assertEqual(step('Recollect')['detail']['results'],[''])
        with self.assertRaises(ValueError):step('Recollect')
    def test_archive(self):
        self.ready()
        self.call('technician','approve',id=1)
        with self.assertRaises(ValueError):self.call('technician','report.download',id=1,revision=1)
        self.call('technician','release',id=1)
        doc=self.call('technician','report.download',id=1,revision=1)
        self.assertTrue(base64.b64decode(doc['file']).startswith(b'%PDF'))
        self.call('technician','amend',id=1,reason='Correction')
        self.call('technician','save',id=1,results=['14'],amount=0)
        self.call('technician','approve',id=1)
        self.call('technician','release',id=1)
        self.assertEqual(self.db.fetch(1,1)['snapshot']['results'],['13'])
        self.assertEqual(self.db.fetch(1,2)['snapshot']['results'],['14'])
        with self.assertRaises(ValueError):self.call('technician','report.download',id=1,revision=1)
        self.assertEqual(self.db.fetch(1,1)['pdf'],doc['file'])
        data=self.db.backup(self.pw)
        verify_backup(data,self.pw)
        with self.assertRaises(InvalidTag):verify_backup(data,self.pw+'x')
        with self.assertRaises(sqlite3.IntegrityError):self.db.db.execute('delete from events')
        self.assertNotIn(b'Test Person',self.db.db.serialize())
    def test_auth(self):
        self.call('master','employee',username='reviewer',name='Test',job='technician',qualification='Test',password=self.pw)
        with self.db.db:
            v,t=self.app.handle(dict(action='login',username='reviewer',password=self.pw),'')
            self.assertNotIn('orders',v)
            b=dict(action='enroll',challenge=v['challenge'],password=self.pw+'1',pin='012345',confirmPin='012345')
            for bad in ('12345','12345a','1234567'):
                with self.assertRaises(ValueError):self.app.handle(dict(b,pin=bad,confirmPin=bad),'')
            with self.assertRaises(ValueError):self.app.handle(dict(b,confirmPin='987654'),'')
            v,t=self.app.handle(b,'')
            self.assertEqual(v['role'],'technician')
            login=dict(action='login',username='reviewer',password=b['password'])
            for bad in ('','123456'):
                with self.assertRaises(ValueError):self.app.handle(dict(login,pin=bad),'')
            for _ in range(2):
                v,t=self.app.handle(dict(login,pin='012345'),'')
                self.assertEqual(v['role'],'technician')
            with self.assertRaises(ValueError):self.app.handle(b,'')
            self.app.sessions[t]=('reviewer',0)
            self.assertFalse(self.app.handle(dict(action='state'),t)[0]['role'])
    def test_concurrent(self):
        from concurrent.futures import ThreadPoolExecutor
        self.ready()
        version=self.db.read()['version']
        def save_result(i):
            try:
                self.call('technician','save',id=1,results=['13'],version=version)
                return True
            except ValueError:return False
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sum(pool.map(save_result,[1,2])),1)
        self.assertEqual(self.db.read()['orders'][0]['payments'],[])
    def test_critical(self):
        self.ready()
        t=next(t for t in self.db.read()['tests'] if t['code']=='HB')
        t['criticalLow']='13'
        self.call('technician','catalog',**t,verified='on')
        draft=self.call('technician','review',id=1)['detail']
        self.assertEqual(draft['criticalFlags'],['HB'])
        with self.assertRaises(ValueError):self.call('technician','approve',id=1)
        self.call('technician','ack',id=1,recipient='Fixture',reason='Test')
        self.call('technician','approve',id=1)
    def test_development_critical(self):
        self.ready()
        t=next(t for t in self.db.read()['tests'] if t['code']=='HB')
        t['criticalLow']='13'
        self.call('technician','catalog',**t,verified='on')
        self.call('technician','review',id=1)
        self.app.development=True
        t.pop('criticalLow')
        self.call('technician','catalog',**t)
        self.assertEqual(next(t for t in self.db.read()['tests'] if t['code']=='HB')['criticalLow'],'13')
        self.assertEqual(self.call('technician','view',id=1)['detail']['criticalFlags'],[])
        self.call('technician','approve',id=1)
        self.assertFalse(self.db.read()['orders'][0].get('ack'))
    def test_development_catalog(self):
        t=dict(code='NEW1',name='Fixture',sample='Test',unit='',interval='',price=10)
        with self.assertRaises(ValueError):self.call('master','catalog',**t)
        self.app.development=True
        self.call('technician','catalog',**t,verified='on')
        self.assertNotIn('verifiedBy',self.db.read()['tests'][-1])
        self.order(codes=['NEW1'])
        for stage in ['Collected','Processing']:
            self.call('technician','sample',id=1,sample='SMP-000001-1',stage=stage)
        self.call('technician','save',id=1,results=['13'])
        self.app.development=False
        with self.assertRaises(ValueError):self.call('technician','approve',id=1)
        self.app.development=True
        self.call('technician','approve',id=1)
        self.assertTrue(self.db.fetch(1,1)['snapshot']['development'])
    def test_notice_version(self):
        self.order(notice='Manual')
        with self.assertRaises(ValueError):self.call('technician','notice.configure',noticeVersion='Unauthorized')
        with self.assertRaises(ValueError):self.call('master','notice.configure',noticeVersion='  ')
        self.call('master','notice.configure',noticeVersion=' V1 ')
        self.order(notice='Override')
        self.call('master','notice.configure',noticeVersion='V2')
        self.order(notice='')
        self.call('technician','save',id=2,results=[''])
        self.assertEqual([o['privacy']['notice'] for o in self.db.read()['orders']],['V2','V1','Manual'])
        self.assertEqual(self.call('technician','state')['noticeVersion'],'V2')
        self.assertTrue(any(e['action']=='notice.configure' and e['details']==dict(previous='V1',current='V2') for e in self.db.events()))
    def test_private(self):
        with self.assertRaises(ValueError):self.order(patient=dict(name='Test',age='8',sex='Female'))
        with self.assertRaises(ValueError):self.order(notice='')
        self.order()
        self.call('master','case',id=1,kind='Correction',reason='TEST')
        self.call('master','resolve',id=1,reason='Reviewed')
        with self.assertRaises(ValueError):self.call('technician','export',id=1,reason='TEST')
        with self.assertRaises(ValueError):self.call('technician','backup',passphrase=self.pw)
        self.assertIn('file',self.call('master','export',id=1,reason='TEST'))
    def test_migration_auth(self):
        s=self.db.read()
        s['accounts']['master']=dict(role='master',name='',first=True,enabled=True,salt='fixture',hash=hashpw(self.pw,'fixture'))
        self.db.save(s)
        self.db.db.commit()
        with self.db.db:
            v,t=self.app.handle(dict(action='login',username='master',password=self.pw),'')
            self.assertTrue(v['enroll'])
            v,t=self.app.handle(dict(action='enroll',name='Test',challenge=v['challenge'],password=self.pw+'2',pin='012345',confirmPin='012345'),'')
            self.assertEqual(v['role'],'master')
            self.assertEqual(self.db.read()['accounts']['master']['algorithm'],'argon2id')
if __name__=='__main__':unittest.main()
