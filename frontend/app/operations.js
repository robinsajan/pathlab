import {useState} from 'react'
import {Eye, EyeOff, Check, Pencil} from 'lucide-react'

function PasswordField(props){
 const [visible,setVisible]=useState(false)
 const Icon=visible?EyeOff:Eye
 const action=(visible?'Hide ':'Show ')+(props.name==='passphrase'?'passphrase':props.name==='pin'?'PIN':props.name==='confirmPin'?'PIN confirmation':'password')
 return <span className="secret-field">
  <input {...props} type={visible?'text':'password'}/>
  <button type="button" aria-label={action} title={action} onClick={()=>setVisible(v=>!v)}>
   <Icon size={17} aria-hidden="true"/>
  </button>
 </span>
}

export function Login({s,brand,submit,msg,busy}){
 const enroll=s?.enroll
 return <form key={enroll?'enroll':'login'} className="login" onSubmit={submit(enroll?'enroll':s?.setup?'setup':'login')}>
 {brand}<h2>{enroll?'Secure your personal login':s?.setup?'Create administrator':'Sign in to your lab'}</h2>
 {s&&<>
 {!enroll&&<label>Username<input name="username" required autoComplete="username" defaultValue={s.setup?'master':''}/></label>}
 {(s.setup||enroll&&!s.name)&&<label>Employee full name<input name="name" required/></label>}
 {enroll&&<input type="hidden" name="challenge" value={s.challenge}/>}
 <label>{enroll?'New personal password':s.setup?'Temporary password':'Password'}<PasswordField name="password" required  minLength={enroll||s.setup?12:1} autoComplete={enroll||s.setup?'new-password':'current-password'}/></label>
 {!s.setup&&(!enroll||s.needsPin)&&<label>{enroll?'Choose a 6-digit PIN':'6-digit PIN'}
 <PasswordField name="pin" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} required={!!enroll} placeholder={enroll?'Enter six digits':'Leave blank on first sign-in'}/></label>}
 {enroll&&s.needsPin&&<label>Confirm PIN<PasswordField name="confirmPin" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} required/></label>}
 <button disabled={busy} className="primary">{enroll?'Complete enrollment':s.setup?'Continue':'Sign in'}</button>
 {enroll&&<button type="button" onClick={()=>location.reload()}>Cancel</button>}</>}
 <output>{msg||(!s?'Connecting…':'')}</output></form>
}
function EmployeeDialog({api,busy,msg,close}){
 const [attempted,setAttempted]=useState(false)
 async function create(event){
  event.preventDefault()
  if(busy)return
  setAttempted(true)
  if(await api('employee',Object.fromEntries(new FormData(event.currentTarget))))close()
 }
 return <dialog className="manage employeeDialog" aria-labelledby="employeeTitle"
  ref={node=>{if(node&&!node.open)node.showModal()}}
  onCancel={event=>{event.preventDefault();if(!busy)close()}}>
  <div className="manageHead"><h2 id="employeeTitle">Add employee</h2>
   <button type="button" aria-label="Close employee form" disabled={busy} onClick={close}>×</button>
  </div>
  <form onSubmit={create} autoComplete="off">
   <label>Full name<input name="name" required placeholder="Full name"/></label>
   <label>Username<input name="username" required placeholder="Individual username"/></label>
   <input type="hidden" name="job" value="technician"/>
   <p>Technician · Includes report signing and release. Verify authorization before adding this employee.</p>
   <label>Signing credentials and registration<input name="qualification" required/></label>
   <label>Temporary password<PasswordField name="password" required minLength={12} autoComplete="new-password" placeholder="At least 12 characters"/></label>
   {attempted&&msg&&<div role="alert">{msg}</div>}
   <div className="actions"><button type="button" disabled={busy} onClick={close}>Cancel</button>
    <button className="primary" disabled={busy}>{busy?'Adding…':'Add employee'}</button></div>
  </form>
 </dialog>
}
function ConsultantSettings({s,api,busy}){
 const saved=s.consultant
 const [login,setLogin]=useState(saved?.username||'')
 const [name,setName]=useState(saved?.name||'')
 const [image,setImage]=useState('')
 const [error,setError]=useState('')
 const staff=s.employees.filter(e=>e.role==='technician'&&e.enabled)
 const matching=saved&&login===saved.username&&name.trim()===saved.name
 const preview=image||(matching?saved.signature:'')
 async function upload(e){
  const file=e.target.files[0]
  setImage('');setError('')
  if(!file)return
  try{
   if(!['image/jpeg','image/png'].includes(file.type)||file.size>5000000)throw Error()
   const bitmap=await createImageBitmap(file)
   const scale=Math.min(1,560/bitmap.width,180/bitmap.height)
   const canvas=document.createElement('canvas')
   canvas.width=Math.max(1,Math.round(bitmap.width*scale))
   canvas.height=Math.max(1,Math.round(bitmap.height*scale))
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close()
   setImage(canvas.toDataURL('image/jpeg',0.96).split(',')[1])
  }catch{setError('Choose a PNG or JPEG up to 5 MB.')}
 }
 return <details className="consultantSettings"><summary>Pathology consultant & signature</summary>
 <p>Select the doctor’s own technician login. Only this account can approve reports once configured.</p>
 <form onSubmit={async e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.currentTarget))
  if(await api('consultant.configure',{...data,signature:image}))setImage('')
 }}>
 <label>Consultant login<select name="username" required value={login} onChange={e=>{
  const id=e.target.value
  setLogin(id);setName(id===saved?.username?saved.name:staff.find(x=>x.username===id)?.name||'');setImage('');setError('')
 }}><option value="">Choose technician account</option>{staff.map(e=><option key={e.username} value={e.username}>{e.name} · {e.username}</option>)}</select></label>
 <label>Doctor name on reports<input name="name" required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
 <label>Qualifications and registration<input key={login} name="qualification" required maxLength={160} defaultValue={login===saved?.username?saved.qualification:''}/></label>
 <label>Signature image (PNG or JPEG)<input key={login+'-file'} type="file" accept="image/png,image/jpeg" onChange={upload}/></label>
 {error&&<p role="alert">{error}</p>}
 {preview&&<div className="consultantSign"><img alt="Signature preview" src={'data:image/'+(image?'jpeg':'png')+';base64,'+preview}/><b>{name}</b><span>Consultant Pathologist</span></div>}
 <button disabled={!preview||busy||!!error}>Save consultant</button>
 </form></details>
}
export function AdminTools({s,api,submit,file,busy,msg}){
 const [adding,setAdding]=useState(false)
 return <div className="operations">
 <details open><summary>Staff & permissions</summary>
 <div className="employeeBar"><strong>Employees ({s.employees.length})</strong>
 <button className="primary" aria-haspopup="dialog" disabled={busy} onClick={()=>setAdding(true)}>Add employee</button></div>
 {adding&&<EmployeeDialog {...{api,busy,msg}} close={()=>setAdding(false)}/>}
 {s.employees.map(e=><div className="entry" key={e.username}><span>{e.name} · {e.username} · {e.role==='master'?'Admin':'Technician'} · {e.enabled?'Active':'Disabled'}</span>
 {e.username!==s.actor&&<>{e.enabled&&<button onClick={()=>confirm('Disable this employee and sign out all sessions?')&&api('disable',{username:e.username})}>Disable</button>}
 <form onSubmit={submit('reset')}><input type="hidden" name="username" value={e.username}/><PasswordField  name="password" required minLength={12} placeholder="Temporary password"/><button>Reset & enable</button></form>
 <button className="removeEmployee" disabled={busy} onClick={()=>{
  if(confirm(`Delete access for ${e.name} (${e.username})? This signs them out and permanently retires their login. Past decisions, signed reports and audit logs will be kept.`))api('employee.remove',{username:e.username})
 }}>Delete employee</button></>}</div>)}
 <form onSubmit={submit('timeout')}><label>Session minutes<input type="number" min="5" max="480" name="minutes" defaultValue={s.minutes}/></label><button>Apply</button></form></details>
 <ConsultantSettings key={s.consultant?.username||"new"} {...{s,api,busy}}/>
 <details><summary>Backup & recovery</summary><p>Last local check · {s.backup}</p>
 <p>Keep the recovery passphrase separately. Save the encrypted copy on a different secured device.</p>
 <form onSubmit={e=>{e.preventDefault();file('backup',{passphrase:e.target.passphrase.value},'Shushrusha-'+Date.now()+'.shb');e.target.reset()}}><PasswordField name="passphrase" required minLength={16}  placeholder="Recovery passphrase · 16+ characters"/><button>Download encrypted backup</button></form></details>
 <details><summary>Privacy requests & incidents</summary>
 <form key={s.version} onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));data.id=Number(data.id);if(data.kind==='Patient export')file('export',data,'P-'+data.id+'.json');else api('case',data)}}>
 <select name="id" required><option value="">Patient</option>{s.patients.map(p=><option key={p.id} value={p.id}>P-{p.id} · {p.name}</option>)}</select>
 <select name="kind">{['Access','Correction','Grievance','Erasure','Legal hold','Security incident','Patient export'].map(t=><option key={t}>{t}</option>)}</select>
 <input required name="reason" placeholder="Request reference or reason"/><button>Record / export</button></form>
 {s.cases.map(c=><div key={c.id}>P-{c.patient} · {c.kind} · {c.reason} · {c.resolution||<button onClick={()=>{const reason=prompt('Document resolution');if(reason)api('resolve',{id:c.id,reason})}}>Resolve</button>}</div>)}</details>
 <details><summary>Recent audit events</summary>{s.audit.map((e,i)=><div className="entry" key={i}>{new Date(e.date).toLocaleString('en-IN')} · {e.actor} · {e.action} · {e.ref} {JSON.stringify(e.details)}</div>)}</details>
 </div>
}
function Checkpoints({labels,current,title}){
 return <ol className="checkpoints" aria-label={title}>
 {labels.map((label,i)=><li key={i} aria-current={i===current?'step':undefined} className={i<current?'reached':''}>
 <span aria-hidden="true">{i<current?<Check/>:i+1}</span>{label}</li>)}
 </ol>
}

