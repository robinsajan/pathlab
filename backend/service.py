"""Authenticated local service. All writes run in a single serialized SQLite transaction."""
import base64,hashlib,json,os,re,secrets,sqlite3,threading,time
from contextlib import nullcontext
from collections import defaultdict,deque
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from http.cookies import SimpleCookie
from pathlib import Path
from domain import RuleError,check,hashpw,initialize,money,update
from store import Store,derive,now
from official import render,rows

root=Path(__file__).resolve().parents[1]
lock=threading.Lock()
def active_role(account):
    # Keep historical roles unchanged. Only previously authorized signers inherit signing access.
    if account.get('removedAt'):return None
    if account['role']=='master':return 'master'
    if account['role'] in ('signatory','technician') and account.get('qualification','').strip() and (account.get('first') or account.get('pin')):
        return 'technician'
    return None

def credential(password):
    check(isinstance(password,str) and 12<=len(password)<=256,'Use 12–256 characters')
    salt=os.urandom(16)
    return dict(salt=salt.hex(),hash=derive(password,salt).hex(),algorithm='argon2id')
def pin_credential(pin):
    check(isinstance(pin,str) and re.fullmatch('[0-9]{6}',pin),'Enter exactly six digits for your PIN')
    salt=os.urandom(16)
    return dict(salt=salt.hex(),hash=derive(pin,salt).hex(),algorithm='argon2id')
def find_order(s,i):
    o=next((x for x in s['orders'] if x['id']==i),None)
    check(o,'Record unavailable')
    return o
def required(b,k):
    v=b.get(k,'')
    check(isinstance(v,str) and 0<len(v.strip())<=500,'Required: '+k)
    return v.strip()
def prepare(s):
    accounts=s.get('accounts',{})
    s['accounts']={}
    if 'master' in accounts:
        s['accounts']['master']=dict(**accounts['master'],name='',role='master',enabled=True,first=True)
    s['minutes']=30
    s['audit']=s.get('audit',[])
    s['site']='Shushrusha'
    for t in s['tests']:t['review']=True
    for o in s['orders']:
        initialize(o,True)
        o.setdefault('snapshot',next(p for p in s['patients'] if p['id']==o['patient']))
        if o['status']!='Completed':
            for t in o['items']:t['review']=True
    return s
def import_site(store,*,allow_legacy=True,within_transaction=False):
    src=root/'backend/pathlab.sqlite'
    if allow_legacy and src.exists():
        old=sqlite3.connect(src.as_uri()+'?mode=ro',uri=True)
        try:
            check(old.execute('pragma integrity_check').fetchone()==('ok',),'Legacy database failed integrity check')
            s=json.loads(old.execute('select data from lab where id=1').fetchone()[0])
        finally:old.close()
        check('accounts' in s or not s['patients'],'Unprotected database requires supervised import')
    else:
        import seed
        s=seed.read()
    from catalog_import import templates,SOURCE
    s.update(tests=templates(),catalogSource=SOURCE)
    prepare(s)
    with (nullcontext() if within_transaction else store.db):
        for entry in s.pop('audit',[]): store.event('legacy','imported',entry.get('ref'),entry)
        store.save(s)
        store.event('system','migration.v1',details={'orders':len(s['orders']),'patients':len(s['patients'])})
        saved=store.read()
        check(saved['orders']==s['orders'] and saved['patients']==s['patients'],'Migration mismatch')

def signature_png(value):
    from PIL import Image,ImageOps
    import io
    check(isinstance(value,str) and 0<len(value)<=400000,'Upload a PNG or JPEG signature')
    try:
        raw=base64.b64decode(value,validate=True)
        with Image.open(io.BytesIO(raw),formats=['PNG','JPEG']) as image:
            check(image.width*image.height<=4000000 and not getattr(image,'is_animated',False),'Use a still image up to 4 megapixels')
            image=ImageOps.exif_transpose(image).convert('RGBA')
            image.thumbnail((560,180),Image.Resampling.LANCZOS)
            out=io.BytesIO()
            image.save(out,format='PNG')
            return base64.b64encode(out.getvalue()).decode()
    except RuleError:raise
    except Exception:raise RuleError('Invalid signature. Use a PNG or JPEG image.')

