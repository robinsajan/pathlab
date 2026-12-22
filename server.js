throw new Error('Retired legacy server. Use Start PathLab.cmd for the secure Python service.')
const http=require('node:http'),fs=require('node:fs'),crypto=require('node:crypto')
const db=new (require('node:sqlite').DatabaseSync)(process.env.LAB_DB||'lab.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS lab(id INTEGER PRIMARY KEY, data TEXT)')
const save=s=>db.prepare('INSERT OR REPLACE INTO lab VALUES(1,?)').run(JSON.stringify(s))
const read=()=>JSON.parse(db.prepare('SELECT data FROM lab').get()?.data||'null')
const sessions=new Map(), failures=[]
const statuses=['Pending','Collected','Processing','Completed']
const catalog=['Complete Blood Count (CBC)','Lipid Profile','Thyroid Profile','Blood Glucose (Fasting)','Liver Function Test','Urine Routine','HbA1c','Kidney Function Test','Vitamin D','Vitamin B12','ESR','Serum Creatinine'].map((name,i)=>({name,id:i+1,price:[350,650,550,100,750,150,450,700,1200,900,200,250][i],sample:i===5?'Urine':'Blood',active:true}))
function empty(){return {version:1,lab:'PathLab Diagnostics',address:'',tests:catalog,patients:[],orders:[],audit:[]}}
function demo(){
 const s=empty()
 for(const [i,name] of 'Aarav Sharma,Meera Patel,Rohan Gupta,Priya Singh,Arjun Verma,Neha Joshi,Kabir Shah,Ananya Rao,Vikram Das,Sana Khan,Dev Kumar,Isha Roy,Rahul Jain,Diya Nair,Amit Sen,Riya Mehta'.split(',').entries())
 s.patients.push({id:i+1,name,age:22+i*2,sex:i%2?'Female':'Male',phone:'',doctor:''})
 for(let d=13;d>=0;d--)for(let j=[9,6,11,7,8,5,7,6,3,4,7,5,6,4][d];j>0;j--){
 const id=s.orders.length+1,patient=(j-1+d)%16+1,items=[catalog[(j-1+d)%12]]
 if(j%3===0)items.push(catalog[(j+d+4)%12])
 const total=items.reduce((a,t)=>a+t.price,0),date=new Date()
 date.setDate(date.getDate()-d)
 if(d)date.setHours(17-j,15)
 const status=d>2||j>5?'Completed':statuses[[0,2,3,1,0,3][j]]
 s.orders.unshift({id,patient,items,date:+date,total,discount:0,status,results:items.map(()=>status==='Completed'?'Demo result':''),payments:j===4?[]:[{amount:j===3?200:total,mode:'Cash',date:+date}]})
 }
 save(s)
}
if(!read())demo()
function check(ok,msg='Please check your entries.'){if(!ok)throw Error(msg)}
function str(x,min=0){check(typeof x==='string'&&x.trim().length>=min&&x.length<=4000);return x.trim()}
function money(n){check(Number.isSafeInteger(n)&&n>=0&&n<=10000000,'Enter whole rupees within the allowed range.');return n}
const hash=(password,salt)=>crypto.scryptSync(password,salt,64).toString('hex')
function payment(o,b){
 const amount=money(b.amount)
 check(amount>0&&amount<=o.total-o.payments.reduce((a,p)=>a+p.amount,0),'Check the outstanding balance.')
 check(['Cash','Card','UPI','Bank'].includes(b.mode))
 o.payments.push({amount,mode:b.mode,date:Date.now()})
}
function change(s,b,role){
 const master=role==='master'
 const o=s.orders.find(x=>x.id===b.id)
 let ref=b.id||''
 switch(b.action){
 case 'settings':check(master);s.lab=str(b.lab,1);s.address=str(b.address);break
 case 'test':{
 check(master)
 const t=s.tests.find(x=>x.id===b.id)||{id:s.tests.length+1}
 check(!s.tests.some(x=>x!==t&&x.name.toLowerCase()===str(b.name,1).toLowerCase()),'Test already exists.')
 Object.assign(t,{name:str(b.name,1),price:money(b.price),sample:str(b.sample,1),active:!!b.active})
 if(!b.id)s.tests.push(t);else check(s.tests.includes(t))
 ref=t.id;break}
 case 'patient':case 'order':{
 let p=s.patients.find(x=>x.id===b.patient)
 if(!p||b.action==='patient'){
 check(p||!b.patient)
 check(Number.isInteger(b.age)&&b.age>=0&&b.age<=130&&['Male','Female','Other'].includes(b.sex))
 const data={name:str(b.name,1),age:b.age,sex:b.sex,phone:str(b.phone),doctor:str(b.doctor)}
 if(p)Object.assign(p,data)
 else {p={...data,id:s.patients.length+1};s.patients.push(p)}
 }
 ref=p.id
 if(b.action==='patient')break
 check(Array.isArray(b.items)&&b.items.length&&new Set(b.items).size===b.items.length,'Select tests.')
 const items=b.items.map(id=>{const t=s.tests.find(t=>t.active&&t.id===id);check(t);return t})
 const total=items.reduce((a,x)=>a+x.price,0)-money(b.discount)
 check(total>=0,'Discount exceeds subtotal.')
 const order={id:s.orders.length+1,patient:p.id,snapshot:{...p},items,total,discount:b.discount,date:Date.now(),payments:[],status:'Pending',results:items.map(()=>'')}
 if(b.amount!==0)payment(order,b)
 s.orders.unshift(order);ref=order.id;break}
 case 'payment':payment(o,b);break
 case 'results':
 check(o&&o.status!=='Completed'&&statuses.includes(b.status)&&statuses.indexOf(b.status)>=statuses.indexOf(o.status))
 o.results=o.items.map((_,i)=>str(b.results[i]))
 if(b.status==='Completed')check(master&&o.results.every(Boolean),'Master approval and all results required.')
 o.status=b.status;break
 default:throw Error('Unknown operation')
 }
 s.audit.unshift({date:Date.now(),role,action:b.action,ref})
 s.version++;save(s)
}
const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css'],'/icons.js':['node_modules/lucide/dist/umd/lucide.min.js','text/javascript'],'/font':['node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2','font/woff2']}
const port=Number(process.env.PORT||4173)
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'")
 try{
 check(['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host))
 const file=files[req.url]
 if(Array.isArray(file)){res.setHeader('Content-Type',file[1]+'; charset=utf-8');return res.end(fs.readFileSync(file[0]))}
 check(req.url==='/api'&&req.method==='POST'&&req.headers['content-type']==='application/json'&&(!req.headers.origin||req.headers.origin==='http://'+req.headers.host))
 let raw='';req.setEncoding('utf8');for await(const part of req){raw+=part;check(raw.length<200000)}
 const b=JSON.parse(raw)
 let s=read(),token=req.headers.cookie?.match(/(?:^|; )sid=([a-f0-9]+)/)?.[1],session=sessions.get(token)
 let role=session?.until>Date.now()?session.role:s.accounts?null:'master'
 function login(r){
 role=r;token=crypto.randomBytes(32).toString('hex')
 sessions.set(token,{role,until:Date.now()+28800000})
 res.setHeader('Set-Cookie','sid='+token+'; HttpOnly; SameSite=Strict; Path=/')
 }
 if(b.action==='logout'){sessions.delete(token);role=null}
 else if(b.action==='login'){
 check(['master','user'].includes(b.role))
 if(s.accounts){
 while(failures.length&&failures[0]<Date.now()-60000)failures.shift()
 check(failures.length<10,'Try again in a minute.')
 failures.push(Date.now())
 const a=s.accounts[b.role];check(hash(b.password,a.salt)===a.hash,'Incorrect password.');failures.pop()
 }
 login(b.role)
 }else if(b.action!=='state'){
 check(role,'Please sign in again.');check(b.version===s.version,'Records changed. Refresh and try again.')
 if(b.action==='setup'){
 check(!s.accounts&&role==='master'&&b.master!==b.user,'Choose different passwords.')
 s=empty();s.lab=str(b.lab,1);s.accounts={}
 for(const r of ['master','user']){str(b[r],10);const salt=crypto.randomUUID();s.accounts[r]={salt,hash:hash(b[r],salt)}}
 save(s);sessions.clear();login('master')
 }else change(s,b,role)
 }
 const {accounts,audit,...data}=s
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({role,demo:!accounts,...(role?data:{}),audit:role==='master'?audit:undefined}))
 }catch(e){res.statusCode=400;res.end(JSON.stringify({error:e.message}))}
}).listen(port,'127.0.0.1',()=>console.log('PathLab http://127.0.0.1:'+port))

