import hashlib,time,re,secrets
def initialize(o,legacy=False):
    i=o['id']
    o.setdefault('invoice',f'INV-{i:06d}')
    o.setdefault('report',f'RPT-{i:06d}')
    o.setdefault('revision',0)
    o.setdefault('samples',[dict(id=f'SMP-{i:06d}-{j}',kind=kind,state='Ordered',history=[]) for j,kind in enumerate(dict.fromkeys(t.get('sample') or 'Unspecified' for t in o['items']),1)])
    if legacy and o['status']=='Completed': o['legacy']=True

class RuleError(ValueError):pass
def limits(data):
    from decimal import Decimal
    values={k:str(data.get(k,'')).strip() for k in ('criticalLow','criticalHigh')}
    for v in values.values():check(not v or re.fullmatch(r'[+-]?[0-9]+(?:\.[0-9]+)?',v),'Use decimal critical limits')
    if all(values.values()):check(Decimal(values['criticalLow'])<Decimal(values['criticalHigh']),'Check critical limits')
    numeric=data.get('numeric') in (True,'on')
    choices=data.get('choices',[])
    check(isinstance(choices,list) and all(isinstance(v,str) for v in choices),'Invalid dropdown options')
    if choices:
        check(not numeric and not any(values.values()),'Remove numeric limits before using a dropdown')
        choices=[v.strip() for v in choices if v.strip()]
        check(2<=len(choices)<=100 and all(len(v)<=200 and not any(c in v for c in '\r\n') for v in choices),'Enter 2 to 100 options, up to 200 characters per option')
        check(len(set(choices))==len(choices),'Remove duplicate dropdown options')
    return dict(**values,numeric=numeric,choices=choices)
def check(ok,msg='Check your entries'):
    if not ok: raise RuleError(msg)
def money(v):
    check(type(v)==int and 0<=v<=10000000,'Use non-negative whole rupees')
    return v
def hashpw(p,salt):
    return hashlib.scrypt(p.encode(),salt=salt.encode(),n=16384,r=8,p=1).hex()