def critical_values(o):
    from decimal import Decimal
    flagged=[]
    for (_,part),value in zip(rows(o),o['results'],strict=True):
        if not value.strip():continue
        if part.get('choices'):
            check(value in part['choices'],'Select a listed result for '+part['code'])
        low,high=part.get('criticalLow'),part.get('criticalHigh')
        if low or high or part.get('numeric'):
            check(re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)',value),'Numeric result required for '+part['code'])
            n=Decimal(value)
            if (low and n<=Decimal(low)) or (high and n>=Decimal(high)):flagged.append(part['code'])
    return flagged

class Service:
    def __init__(self,store,development=False):
        self.development=development
        self.store=store
        self.sessions={}
        self.attempts=defaultdict(deque)
        self.challenges={}
    def limit(self,k,n,seconds):
        queue=self.attempts[k]
        while queue and queue[0]<time.time()-seconds:queue.popleft()
        check(len(queue)<n,'Too many requests. Please wait before retrying.')
        queue.append(time.time())
    def revoke(self,user):
        self.sessions={k:v for k,v in self.sessions.items() if v[0]!=user}
        self.challenges={k:v for k,v in self.challenges.items() if v[0]!=user}
    def login(self,s,b):
        a=b['action']
        users=s['accounts']
        self.limit('authentication',30,60)
        if a=='enroll':
            ident=b.get('challenge')
            user,expires,needs_pin=self.challenges.get(ident,('',0,''))
            check(expires>time.time(),'Enrollment expired. Sign in again.')
            self.limit('challenge:'+ident,6,300)
            x=users[user]
            check(x['enabled'] and x.get('first'))
            if needs_pin:
                pin=b.get('pin')
                check(pin==b.get('confirmPin'),'PINs do not match')
                x['pin']=pin_credential(pin)
            if not x.get('name'):x['name']=required(b,'name')
            check(not self.matches(x,b['password']),'Use a new personal password')
            x.update(**credential(b['password']),first=False)
            self.revoke(user)
            self.store.event(user,'enrolled')
        else:
            user=required(b,'username').lower()
            check(re.fullmatch('[a-z0-9_.-]{2,48}',user),'Invalid username')
            if not users and a=='setup':
                check(user=='master','First username must be master')
                users[user]=dict(**credential(b['password']),name=required(b,'name'),enabled=True,role='master',first=True)
            x=users.get(user)
            self.limit('login:'+user,8,300)
            check(x and x['enabled'] and self.matches(x,b.get('password','')),'Incorrect credentials')
            check(active_role(x),'Retired login. Use your authorized technician account or contact the administrator.')
            if x.get('first'):
                self.revoke(user)
                ident=secrets.token_hex(32)
                needs_pin=True
                self.challenges[ident]=(user,time.time()+300,needs_pin)
                self.store.event(user,'enrollment started')
                self.store.save(s)
                return dict(enroll=True,challenge=ident,needsPin=needs_pin,name=x['name']),None
            if active_role(x):
                pin=b.get('pin','')
                check(x.get('pin') and isinstance(pin,str) and re.fullmatch('[0-9]{6}',pin)
                      and self.matches(x['pin'],pin),'Incorrect credentials. Check your password and six-digit PIN.')
        self.attempts['login:'+user].clear()
        self.revoke(user)
        token=secrets.token_hex(32)
        self.sessions[token]=(user,time.time()+s['minutes']*60)
        self.store.event(user,'login')
        self.store.save(s)
        return self.view(s,user),token
    def matches(self,x,p):
        if not isinstance(p,str) or len(p)>256:return False
        h=derive(p,bytes.fromhex(x['salt'])).hex() if x.get('algorithm')=='argon2id' else hashpw(p,x['salt'])
        return secrets.compare_digest(h,x['hash'])
    def view(self,s,user,selected=None,search=None):
        x=s['accounts'][user]
        role=active_role(x)
        v={k:s.get(k) for k in ('version','tests','lab','doctors','patientLinks','minutes','noticeVersion')}
        v.update(expires=int(max((t for u,t in self.sessions.values() if u==user),default=time.time())*1000),role=role,actor=user,display=x['name'],orders=[],patients=[],demo=self.development)
        consultant=s.get('consultant')
        if consultant:
            v['consultant']={k:consultant[k] for k in ('username','name','qualification')}
            if role=='master':v['consultant']['signature']=consultant['signature']
        if role=='master':
            v.update(employees=[dict(username=u,name=e['name'],role=active_role(e),enabled=e['enabled']) for u,e in s['accounts'].items() if active_role(e)],
                     audit=self.store.events(),backup=self.store.health,cases=s.get('cases',[]))
        orders=s['orders']
        patients=s['patients']
        if search is not None:
            from official import stamp
            term=str(search.get('term','')).lower().strip()
            day=str(search.get('day',''))
            check(term or day)
            directory={p['id']:p for p in patients}
            def matches(o):
                p=directory[o['patient']]
                if day and stamp(o['date'])[:10]!='/' .join(reversed(day.split('-'))):return False
                return term in ' '.join([p.get('title',''),p['name'],p.get('phone',''),o['invoice'],o['report'],'PL-%05d'%o['id']]).lower()
            orders=[o for o in orders if matches(o)]
        elif role!='master':
            orders=[o for o in orders if o['id']==selected or o['status']!='Completed' or (role=='technician' and not o.get('released')) or o['date']>=now()-86400000]
        if role!='master' or search is not None:
            needed={o['patient'] for o in orders}
            needed.update(s.get('patientLinks',{}).get(str(i),i) for i in list(needed))
            patients=[p for p in patients if p['id'] in needed]
        for p in patients:
            v['patients'].append({k:p.get(k,'') for k in ['id','name','title','age','sex','phone']})
        for o in orders:
            summary={k:o.get(k) for k in ['id','patient','date','status','invoice','report','revision','released','total','discount']}
            summary['items']=[dict(name=t['name'],code=t['code'],price=t['price']) for t in o['items']]

            summary['count']=len(o['results'])
            summary['missing']=[x['code'] for (_,x),r in zip(rows(o),o['results']) if not r.strip()]
            v['orders'].append(summary)
        if selected:
            o=find_order(s,selected)
            detail=dict(o)
            detail.pop('payments',None)
            if role=='master':
                detail['results']=['']*len(o['results'])
                detail.pop('ack',None)
                detail.pop('communications',None)

            if role=='master':
                for k in ('amendReason','privacy','qualification','signature'):detail.pop(k,None)
            detail['criticalFlags']=critical_values(o) if role=='technician' and not self.development else []
            v['detail']=detail
            if role=='technician':
                links=s.get('patientLinks',{})
                group=lambda i:links.get(str(i),i)
                v['history']=[{k:z[k] for k in ['id','items','date','results','status','patient']} for z in s['orders'] if z.get('released') and z['date']<o['date'] and group(z['patient'])==group(o['patient'])]
        return v
    def handle(self,b,token):
        self.limit('api',240,60)
        a=b['action']
        store=self.store
        self.limit('login-global' if a in ('login','enroll','setup') else 'general',300,60)
        s=store.read()
        if a in ('login','setup','enroll'):return self.login(s,b)
        user,end=self.sessions.get(token,('',0))
        x=s['accounts'].get(user)
        if end<=time.time() or not x or not x['enabled'] or not active_role(x):
            if token in self.sessions:
                self.sessions.pop(token)
                store.event(user,'expired')
            return dict(role=None,setup=not s['accounts'],expired=bool(token)),''
        role=active_role(x)
        i=b.get('id')
        if a=='logout':
            self.revoke(user)
            store.event(user,a)
            return {'role':None},''
        if a=='heartbeat':
            return dict(active=True),None
        if a=='state':
            store.event(user,'list')
            return self.view(s,user),None
        if a=='catalog.source':
            page=b.get('page')
            check(role in ('master','technician') and type(page) is int and 1<=page<=41)
            check(any(t.get('sourcePage')==page for t in s['tests']))
            path=root/'backend'/'private'/'catalog'/f'{page}.png'
            check(path.is_file(),'Scan unavailable. See tests.pdf on the original workstation.')
            store.event(user,a,page)
            return dict(image=base64.b64encode(path.read_bytes()).decode()),None
        if a=='search':
            data=self.view(s,user,search=b)
            store.event(user,'search',details={'matches':len(data['orders'])})
            return dict(orders=data['orders'],patients=data['patients']),None
        if a=='view':
            check(type(i)==int)
            store.event(user,'view',i)
            return self.view(s,user,i),None
        if a in ('bill.print','bill.download','draft.print','draft.download'):
            if i:find_order(s,i)
            check(role in (('master','technician') if a.startswith('bill') else ('technician',)))
            store.event(user,a,i)
            return {'ok':True},None
        if a in ('report.print','report.download'):
            o=find_order(s,i)
            check(role=='technician' and o.get('released') and not o.get('amending'),'Report is not released')
            check(o['revision']==b['revision'],'Reload the current version')
            data=store.fetch(i,o['revision'])
            store.event(user,a,i,dict(version=o['revision']))
            return dict(file=data['pdf']),None
        if a=='previous':
            check(role=='technician')
            o=find_order(s,i)
            rev=b['revision']
            check(type(rev)==int and (0<rev<o['revision'] or (rev==o['revision'] and o.get('amending'))))
            archived=store.fetch(i,rev)['snapshot']
            store.event(user,'superseded.view',i,dict(version=rev))
            return dict(previous={k:archived.get(k) for k in ['items','results','approved','signedBy','revision','amendReason']}),None
        if a=='backup':
            check(role=='master' and len(b['passphrase'])>=16,'Use at least 16 characters')
            data=store.backup(b['passphrase'])
            store.event(user,a)
            return dict(file=base64.b64encode(data).decode()),None
        if a=='correct':
            check(role=='master')
            p=next(p for p in s['patients'] if p['id']==i)
            key=b['field']
            check(key in ('name','phone','title','sex','age'))
            value=required(b,'value')
            if key=='age':check(value.isdigit() and int(value)<=130)
            if key=='sex':check(value in ('Female','Male','Other'))
            check(s['version']==b.get('version'))
            p[key]=value
            s['version']+=1
            store.event(user,a,i,dict(field=key,reason=required(b,'reason')))
            store.save(s)
            return self.view(s,user),None
        if a=='export':
            check(role=='master')
            required(b,'reason')
            p=next(p for p in s['patients'] if p['id']==i)
            data=dict(patient=p,orders=[o for o in s['orders'] if o['patient']==i])
            store.event(user,a,i,dict(reason=b['reason']))
            return dict(file=base64.b64encode(json.dumps(data,indent=2).encode()).decode()),None
        check(s['version']==b.get('version'),'Data changed. Reload before saving.')
        req=required(b,'requestId')
        inserted=store.db.execute('INSERT INTO requests VALUES(?,?) ON CONFLICT DO NOTHING',(user,req))
        if not inserted.rowcount:raise ValueError('Already processed. Reload.')
        ref=i
        selected=None
        info={}
        if a=='consultant.configure':
            check(role=='master')
            ref=required(b,'username')
            account=s['accounts'].get(ref)
            check(account and account['enabled'] and active_role(account)=='technician','Choose an active consultant login')
            previous=s.get('consultant',{})
            name=required(b,'name')
            qualification=required(b,'qualification')
            check(len(name)<=100 and len(qualification)<=160,'Check name and credentials')
            if b.get('signature'):
                signature=signature_png(b['signature'])
            else:
                check(previous.get('username')==ref and previous.get('name')==name,'Upload the signature for this doctor')
                signature=previous['signature']
            s['consultant']=dict(username=ref,name=name,qualification=qualification,signature=signature)
            info=dict(name=name,previous=previous.get('username'),signatureUpdated=bool(b.get('signature')))
        elif a=='notice.configure':
            check(role=='master')
            version=required(b,'noticeVersion')
            check(len(version)<=100 and version.isprintable(),'Use a single line of up to 100 characters')
            info=dict(previous=s.get('noticeVersion'),current=version)
            s['noticeVersion']=version
        elif a in ('employee','disable','reset','timeout','employee.remove'):
            check(role=='master')
            if a=='timeout':
                s['minutes']=int(b['minutes'])
                check(5<=s['minutes']<=480)
                self.sessions={k:(u,min(e,time.time()+60*s['minutes'])) for k,(u,e) in self.sessions.items()}
            else:
                ref=required(b,'username').lower()
                check(re.fullmatch('[a-z0-9_.-]{2,48}',ref) and ref!=user)
                if a=='employee':
                    job=b['job']
                    check(job=='technician' and ref not in s['accounts'],'Choose an unused login')
                    qualification=required(b,'qualification')
                    s['accounts'][ref]=dict(**credential(b['password']),enabled=True,first=True,name=required(b,'name'),role=job,qualification=qualification)
                    info['role']=job
                else:
                    target=s['accounts'].get(ref)
                    check(target,'Employee unavailable')
                    check(active_role(target)=='technician')
                    if a=='employee.remove':
                        info=dict(name=target['name'],previousRole=active_role(target))
                        target.update(enabled=False,removedAt=now(),removedBy=user)
                        for field in ('hash','salt','algorithm','seed','pin','first'):
                            target.pop(field,None)
                    elif a=='disable':target['enabled']=False
                    else:
                        target.update(**credential(b['password']),enabled=True,first=True)
                        target.pop('seed',None)
                        target.pop('pin',None)
                    self.revoke(ref)
        elif a=='case':
            check(role=='master')
            check(any(p['id']==i for p in s['patients']))
            cases=s.setdefault('cases',[])
            cases.append(dict(id=len(cases)+1,patient=i,kind=required(b,'kind'),reason=required(b,'reason'),date=now(),actor=user))
        elif a=='resolve':
            check(role=='master')
            case=next(c for c in s['cases'] if c['id']==i)
            check(not case.get('resolution'))
            case.update(resolution=required(b,'reason'),closed=now(),closedBy=user)
        elif a in ('save','catalog','addDoctor','removeDoctor','linkPatient','unlinkPatient'):
            if a=='catalog':
                if self.development:
                    b.pop('verified',None)
                check(isinstance(b.get('parts',[]),list))
                for item in [b,*b.get('parts',[])]:
                    for field in ('code','name','interval','unit','notes','method','sample','section','after','additionalNote'):
                        check(isinstance(item.get(field,''),str) and len(item.get(field,''))<=2000)
                previous=next((t for t in s['tests'] if t['code']==b['code'].strip().upper()),{})
                if self.development:
                    # Hidden limits must survive edits without being used for development sign-off.
                    parts={p['code']:p for p in previous.get('parts',[])}
                    for key in ('criticalLow','criticalHigh'):
                        b[key]=previous.get(key,'')
                        for part in b.get('parts',[]):
                            part[key]=parts.get(part['code'].strip().upper(),{}).get(key,'')
                info=dict(previousPrice=previous.get('price'),price=b['price'],clinicalVerification=b.get('verified')=='on')
            if a=='save':
                check(not b.get('amount') and not b.get('payments'),'Payment recording is disabled')
                check(type(b.get('discount',0)) is int)
                check(role=='technician','Only technicians can save orders')
                check(not b.get('approve'),'Approve reports separately')
                check(all(isinstance(v,str) and len(v)<=2000 for v in b['results']))
                if not i:
                    check(b.get('consent') in ('Written','Electronic','Other documented basis'))
                    if not self.development:
                        check(not any(t.get('priceUnset') and t['code'] in b['codes'] for t in s['tests']),'Set the test price in Admin before ordering')
                    b['notice']=s.get('noticeVersion') or required(b,'notice')
                info=dict(discount=b.get('discount',0))
                before=find_order(s,i)['results'] if i else []
            ref=update(s,b,role,user)
            if a=='save':
                critical_values(find_order(s,ref))
                selected=ref
                info['changedPositions']=[j for j,r in enumerate(find_order(s,ref)['results']) if j>=len(before) or r!=before[j]]
        else:
            o=find_order(s,i)
            selected=i
            info=self.workflow(s,o,x,user,b)
        s['version']+=1
        store.event(user,a,ref,info)
        store.save(s)
        return self.view(s,user,selected),None

    def workflow(self,s,o,x,user,b):
        role=active_role(x)
        a=b['action']
        details={}
        if a=='adjust':
            check(role=='master' and not o.get('void'))
            reason=required(b,'reason')
            credit=money(b['amount'])
            check(credit>0 and credit<=o['total']-sum(p['amount'] for p in o['payments']),'Credit exceeds the available invoice amount')
            o.setdefault('credits',[]).append(dict(id=f"CN-{o['id']}-{len(o.get('credits',[]))+1}",actor=user,amount=credit,date=now(),reason=reason))
            o['total']-=credit
            o['void']=o['total']==0
            return dict(credit=credit,creditNote=o['credits'][-1]['id'])
        if a=='refund':raise RuleError('Refunds are disabled')






        if a=='amend':
            check(role=='technician' and o['status']=='Completed' and o.get('revision'))
            for field in ('signature','signedBy','qualification','signer'):o.pop(field,None)
            o.update(editFromReleased=bool(o.get('released')),amending=True,amendReason=required(b,'reason'),status='Processing',released=None,approved=None)
            o.pop('ack',None)
            return dict(previous=o['revision'])
        if a=='release':
            check(role=='technician' and o['status']=='Completed' and o['revision'] and not o.get('released'))
            o.update(released=now(),releasedBy=user)
            return dict(revision=o['revision'])
        check(o['status']!='Completed','Approved records are locked')
        if a=='sample':
            check(role=='technician')
            sample=next(v for v in o['samples'] if v['id']==b['sample'])
            stage=b['stage']
            graph={'Ordered':['Collected'],'Collected':['Processing','Rejected','Outsourced'],'Received':['Processing','Rejected','Outsourced'],'Outsourced':['Processing','Rejected'],'Processing':['Rejected'],'Rejected':['Recollect']}
            check(stage in graph[sample['state']] and not sample.get('replacement'),'Invalid sample step')
            details=dict(sample=sample['id'],stage=stage)
            if stage in ('Rejected','Outsourced'): details['reason']=required(b,'reason')
            if stage=='Rejected':
                for j,(t,_) in enumerate(rows(o)):
                    if (t.get('sample') or 'Unspecified')==sample['kind']:o['results'][j]=''
                o['status']='Processing'
                o.pop('ack',None)
            sample['history'].append(dict(**details,actor=user,date=now()))
            if stage=='Recollect':
                sid=f"SMP-{o['id']:06d}-{len(o['samples'])+1}"
                sample['replacement']=sid
                o['samples'].append(dict(id=sid,kind=sample['kind'],state='Ordered',history=[]))
            else:sample['state']=stage
        elif a=='ack':
            check(not self.development,'Communication logging is unavailable in development')
            check(any(o['results']),'Save results first')
            check(role=='technician')
            item=dict(actor=user,date=now(),recipient=required(b,'recipient'),note=required(b,'reason'))
            o.setdefault('communications',[]).append(item)
            o['ack']=True
        elif a=='review':
            check(role=='technician')
            check(all(o['results']) and o['results'],'All results are required')
            for t in o['items']:
                current=next((v for v in s['tests'] if v['code']==t['code'] and v.get('sourcePage')==t.get('sourcePage')),None)
                check(current,'This order uses a retired template. Review its original snapshot separately.')
                check(current.get('verifiedBy') and not current.get('review'),'Verify each test in Tests first')
                check([j['code'] for j in t.get('parts',[])]==[j['code'] for j in current.get('parts',[])],'Panel changed. Review separately before re-entry.')
                check(t.get('sample')==current.get('sample'),'Specimen changed. Review separately.')
                t.pop('review',None)
                t.update({k:v for k,v in current.items() if k not in ('sourceResults','sourceOnly','sourceFlag','sampleInferred','price','priceUnset')})
            o.pop('ack',None)
            critical_values(o)
            o['reviewedBy']=user
        elif a=='approve':
            check(role=='technician','Only a technician with signing credentials can approve')
            check(all(o['results']) and o['results'],'Missing values')
            check(self.development or all(t.get('verifiedBy') and not t.get('review') for t in o['items']),'Verify the panel configuration first')
            check(all(v['state']=='Processing' or v.get('replacement') for v in o['samples']),'Record sample processing first')
            check(self.development or not (b.get('critical') or critical_values(o)) or o.get('ack'),'Record critical communication first')
            consultant=s.get('consultant')
            if consultant:
                check(consultant['username']==user,'The assigned pathology consultant must approve this report')
                o['signature']=consultant['signature']
            profile=consultant or x
            o.update(development=self.development,status='Completed',approved=now(),signedBy=profile['name'],signer=user,qualification=profile['qualification'],
                     revision=o['revision']+1,verification=secrets.token_hex(10),amending=False)
            self.store.archive(o,render(o))
            details=dict(revision=o['revision'],development=self.development,signedBy=o['signedBy'],signature=bool(o.get('signature')))
        else:raise ValueError('Unsupported action')
        return details

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args):super().__init__(*args,directory=str(root/'frontend/out'))
    def log_message(self,*args):pass
    def list_directory(self,path):self.send_error(403)
    def end_headers(self):
        for k,v in [('X-Content-Type-Options','nosniff'),('X-Frame-Options','DENY'),('Referrer-Policy','no-referrer'),('Cache-Control','no-store'),('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")]:self.send_header(k,v)
        super().end_headers()
    def do_POST(self):
        session=None
        token=''
        action=''
        app=self.server.app
        cookie_name=getattr(app.store,'cookie_name','shsession')
        try:
            self.connection.settimeout(10)
            port=self.server.server_port
            host=self.headers.get('Host','')
            check(host in (f'localhost:{port}',f'127.0.0.1:{port}'))
            check(self.path=='/api' and self.headers.get('Content-Type')=='application/json')
            check(self.headers.get('Origin')=='http://'+host)
            size=int(self.headers['Content-Length'])
            check(0<size<500000)
            b=json.loads(self.rfile.read(size))
            action=b['action']
            cookie=SimpleCookie(self.headers.get('Cookie','')).get(cookie_name)
            token=cookie.value if cookie else ''
            with lock,app.store.db:
                data,session=app.handle(b,token)
        except Exception as exc:
            with lock,app.store.db:
                actor=app.sessions.get(token,('anonymous',))[0]
                app.store.event(actor,'login failed' if action in ('login','enroll') else 'denied')
            data={'error':str(exc) if isinstance(exc,RuleError) else 'Invalid request or operation failed'}
        payload=json.dumps(data).encode()
        self.send_response(200)
        if session is not None:self.send_header('Set-Cookie',cookie_name+'='+session+'; HttpOnly; SameSite=Strict; Path=/')
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

def serve(store,port,server=None,development=False):
    server=server or ThreadingHTTPServer(('127.0.0.1',port),Handler)
    server.app=Service(store,development=development)
    start_backups(store)
    server.serve_forever()

def start_backups(store):
    if store.folder:
        def backups():
            while True:
                with lock:
                    try:store.backup()
                    except Exception:store.health='FAILED — check disk and recovery procedure'
                time.sleep(3600)
        threading.Thread(target=backups,daemon=True).start()




