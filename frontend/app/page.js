"use client"
import {Login,Workflow,ReportActions,AdminTools,Progress} from './operations'
import {measurements,sections} from './measurements'
import {outside} from './range'
import {useState as state,useEffect,Fragment} from 'react'
import {displayTest,example} from './examples'
import {LabReport,hospital} from './report'
import {downloadPreview} from "./pdf"
import {Download,FlaskConical,Search,Plus,Printer,Trash2,UserRound,ReceiptText,TestTubes,FileText,LogOut,Settings2,Save} from 'lucide-react'
const blank={name:'',age:'',sex:'',phone:'',doctor:''}
const fullName=p=>[p.title,p.name].filter(Boolean).join(' ')
const testLabel=t=>t.sourcePage&&['EXAMINATION OF BLOOD','SEROLOGY REPORT','BIOCHEMISTRY REPORT','BLOOD GROUP'].includes(t.name)
 ?t.name+' · '+(t.parts||[]).map(a=>(a.section||a.name).split('\n')[0]).filter((v,i,a)=>i===0||!t.parts[0].section||t.parts[i].section).slice(0,3).join(' / '):t.name
const testMatches=(t,q)=>[t.code,t.name,...(t.parts||[]).flatMap(a=>[a.code,a.name,a.section])].join(' ').toLowerCase().includes(q.trim().toLowerCase())
const zero={patient:blank,items:[],results:[],discount:'',consent:'Electronic'}
const sum=a=>a.reduce((n,t)=>n+t,0),rs=n=>'₹'+n.toLocaleString('en-IN'),date=n=>new Date(n||Date.now()).toLocaleDateString('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric'})
const num=id=>id?'PL-'+String(id).padStart(5,'0'):'Draft'
function Table({cols,children}){return <div className="scroll"><table><thead><tr>{cols.split('|').map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{children}</tbody></table></div>}
function missingResults(order){
 if(order.missing)return order.missing.map(key=>({key}))
 return measurements(order.items).filter((_,i)=>!String(order.results[i]??'').trim())
}
export default function Page(){
 const [pendingView,setPendingView]=state(false)
 const [record,chooseRecord]=state(null),[query,setQuery]=state('')
 const [bill,showBill]=state(false)
 const [s,S]=state(null),[o,O]=state(zero),[code,C]=state(''),[msg,M]=state(''),[busy,B]=state(false),[dirty,D]=state(false),[edit,E]=state(null),[tab,setTab]=state('Overview')
 const signer=s?.role==='technician', manager=s?.role==='master', master=manager, clinical=signer, financial=manager||signer,p=o.patient,locked=o.status==='Completed',sub=sum(o.items.map(t=>t.price)),total=o.id?o.total:sub-Number(o.discount)
 const [entryStarted,setEntryStarted]=state(false)
 function open(x,data=s){
 if(x&&!x.results){api('view',{id:x.id});return}
 if(!x&&signer)setTab('Overview')
 setPendingView(false)
 if(!x||tab!=='Patient records')setTab('Overview');E(null)
 showBill(!clinical)
 O(x?{...zero,...x,patient:x.snapshot||data.patients.find(t=>t.id===x.patient)}:zero)
 setEntryStarted(false);C('');D(false);M('')
 }
 async function request(action,b={}){
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...b,action,version:s?.version,requestId:crypto.randomUUID()})})
 const v=await r.json()
 if(v.error)throw Error(v.error)
 if(v.expired){S({role:null});O(zero);E(null);throw Error('Session expired. Sign in again.')}
 return v
 }
 async function file(action,b,name,printing=false){
 try{
 const v=await request(action,b)
 const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(v.file),c=>c.charCodeAt(0))],{type:action.startsWith('report')?'application/pdf':'application/octet-stream'}))
 if(printing){
 const frame=document.createElement('iframe')
 frame.style='position:fixed;width:1px;height:1px;bottom:0;right:0;border:0'
 frame.onload=()=>frame.contentWindow.print()
 frame.src=url;document.body.appendChild(frame);setTimeout(()=>frame.remove(),120000)
 }else{const a=document.createElement('a');a.href=url;a.download=name;a.click()}
 setTimeout(()=>URL.revokeObjectURL(url),120000)
 }catch(e){M(e.message)}
 }
 async function api(action,b={}){
 B(true);M('')
 try{
 const v=await request(action,b)
 if(!v.previous)S(v)
 if(v.previous){alert('Superseded version '+v.previous.revision+' · '+v.previous.signedBy+'\n'+measurements(v.previous.items).map((t,i)=>t.name+' · '+v.previous.results[i]+' '+t.unit).join('\n'));return}
 if(v.detail){
 const saved=v.detail
 open(saved,v)
 if(action==='approve')showBill(false)
 if(action!=='view')M('Saved')
 }
 if(['logout','login','setup','enroll'].includes(action)){chooseRecord(null);setQuery('');open();showBill(v.role==='master')}
 if(action==='catalog'){E(null);M('Catalog saved')}
 if(action==='consultant.configure')M('Consultant saved for future approvals')
 if(action==='notice.configure')M('Privacy notice saved for new orders')
 if(action==='employee')M('Employee added')
 if(action==='employee.remove')M('Employee access removed. Audit history retained.')
 return true
 }catch(e){M(e.message);return false}finally{B(false)}
 }
 useEffect(()=>{api('state')},[])
 useEffect(()=>{
 if(!s?.role)return
 const timer=setTimeout(()=>location.reload(),Math.max(0,s.expires-Date.now()))
 const heartbeat=setInterval(()=>request('heartbeat').catch(()=>location.reload()),60000)
 return ()=>{clearTimeout(timer);clearInterval(heartbeat)}
 },[s?.expires,s?.role])
 const change=b=>{if(b.items&&!b.items.length)setEntryStarted(false);O({...o,...b});D(true);M('')}
 function add(t){
 if(!t||o.items.some(x=>x.code===t.code))return M(t?'Test already added':'Choose a valid test code')
 change({items:[...o.items,t],results:[...o.results,...measurements([t]).map(()=>'')]});C('')
 }
 const submit=a=>e=>{e.preventDefault();const b=Object.fromEntries(new FormData(e.target));api(a,{...b,price:+b.price,...(a==='catalog'?{parts:edit.parts||[],choices:edit.parts?.length?[]:edit.choices||[],numeric:!edit.parts?.length&&!!edit.numeric}: {})})}
 const brand=<strong className="brand"><img src="/hospital-logo.png" alt={hospital}/></strong>
 if(!s?.role)return <Login {...{s,brand,submit,msg,busy}}/>
 const matches=s.tests.filter(t=>t.active&&testMatches(t,code))
 const selectedTest=()=>matches.find(x=>x.code===code.trim().toUpperCase())||(code.trim()&&matches.length===1?matches[0]:null)
 const items=locked?o.items:o.items.map(t=>{
  if(t.parts?.length||t.interval)return t
  const catalog=s.tests.find(x=>x.code===t.code&&x.sourcePage===t.sourcePage)
  if(catalog?.parts?.length){
   const ranges=catalog.parts.filter(a=>a.interval).map(a=>[a.code+':',a.interval,a.unit].join(' '))
   return ranges.length?{...t,interval:ranges.join('\n'),legacy:true}:t
  }
  return example(t)?displayTest(t):t
 })
 const preview=items.some((t,i)=>t!==o.items[i])?{...o,items}:o
 const rejectedKinds=new Set((o.samples||[]).filter(a=>!a.replacement&&a.state==='Rejected').map(a=>a.kind))
 const enteredKinds=new Set(measurements(o.items).filter((t,i)=>o.results[i]?.trim()).map(t=>t.sample||'Unspecified'))
 const workflowOrder=dirty&&enteredKinds.size?{...o,status:'Processing',samples:o.samples?.map(a=>
  !a.replacement&&a.state!=='Rejected'&&enteredKinds.has(a.kind)?{...a,state:'Processing'}:a)}:o
 const missing=missingResults(o)
 const blocked=!o.items.length||missing.length>0||!clinical||!!(locked&&!o.released)
 const warning=locked&&!o.released?'This version has not been released.':!o.items.length?'Add a test and fill all results first.':'Fill all test values before printing or downloading. Missing: '+missing.map(t=>t.key).join(', ')
 const pending=s.orders.filter(x=>x.status!=='Completed'&&missingResults(x).length)
 const save=()=>api('save',{...o,codes:o.items.map(t=>t.code),discount:+o.discount})
 async function output(kind,printing){
 const invoice=kind==='bill'
 if(!invoice&&blocked)return
 const verb=printing?'print':'download'
 if(!invoice&&o.released)return file('report.'+verb,{id:o.id,revision:o.revision},'Report-Shushrusha-'+o.report+'-v'+o.revision+'.pdf',printing)
 try{
 await request((invoice?'bill.':'draft.')+verb,{id:o.id})
 if(printing){document.body.className=kind;window.print();document.body.className=''}
 else await downloadPreview(invoice,invoice&&o.invoice?o.invoice:num(o.id),invoice?(!o.id||dirty):true)
 }catch(e){M(e.message)}
 }
 const print=kind=>output(kind,true)
 const safe=()=>!dirty||confirm('Discard unsaved entries?')
 return <>
 <header>{brand}<ReportSearch request={request} s={s} choose={x=>{if(!safe())return false;open(x);return true}}/>
 <span className="push">{s.demo?'Demo · ':''}{s.display} · {manager?'Admin':'Technician'}</span>{s.backup?.startsWith('FAILED')&&<b role='alert'>Backup failed</b>}<button title="Sign out" onClick={()=>safe()&&api('logout')}><LogOut/></button></header>
 <main>
 {(!master||!o.id)&&<nav className="adminTabs" aria-label="Report workspace">
 {master?['Overview','Tests','Patient records','Manage'].map(name=><button key={name} aria-current={!pendingView&&tab===name?'page':undefined} onClick={()=>{setPendingView(false);setTab(name);M('')}}>{name}</button>):<><button aria-current={!pendingView&&tab!=='Tests'?'page':undefined} onClick={()=>{setPendingView(false);setTab('Overview')}}>{o.id?num(o.id):'Test entry'}</button>
 <button aria-current={!pendingView&&tab==='Tests'?'page':undefined} onClick={()=>{setPendingView(false);setTab('Tests');M('')}}>Tests</button></>}
 {!manager&&<button aria-current={pendingView?'page':undefined} disabled={busy} onClick={()=>{setPendingView(true);if(!dirty)api('state')}}>Pending reports ({pending.length})</button>}</nav>}
 {!manager&&pendingView?<PendingReports rows={pending} s={s} resume={x=>{if(safe())open(x)}} busy={busy} refresh={dirty?null:()=>api('state')}/>:(master&&!o.id||signer&&tab==='Tests')?<>
 {manager&&tab==='Manage'?<section className="labSettings" aria-labelledby="manageTitle">
 <h1 id="manageTitle"><Settings2/>Manage lab</h1>
 <div className="settingsGrid">
 <AdminTools {...{s,api,submit,file,busy,msg}}/>
 <section>
 <h2>Privacy notice</h2>
 <form className="noticeConfig" key={s.noticeVersion||'unset'} onSubmit={submit('notice.configure')}>
 <label>Notice version / record ID<input name="noticeVersion" required maxLength={100} defaultValue={s.noticeVersion||''} placeholder="Enter the approved notice version"/></label>
 <small>Use the shared notice version, never a patient-specific ID. Applies only to new orders.</small>
 <button disabled={busy}>Save notice</button>
 </form>
 <h2>Referring doctors</h2>
 <form key={s.version} onSubmit={submit('addDoctor')}><input name="doctor" maxLength={100} required placeholder="Referring doctor’s name"/><button disabled={busy}>Add doctor</button></form>
 <div className="quick">{s.doctors?.map(d=><button key={d} disabled={busy} title={'Remove '+d} onClick={()=>api('removeDoctor',{doctor:d})}>{d}<Trash2/></button>)}</div>
 </section></div></section>:tab==='Patient records'?<Records {...{s,record,chooseRecord,query,setQuery,open,showBill,api,busy}}/>:tab==='Tests'?<Catalog request={request} development={s.demo} signer={signer} tests={s.tests} edit={edit} select={t=>{E(t);M('')}} busy={busy} message={msg} onSave={submit('catalog')}/>:<Overview s={s} open={open} refresh={()=>api('state')} busy={busy}/>}</>:<>
 <div className="title"><h1>{o.id?num(o.id):'New test'}</h1><span>{date(o.date)}</span>
 {clinical&&<button className="push primary newReport" disabled={busy} onClick={()=>{if(safe()){open();window.scrollTo(0,0)}}}><Plus/>New report</button>}
 {master&&<button className="push" disabled={busy} onClick={()=>{open();if(tab==='Patient records')setTab(tab)}}>{tab==='Patient records'?'Back to patient':'Back to overview'}</button>}</div>
 {clinical&&<Progress key={o.id||0} o={workflowOrder} {...{dirty,entryStarted}} missing={missing.length>0}/>}
 <div className="layout"><article>
 <section><h2><UserRound/>Patient details</h2>
 {!o.id&&<select className="returning" aria-label="Patient record" value={p.id||''} onChange={e=>{
 const selected=s.patients.find(x=>x.id===+e.target.value)
 change({patient:selected?{...blank,...selected,doctor:''}:blank})
 }}><option value="">New patient · Recent patients below, search older visits above</option>
 {s.patients.filter(x=>!s.patientLinks?.[x.id]).map(x=><option key={x.id} value={x.id}>{identity(x)}</option>)}</select>}<div className="fields"><label>Title<select aria-label="Title" disabled={!!o.id} value={p.title||""} onChange={e=>change({patient:{...p,title:e.target.value}})}><option value="">None</option>{["Mr.","Mrs.","Ms.","Miss","Master","Dr.","Mx."].map(t=><option key={t}>{t}</option>)}</select></label>{Object.keys(blank).map((k,i)=><label key={k}>{['Patient name *','Age *','Sex *','Phone','Referred by'][i]}{k==='doctor'?<div className="referral"><input disabled={!!o.id} maxLength={100} placeholder="Doctor name" value={p.doctor||''} onChange={e=>change({patient:{...p,doctor:e.target.value}})}/><select aria-label="Choose referring doctor" disabled={!!o.id} value="" onChange={e=>change({patient:{...p,doctor:e.target.value}})}><option value="" disabled>{s.doctors?.length?'Select doctor':'No saved doctors'}</option>{s.doctors?.map(d=><option key={d}>{d}</option>)}</select></div>:k==='sex'?<select disabled={!!o.id||!!p.id} value={p.sex} onChange={e=>change({patient:{...p,sex:e.target.value}})}><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option></select>:<input disabled={!!o.id||(k==='name'&&!!p.id)} placeholder={['Full name','Years','','Mobile number','Doctor name'][i]} value={p[k]} onChange={e=>change({patient:{...p,[k]:e.target.value}})}/>}</label>)}</div>
 {!o.id&&<div className="privacy"><label>Basis for testing & billing<select aria-label="Consent basis" value={o.consent||''} onChange={e=>change({consent:e.target.value})}><option value="">Select recorded basis</option><option>Written</option><option>Electronic</option><option>Other documented basis</option></select></label>
 {s.noticeVersion?<label>Privacy notice<input readOnly value={s.noticeVersion}/></label>:<label>Notice version / record ID<input placeholder="Notice reference" value={o.notice||''} onChange={e=>change({notice:e.target.value})}/></label>}
 {p.age!==''&&+p.age<18&&<label>Guardian & relationship<input value={o.guardian||''} onChange={e=>change({guardian:e.target.value})}/></label>}</div>}
 </section>
 <section><h2><TestTubes/>Tests & results <small className="push">{o.items.length} selected</small></h2>
 {!o.id&&<><div className="row"><input list="codes" placeholder="Enter test code or name" value={code} onChange={e=>C(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')add(selectedTest())}}/><datalist id="codes">{matches.map(t=><option key={t.code} value={t.code}>{testLabel(t)}</option>)}</datalist><button className="dark" onClick={()=>add(selectedTest())}><Plus/>Add test</button></div>
 <div className="quick">Quick add {matches.slice(0,6).map(t=><button title={testLabel(t)} key={t.code} onClick={()=>add(t)}>{t.code}</button>)}</div></>}
 {clinical&&!locked&&rejectedKinds.size>0&&<p>Recollect rejected samples to enter their results.</p>}
 <Table cols="Code|Test name|Result|Biological reference interval|Unit|Fee| ">
 {measurements(preview.items).map((t,i)=>{
 const owner=o.items[t.parentIndex]
 const remove=()=>change({items:o.items.filter(x=>x!==owner),results:o.results.filter((_,j)=>j<i||j>=i+(owner.parts?.length||1))})
 return <Fragment key={t.key}>
 {t.first&&t.panel&&<tr className="entryPanel"><td colSpan={7}>{owner.code} · {owner.name}</td></tr>}
 {t.section&&<tr className="entryGroup"><td colSpan={7}>{t.section}</td></tr>}
 <tr className={t.first?'measurementStart':''}>
 <td>{t.code}</td>
 <td>{t.name}</td>
 <td><ResultField test={t} value={o.results[i]} bold={outside(o.results[i],t,p)} disabled={!clinical||locked||rejectedKinds.has(owner.sample||'Unspecified')} onFocus={()=>setEntryStarted(true)} onChange={e=>change({results:o.results.map((r,j)=>i===j?e.target.value:r)})}/></td>
 <td style={{whiteSpace:'pre-line'}}>{t.interval||'—'}</td><td>{t.unit||'—'}</td><td>{t.first&&rs(owner.price)}</td>
 <td>{t.first&&!o.id&&<button aria-label={'Remove '+owner.code} onClick={remove}><Trash2/></button>}</td></tr>
 {t.additionalNote&&<tr className="entryNote"><td colSpan={7}>{t.additionalNote}</td></tr>}
 </Fragment>
 })}</Table>
 {!s.demo&&o.items.some(t=>t.review)&&<p>This order uses unverified reference intervals. Check methods and reference limits in Tests before clinical use.</p>}{preview!==o&&<p>Draft intervals are shown for reference only. Older combined results are not compared against individual subtests.</p>}{!o.items.length&&<p>Add a test code to enter results.</p>}{s.demo&&<small>Demo values only · Example ranges are for layout testing.</small>}</section>
 <section>{financial&&<><h2><ReceiptText/>Billing <span className="push">Subtotal {rs(sub)}</span></h2>
 <div className="billControls">{clinical&&<button onClick={()=>{showBill(!bill);if(!bill)document.querySelector('aside').scrollIntoView({block:'nearest'})}}><FileText/>{bill?'View report':'View bill'}</button>}<button className="dark" onClick={()=>print('bill')}><Printer/>Print bill</button></div>
 {o.items.some(t=>t.priceUnset)&&<p className="priceWarning">Price not set for {o.items.filter(t=>t.priceUnset).map(t=>t.code).join(', ')}. Admin can enter fees in Tests.</p>}
 <div className="billing"><label>Discount (₹)<input disabled={!!o.id} type="number" min="0" max={sub} placeholder="0" value={o.discount} onChange={e=>change({discount:e.target.value})}/></label><div className="totals">Bill total <b>{rs(total)}</b></div></div>

 {o.credits?.map(c=><p key={c.id}>{c.id} · {rs(c.amount)} · {date(c.date)}</p>)}

 </>}</section>
 <section className="orderActions" aria-label="Order actions">
 {msg&&<span className="saveStatus" role="status">{msg}</span>}
 {o.id?<Workflow key={o.id} o={workflowOrder} {...{s,api,dirty,busy}}>
 {clinical&&!locked&&<ReportActions {...{s,o,api,dirty,busy}} missing={missing.length>0}>
 <button disabled={busy} className={dirty?'primary':'dark'} onClick={save}><Save/>Save changes</button>
 </ReportActions>}
 </Workflow>:<div className="actions reportActions">
 <button disabled={busy} className="primary" onClick={save}><Save/>Save test & bill</button>
 </div>}
 {clinical&&o.id&&<div className="nextVisit">
 <button className="visitButton" onClick={()=>{if(safe()){window.scrollTo(0,0);const id=s.patientLinks?.[p.id]||p.id;open();O({...zero,patient:{...blank,...s.patients.find(v=>v.id===id),doctor:''}});D(true)}}}>New visit for this patient</button></div>}
 </section>
 </article><aside className={bill?'previewBill':''}>
 <div className="previewTabs" role="tablist" aria-label="Document preview">
 {clinical&&<button role="tab" aria-selected={!bill} onClick={()=>showBill(false)}><FileText/>Live report</button>}
 {financial&&<button role="tab" aria-selected={bill} onClick={()=>showBill(true)}><ReceiptText/>Bill</button>}
 </div>
 <div className="previewTools" tabIndex={!bill&&blocked?0:undefined} title={!bill&&blocked?warning:undefined} aria-describedby={!bill&&blocked?'missingWarning':undefined}>
 <button disabled={!bill&&blocked} onClick={()=>output(bill?'bill':'report',false)}><Download/>Download PDF</button>
 <button disabled={!bill&&blocked} className="dark" onClick={()=>print(bill?'bill':'report')}><Printer/>Print</button>
 </div>
 {!bill&&blocked&&<div className="missingWarning" id="missingWarning" role="tooltip">{warning}</div>}
 <div className="paper" data-incomplete={blocked||!!o.released}><div className="billOnly"><div className="letter">{hospital}</div><div className="row"><b className="billOnly">{!o.id||dirty?"Draft invoice":"Invoice"}</b><span className="push">{o.invoice||num(o.id)}</span></div>
 <div className="meta"><div>Patient<b>{fullName(p)||'—'}</b></div><div>Age / Sex<b>{p.age||'—'} / {p.sex||'—'}</b></div><div>Referred by<b>{p.doctor||'—'}</b></div><div>Date<b>{date(o.date)}</b></div></div>
 </div><LabReport sampleRanges={preview!==o||(!s.demo&&o.items.some(t=>t.review))} {...{s,p,locked}} o={preview} id={num(o.id)} name={fullName(p)}/>
 <div className="billOnly"><Table cols="Code|Test|Amount">{o.items.map(t=><tr key={t.code}><td>{t.code}</td><td>{testLabel(t)}</td><td>{t.priceUnset?'Unset':rs(t.price)}</td></tr>)}</Table>
 {Object.entries({Subtotal:sub,Discount:+o.discount,...(o.credits?.length?{'Credit notes':sum(o.credits.map(x=>x.amount))}:{}),Total:total}).map(([key,value])=><div className="invoiceLine" key={key}>{key}<b>{rs(value)}</b></div>)}
 </div>{s.demo&&<small>DEMO · NOT FOR CLINICAL USE</small>}</div>
 </aside></div></>}</main>{!((clinical||o.id)&&!pendingView&&tab!=='Tests')&&!edit&&msg&&<button className="toast" onClick={()=>M('')}>{msg} ×</button>}</>
}

function Overview({s,open,refresh,busy}){
 const [period,setPeriod]=state(1),[filter,setFilter]=state('All orders')
 const since=period?Date.parse(localDay(Date.now())+'T00:00:00+05:30')-(period-1)*86400000:0
 const rows=s.orders.filter(x=>x.date>=since)

 const count=list=>sum(list.map(x=>x.items.length))
 const done=rows.filter(x=>x.status==='Completed')
 const groups=new Map()
 for(const x of rows)for(const t of x.items){
  const g=groups.get(t.code)||{code:t.code,name:t.name,n:0,done:0,gross:0}
  g.n++;g.gross+=t.price
  if(x.status==='Completed')g.done++
  groups.set(t.code,g)
 }
 const metrics=[
 ['Tests ordered',count(rows),rows.length+' bills'],
 ['Tests completed',count(done),count(rows)-count(done)+' pending'],
 ['Discounts',rs(sum(rows.map(x=>x.discount))),'Across selected bills'],
 ['Total billed',rs(sum(rows.map(x=>x.total))),'After discounts and credits']]

 const visible=rows.filter(x=>filter==='All orders'||(filter==='Completed'?x.status==='Completed':x.status!=='Completed'))
 return <div className="overview">
 <div className="title"><h1>Lab overview</h1><select className="push" aria-label="Reporting period" value={period} onChange={e=>setPeriod(+e.target.value)}><option value="0">All time</option><option value="1">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select><button onClick={refresh} disabled={busy}>Refresh</button></div>
 <section className="metrics">{metrics.map(([label,value,note])=><div key={label}>{label}<strong>{value}</strong><small>{note}</small></div>)}</section>





 <div className="review">
 <section><h2>Orders<select className="push" aria-label="Filter orders" value={filter} onChange={e=>setFilter(e.target.value)}>{['All orders','Pending','Completed'].map(x=><option key={x}>{x}</option>)}</select></h2>
 <Table cols="Bill|Patient|Tests|Status|Total">{visible.map(x=><tr key={x.id}><td><button onClick={()=>open(x)}>{num(x.id)}</button></td><td>{fullName(x.snapshot||s.patients.find(y=>y.id===x.patient))}<small>{date(x.date)}</small></td><td>{x.items.length}</td><td>{x.status}</td><td>{rs(x.total)}</td></tr>)}</Table>
 {!visible.length&&<p>No matching orders.</p>}</section>
 <section><h2>Test breakdown</h2>
 <Table cols="Test|Ordered|Done|Gross">{[...groups.values()].sort((a,b)=>b.n-a.n).map(g=><tr key={g.code}><td>{g.code}<small>{g.name}</small></td><td>{g.n}</td><td>{g.done}</td><td>{rs(g.gross)}</td></tr>)}</Table>
 <p>Gross amounts exclude discounts. Completion counts use the order date.</p></section>
 </div></div>
}

function SourceScan({edit,request}){
 const [src,setSrc]=state('')
 const [err,error]=state('')
 const [busy,loading]=state(false)
 async function toggle(){
  if(src){setSrc('');return}
  loading(true);error('')
  try{setSrc('data:image/png;base64,'+(await request('catalog.source',{page:edit.sourcePage})).image)}
  catch(e){error(e.message)}finally{loading(false)}
 }
 return <div className="sourceScan">
 <button type="button" disabled={busy} onClick={toggle}>{src?'Hide source scan':'View source scan'} · p. {edit.sourcePage}</button>
 {err&&<p role="alert">{err}</p>}
 {edit.sampleInferred&&<p>Confirm specimen type. It was inferred from the test name.</p>}
 {edit.sourceFlag&&<p>{edit.sourceFlag}</p>}
 {src&&<><p>Original scan for comparison only. Example findings are never used as new results.</p><img alt={'Source template page '+edit.sourcePage} src={src}/></>}
 </div>
}
function ResultField({test,bold,...props}){
 const field={...props,style:{fontWeight:bold?700:400},'aria-label':test.key+' result'}
 return test.choices?.length
  ? <select {...field} className="resultSelect"><option value="">Select…</option>{test.choices.map(x=><option key={x} value={x}>{x}</option>)}</select>
  : <input {...field} placeholder="Value"/>
}
function ResultType({test,update}){
 const mode=test.choices?.length?'dropdown':test.numeric?'numeric':'text'
 return <>
 <label>Result type<select value={mode} onChange={e=>update({numeric:e.target.value==='numeric',choices:e.target.value==='dropdown'?['']:[]})}>
 <option value="text">Text or number</option><option value="numeric">Numeric only</option><option value="dropdown">Dropdown</option>
 </select></label>
 {mode==='dropdown'&&<div className="choiceEditor">
 <label>Dropdown options · one per line<textarea rows={4} required placeholder={'Positive\nNegative'} value={test.choices.join('\n')} onChange={e=>update({choices:e.target.value.split('\n')})}/></label>
 {!test.choices.some(x=>x.trim())&&<div className="parameterActions">{[['Positive','Negative'],['Reactive','Non-reactive'],['Present','Absent']].map(choices=><button key={choices[0]} type="button" onClick={()=>update({choices})}>{choices.join(' / ')}</button>)}</div>}
 </div>}
 </>
}
function Catalog({request,development,signer,tests,edit,select,busy,message,onSave}){
 const [search,setSearch]=state('')
 const rows=tests.filter(t=>testMatches(t,search))
 const fields={code:'Code',name:'Test name',sample:'Sample',interval:'Reference range',unit:'Unit',price:'Price (₹)'}
 const close=()=>{if(!busy)select(null)}
 const parts=edit?.parts||[]
 const setParts=parts=>select({...edit,parts})
 const patch=(i,v)=>setParts(parts.map((p,j)=>i===j?{...p,...v}:p))
 const insert=(i,options={})=>setParts([...parts.slice(0,i),{code:'',name:'',unit:'',interval:'',...options},...parts.slice(i)])
 function removePart(i,group){
  const next=parts.slice()
  next.splice(i,1)
  if(i===group.start&&group.rows.length>1)
   next[i]={...next[i],section:group.title,newSection:group.named,standalone:!group.named}
  setParts(next)
 }
 function submit(e){
  const code=e.currentTarget.elements.namedItem('code')
  if(!edit.code&&tests.some(t=>t.code===code.value.trim().toUpperCase())){
   e.preventDefault()
   code.setCustomValidity('This code already exists. Edit its row instead.')
   code.reportValidity()
   return
  }
  onSave(e)
 }
 return <>
 <div className="title"><h1>Tests</h1><span>{tests.length} catalog entries</span>
 <button className="primary push" hidden={!signer} style={!signer?{display:"none"}:{}} onClick={()=>select({})}><Plus/>Add catalog entry</button></div>
 <section className="catalogList">
 <input type="search" placeholder="Find test by name or code" value={search} onChange={e=>setSearch(e.target.value)}/>
 {rows.some(example)&&<p>Tests without configured ranges and units show sample values.</p>}<Table cols="Code|Test name|Sample|Biological reference interval|Unit|Price|Action">
 {rows.map(t=><tr key={t.code}><td><b>{t.code}</b></td><td className="catalogName">{testLabel(t)}{t.sourcePage&&<small>tests.pdf · p. {t.sourcePage}</small>}</td><td>{t.sample||'—'}</td><td>{t.parts?.length?<details><summary>{t.parts.length} subtests</summary>{t.parts.map(a=><div className="catalogMeasurement" key={a.code}>{a.section&&<b>{a.section}<br/></b>}{a.code} · {a.name} · {a.interval||'—'} {a.unit}</div>)}</details>:displayTest(t).interval||'—'}</td><td>{displayTest(t).unit||'—'}</td><td>{t.priceUnset?'Unset':rs(t.price)}</td><td><button onClick={()=>select(t)}>Edit</button></td></tr>)}
 </Table>
 {!rows.length&&<p>No tests found.</p>}
 </section>
 {edit&&<dialog className="manage" aria-labelledby="editTitle" ref={node=>{if(node&&!node.open)node.showModal()}} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
 <div className="manageHead"><h2 id="editTitle"><TestTubes/>{edit.code?'Edit test':'Add catalog entry'}</h2><button aria-label="Close editor" onClick={close}>×</button></div>
 <section>{edit.sourcePage&&<SourceScan key={edit.code} edit={edit} request={request}/>}{example(edit)&&<p>{example(edit).interval} {example(edit).unit}. Enter your lab’s verified values below.</p>}<form className="catalogForm" onSubmit={submit}>
 {Object.entries(fields).filter(([k])=>!parts.length||!['unit','interval'].includes(k)).map(([k,label])=><label key={k}>{label}<input name={k} defaultValue={edit[k]??''} required={!['interval','unit'].includes(k)&&!(edit.sourcePage&&k==='sample')} type={k==='price'?'number':'text'} min={k==='price'?0:undefined} readOnly={k==='code'&&!!edit.code||signer&&!!edit.code&&k==='price'} onInput={e=>e.target.setCustomValidity('')}/></label>)}
 {!parts.length&&!development&&<><label>Critical low ≤<input name="criticalLow" defaultValue={edit.criticalLow}/></label><label>Critical high ≥<input name="criticalHigh" defaultValue={edit.criticalHigh}/></label></>}
 {!parts.length&&<ResultType test={edit} update={values=>select({...edit,...values})}/>}
 <div className="parts">
 <h3>Subtests</h3>
 {signer&&!development&&<label className="verifyLP"><input type="checkbox" name="verified"/>I verified this template’s price, methods and reference intervals for my lab. Review all limits before confirming.</label>}
 <small>Each row has its own result. The price above covers the whole panel.</small>
 {sections(edit).map(group=><div className="parameterBlock" key={group.start}>
 {group.named&&<div className="parameterHead">
 <label>Section heading<textarea rows={Math.min(5,group.title.split('\n').length)} required maxLength={2000} placeholder="e.g. WBC PARAMETERS" value={group.title} onChange={e=>{e.target.setCustomValidity(e.target.value.trim()?'':'Enter a heading');patch(group.start,{section:e.target.value,newSection:true,standalone:false})}}/></label>
 <button type="button" onClick={()=>patch(group.start,{section:'',newSection:false,standalone:true})}>Remove heading</button></div>}
 {group.rows.map((part,offset)=>{
 const i=group.start+offset
 return <div className="part" key={i}>
 {(!group.named||offset>0)&&<button className="splitSection" type="button" onClick={()=>patch(i,{newSection:true,standalone:false})}>Start section here</button>}
  {['code','name','interval','unit'].map(k=><label key={k}>{fields[k]}{k==='interval'&&edit.sourcePage?<textarea rows={2} value={part[k]} onChange={e=>setParts(parts.map((v,j)=>i===j?{...v,[k]:e.target.value}:v))}/>:<input required={k==='code'||k==='name'} value={part[k]} onChange={e=>setParts(parts.map((v,j)=>i===j?{...v,[k]:e.target.value}:v))}/>}</label>)}
 <label className="subMethod">Specimen / method<input placeholder="Optional" value={part.method||''} onChange={e=>setParts(parts.map((v,j)=>i===j?{...v,method:e.target.value}:v))}/></label>
 <label className="subNotes">Additional reference notes<textarea rows={3} placeholder="One category per line" value={part.notes||''} onChange={e=>setParts(parts.map((v,j)=>i===j?{...v,notes:e.target.value}:v))}/></label>
 {<label className="catalogText">Report notes after this result<textarea rows={part.after?6:1} maxLength={2000} value={part.after||''} onChange={e=>setParts(parts.map((v,j)=>i===j?{...v,after:e.target.value}:v))}/></label>}
 {!development&&['criticalLow','criticalHigh'].map(k=><label key={k}>{k==='criticalLow'?'Critical low ≤':'Critical high ≥'}<input value={part[k]||''} onChange={e=>setParts(parts.map((v,j)=>i===j?{...v,[k]:e.target.value}:v))}/></label>)}
 <ResultType test={part} update={values=>patch(i,values)}/>
 <button type="button" aria-label={'Remove subtest '+(i+1)} onClick={()=>removePart(i,group)}><Trash2/></button>
 </div>})}
 {group.named&&<button type="button" onClick={()=>insert(group.start+group.rows.length)}><Plus/>Add subtest to section</button>}
 </div>)}
 <div className="parameterActions">
 <button type="button" onClick={()=>insert(parts.length,{newSection:true})}><Plus/>Add section</button>
 <button type="button" onClick={()=>insert(parts.length,{standalone:!!sections(edit).at(-1)?.named})}><Plus/>Add subtest</button>
 </div>
 <label className="panelNote">Additional note<textarea name="additionalNote" defaultValue={edit.additionalNote||''} rows={3} maxLength={2000} placeholder="Optional · printed after this test and all its subtests"/></label>
 </div>
 <div className="actions"><button type="button" onClick={close}>Cancel</button><button disabled={busy}><Save/>Save changes</button></div>
 </form></section>
 {message&&<div className="feedback" role="status">{message}</div>}
 </dialog>}
 </>
}
function identity(p){
 return ['P-'+p.id,fullName(p),p.age+' yrs',p.sex,p.phone].filter(Boolean).join(' · ')
}
function Records({s,record,chooseRecord,query,setQuery,open,showBill,api,busy}){
 const links=s.patientLinks||{}
 const groups=new Map()
 for(const p of s.patients)if(!links[p.id])groups.set(p.id,{p,members:[],orders:[]})
 for(const p of s.patients)groups.get(links[p.id]||p.id).members.push(p)
 for(const o of s.orders)groups.get(links[o.patient]||o.patient).orders.push(o)
 const all=[...groups.values()].sort((a,b)=>(b.orders[0]?.date||0)-(a.orders[0]?.date||0))
 const current=groups.get(record)
 const matches=all.filter(g=>[...g.members.map(identity),...g.orders.map(o=>num(o.id)+' '+(o.snapshot?.phone||''))].join(' ').toLowerCase().includes(query.trim().toLowerCase()))

 if(!current)return <>
 <div className="title"><h1>Patient records</h1><span>All dates</span><button className="push" disabled={busy} onClick={()=>api('state')}>Refresh</button></div>
 <section className="catalogList"><input type="search" placeholder="Search patient, ID, phone or bill" value={query} onChange={e=>setQuery(e.target.value)}/>
 <Table cols="ID|Patient|Phone|Last visit|Orders|Billed|History">
 {matches.map(({p,orders})=><tr key={p.id}><td>P-{p.id}</td><td>{fullName(p)}</td><td>{p.phone||'—'}</td><td>{orders.length?date(orders[0].date):'—'}</td><td>{orders.length}</td><td>{rs(sum(orders.map(o=>o.total)))}</td><td><button onClick={()=>chooseRecord(p.id)}>View history</button></td></tr>)}
 </Table>{!matches.length&&<p>No patients found.</p>}</section></>
 const {p,orders,members}=current
 function link(other,remove){
 if(confirm((remove?'Separate these records?':'Confirm both records belong to the same patient before linking.')+'\n'+identity(p)+'\n'+identity(other)))
 api(remove?'unlinkPatient':'linkPatient',{rootId:p.id,otherId:other.id})
 }
 return <>
 <div className="title"><h1>{fullName(p)}</h1><button className="push" onClick={()=>chooseRecord(null)}>All patients</button></div>
 <section className="catalogList"><h2>{identity(p)}</h2>
 <div className="totals"><b>{orders.length} orders</b>Billed <b>{rs(sum(orders.map(o=>o.total)))}</b></div>
 <Table cols="Date|Bill|Tests|Status|Billed|Order|Invoice">
 {orders.map(o=><tr key={o.id}><td>{date(o.date)}</td><td>{num(o.id)}</td><td>{o.items.map(t=>t.name).join(', ')}</td><td>{o.status}</td><td>{rs(o.total)}</td><td><button onClick={()=>open(o)}>View order</button></td><td><button onClick={()=>{open(o);showBill(true)}}>View bill</button></td></tr>)}
 </Table>
 <details className="linked"><summary>Correct patient directory</summary><p>Past invoices and reports retain the original details.</p>
 <form onSubmit={e=>{e.preventDefault();api('correct',{id:p.id,...Object.fromEntries(new FormData(e.target))})}}>
 <select name="field">{['name','phone','age','sex','title'].map(k=><option key={k}>{k}</option>)}</select><input required name="value" placeholder="Corrected value"/><input required name="reason" placeholder="Reason / request ID"/><button>Save correction</button></form></details>
 <details className="linked"><summary>Linked patient IDs ({members.length})</summary>
 {members.map(x=><div className="row" key={x.id}>{identity(x)}{x.id!==p.id&&<button disabled={busy} onClick={()=>link(x,true)}>Unlink</button>}</div>)}
 <select aria-label="Link previous patient record" value="" disabled={busy} onChange={e=>link(groups.get(+e.target.value).p,false)}>
 <option value="" disabled>Link an earlier record for this patient</option>
 {all.filter(g=>g.p.id!==record&&g.members.length===1).map(g=><option value={g.p.id} key={g.p.id}>{identity(g.p)}</option>)}</select></details></section></>
}

function localDay(time){
 return new Date(time+19800000).toISOString().slice(0,10)
}
function ReportSearch({s,choose,request}){
 const [query,setQuery]=state(''),[day,setDay]=state(''),[expanded,expand]=state(false)
 const term=query.trim().toLowerCase()
 const visible=expanded&&(term||day)
 const [data,setData]=state(null)
 useEffect(()=>{
  if(!visible){setData(null);return}
  let live=true
  setData(null)
  const timer=setTimeout(()=>request('search',{term,day}).then(v=>{if(live)setData(v)}).catch(()=>{if(live)setData({error:true})}),250)
  return ()=>{live=false;clearTimeout(timer)}
 },[term,day,visible,s.version])
 const patient=x=>data.patients.find(p=>p.id===x.patient)
 const results=data?.orders||[]
 return <div className="lookup" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))expand(false)}} onKeyDown={e=>{if(e.key==='Escape')expand(false)}}>
 <Search/>
 <input type="search" placeholder="Search name, phone or bill number" value={query} onFocus={()=>expand(true)} onClick={()=>expand(true)} onChange={e=>{setQuery(e.target.value);expand(true)}}/>
 <input type="date" aria-label="Registration date" title="Find reports by registration date" value={day} onFocus={()=>expand(true)} onClick={()=>expand(true)} onChange={e=>{setDay(e.target.value);expand(true)}}/>
 {visible&&<div className="popup">
 <div className="searchSummary"><strong role="status">{!data?'Searching…':data.error?'Search failed':results.length?results.length+' report'+(results.length===1?'':'s'):'No reports found'}{day?' · Registered '+date(new Date(day+'T12:00:00')):''}</strong>
 <button onClick={()=>{setDay('');setQuery('');expand(false)}}>Clear</button></div>
 {results.map(x=><button key={x.id} onClick={()=>{if(choose(x)){setQuery('');expand(false)}}}>
 <span><b>{fullName(patient(x))}</b> · {num(x.id)}<br/>{date(x.date)} · {x.items.map(t=>t.code).join(', ')}</span>
 <span className="push">{x.status}<br/>{rs(x.total)}</span></button>)}
 </div>}
 </div>
}
function PendingReports({rows,s,resume,busy,refresh}){
 const [query,setQuery]=state('')
 const patient=x=>x.snapshot||s.patients.find(p=>p.id===x.patient)
 const filtered=rows.filter(x=>[fullName(patient(x)),patient(x).phone,num(x.id),...x.items.map(t=>t.code)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 return <>
 <div className="title"><h1>Pending reports</h1><span>All dates</span>{refresh&&<button className="push" disabled={busy} onClick={refresh}>Refresh</button>}</div>
 <section className="catalogList">
 <input type="search" placeholder="Find pending report or test code" value={query} onChange={e=>setQuery(e.target.value)}/>
 <Table cols="Registered|Bill|Patient|Missing results|Filled|Action">
 {filtered.map(x=>{
 const missing=missingResults(x),total=x.count??measurements(x.items).length
 return <tr key={x.id}><td>{date(x.date)}</td><td>{num(x.id)}</td><td>{fullName(patient(x))}</td><td>{missing.map(t=>t.key).join(', ')}</td><td>{total-missing.length} / {total}</td><td><button disabled={busy} onClick={()=>resume(x)}>Resume</button></td></tr>
 })}
 </Table>
 {!filtered.length&&<p>{query?'No matching reports.':'No reports with missing results.'}</p>}
 </section></>
}