def update(s,b,role,actor):
    a=b['action']
    now=int(time.time()*1000)
    if a in ('linkPatient','unlinkPatient'):
        check(role=='master','Master access required')
        root_id,other=b['rootId'],b['otherId']
        ids={p['id'] for p in s['patients']}
        links=s.setdefault('patientLinks',{})
        check(root_id in ids and other in ids and root_id!=other and str(root_id) not in links)
        if a=='linkPatient':
            check(str(other) not in links and other not in links.values(),'Choose a separate patient record')
            links[str(other)]=root_id
        else:
            check(links.get(str(other))==root_id)
            del links[str(other)]
        ref=f'{root_id}/{other}'
    elif a in ('addDoctor','removeDoctor'):
        check(role=='master','Master access required')
        doctors=s.setdefault('doctors',[])
        ref=' '.join(b['doctor'].split())
        check(0<len(ref)<=100,'Enter a referring doctor')
        if a=='addDoctor':
            check(all(d.casefold()!=ref.casefold() for d in doctors),'Doctor already listed')
            doctors.append(ref)
            doctors.sort(key=str.casefold)
        else:
            check(ref in doctors)
            doctors.remove(ref)
    elif a=='catalog':
        check(role in ('master','technician'))
        code=b['code'].upper().strip()
        check(re.fullmatch('[A-Z0-9_-]{1,20}',code) and b['name'].strip())
        t=next((x for x in s['tests'] if x['code']==code),None)
        if role=='technician' and t: check(t['price']==b['price'],'Only administration can change fees')
        if not t:
            check(role=='technician','Only technicians can add tests')
            t=dict(id=len(s['tests'])+1,code=code,active=True)
            s['tests'].append(t)
        parts=[]
        for part in b.get('parts',[]):
            row={k:part[k].strip() for k in ('code','name','unit','interval')}
            for key in ('method','notes','section','after'):
                row[key]=part.get(key,'').strip()
            if part.get('standalone') is True and not row['section']:row['standalone']=True
            row['code']=row['code'].upper()
            check(re.fullmatch('[A-Z0-9_-]{1,20}',row['code']) and row['name'],'Enter a name and valid code for each subtest')
            check(not any(x['code']==row['code'] for x in parts),'Use unique subtest codes within the panel')
            row.update(limits(part))
            parts.append(row)
        changed=any(t.get(k)!=b.get(k) for k in ['name','unit','interval','sample']) or t.get('parts',[])!=parts
        note=b.get('additionalNote',t.get('additionalNote','')).strip()
        changed=changed or t.get('additionalNote','')!=note
        t['additionalNote']=note
        settings=limits(b)
        if changed or any(t.get(k)!=v for k,v in settings.items()):
            t['review']=True
            t.pop('verifiedBy',None)
        t.update(settings)
        if b.get('verified')=='on':
            check(role=='technician','Clinical verification requires an authorized technician')
            t.pop('review',None)
            t['verifiedBy']=actor
            t['verifiedAt']=now
        if t.get('interval')!=b.get('interval'): t.pop('sampleRange',None)
        t['parts']=parts
        if role=='master' and b.get('price',0)>0:t.pop('priceUnset',None)
        if parts: b['unit']=b['interval']=''
        t.update(name=b['name'],price=money(b['price']),unit=b['unit'],interval=b['interval'],sample=b['sample'],example=False)
        ref=code
    else:
        check(a=='save')
        if not b.get('id'):
            check(role=='technician','Only technicians can create test orders')
            p={k:b['patient'].get(k,'') for k in ['title','name','phone','age','doctor','sex','id']}
            check(all(isinstance(p[k],str) and len(p[k])<=160 for k in ['title','name','phone','doctor','sex']))
            check(p['sex'] in ('Female','Male','Other') and str(p['age']).isdigit())
            check(b.get('consent') and str(b.get('notice','')).strip(),'Record the notice and consent or other basis')
            check(int(p['age'])>=18 or b.get('guardian','').strip(),'Record guardian for a minor')
            check(p.get('title','') in ('','Mr.','Mrs.','Ms.','Miss','Master','Dr.','Mx.'))
            p['doctor']=p.get('doctor','').strip()
            check(len(p['doctor'])<=100)
            check(p['name'].strip() and p['age']!='' and 0<=int(p['age'])<=130 and p['sex'],'Enter patient name, age and sex')
            available={t['code']:t for t in s['tests'] if t['active']}
            check(all(c in available for c in b['codes']),'Catalog changed. Reload before ordering.')
            items=[{k:v for k,v in available[c].items() if k not in ('sourceResults','sourceOnly','sourceFlag','sampleInferred')} for c in b['codes']]
            check(items and len(set(b['codes']))==len(items),'Add unique test codes')
            total=sum(t['price'] for t in items)-money(b['discount'])
            check(total>=0,'Discount exceeds subtotal')
            if p.get('id'):
                original=next(x for x in s['patients'] if x['id']==p['id'])
                check(str(p['id']) not in s.get('patientLinks',{}))
                check(original['name']==p['name'] and original['sex']==p['sex'],'Select the correct patient')
            else:
                p['id']=len(s['patients'])+1
                s['patients'].append(p)
            o=dict(id=len(s['orders'])+1,snapshot=p,patient=p['id'],date=now,items=items,total=total,discount=b['discount'],payments=[],status='Pending')
            o['privacy']=dict(basis=b['consent'],notice=b['notice'],guardian=b.get('guardian',''),actor=actor,date=now,purpose='Testing and billing')
            o['createdBy']=actor
            initialize(o)
            s['orders'].insert(0,o)
        else:
            o=next(x for x in s['orders'] if x['id']==b['id'])
        ref=o['id']
        check(not b.get('approve'),'Use clinical review')
        if o['status']!='Completed':
            results=[v.strip() for v in b['results']]
            check(len(results)==sum(len(t.get('parts',[])) or 1 for t in o['items']),'Enter one result per measurement')
            if role=='master':
                check(not any(results),'Result entry requires a technician')
                results=o.get('results',results)
            # Collection is a separate event. Only advance specimens with actual results.
            kinds=(t.get('sample') or 'Unspecified' for t in o['items'] for part in (t.get('parts') or [t]))
            entered={kind for kind,value in zip(kinds,results,strict=True) if value}
            for sample in o['samples']:
                if sample.get('replacement') or sample['kind'] not in entered:continue
                check(sample['state']!='Rejected','Recollect the rejected sample before entering results')
                if sample['state']!='Processing':
                    sample['history'].append(dict(sample=sample['id'],stage='Processing',actor=actor,date=now,reason='Result entry',previous=sample['state']))
                    sample['state']='Processing'
            if results!=o.get('results'):
                o['editedBy']=actor
                o.pop('ack',None)
            o.update(results=results,status='Pending verification' if all(results) else 'Processing' if any(results) else 'Pending')







    return ref

