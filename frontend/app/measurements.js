// Orders keep one charge per item and one result per measurement, in snapshot order.
export function measurements(items){
 return items.flatMap((t,parentIndex)=>t.parts?.length
  ? t.parts.map((part,i)=>({...part,additionalNote:i===t.parts.length-1?t.additionalNote:null,parentIndex,first:i===0,panel:t.name,sample:t.sample,key:t.code+'.'+part.code}))
  : [{...t,parentIndex,first:true,key:t.code}])
}

export function sections(test){
 const groups=[]
 for(const [index,part] of (test?.parts||[]).entries()){
  // The original CBC scan places ESR outside the smear findings.
  const standalone=part.standalone??(test.sourcePage===1&&part.name==='E.S.R.')
  if(!index||part.section||part.newSection||standalone)
   groups.push({start:index,title:part.section||'',named:!!(part.section||part.newSection),rows:[]})
  groups.at(-1).rows.push(part)
 }
 return groups
}
