export async function downloadPreview(bill,id,draft){
 const paper=document.querySelector('.paper')
 if(!bill)return labPdf(paper,id,draft)
 const doc=paper.querySelector('div.billOnly:last-of-type')
 const text=node=>node.textContent.trim()
 const title=text(paper.querySelector(bill?'b.billOnly':'b.reportOnly'))
 const rows=Array.from(doc.querySelectorAll('tr'),(row,i)=>Array.from(row.cells,cell=>({
  text:text(cell),bold:i===0||!!cell.querySelector('b'),fillColor:i===0?'#edf0f3':null,margin:[2,6]
 })))
 const demo=paper.querySelector('small')?.textContent
 const content=[
  {text:text(paper.querySelector('.letter')),fontSize:21,color:'#b72132',bold:true},
  {columns:[{text:title,bold:true},{text:id,alignment:'right'}],margin:[0,15,0,16]},
  {columns:Array.from(paper.querySelectorAll('.meta>div'),node=>({stack:[
    {text:node.firstChild.textContent,color:'#555e69',fontSize:9},
    {text:text(node.querySelector('b')),bold:true,margin:[0,4,4,0]}
  ]})),margin:[0,0,0,24]},
  {table:{headerRows:1,widths:bill?[95,'*',95]:['*',120,80,110],body:rows},layout:'lightHorizontalLines'},
  ...Array.from(doc.querySelectorAll('.invoiceLine'),node=>({
    columns:[{text:node.firstChild.textContent},{text:text(node.querySelector('b')),alignment:'right',bold:true}],margin:[0,10,0,0]
  })),
  ...Array.from(doc.querySelectorAll('p,footer'),node=>({text:text(node),margin:[0,14,0,0]}))
 ]
 const [pdf,fonts]=await Promise.all([import('pdfmake/build/pdfmake'),import('pdfmake/build/vfs_fonts')])
 pdf.default.addVirtualFileSystem(fonts.default)
 const definition={content,pageMargins:[42,48,42,65],defaultStyle:{fontSize:11,color:'#24262c'},
 footer:(page,total)=>({text:[demo,draft?'DRAFT':null,id,page+' / '+total].filter(Boolean).join('   ·   '),alignment:'center',fontSize:9,margin:[0,20]})}
 pdf.default.createPdf(definition).download((bill?'Bill-Shushrusha':'Report')+'-'+id+(draft&&id!=='Draft'?'-Draft':'')+'.pdf')
}
async function labPdf(paper,id,draft){
 const report=paper.querySelector('.labReport')
 const facts=Array.from(report.querySelectorAll('.facts>div'),el=>({columns:[
 {text:el.firstChild.textContent,bold:true,width:84},{text:': '+el.lastChild.textContent,width:'*'}],margin:[0,0,0,3]}))
 const rows=Array.from(report.querySelectorAll('tr'),(tr,i)=>{
 if(tr.matches('.testNote,.testSection')){
  return [{text:tr.textContent,colSpan:4,bold:tr.classList.contains('testSection'),decoration:tr.classList.contains('testSection')?'underline':undefined,fontSize:9,margin:[0,5,0,6]},{},{},{}]
 }
 if(tr.classList.contains('panelTitle')){
  return [{text:tr.textContent,colSpan:4,bold:true,italics:true,decoration:'underline',margin:[0,5,0,2]},{},{},{}]
 }
 return Array.from(tr.cells,(cell,j)=>({
 stack:j===0&&i?[{text:cell.firstChild.textContent,bold:true},{text:cell.lastChild.textContent,fontSize:8}]:[{text:cell.textContent}],
 bold:!i||!!cell.querySelector('strong'),color:i?'#141414':'#b72132',margin:[0,3,0,6]
 }))
 })
 const trends=Array.from(report.querySelectorAll('.trends strong'),el=>({stack:[{text:el.textContent,bold:true,alignment:'center'},{svg:el.nextSibling.outerHTML,width:260}],unbreakable:true}))
 const demo=paper.querySelector('small')?.textContent
 const status=report.querySelector('footer').textContent
 const reader=new FileReader()
 const logo=await new Promise((resolve,reject)=>{
 reader.onload=()=>resolve(reader.result);reader.onerror=reject
 fetch('/hospital-logo.png').then(r=>r.blob()).then(blob=>reader.readAsDataURL(blob)).catch(reject)
 })
 const rect=(x,y,w,h,color)=>({type:'rect',x,y,w,h,color})
 const content=[]
 if(trends.length){
 content.push({text:'Result trend · Follow-up tests',bold:true,background:'#dedede',margin:[0,0,0,12]})
 for(let i=0;i<trends.length;i+=2)content.push({columns:trends.slice(i,i+2),columnGap:10,margin:[0,0,0,12]})
 }
 const title=report.querySelector('.cbcTitle')
 if(title)content.push({text:title.textContent,alignment:'center',bold:true,decoration:'underline',margin:[0,6,0,8],pageBreak:trends.length?'before':undefined})
 content.push({pageBreak:trends.length&&!title?'before':undefined,table:{headerRows:1,widths:report.classList.contains('cbcLayout')?[168,120,'*',80]:[178,106,62,'*'],body:rows},layout:'noBorders'},
 {text:report.querySelector('p').textContent,alignment:'center',margin:[0,20]}, {text:status,alignment:'right',margin:[0,30]})
 const definition={info:{title:'Shushrusha · '+id},pageMargins:[18,156,18,60],defaultStyle:{fontSize:10},
 header:()=>({stack:[
 {canvas:[rect(0,0,596,55,'#cd2636'),rect(0,55,596,4,'#ed8992'),rect(14,6,218,43,'#ffffff')]},
 {image:logo,width:210,absolutePosition:{x:18,y:8}},
 {text:draft?'DRAFT':'',bold:true,color:'white',fontSize:14,absolutePosition:{x:490,y:20}},
 {columns:[0,1].map(k=>({stack:facts.filter((_,i)=>i%2===k)})),fontSize:8.5,margin:[16,7,16,4]},
 {canvas:[rect(0,0,596,2,'#ed8992')]}
 ]}),
 footer:(n,total)=>({stack:[{text:'MEDICAL LABORATORY REPORT',alignment:'center',color:'#b72132',bold:true,fontSize:9},{canvas:[rect(0,2,596,2,'#ed8992')]},{columns:[{text:demo||'Shushrusha Superspeciality Hospital',width:'*'},{text:id+'   ·   Page '+n+' of '+total,alignment:'right'}],fontSize:8,margin:[16,6]}]}),content}
 const [pdf,fonts]=await Promise.all([import('pdfmake/build/pdfmake'),import('pdfmake/build/vfs_fonts')])
 pdf.default.addVirtualFileSystem(fonts.default)
 pdf.default.createPdf(definition).download('Report-Shushrusha-'+id+(draft&&id!=='Draft'?'-Draft':'')+'.pdf')
}

