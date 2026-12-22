import sqlite3,json,os
from pathlib import Path
root=Path(__file__).parent.parent
db=sqlite3.connect(':memory:')
db.execute('CREATE TABLE lab(id INTEGER PRIMARY KEY,data TEXT)')
def save(s):
    with db: db.execute('INSERT OR REPLACE INTO lab VALUES(1,?)',(json.dumps(s),))
def read():
    row=db.execute('SELECT data FROM lab WHERE id=1').fetchone()
    return json.loads(row[0]) if row else None
if not read():
    s=dict(tests=[],patients=[],orders=[],audit=[],version=1,lab='PathLab Diagnostics')
    codes='CBC LIP TFT FBS LFT URINE A1C KFT VITD B12 ESR CREA'.split()
    for i,t in enumerate(s['tests']):
        t.update(code=codes[i] if i<len(codes) else 'T'+str(i+1),unit='',interval='')
    if not s.get('accounts'):
        for code,name,unit,interval,price in [('HB','Haemoglobin','g/dL','12–16',120),('WBC','White blood cells','cells/µL','4000–11000',180),('PLT','Platelets','cells/µL','150000–450000',200)]:
            s['tests'].insert(0,dict(id=len(s['tests'])+1,code=code,name=name,unit=unit,interval=interval,price=price,active=True,sample='Blood',example=True))
    for o in s['orders']:
        for t in o['items']: t['code']=next(x['code'] for x in s['tests'] if x['id']==t['id'])
    save(s)
# Only migrate blank starter entries. Historical order snapshots stay unchanged.
templates={
    'CBC': [('HB','Haemoglobin','g/dL'),('RBC','Red blood cells','million/µL'),
            ('WBC','White blood cells','cells/µL'),('PLT','Platelets','cells/µL'),
            ('HCT','Haematocrit','%'),('MCV','Mean cell volume','fL'),
            ('MCH','Mean cell haemoglobin','pg'),('MCHC','Mean cell haemoglobin concentration','g/dL')],
    'LIP': [('TC','Total cholesterol','mg/dL'),('TG','Triglycerides','mg/dL'),
            ('HDL','HDL cholesterol','mg/dL'),('LDL','LDL cholesterol','mg/dL')]
}
def install_panels():
    s=read()
    if s.get('panelVersion'): return
    for code,parts in templates.items():
        t=next((x for x in s['tests'] if x['code']==code),None)
        if not t and 'accounts' not in s:
            t=dict(id=len(s['tests'])+1,code=code,active=True,sample='Blood' if code=='CBC' else 'Serum',
                   name='Complete Blood Count (CBC)' if code=='CBC' else 'Lipid Profile',
                   price=350 if code=='CBC' else 650,unit='',interval='')
            s['tests'].append(t)
        if t and not any(t.get(k) for k in ('unit','interval','parts')):
            t['parts']=[dict(code=c,name=n,unit=u,interval='') for c,n,u in parts]
    s['panelVersion']=1
    s['version']+=1
    save(s)
