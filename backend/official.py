"""Official reports are rendered from server-held snapshots, never uploaded by the browser."""
import io,os,re,base64
from datetime import datetime,timezone,timedelta
from xml.sax.saxutils import escape
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate,Paragraph,Table,TableStyle,Spacer,Image,KeepTogether

def stamp(t):
    return datetime.fromtimestamp(t/1000,timezone(timedelta(hours=5,minutes=30))).strftime('%d/%m/%Y %H:%M IST')
def rows(o):
    for t in o['items']:
        for x in t.get('parts') or [t]:
            yield t,x
def abnormal(value,r,p):
    try:
        v=float(value.replace(',','').strip('%'))
        if r.startswith('Adult men:'):
            if int(p['age'])<18 or p['sex'] not in ('Male','Female'):return False
            r=r.split(',')[int(p['sex']=='Female')].split(':')[-1]
        r=re.sub('^(Desirable|Normal|Optimal):','',r).strip().replace(',','')
        r=re.sub(r'^up to\s*','<=',r,flags=re.I)
        m=re.fullmatch(r'(>=|<=|>|<|≥|≤)\s*(-?[\d.]+)',r)
        if m:
            sign,n=m.groups()
            n=float(n)
            return {'<':v>=n,'>':v<=n,'<=':v>n,'>=':v<n,'≤':v>n,'≥':v<n}[sign]
        m=re.fullmatch(r'(-?[\d.]+)\s*(?:-|–|—|to)\s*(-?[\d.]+)',r)
        return m and not float(m[1])<=v<=float(m[2])
    except ValueError:return False

def render(o):
    for name,file in [('Regular','arial.ttf'),('Bold','arialbd.ttf')]:
        path = (Path(os.environ['WINDIR'])/'Fonts'/file if os.name=='nt' else
                Path('/usr/share/fonts/truetype/dejavu')/('DejaVuSans-Bold.ttf' if name=='Bold' else 'DejaVuSans.ttf'))
        pdfmetrics.registerFont(TTFont(name,str(path)))
    out=io.BytesIO()
    doc=SimpleDocTemplate(out,pagesize=A4,leftMargin=28,rightMargin=28,topMargin=80,bottomMargin=55,title=o['report'])
    def line(text,bold=False,size=10):
        return Paragraph(escape(str(text)).replace('\n','<br/>'),ParagraphStyle('normal',fontName='Bold' if bold else 'Regular',fontSize=size,leading=size*1.32))
    def page(c,d):
        c.setFillColor(colors.HexColor('#b72132'))
        c.rect(0,780,596,62,fill=1,stroke=0)
        c.drawImage(str(Path(__file__).resolve().parents[1]/'frontend/public/hospital-logo.png'),24,790,width=228,height=42,mask='auto')
        c.setFillColor(colors.white)
        c.setFont('Bold',11)
        c.drawRightString(565,805,'Shushrusha • Laboratory report')
        c.setFillColor(colors.HexColor('#b72132'))
        c.drawString(32,30,f"{o['report']}   V{o['revision']}   •   {o['verification']}")
        c.drawRightString(560,30,f'Page {d.page}')
        if o.get('development'):c.drawCentredString(298,12,'DEVELOPMENT ONLY - NOT FOR CLINICAL USE')
    p=o['snapshot']
    head='Amended report' if o.get('amendReason') else 'Medical laboratory report'
    body=[line(head,True,15),Spacer(1,8),line('Patient P-%s   %s %s    %s yrs / %s'%(p['id'],p.get('title',''),p['name'],p['age'],p['sex']),True),
          line('Referred by '+(p.get('doctor') or 'Self')+'   •   Registered '+stamp(o['date'])),
          line('Order PL-%05d   •   Approved '%o['id']+stamp(o['approved'])),
          line('Samples   '+', '.join(x['id'] for x in o['samples'] if x['state']!='Rejected')),Spacer(1,14)]
    cbc=any(t.get('sourcePage')==1 for t in o['items'])
    single_cbc=cbc and len(o['items'])==1
    if single_cbc:
        body.extend([Paragraph('<u>'+escape(o['items'][0]['name'])+'</u>',ParagraphStyle('cbcTitle',fontName='Bold',fontSize=12,alignment=1)),Spacer(1,8)])
    headers=['INVESTIGATION','RESULT','REF.RANGE','UNIT'] if cbc else ['Investigation','Observed value','Unit','Biological reference interval']
    data=[[line(x,True,9) for x in headers]]
    style=[('VALIGN',(0,0),(-1,-1),'TOP'),('BACKGROUND',(0,0),(-1,0),colors.HexColor('#fcecee'))]
    previous=None
    for (parent,t),value in zip(rows(o),o['results'],strict=True):
        if not single_cbc and parent.get('parts') and parent!=previous:
            style.append(('SPAN',(0,len(data)),(-1,len(data))))
            data.append([line(parent['name'],True),'','',''])
        previous=parent
        if t.get('section'):
            style.append(('SPAN',(0,len(data)),(-1,len(data))))
            heading=line(t['section'],True,9)
            if cbc:heading=Paragraph('<u>'+escape(t['section']).replace('\n','<br/>')+'</u>',heading.style)
            data.append([heading,'','',''])
        interval=t.get('interval','')
        data.append([[line(t['name'],True),line(t.get('method') or ('' if parent.get('sourcePage')==1 else parent.get('sample','')),False,8)],line(value,bool(abnormal(value,interval,p))),line(t.get('unit','')),line(interval+'\n'+t.get('notes',''))])
        if cbc:data[-1][2],data[-1][3]=data[-1][3],data[-1][2]
        last=not parent.get('parts') or parent['parts'][-1]['code']==t['code']
        notes=[t.get('after'),parent.get('additionalNote') if last else None]
        for block in filter(None,notes):
            for note in block.splitlines():
                if note.strip():
                    style.append(('SPAN',(0,len(data)),(-1,len(data))))
                    data.append([line(note,False,9),'','',''])
    body.extend([Table(data,[168,125,145,86] if cbc else [164,108,70,182],repeatRows=1,style=TableStyle(style),splitInRow=1),Spacer(1,14)])
    for footer in dict.fromkeys(t.get('footer') for t in o['items'] if t.get('footer')):
        body.extend([line(footer,False,9),Spacer(1,10)])
    if o.get('amendReason'):body.append(line('Amendment reason: '+o['amendReason']))
    block=[]
    if o.get('signature'):
        signature=Image(io.BytesIO(base64.b64decode(o['signature'])),width=150,height=50,kind='proportional')
        signature.hAlign='LEFT'
        block.extend([signature,line('Consultant Pathologist',False,9)])
    block.extend([line('Authorized by '+o['signedBy'],True),line(o['qualification']),line('End of report')])
    body.append(KeepTogether(block))
    doc.build(body,onFirstPage=page,onLaterPages=page)
    return out.getvalue()
