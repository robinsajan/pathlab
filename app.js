const $=s=>document.querySelector(s), root=$('#root'), modal=$('dialog')
let S,page='Dashboard',master,period=7,range=1,q='',filter='',timer
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const icon=n=>`<i data-lucide="${n}"></i>`,icons=()=>lucide.createIcons()
const btn=(label,action,i='',cls='primary')=>`<button type="button" class="${cls}" data-do="${action}">${i?icon(i):''}${label}</button>`
const cash=v=>'₹'+v.toLocaleString('en-IN'),sum=(a,f)=>a.reduce((s,x)=>s+f(x),0)
const date=(v,opts={day:'2-digit',month:'short',year:'numeric'})=>new Date(v).toLocaleDateString('en-GB',opts)
const stamp=v=>date(v)+' · '+new Date(v).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'})
const start=n=>{let d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-n+1);return +d}
const paid=o=>sum(o.payments,p=>p.amount),due=o=>o.total-paid(o),payState=o=>!due(o)?'Paid':paid(o)?'Partial':'Unpaid'
const statuses=['Pending','Collected','Processing','Completed'],colors=['#ffac43','#479bfa','#6858e8','#16bd9c']
const patient=id=>S.patients.find(p=>p.id===id),order=id=>S.orders.find(o=>o.id===id)
const code=o=>'PL-'+String(o.id).padStart(5,'0')
const initials=n=>esc(n.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase())
const badge=t=>`<span class="badge ${t}">${t}</span>`
const person=p=>`<div class="person"><b class="avatar c${p.id%5}">${initials(p.name)}</b><div><strong>${esc(p.name)}</strong><small>${p.age} yrs · ${p.sex}</small></div></div>`
const options=(arr,val)=>arr.map(x=>`<option ${x==val?'selected':''}>${esc(x)}</option>`).join('')
const field=(label,name,v='',type='text',attrs='required')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(v)}" ${attrs}></label>`
const select=(label,name,a,v)=>`<label>${label}<select name="${name}">${options(a,v)}</select></label>`
function toast(t){$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',3500)}
async function api(action='state',data={}){
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,action,version:S?.version})})
 const v=await r.json();if(v.error)throw Error(v.error)
 S=v;master=S.role==='master'
}
const logo=`<div class="logo"><span>${icon('flask-conical')}</span>PathLab</div>`
const nav={'Dashboard':'layout-dashboard','Patients':'users','Test orders':'test-tubes','Billing':'receipt-text','Reports':'clipboard-list','Test catalog':'book-open','Analytics':'chart-no-axes-combined','Settings':'settings'}
const newOrder=btn('New order','new','plus')
function go(p){page=p;q=filter='';modal.close();modal.replaceChildren();render()}
function render(){
 if(!S.role){
 root.innerHTML=`<div class="login"><form id="login" class="panel">${logo}<h2>Sign in to your lab</h2>${select('Account','role',['master','user'])}${S.demo?'<p>Demo workspace · Fictional records</p>':field('Password','password','','password')}<button class="primary">Sign in</button><output></output></form></div>`;icons();return
 }
 const count=S.orders.filter(o=>o.status!=='Completed').length
 root.innerHTML=`<aside>${logo}<nav>${Object.entries(nav).map(([p,i])=>!master&&['Analytics','Settings'].includes(p)?'':(p==='Dashboard'?'<small>Workspace</small>':p==='Test catalog'?'<small>Management</small>':'')+btn(p,'go:'+p,i,p===page?'active':'')).join('')}</nav><div class="bottom">${S.demo?btn(master?'Set up lab':'Demo workspace',master?'setup':'profile','flask-round','demo'):''}${btn('Sign out','logout','log-out','')}</div></aside>
 <main><header>${btn('','menu','menu','hamb')}<div class="search">${icon('search')}<input id="search" placeholder="Search patients, orders, bills..." value="${esc(q)}"><kbd>Ctrl K</kbd></div>
 ${btn(count?'<em></em>':'','alerts','bell','bell')}<button data-do="profile" class="profile"><b class="avatar">${master?'MA':'US'}</b><div>${master?'Master Admin':'Lab User'}<small>${esc(S.lab)}</small></div>${icon('chevron-down')}</button></header>
 <section><div class="title"><div><h1>${page}</h1><p>${page==='Dashboard'?date(Date.now(),{weekday:'long',day:'numeric',month:'long',year:'numeric'}):esc(S.lab)}</p></div><div class="flex">${page==='Patients'?btn('Add patient','patient','user-plus','outline'):''}${page==='Test catalog'&&master?btn('Add test','test','plus'):newOrder}</div></div><div id="content"></div></section></main>`
 content()
}
const matches=o=>[code(o),patient(o.patient).name,patient(o.patient).phone,o.snapshot?.name,...o.items.map(t=>t.name)].join(' ').toLowerCase().includes(q.toLowerCase())
const table=(labels,rows)=>`<div class="scroll"><table><thead><tr>${labels.map(l=>'<th>'+l+'</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>${rows.length?'':'<p class="empty">No records found</p>'}</div>`
function orders(list){
 return table(['Order ID','Patient','Tests','Amount','Payment','Status',''],list.map(o=>`<tr data-do="open:${o.id}"><td class="link">${code(o)}<small>${date(o.date)}</small></td><td>${person(o.snapshot||patient(o.patient))}</td><td>${esc(o.items[0].name)}${o.items.length>1?` <small>+${o.items.length-1} more</small>`:''}</td><td><strong>${cash(o.total)}</strong></td><td>${badge(payState(o))}</td><td>${badge(o.status)}</td><td>${icon('chevron-right')}</td></tr>`))
}
const head=(name,right='')=>`<div class="head"><h2>${name}</h2>${right}</div>`
const picker=(id,n)=>`<select id="${id}">${[1,7,30,90].filter(x=>id!=='period'||x===7||x===30).map(x=>`<option value="${x}" ${x==n?'selected':''}>${x===1?'Today':'Last '+x+' days'}</option>`).join('')}</select>`
function stats(n){
 const a=S.orders.filter(o=>o.date>=start(n))
 const metrics=l=>[new Set(l.map(o=>o.patient)).size,sum(l,o=>o.items.length),master?sum(l,o=>o.total):l.length,master?sum(l,due):l.filter(o=>o.status!=='Completed').length]
 const values=metrics(a)
 const received=sum(S.orders,o=>sum(o.payments,p=>p.date>=start(n)?p.amount:0))
 const cards=[['Patients','users','Unique patients'],['Total tests','test-tubes',a.length+' orders'],master?['Total billed','indian-rupee',cash(received)+' collected']:['Orders','clipboard-list','Registered'],master?['Balance due','wallet',a.filter(due).length+' unpaid or partial']:['In progress','clock','Open orders']]
 return `<div class="cards">${cards.map(([name,i,sub],k)=>`<article class="panel"><div class="metric"><span class="tile c${k+1}">${icon(i)}</span>${name}</div><b>${master&&k>1?cash(values[k]):values[k]}</b><small>${sub}</small></article>`).join('')}</div>`
}
function chart(){
 const days=Array.from({length:period},(_,i)=>start(period-i))
 const a=days.map(d=>sum(S.orders.filter(o=>date(o.date)===date(d)),o=>o.items.length))
 const step=Math.max(1,Math.ceil(Math.max(...a)/4))
 const pts=a.map((v,i)=>[31+520*i/(period-1),176-40*v/step])
 let path='M'+pts[0]
 pts.slice(1).forEach(([x,y],i)=>{let [u,v]=pts[i],m=(u+x)/2;path+=` C${m} ${v} ${m} ${y} ${x} ${y}`})
 const list=S.orders.filter(o=>o.date>=days[0])
 let offset=0
 const counts=statuses.map(t=>list.filter(o=>o.status===t).length)
 return `<div class="charts"><div class="panel">${head('Test volume',picker('period',period))}
 <svg class="graph" viewBox="0 0 580 210"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7967fa" stop-opacity=".26"/><stop offset="1" stop-color="#7967fa" stop-opacity=".02"/></linearGradient></defs>
 ${[0,1,2,3,4].map(i=>`<path stroke="#e5e7f0" stroke-dasharray="4 4" d="M31 ${176-i*40}h520"/><text x="0" y="${180-i*40}">${step*i}</text>`).join('')}
 <path d="${path} L551 176H31Z" fill="url(#fill)"/><path d="${path}" fill="none" stroke="#6958ed" stroke-width="3"/>
 ${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${period===7?4.5:3}" fill="white" stroke="#6958ed" stroke-width="2.5"><title>${date(days[i])} · ${a[i]} tests</title></circle>${period===7||i%5===0?`<text x="${x}" y="202" text-anchor="middle">${date(days[i],{month:'short',day:'numeric'})}</text>`:''}`).join('')}</svg></div>
 <div class="panel">${head('Order status',`<small>Last ${period} days</small>`)}<div class="distribution"><div class="ring"><svg viewBox="0 0 120 120">${[3,2,1,0].map(i=>{let len=counts[i]*100/(list.length||1),off=offset;offset+=len;return `<circle cx="60" cy="60" r="51" fill="none" stroke="${colors[i]}" stroke-width="13" pathLength="100" stroke-dasharray="${Math.max(0,len-.65)} 100" stroke-dashoffset="-${off}" transform="rotate(-90 60 60)"/>`}).join('')}</svg><div><b>${list.length}</b><small>Orders</small></div></div>
 <div class="legend">${[3,2,1,0].map(i=>`<div><i style="background:${colors[i]}"></i>${statuses[i]}<strong>${counts[i]}</strong></div>`).join('')}</div></div></div></div>`
}
function content(){
 let html='',list=S.orders.filter(matches)
 if(q||['Test orders','Reports','Billing'].includes(page)){
 const billing=page==='Billing'
 const filters=billing?['Paid','Partial','Unpaid']:statuses
 const rows=list.filter(o=>!filter||(billing?payState(o):o.status)===filter)
 html=`<div class="panel">${head((q?'Search results':page)+' ('+rows.length+')',`<select id="filter"><option value="">All statuses</option>${options(filters,filter)}</select>`)}${orders(rows)}</div>`
 }
 if(page==='Patients'||q){
 const ps=S.patients.filter(p=>(p.name+' '+p.phone).toLowerCase().includes(q.toLowerCase())).reverse()
 html+=`<div class="panel">${head('Patients ('+ps.length+')')}${table(['Patient','Phone','Referred by','Orders',''],ps.map(p=>`<tr data-do="history:${p.id}"><td>${person(p)}</td><td>${esc(p.phone)}</td><td>${esc(p.doctor)||'Self'}</td><td>${S.orders.filter(o=>o.patient===p.id).length}</td><td>${icon('chevron-right')}</td></tr>`))}</div>`
 }else if(page==='Dashboard')html=stats(1)+chart()+`<div class="panel">${head('Recent orders',btn('View all','go:Test orders','arrow-right','text reverse'))}${orders(list.slice(0,6))}</div>`
 else if(page==='Test catalog')html=`<div class="panel">${table(['Test','Specimen','Price','Status',''],S.tests.map(t=>`<tr><td>${esc(t.name)}</td><td>${esc(t.sample)}</td><td>${cash(t.price)}</td><td>${t.active?'Active':'Inactive'}</td><td>${master?btn('Edit','test:'+t.id,'pencil','text'):''}</td></tr>`))}</div>`
 else if(page==='Analytics'){
 list=list.filter(o=>o.date>=start(range))
 html=head('Order summary',picker('range',range))+stats(range)+`<div class="panel">${head('Tests before discounts',btn('Export CSV','csv','download','outline'))}${table(['Test','Count','Gross amount'],S.tests.map(t=>{let items=list.flatMap(o=>o.items).filter(i=>i.id===t.id);return `<tr><td>${esc(t.name)}</td><td>${items.length}</td><td>${cash(sum(items,i=>i.price))}</td></tr>`}))}</div><div class="panel">${head('Payments received')}${table(['Mode','Amount'],['Cash','UPI','Card','Bank'].map(m=>`<tr><td>${m}</td><td>${cash(sum(S.orders,o=>sum(o.payments,p=>p.date>=start(range)&&p.mode===m?p.amount:0)))}</td></tr>`))}</div>`
 }else if(page==='Settings')html=`<div class="panel">${head(esc(S.lab),btn('Edit details','settings','pencil','outline'))}<p class="pad">${esc(S.address)} ${S.demo?btn('Set up lab','setup'):''}</p></div><div class="panel">${head('Activity log')}${table(['Date','Account','Action','Record'],S.audit.map(a=>`<tr><td>${stamp(a.date)}</td><td>${a.role}</td><td>${a.action}</td><td>${a.ref}</td></tr>`))}</div>`
 $('#content').innerHTML=html;icons()
}
function show(title,body,action='',submit='Save'){
 modal.innerHTML=head(title,btn('','close','x','plain'))+`<form id="${action}">${body}<output></output>${action?`<footer>${btn('Cancel','close','','outline')}<button class="primary">${submit}</button></footer>`:''}</form>`
 if(!modal.open)modal.showModal();modal.scrollTop=0;icons()
}
const patientFields=(p={})=>`<div class="grid">${field('Patient name','name',p.name)}${field('Phone','phone',p.phone,'tel','')}${field('Age in years','age',p.age,'number','min="0" max="130" required')}${select('Sex','sex',['Male','Female','Other'],p.sex)}${field('Referred by','doctor',p.doctor,'text','')}</div>`
const payments=()=>field('Amount received (₹)','amount',0,'number','min="0" required')+select('Payment mode','mode',['Cash','UPI','Card','Bank'])
function choose(){
 $('#details').disabled=!!$('#pick').value;$('#details').hidden=$('#details').disabled
 const total=sum([...modal.querySelectorAll(':checked[name=items]')],e=>S.tests.find(t=>t.id==e.value).price)-Number($('#order').discount.value)
 $('#total').textContent='Total '+cash(total)+' · Balance '+cash(total-Number($('#order').amount.value))
}
function create(id){
 show('New order',`<label>Patient<select id="pick" name="patient"><option value="">Register new patient</option>${S.patients.map(p=>`<option value="${p.id}" ${id===p.id?'selected':''}>${esc(p.name)} · #${p.id} ${esc(p.phone)}</option>`).join('')}</select></label><fieldset id="details">${patientFields()}</fieldset>
 <h3>Select tests</h3><div class="choices">${S.tests.filter(t=>t.active).map(t=>`<label><input type="checkbox" name="items" value="${t.id}">${esc(t.name)}<strong>${cash(t.price)}</strong></label>`).join('')}</div>
 <div class="grid">${field('Discount (₹)','discount',0,'number','min="0" required')}${payments()}</div><h3 id="total"></h3>`,'order','Create bill')
 choose()
}
const hidden=(name,id)=>`<input type="hidden" name="${name}" value="${id||0}">`
function detail(o,report=false){
 const p=o.snapshot||patient(o.patient)
 show((report?'Test report':'Invoice')+' · '+code(o),`<h2>${esc(S.lab)}</h2><p>${esc(S.address)}</p><p>${stamp(o.date)}</p><hr><h3>${esc(p.name)} · ${p.age} yrs · ${p.sex}</h3><p>${esc(p.phone)} · Referred by ${esc(p.doctor)||'Self'}</p>${badge(o.status)}
 ${table(['Test','Sample',report?'Results':'Price'],o.items.map((t,i)=>`<tr><td>${esc(t.name)}</td><td>${esc(t.sample)}</td><td class="wrap">${report?esc(o.results[i]):cash(t.price)}</td></tr>`))}
 ${report?'<p>Approved by master account</p>':`<p>Discount ${cash(o.discount)}</p><h3>Total ${cash(o.total)} · Paid ${cash(paid(o))} · Due ${cash(due(o))}</h3>${o.payments.map(p=>`<p>${stamp(p.date)} · ${p.mode} · ${cash(p.amount)}</p>`).join('')}`}
 ${S.demo?'<p>DEMO · Fictional data</p>':''}
 <footer>${report?btn('Invoice','invoice:'+o.id,'receipt','outline'):(due(o)?btn('Add payment','payment:'+o.id,'','outline'):'')+btn(o.status==='Completed'?'View report':'Enter results','results:'+o.id,'','outline')}${btn('Print','print','printer')}</footer>`)
}
document.addEventListener('click',async e=>{
 const action=e.target.closest('[data-do]')?.dataset.do;if(!action)return
 const [a,x]=action.split(':'),id=Number(x),p=patient(id),o=order(id)
 switch(a){
 case 'menu':$('aside').classList.toggle('visible');break
 case 'go':go(x);break
 case 'close':modal.close();break
 case 'profile':show(master?'Master account':'User account',`<p>${esc(S.lab)}</p>${S.demo?'<p>Demo mode uses fictional records. Set up your lab before entering real information.</p>':''}<footer>${S.demo&&master?btn('Set up lab','setup'):''}${btn('Sign out','logout','log-out','outline')}</footer>`);break
 case 'logout':await api('logout');go('Dashboard');break
 case 'setup':show('Set up lab','<p>This replaces all demo records with an empty lab and keeps the starter test catalog. Choose two different passwords of at least ten characters.</p>'+field('Lab name','lab',S.lab)+field('Master password','master','','password','required minlength="10"')+field('User password','user','','password','required minlength="10"'),'setup','Replace demo and start');break
 case 'settings':show('Lab details',field('Lab name','lab',S.lab)+field('Address and contact','address',S.address,'text',''),'settings');break
 case 'alerts':show('Open orders',orders(S.orders.filter(o=>o.status!=='Completed')));break
 case 'new':create(id);break
 case 'patient':show(p?'Edit patient':'Add patient',hidden('patient',id)+patientFields(p),'patient');break
 case 'history':show(esc(p.name),person(p)+`<footer>${btn('Edit patient','patient:'+id,'','outline')}${btn('New order','new:'+id,'plus')}</footer>`+orders(S.orders.filter(o=>o.patient===id)));break
 case 'test':{
 const t=S.tests.find(t=>t.id===id)
 show(t?'Edit test':'Add test',hidden('id',id)+field('Test name','name',t?.name)+field('Specimen','sample',t?.sample)+field('Price (₹)','price',t?.price,'number','min="0" required')+`<label><input type="checkbox" name="active" ${t?.active===false?'':'checked'}> Active</label>`,'test');break}
 case 'open':detail(o,page==='Reports'&&o.status==='Completed');break
 case 'invoice':detail(o);break
 case 'payment':show('Payment · '+code(o),hidden('id',id)+'<h3>Balance '+cash(due(o))+'</h3>'+payments(),'payment','Record payment');$('#payment').amount.value=due(o);break
 case 'results':
 if(o.status==='Completed'){detail(o,true);break}
 show('Results · '+code(o),hidden('id',id)+person(o.snapshot||patient(o.patient))+select('Status','status',statuses.slice(statuses.indexOf(o.status),master?4:3),o.status)+o.items.map((t,i)=>`<label>${esc(t.name)} · ${esc(t.sample)}<textarea name="results" placeholder="Findings, units and reference intervals">${esc(o.results[i])}</textarea></label>`).join('')+'<p>Only the master can mark results completed. This locks the results for printing.</p>','results');break
 case 'print':window.print();break
 case 'csv':{
 const csv=['Order,Date,Tests,Discount,Billed,Paid,Due',...S.orders.filter(o=>o.date>=start(range)).map(o=>[code(o),date(o.date),o.items.length,o.discount,o.total,paid(o),due(o)].join(','))].join('\r\n')
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));link.download='orders.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);break}
 }
})
document.addEventListener('submit',async e=>{
 e.preventDefault()
 const form=e.target,f=new FormData(form),b=Object.fromEntries(f),a=form.getAttribute('id')
 for(const k of ['id','age','patient','discount','price','amount'])if(k in b)b[k]=Number(b[k])
 if(a==='order')b.items=f.getAll('items').map(Number)
 if(a==='results')b.results=f.getAll('results')
 e.submitter.disabled=true
 try{
 await api(a,b);go(['login','setup'].includes(a)?'Dashboard':page)
 if(a==='order')detail(S.orders[0])
 else if(a==='payment'||a==='results')detail(order(b.id),b.status==='Completed')
 else toast(a==='login'?'Signed in':'Saved')
 }catch(err){form.querySelector('output').textContent=err.message;e.submitter.disabled=false}
})
document.addEventListener('input',e=>{
 if(e.target.id==='search'){q=e.target.value;filter='';content()}
 if(e.target.form?.id==='order')choose()
})
document.addEventListener('change',e=>{
 const {id,value}=e.target
 if(id==='period')period=+value;else if(id==='range')range=+value;else if(id==='filter')filter=value;else return
 content()
})
document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key==='k'&&$('#search')){e.preventDefault();$('#search').focus()}})
api().then(render).catch(e=>toast(e.message))




