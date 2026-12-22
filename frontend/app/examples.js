// Illustrative values only. Never write these into an order or a catalog entry.
const examples={


 TFT:['TSH: 0.4–4.8','µU/mL'],
 FBS:['70–99','mg/dL'],
 LFT:['Albumin: 3.4–5.4','g/dL'],
 URINE:['Glucose: negative','qualitative'],
 A1C:['Screening: <5.7','%'],
 KFT:['Sodium: 135–145','mEq/L'],
 VITD:['25-OH vitamin D: 30–80','ng/mL'],
 B12:['299–1,054','pg/mL'],
 ESR:['Westergren, adults under 50: men <15, women <20','mm/hr'],
 CREA:['Adult men: 0.7–1.3, women: 0.5–0.95','mg/dL']
}
export function example(t){
 if(t.parts?.length)return null
 if(['CBC','LIP'].includes(t.code))return null
 const pair=examples[t.code]
 if(!Array.isArray(pair)||t.interval?.trim()||t.unit?.trim())return null
 return {sampleRange:true,interval:pair[0],unit:pair[1]}
}
export function displayTest(t){
 return {...t,...example(t)}
}
