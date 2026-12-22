import {Fragment} from 'react'
import {measurements} from './measurements'
import {outside} from './range'

export const hospital='Shushrusha Superspeciality Hospital'
const stamp=n=>n?new Date(n).toLocaleString('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—'
function Trends({o,s,p}){
 const root=id=>s.patientLinks?.[id]||id
 if(!p.id)return null
 const earlier=(s.history||[]).filter(x=>x.status==='Completed'&&x.date<(o.date||Date.now())&&root(x.patient)===root(p.id))
 const charts=measurements(o.items).map((t,i)=>{
  const points=[o,...earlier].flatMap(x=>{
   const j=x===o?i:measurements(x.items).findIndex(a=>a.key===t.key&&a.name===t.name&&a.unit===t.unit&&a.sample===t.sample)
   const value=x.results[j]?.trim()
   return value&&/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value)&&Number.isFinite(+value)?[{v:+value,date:stamp(x.date||Date.now()).slice(0,10)}]:[]
  }).slice(0,5).reverse()
  if(points.length<2||!o.results[i]?.trim()||!Number.isFinite(+o.results[i]))return null
  const max=Math.max(...points.map(a=>a.v)),min=Math.min(0,...points.map(a=>a.v))
  const x=j=>36+j*228/(points.length-1),y=v=>117-(v-min)*78/(max-min||1)
  return <div key={t.key}><strong>{t.name} ({t.unit||'—'})</strong>
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 150" width="300" height="150">
  <path d="M22 18V121H286" fill="none" stroke="#222"/>
  {points.map(({date,v},j)=><g key={j}>{j>0&&<line x1={x(j-1)} y1={y(points[j-1].v)} x2={x(j)} y2={y(v)} stroke="#b72132" strokeWidth="2"/>}<rect x={x(j)-3} y={y(v)-3} width="6" height="6" fill="#b72132"/><text x={x(j)} y={y(v)-9} fontSize="11" textAnchor="middle">{v}</text><text x={x(j)} y="136" textAnchor="middle" fontSize="9">{date}</text></g>)}
  </svg></div>
 }).filter(Boolean)
 return charts.length?<div className="trends"><h4>Result trend · Follow-up tests</h4><div>{charts}</div></div>:null
}
export function LabReport({s,p,o,id,name,locked,sampleRanges}){
 const cbc=o.items.some(t=>t.sourcePage===1)
 const singleCBC=cbc&&o.items.length===1
 const details=[['Name',name],['Visit ID',id],['Age / Gender',[p.age,p.sex].filter(x=>x!==''&&x!=null).join(' / ')],['Patient ID',p.id?'P-'+p.id:''],['Contact No.',p.phone],['Referred by',p.doctor],['Registered on',stamp(o.date)],['Reported on',stamp(o.approved)]]
 return <div className={'reportOnly labReport'+(cbc?' cbcLayout':'')}>
 <div className="mast"><img src="/hospital-logo.png" alt={hospital}/></div>
 <div className="facts">{details.map(([label,v])=><div key={label}><strong>{label}</strong><span>{v||'—'}</span></div>)}</div>
 <b className="statusLine">{locked?'Medical laboratory report':'Draft pathology report'}</b>
 <Trends {...{s,p,o}}/>
 {singleCBC&&<div className="cbcTitle">{o.items[0].name}</div>}
 <table><thead><tr>{(cbc?['INVESTIGATION','RESULT','REF.RANGE','UNIT']:['Investigation','Observed value','Unit','Biological reference interval']).map(k=><th key={k}>{k}</th>)}</tr></thead>
 <tbody>{measurements(o.items).map((t,i)=><Fragment key={t.key}>
 {!singleCBC&&t.first&&t.panel&&<tr className="panelTitle"><td colSpan={4}>{t.panel}</td></tr>}
 {t.section&&<tr className="testSection"><td colSpan={4}>{t.section}</td></tr>}
 <tr><td><b>{t.name}</b><span>{o.items[t.parentIndex].sourcePage===1?(t.method||''):t.panel?(t.method||t.sample?'('+(t.method||t.sample)+')':''):t.sample}</span></td><td>{outside(o.results[i],t,p)?<strong style={{fontWeight:700}}>{o.results[i]}</strong>:o.results[i]||'—'}</td>{!cbc&&<td>{t.unit||'—'}</td>}<td>{[t.interval,t.notes].filter(Boolean).join('\n')||'—'}</td>{cbc&&<td>{t.unit}</td>}</tr>
 {t.after&&<tr className="testNote"><td colSpan={4}>{t.after}</td></tr>}
 {t.additionalNote&&<tr className="testNote"><td colSpan={4}>{t.additionalNote}</td></tr>}
 </Fragment>)}
 {Array.from(new Set(o.items.map(t=>t.footer).filter(Boolean))).map(note=><tr key={note} className="testNote"><td colSpan={4}>{note}</td></tr>)}
 </tbody></table>
 <p>{o.items.length?'— End of Report —':'Results will appear here as you type.'}</p>
 {locked&&o.signature&&<div className="consultantSign">
 <img alt="Consultant signature" src={'data:image/png;base64,'+o.signature}/>
 <b>{o.signedBy}</b><span>Consultant Pathologist</span><span>{o.qualification}</span></div>}
 <footer>{(s.demo||o.development)&&'Development only · '}{locked?(o.signedBy?'Approved by '+o.signedBy+' · V'+o.revision:'Legacy approval'):'Draft · Awaiting approval'}{sampleRanges&&' · Unverified template — not for clinical use'}</footer>
 <div className="labEnd">MEDICAL LABORATORY REPORT</div>
 </div>
}

