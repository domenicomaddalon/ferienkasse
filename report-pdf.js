// Local A4 PDF writer. No external requests, dependencies or trip-data writes.
// Canvas renders Unicode labels, diagrams and tables consistently on mobile and desktop.
const W=794,H=1123,M=46,R=W-M,END=H-58,SCALE=2;
const ink='#17324d',muted='#526477',light='#eaf1f6';
const encoder=new TextEncoder();

function asPdf(images){
 const chunks=[],offsets=[0];let length=0;
 const put=value=>{const bytes=typeof value==='string'?encoder.encode(value):value;chunks.push(bytes);length+=bytes.length;};
 const obj=(id,body)=>{offsets[id]=length;put(id+' 0 obj\n');body();put('\nendobj\n');};
 put('%PDF-1.4\n');
 obj(1,()=>put('<< /Type /Catalog /Pages 2 0 R >>'));
 obj(2,()=>put('<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>'));
 images.forEach((bytes,i)=>{
  const p=3+i*3,im=p+1,stream=p+2;
  obj(p,()=>put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+im+' 0 R >> >> /Contents '+stream+' 0 R >>'));
  obj(im,()=>{put('<< /Type /XObject /Subtype /Image /Width '+W*SCALE+' /Height '+H*SCALE+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream\n');put(bytes);put('\nendstream');});
  const draw='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
  obj(stream,()=>put('<< /Length '+draw.length+' >>\nstream\n'+draw+'endstream'));
 });
 const xref=length;
 put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(let i=1;i<offsets.length;i++)put(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}

export function createReportPdf(area){
 const images=[];let canvas,ctx,y;
 const font=(size=14,bold=false)=>{ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';};
 const fill=(x,top,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,top,w,h);};
 const line=(s,x,top,size=14,bold=false,color=ink)=>{font(size,bold);ctx.fillStyle=color;ctx.textBaseline='top';ctx.fillText(s,x,top);};
 function wrap(value,width,size=14,bold=false){
  font(size,bold);const lines=[];let row='';
  for(const word of String(value??'').split(/\s+/)){
   if(!word)continue;
   if(row&&ctx.measureText(row+' '+word).width<=width){row+=' '+word;continue;}
   if(row){lines.push(row);row='';}
   for(const ch of word){
    if(row&&ctx.measureText(row+ch).width>width){lines.push(row);row='';}
    row+=ch;
   }
  }
  if(row||!lines.length)lines.push(row);return lines;
 }
 function finish(){
  if(!canvas)return;
  fill(M,H-46,R-M,1,'#d8e4eb');line('Ferienkasse  ·  Abrechnung',M,H-35,11,false,muted);
  line('Seite '+(images.length+1),R-64,H-35,11,false,muted);
  const jpeg=atob(canvas.toDataURL('image/jpeg',0.94).split(',')[1]);
  images.push(Uint8Array.from(jpeg,c=>c.charCodeAt(0)));
  canvas.width=canvas.height=1;
 }
 function page(){
  finish();canvas=document.createElement('canvas');canvas.width=W*SCALE;canvas.height=H*SCALE;
  ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('PDF-Zeichenfläche nicht verfügbar.');
  ctx.scale(SCALE,SCALE);fill(0,0,W,H,'#ffffff');y=M;
 }
 const ensure=h=>{if(y+h>END)page();};
 function paragraph(value,size=14,bold=false,color=ink,gap=7){
  const lines=wrap(value,R-M,size,bold),step=size+5;
  for(const s of lines){ensure(step);line(s,M,y,size,bold,color);y+=step;}y+=gap;
 }
 function heading(value){ensure(85);y+=10;paragraph(value,19,true,ink,9);}
 function summary(el){
  const items=Array.from(el.children),w=(R-M-12*(items.length-1))/items.length;
  const content=items.map(item=>[wrap(item.querySelector('span')?.textContent,w-20,12),wrap(item.querySelector('strong')?.textContent,w-20,19,true)]);
  const height=Math.max(...content.map(([a,b])=>20+a.length*17+b.length*24));
  ensure(height+12);
  content.forEach(([a,b],i)=>{const x=M+i*(w+12);fill(x,y,w,height,light);a.forEach((s,j)=>line(s,x+10,y+10+j*17,12,false,muted));b.forEach((s,j)=>line(s,x+10,y+10+a.length*17+j*24,19,true));});
  y+=height+12;
 }
 function chart(el){
  const rows=Array.from(el.querySelectorAll('.report-chart-row')).map(row=>({
   name:row.querySelector('.report-chart-label span').textContent,
   value:row.querySelector('.report-chart-label strong').textContent,
   amount:Number(row.dataset.amount), color:row.querySelector('.report-chart-bar').style.backgroundColor,
   width:parseFloat(row.querySelector('.report-chart-bar').style.width)||0
  }));
  if(el.querySelector('svg')){
   ensure(160);const cx=W/2,cy=y+67,r=56,total=rows.reduce((n,row)=>n+Math.max(0,row.amount),0);let angle=-Math.PI/2;
   if(total>0){for(const row of rows){const next=angle+Math.max(0,row.amount)/total*2*Math.PI;if(next>angle){ctx.beginPath();ctx.arc(cx,cy,r,angle,next);ctx.strokeStyle=row.color;ctx.lineWidth=23;ctx.stroke();}angle=next;}
    font(17,true);line('100 %',cx-ctx.measureText('100 %').width/2,cy-9,17,true);
   }y+=151;
  }
  for(const row of rows){
   const left=wrap(row.name,R-M-225,13),right=wrap(row.value,205,13,true),height=17*Math.max(left.length,right.length)+18;
   // Handle pathological long labels without overflowing the page.
   if(height>END-M){paragraph(row.name+' – '+row.value);continue;}
   ensure(height);fill(M,y+2,8,13,row.color);
   left.forEach((s,i)=>line(s,M+15,y+i*17,13));
   right.forEach((s,i)=>{font(13,true);line(s,R-ctx.measureText(s).width,y+i*17,13,true);});
   const top=y+Math.max(left.length,right.length)*17+3;
   fill(M,top,R-M,7,light);fill(M,top,(R-M)*Math.max(0,Math.min(100,row.width))/100,7,row.color);y+=height;
  }y+=6;
 }
 function table(el){
  const headers=Array.from(el.querySelectorAll('thead th'),e=>e.textContent);
  const rows=Array.from(el.querySelectorAll('tbody tr'),r=>Array.from(r.cells,c=>c.textContent));
  const weights=headers.length===6?[.12,.23,.13,.14,.17,.21]:headers.length===4?[.23,.29,.23,.25]:headers.length===2?[.66,.34]:headers.map(()=>1/headers.length);
  const widths=weights.map(n=>n*(R-M));
  const cells=(values,bold)=>widths.map((w,i)=>wrap(values[i],w-12,12,bold));
  const header=cells(headers,true),headerHeight=Math.max(...header.map(a=>a.length))*16+12;
  function draw(lines,start,count,bold=false){
   const h=count*16+12;if(bold)fill(M,y,R-M,h,light);
   let x=M;lines.forEach((col,i)=>{col.slice(start,start+count).forEach((s,j)=>line(s,x+6,y+6+j*16,12,bold));x+=widths[i];});
   y+=h;fill(M,y-1,R-M,1,'#d8e4eb');
  }
  const drawHead=()=>draw(header,0,(headerHeight-12)/16,true);
  ensure(headerHeight+28);drawHead();
  if(!rows.length){paragraph('Keine Einträge.',12,false,muted);return;}
  for(const values of rows){
   const lines=cells(values,false),max=Math.max(...lines.map(a=>a.length));
   // Keep normal rows together; split exceptionally long rows across pages.
   if(y+max*16+12>END&&max*16+12<=END-M-headerHeight){page();drawHead();}
   let start=0;
   while(start<max){
    let count=Math.floor((END-y-12)/16);
    if(count<1){page();drawHead();count=Math.floor((END-y-12)/16);}
    count=Math.min(count,max-start);draw(lines,start,count);start+=count;
   }
  }y+=12;
 }
 page();
 for(const el of area.children){
  if(el.tagName==='H1')paragraph(el.textContent,26,true,ink,4);
  else if(el.tagName==='H2')heading(el.textContent);
  else if(el.tagName==='P')paragraph(el.textContent,13,false,muted);
  else if(el.classList.contains('report-summary'))summary(el);
  else if(el.classList.contains('report-chart'))chart(el);
  else if(el.tagName==='TABLE')table(el);
 }
 finish();return asPdf(images);
}