export function Progress({o,dirty,missing,entryStarted}){
 const approved=o.status==='Completed'
 const branch=o.amending||o.revision>1
 const revision=(o.revision||0)+(o.amending?1:0)
 const samples=(o.samples||[]).filter(a=>!a.replacement)
 const ranks={Ordered:0,Rejected:0,Collected:1,Received:1,Outsourced:1,Processing:2}
 const entered=o.results.some(r=>r.trim())
 const stage=entered?2:samples.length?Math.min(2,...samples.map(a=>ranks[a.state]??0)):0
 const direct=stage===2&&(!samples.length||samples.some(a=>!a.history.some(h=>h.stage==='Collected')))
 const rejected=samples.some(a=>a.state==='Rejected')
 const outsourced=samples.some(a=>a.state==='Outsourced')
 const ready=!dirty&&!missing&&o.status==='Pending verification'
 const collecting=entryStarted&&o.items.length>0&&stage===0&&!approved&&!rejected&&!branch
 const current=collecting?1:!o.id&&!entered?0:o.released?5:approved?4:stage<2?stage:ready?3:2
 const steps=[o.id?'Ordered':entered||collecting?'Tests added':'New order',collecting?'Collecting':rejected&&!approved?'Recollect':outsourced&&stage===1?'Outsourced':'Collected','Processing','Results saved','Approved','Released']
 const next=['Enter results or collect samples','Enter results or start processing','Enter and save results','Review and approve','Release report','Print or download']
 const hint=collecting?'Enter a result or save for later':!o.id?entered?'Save results with the order':'Enter results or save the order for later':dirty?'Save your changes':rejected&&!approved?'Recollect the rejected sample':o.amending&&!ready&&stage===2?'Edit results and save changes':next[current]
 const editStep=current===5?3:current===4?2:current===3?1:0
 const phase=rejected&&!approved?'Sample rejected':branch?['Editing results','Changes saved','Approved','Released'][editStep]:steps[current]
 return <section className={direct?"progressPanel directEntry":"progressPanel"} aria-label="Report progress">
 <div className="progressTitle">
 <strong aria-live="polite">{phase}{revision>0?' · V'+revision:''}</strong>
 <span>{hint}</span>

 </div>
 <Checkpoints title="Report stages" labels={steps.filter((_,i)=>!(direct&&i===1)&&!(branch&&!o.editFromReleased&&i===5))} current={branch?6:direct?current-1:current}/>
 {branch&&<div className={'versionBranch'+(o.editFromReleased?'':' beforeRelease')}>
 <b>Edited version · V{revision}</b>
 <Checkpoints title="Edit stages" labels={['Edit results','Changes saved','Approved','Released']} current={editStep}/>
 </div>}
 </section>
}

