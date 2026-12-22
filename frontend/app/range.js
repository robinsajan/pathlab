const number = String.raw`[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)`
const numeric = new RegExp('^('+number+')\\s*%?$')
const range = new RegExp('^('+number+')\\s*(?:[-–—]|to)\\s*('+number+')\\s*%?$','i')
const bound = new RegExp('^(<=|>=|<|>|≤|≥)\\s*('+number+')\\s*%?$')
const parse = text => Number(text.replaceAll(',',''))

export function outside(result, test, patient={}) {
 const value=numeric.exec(String(result??'').trim().replaceAll('−','-'))
 if(!value||!Number.isFinite(parse(value[1])))return false
 const n=parse(value[1])
 let interval=(test.interval||'').trim().replaceAll('−','-')
 // Only resolve the known labels on the built-in preview examples.
 if(/^Adult men:/.test(interval)){
  if(Number(patient.age)<18||!['Male','Female'].includes(patient.sex))return false
  interval=interval.split(/\b(?:men|women):\s*/)[patient.sex==='Male'?1:2]?.split(',')[0]||''
 }else if(test.sampleRange){
  const age=Number(patient.age)
  const adult=patient.age!==''&&Number.isFinite(age)&&age>=18
  if(test.code==='LIP'&&!adult)return false
  if(test.code==='ESR'||test.code==='CREA'){
   if(!adult||!['Male','Female'].includes(patient.sex))return false
   if(test.code==='ESR'&&age>=50)return false
   interval=interval.split(/\b(?:men|women):?\s+/)[patient.sex==='Male'?1:2]?.split(',')[0]||''
  }else interval=interval.split(':').pop().trim()
 }
 interval=interval.replace(/^(?:Desirable|Normal|Optimal):\s*/i,'')
 const limits=range.exec(interval)
 if(limits){
  const low=parse(limits[1]),high=parse(limits[2])
  return Number.isFinite(low)&&Number.isFinite(high)&&low<=high&&(n<low||n>high)
 }
 const limit=bound.exec(interval.replace(/^up to\s*/i,'<='))
 if(!limit)return false
 const target=parse(limit[2])
 if(!Number.isFinite(target))return false
 switch(limit[1]){
  case '<': return n>=target
  case '>': return n<=target
  case '<=': case '≤': return n>target
  case '>=': case '≥': return n<target
 }
 return false
}