install_panels()
def install_lp():
    s=read()
    existing=next((t for t in s['tests'] if t['code']=='LP'),None)
    if existing and (not existing.get('review') or existing.get('lpLabels')): return
    price=next((t['price'] for t in s['tests'] if t['code']=='LIP'),650)
    rows=[
        ('TC','Cholesterol Total, Serum','Serum, Enzymatic','≤200','Borderline high: 201–239\nHigh: >239'),
        ('TG','Triglycerides, Serum','Serum, Enzymatic','<150','Borderline high: 150–199\nHigh: 200–499\nVery high: ≥500'),
        ('HDL','HDL Cholesterol Direct','Serum, Homogeneous enzymatic colorimetric assay','>40',''),
        ('NONHDL','Non HDL Cholesterol','Serum, Calculated','<130','Desirable: 130–159\nBorderline high: 159–189\nHigh: 189–220\nVery high: ≥220'),
        ('LDL','LDL Cholesterol','Serum, Calculated','<100','Near optimal: 100–129\nBorderline high: 130–159\nHigh: 160–189\nVery high: ≥190'),
        ('VLDL','VLDL Cholesterol','Serum, Calculated','6–38',''),
        ('LDLHDL','LDL/HDL Ratio','Serum, Calculated','2.5–3.5',''),
        ('TCHDL','Cholesterol / HDL Ratio','Serum, Calculated','3.5–5.0','')]
    parts=[dict(code=c,name=n,method=m,interval=r,notes=notes,unit='mg/dL' if i<6 else '') for i,(c,n,m,r,notes) in enumerate(rows)]
    source='National Cholesterol Education Program (NCEP) Adult Treatment Panel III Report.'
    labels={
        'TC':('Desirable: <= 200','Borderline High: 201-239\nHigh: > 239\n'+source),
        'TG':('Normal: < 150','Borderline High: 150-199\nHigh: 200-499\nVery High: >= 500\n'+source),
        'HDL':('> 40',''),
        'NONHDL':('Optimal: <130','Desirable: 130-159\nBorderline high: 159-189\nHigh: 189-220\nVery High: >=220'),
        'LDL':('Optimal: <100','Near Optimal: 100-129\nBorderline high: 130-159\nHigh: 160-189\nVery High: >=190'),
        'VLDL':('6-38',''), 'LDLHDL':('2.5-3.5',''), 'TCHDL':('3.5-5.0','')}
    defaults={x['code']:(x['interval'],x['notes']) for x in parts}
    for part in existing['parts'] if existing else parts:
        code=part['code']
        if defaults.get(code)==(part.get('interval'),part.get('notes')):
            part['interval'],part['notes']=labels[code]
    if existing:
        existing['lpLabels']=True
        s['version']+=1
        save(s)
        return
    s['tests'].append(dict(id=len(s['tests'])+1,lpLabels=True,code='LP',name='Lipid Profile - 2 (Mini - Fasting)',
                         active=True,sample='Serum',unit='',interval='',price=price,parts=parts,review=True))
    s['version']+=1
    save(s)
install_lp()
def install_intervals():
    s=read()
    if s.get('intervalVersion'): return
    cbc={'HB':'Adult men: 13–18, women: 12–16','RBC':'Adult men: 4.6–6.2, women: 4.2–5.4',
         'WBC':'4,500–11,000','PLT':'150,000–400,000','HCT':'Adult men: 40–55, women: 36–48',
         'MCV':'80–100','MCH':'27–32','MCHC':'32–36'}
    lipid={p['code']:p for t in s['tests'] if t['code']=='LP' for p in t.get('parts',[])}
    singles={
        'TFT':('TSH: 0.4–4.8','µU/mL'),'FBS':('70–99','mg/dL'),
        'LFT':('Albumin: 3.4–5.4','g/dL'),'URINE':('Glucose: negative','qualitative'),
        'A1C':('Screening: <5.7','%'),'KFT':('Sodium: 135–145','mEq/L'),
        'VITD':('25-OH vitamin D: 30–80','ng/mL'),'B12':('299–1,054','pg/mL'),
        'ESR':('Westergren, adults under 50: men <15, women <20','mm/hr'),
        'CREA':('Adult men: 0.7–1.3, women: 0.5–0.95','mg/dL')}
    for test in s['tests']:
        code=test['code']
        if code in singles and not any(test.get(k) for k in ('parts','interval','unit')):
            interval,unit=singles[code]
            test.update(interval=interval,unit=unit,review=True,sampleRange=True)
        if code not in templates: continue
        expected={c:u for c,n,u in templates[code]}
        for part in test.get('parts',[]):
            key=part['code']
            if part.get('interval') or part.get('notes') or expected.get(key)!=part.get('unit'): continue
            if code=='CBC' and key in cbc:
                part['interval']=cbc[key]
            elif code=='LIP' and key in lipid:
                part['interval']=lipid[key]['interval']
                part['notes']=lipid[key].get('notes','')
            else: continue
            test['review']=True
    s['intervalVersion']=1
    s['version']+=1
    save(s)
install_intervals()