export function Workflow({s,o,api,dirty,busy,children}){
 const [editing,setEditing]=useState(false)
 const signer=s.role==='technician',locked=o.status==='Completed'
 const call=(action,b={})=>api(action,{id:o.id,...b})
 const disabled=dirty||busy
 const steps={Ordered:['Collected'],Collected:['Processing','Rejected','Outsourced'],Received:['Processing','Outsourced','Rejected'],Outsourced:['Processing','Rejected'],Processing:['Rejected'],Rejected:['Recollect']}
 return <div className="flow">
 <h2>{o.report} · {o.released?'Released':locked?'Approved':o.status} {o.revision?' · V'+o.revision:''}</h2>
 {!s.demo&&o.criticalFlags?.length>0&&<p role="alert">Critical limits reached · {o.criticalFlags.join(', ')} · {o.ack?'Acknowledged':'Communication required'}</p>}
 {signer&&Array.from({length:Math.max(0,o.revision-(o.amending?0:1))},(_,i)=><button key={i} onClick={()=>call('previous',{revision:i+1})}>Superseded V{i+1}</button>)}
 {o.legacy&&<p>Historical record · No digitally archived approval. Refer to the original signed copy.</p>}
 {o.samples.map(a=><div key={a.id} className="entry"><b>{a.id} · {a.kind}</b> {a.state}
 {!locked&&!a.replacement&&signer&&steps[a.state].map(stage=><button key={stage} disabled={disabled} onClick={()=>{
 let reason=''
 if(['Rejected','Outsourced'].includes(stage)){
 reason=prompt(stage==='Rejected'?'Rejection clears these results. Enter the reason to continue.':'Receiving laboratory and dispatch reference')
 if(!reason)return
 }
 call('sample',{sample:a.id,stage,reason})
 }}>{stage}</button>)}
 {!!a.history.length&&<details><summary>Sample history</summary>{a.history.map((h,i)=><small key={i}>{h.stage} · {h.actor} · {new Date(h.date).toLocaleString('en-IN')} {h.reason}</small>)}</details>}</div>)}
 {dirty&&<p>Save changes before continuing the workflow.</p>}
 {!s.demo&&!locked&&signer&&<button disabled={disabled} onClick={()=>{
 const recipient=prompt('Recipient of critical result and acknowledgement')
 if(recipient){const reason=prompt('Communication and acknowledgement details');if(reason)call('ack',{recipient,reason})}
 }}>{o.ack?'Add acknowledgement':'Record critical communication'}</button>}
 {signer&&!locked&&<>
 {!s.demo&&o.items.some(t=>!t.verifiedBy||t.review)&&<button disabled={disabled} onClick={()=>confirm('Apply current verified configurations to this draft? Review all results again before approval.')&&call('review')}>Apply verified ranges</button>}
 </>}
 <div className="stageActions">
 {signer&&locked&&!!o.revision&&<button className="editReport" disabled={busy} onClick={()=>setEditing(true)}><Pencil/>Edit</button>}
 {signer&&locked&&!!o.revision&&!o.released&&<button disabled={disabled} className="primary" onClick={()=>call('release')}>Release report</button>}
 {s.role==='master'&&!o.void&&<button disabled={disabled} onClick={()=>{const amount=Number(prompt('Credit against outstanding bill in whole rupees'));if(amount){const reason=prompt('Credit note reason');if(reason)call('adjust',{amount,reason})}}}>Credit note</button>}

 </div>
 {children}
 {editing&&<dialog className="manage editReason" aria-labelledby="editReportTitle" ref={n=>{if(n&&!n.open)n.showModal()}} onCancel={e=>{e.preventDefault();if(!busy)setEditing(false)}}>
 <div className="manageHead"><h2 id="editReportTitle">Edit report · V{o.revision+1}</h2></div>
 <form onSubmit={async e=>{
  e.preventDefault()
  const reason=e.currentTarget.elements.reason.value.trim()
  if(reason&&await api('amend',{id:o.id,reason}))setEditing(false)
 }}>
 <p>Version {o.revision} stays in history. {o.released?'The current release will be withdrawn. ':''}Approve and release the edited version before sharing it.</p>
 <label>Reason for edit<input name="reason" required pattern=".*\S.*" maxLength={500} autoComplete="off"/></label>
 <div className="actions"><button type="button" disabled={busy} onClick={()=>setEditing(false)}>Cancel</button><button className="primary" disabled={busy}>Edit results</button></div>
 </form></dialog>}
 </div>
}


export function ReportActions({s,o,api,dirty,busy,missing,children}){
 const [critical,setCritical]=useState(false)
 const assignedElsewhere=s.consultant&&s.consultant.username!==s.actor
 const processing=o.samples.every(a=>a.replacement||a.state==='Processing')
 return <>
 {!s.demo&&<label><input type="checkbox" checked={critical} onChange={e=>setCritical(e.target.checked)}/>Critical finding</label>}
 {s.consultant&&<p>{assignedElsewhere?'Approval required from ':'Approving as '}{s.consultant.name}</p>}
 <div className="actions reportActions">
 {children}
 <button className="primary" disabled={dirty||busy||assignedElsewhere||!processing||missing||!s.demo&&critical&&!o.ack} onClick={()=>confirm((s.demo?'Confirm review of results, reference limits and patient identity?':'Confirm review of results, critical findings, reference limits and patient identity?')+(s.consultant?' Apply the signature of '+s.consultant.name+'?':''))&&api('approve',{id:o.id,...(s.demo?{}:{critical})})}>Approve report</button>
 </div>
 </>
}
