/* Doctor's Academy portal — documents: PDF and Word (.docx) made in the browser, no outside service. */
const WH=[278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500],WB=[278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556];
const MM=2.834645669;
const WIN={'\u2018':"'",'\u2019':"'",'\u201C':'"','\u201D':'"','\u2013':'-','\u2014':'-','\u2026':'...','\u2022':'*','\u00A0':' '};
const lat=s=>String(s??'').replace(/[^\x20-\x7E\xA0-\xFF]/g,c=>WIN[c]??(c==='\n'?' ':'?'));
const escp=s=>s.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
const f2=n=>(Math.round(n*100)/100).toString();
const hex=c=>{c=c.replace('#','');return[0,2,4].map(i=>parseInt(c.slice(i,i+2),16)/255)};
const enc=s=>{const b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i)&255;return b};
const utf8=s=>new TextEncoder().encode(s);

/* ---------- tiny PDF writer (mm units, top-left origin) ---------- */
export class PDF{
  constructor(land){this.pw=land?841.89:595.28;this.ph=land?595.28:841.89;this.pages=[];this.imgs=[];this.add()}
  get W(){return this.pw/MM}get H(){return this.ph/MM}
  add(){this.c=[];this.pages.push(this.c);return this}
  tw(s,size=10,bold){let w=0;for(const ch of lat(s)){const k=ch.charCodeAt(0)-32;w+=(bold?WB:WH)[k]??556}return w*size/1000/MM}
  fit(s,size,bold,max){s=lat(s);if(this.tw(s,size,bold)<=max)return s;while(s.length>1&&this.tw(s+'...',size,bold)>max)s=s.slice(0,-1);return s+'...'}
  text(x,y,s,o={}){const size=o.size||10;s=o.max?this.fit(s,size,o.bold,o.max):lat(s);const w=this.tw(s,size,o.bold);const xx=o.align==='center'?x-w/2:o.align==='right'?x-w:x;const[r,g,b]=hex(o.color||'#000000');
    this.c.push(`BT /${o.bold?'F2':'F1'} ${size} Tf ${f2(r)} ${f2(g)} ${f2(b)} rg ${f2(xx*MM)} ${f2(this.ph-y*MM)} Td (${escp(s)}) Tj ET`);return this}
  line(x1,y1,x2,y2,o={}){const[r,g,b]=hex(o.color||'#555555');this.c.push(`q ${f2(r)} ${f2(g)} ${f2(b)} RG ${f2((o.w||.25)*MM)} w ${f2(x1*MM)} ${f2(this.ph-y1*MM)} m ${f2(x2*MM)} ${f2(this.ph-y2*MM)} l S Q`);return this}
  rect(x,y,w,h,o={}){let s='q ';if(o.fill){const[r,g,b]=hex(o.fill);s+=`${f2(r)} ${f2(g)} ${f2(b)} rg `}if(o.stroke){const[r,g,b]=hex(o.stroke);s+=`${f2(r)} ${f2(g)} ${f2(b)} RG ${f2((o.w||.25)*MM)} w `}
    s+=`${f2(x*MM)} ${f2(this.ph-(y+h)*MM)} ${f2(w*MM)} ${f2(h*MM)} re ${o.fill&&o.stroke?'B':o.fill?'f':'S'} Q`;this.c.push(s);return this}
  image(img,x,y,w,h){let i=this.imgs.indexOf(img);if(i<0){this.imgs.push(img);i=this.imgs.length-1}this.c.push(`q ${f2(w*MM)} 0 0 ${f2(h*MM)} ${f2(x*MM)} ${f2(this.ph-(y+h)*MM)} cm /Im${i} Do Q`);return this}
  output(){const parts=[],offs=[];let len=0;const push=b=>{if(typeof b==='string')b=enc(b);parts.push(b);len+=b.length};
    const N=4+this.imgs.length+this.pages.length*2;let id=0;const obj=(body,stream)=>{id++;offs[id]=len;push(`${id} 0 obj\n`);if(stream){push(body);push('\nstream\n');push(stream);push('\nendstream\nendobj\n')}else push(body+'\nendobj\n')};
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const imgId=i=>5+i,pageId=p=>5+this.imgs.length+p*2,contId=p=>pageId(p)+1;
    obj('<< /Type /Catalog /Pages 2 0 R >>');
    obj(`<< /Type /Pages /Kids [${this.pages.map((_,p)=>pageId(p)+' 0 R').join(' ')}] /Count ${this.pages.length} >>`);
    obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    this.imgs.forEach(im=>obj(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>`,im.bytes));
    const xo=this.imgs.map((_,i)=>`/Im${i} ${imgId(i)} 0 R`).join(' ');
    this.pages.forEach((c,p)=>{const st=enc(c.join('\n'));
      obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f2(this.pw)} ${f2(this.ph)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xo?` /XObject << ${xo} >>`:''} >> /Contents ${contId(p)} 0 R >>`);
      obj(`<< /Length ${st.length} >>`,st)});
    const xref=len;push(`xref\n0 ${N+1}\n0000000000 65535 f \n`+offs.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join(''));
    push(`trailer\n<< /Size ${N+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    const out=new Uint8Array(len);let k=0;parts.forEach(b=>{out.set(b,k);k+=b.length});return out}
}

/* ---------- images: any picture (webp/png/jpeg data or URL) -> JPEG bytes ---------- */
export function jpeg(src,max=600,crop){return new Promise((ok,no)=>{const im=new Image();im.crossOrigin='anonymous';im.onload=()=>{let sw=im.naturalWidth,sh=im.naturalHeight,sx=0,sy=0;
  if(crop){const r=crop;if(sw/sh>r){const nw=sh*r;sx=(sw-nw)/2;sw=nw}else{const nh=sw/r;sy=(sh-nh)/2;sh=nh}}
  const k=Math.min(1,max/Math.max(sw,sh)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*k));c.height=Math.max(1,Math.round(sh*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,sx,sy,sw,sh,0,0,c.width,c.height);
  const d=c.toDataURL('image/jpeg',.9),b=atob(d.split(',')[1]),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);ok({bytes:u,w:c.width,h:c.height,data:d})};im.onerror=()=>no(new Error('Picture could not be read'));im.src=src})}

/* ---------- shared header ---------- */
function pdfHeader(p,A,title,meta){const m=12,W=p.W;let y=m;
  if(A.logo){const h=24,w=h*A.logo.w/A.logo.h;p.image(A.logo,m,y,w,h)}
  p.text(W/2,y+8,A.name.toUpperCase(),{size:17,bold:true,align:'center',color:'#092749'});
  if(A.tagline)p.text(W/2,y+13.5,A.tagline,{size:9,align:'center',color:'#8a6a2f'});
  const contact=[A.address,A.phone].filter(Boolean).join('  |  ');if(contact)p.text(W/2,y+18.5,contact,{size:8.5,align:'center',color:'#444444'});
  y+=27;p.rect(m,y,W-2*m,.9,{fill:'#bf9048'});y+=7;
  p.text(W/2,y,title,{size:13,bold:true,align:'center',color:'#092749'});y+=7;
  if(meta?.length){const gap=(W-2*m)/meta.length;meta.forEach(([k,v],i)=>{const x=m+i*gap;p.text(x,y,k+': ',{size:9.5,bold:true});p.text(x+p.tw(k+': ',9.5,true),y,v||'________',{size:9.5,max:gap-p.tw(k+': ',9.5,true)-2})});y+=6}
  return y}

/* ---------- table: same spec makes PDF or Word ---------- */
// spec={land,title,meta:[[k,v]],cols:[{t,t2,w,al}],rows:[[]],shade:[colIdx],rowH,foot:[[k,v]],sigs:[]}
function widths(cols,total){const fixed=cols.reduce((s,c)=>s+(c.w||0),0),flex=cols.filter(c=>!c.w).length;return cols.map(c=>c.w||Math.max(15,(total-fixed)/Math.max(1,flex)))}
export function tablePDF(A,spec){const p=new PDF(spec.land),m=12,W=p.W-2*m,cw=widths(spec.cols,W),rh=spec.rowH||7.5,hh=spec.cols.some(c=>c.t2)?11:8,fs=spec.font||9;
  let y=pdfHeader(p,A,spec.title,spec.meta)+1;
  const head=()=>{let x=m;spec.cols.forEach((c,i)=>{p.rect(x,y,cw[i],hh,{fill:'#092749',stroke:'#092749'});let hs=fs;while(hs>6&&p.tw(c.t,hs,true)>cw[i]-1.5)hs-=.5;p.text(x+cw[i]/2,y+(c.t2?4.6:5.3),c.t,{size:hs,bold:true,align:'center',color:'#ffffff',max:cw[i]-1});if(c.t2)p.text(x+cw[i]/2,y+9,c.t2,{size:7.5,align:'center',color:'#e2bd7c',max:cw[i]-1.5});x+=cw[i]});y+=hh};
  head();
  spec.rows.forEach((r,ri)=>{if(y+rh>p.H-(ri===spec.rows.length-1?34:14)){p.add();y=m;head()}let x=m;
    spec.cols.forEach((c,i)=>{const sh=spec.shade?.includes(i);p.rect(x,y,cw[i],rh,{fill:sh?'#e8e8e8':ri%2?'#f4f7fb':null,stroke:'#8090a8',w:.2});
      const v=r[i]??'';if(v!=='')p.text(c.al==='left'?x+1.8:x+cw[i]/2,y+rh/2+1.2,String(v),{size:fs,align:c.al==='left'?'left':'center',max:cw[i]-2.5});x+=cw[i]});y+=rh});
  y+=7;if(y>p.H-30){p.add();y=m+4}
  if(spec.foot?.length){let x=m;spec.foot.forEach(([k,v])=>{p.text(x,y,k+': ',{size:10,bold:true});p.text(x+p.tw(k+': ',10,true),y,v??'__________',{size:10});x+=p.tw(k+': '+(v??'__________'),10,true)+12});y+=14}
  if(spec.sigs?.length){const gw=W/spec.sigs.length;spec.sigs.forEach((s,i)=>{const x=m+i*gw;p.line(x+4,y,x+gw-12,y,{color:'#333333'});p.text(x+4,y+4.5,s,{size:9,color:'#333333'})})}
  p.pages.forEach((c,i)=>{p.c=c;p.text(p.W-m,p.H-6,`${A.name}  |  Page ${i+1} of ${p.pages.length}`,{size:7.5,align:'right',color:'#888888'})});
  return p.output()}

/* ---------- Word (.docx): small zip + WordprocessingML ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
function zip(files){const chunks=[],cd=[];let off=0;const u16=v=>[v&255,v>>8&255],u32=v=>[v&255,v>>8&255,v>>16&255,v>>>24&255];
  files.forEach(f=>{const nm=utf8(f.name),d=typeof f.data==='string'?utf8(f.data):f.data,c=crc32(d);
    const lh=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(c),...u32(d.length),...u32(d.length),...u16(nm.length),...u16(0)]);
    chunks.push(lh,nm,d);cd.push(new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(c),...u32(d.length),...u32(d.length),...u16(nm.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(off)]),nm);off+=lh.length+nm.length+d.length});
  const cdl=cd.reduce((s,b)=>s+b.length,0),end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(cdl),...u32(off),...u16(0)]);
  const all=[...chunks,...cd,end],out=new Uint8Array(all.reduce((s,b)=>s+b.length,0));let k=0;all.forEach(b=>{out.set(b,k);k+=b.length});return out}
const xe=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const TW=56.6929,EMU=36000;
const run=(t,o={})=>`<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${o.b?'<w:b/>':''}${o.color?`<w:color w:val="${o.color}"/>`:''}<w:sz w:val="${(o.size||10)*2}"/></w:rPr><w:t xml:space="preserve">${xe(t)}</w:t></w:r>`;
const para=(runs,o={})=>`<w:p><w:pPr><w:spacing w:before="${o.before||0}" w:after="${o.after??60}"/>${o.jc?`<w:jc w:val="${o.jc}"/>`:''}</w:pPr>${runs}</w:p>`;
function docxHeader(A,title,meta,usable){let x='';
  if(A.logo){const h=24,w=h*A.logo.w/A.logo.h;x+=para(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${Math.round(w*EMU)}" cy="${Math.round(h*EMU)}"/><wp:docPr id="1" name="Logo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="logo.jpeg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(w*EMU)}" cy="${Math.round(h*EMU)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`,{jc:'center',after:40})}
  x+=para(run(A.name.toUpperCase(),{b:1,size:17,color:'092749'}),{jc:'center',after:0});
  if(A.tagline)x+=para(run(A.tagline,{size:9,color:'8A6A2F'}),{jc:'center',after:0});
  const contact=[A.address,A.phone].filter(Boolean).join('  |  ');if(contact)x+=para(run(contact,{size:8.5,color:'444444'}),{jc:'center',after:0});
  x+=`<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="18" w:space="1" w:color="BF9048"/></w:pBdr><w:spacing w:after="120"/></w:pPr></w:p>`;
  x+=para(run(title,{b:1,size:13,color:'092749'}),{jc:'center',after:80});
  if(meta?.length)x+=para(meta.map(([k,v],i)=>run((i?'      ':'')+k+': ',{b:1,size:9.5})+run(v||'________',{size:9.5})).join(''),{after:120});
  return x}
function docxTable(spec,usable){const cw=widths(spec.cols,usable).map(w=>Math.round(w*TW)),rh=Math.round((spec.rowH||7.5)*TW);
  const cell=(t,w,o={})=>`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.fill?`<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>`:''}<w:vAlign w:val="center"/></w:tcPr>${(Array.isArray(t)?t:[t]).map((s,k)=>para(run(s??'',{b:o.b&&!k,size:k?7.5:(spec.font||9),color:o.color&&(k?'E2BD7C':o.color)}),{jc:o.jc||'center',after:0})).join('')}</w:tc>`;
  const B='<w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(s=>`<w:${s} w:val="single" w:sz="4" w:space="0" w:color="8090A8"/>`).join('')+'</w:tblBorders>';
  let x=`<w:tbl><w:tblPr><w:tblW w:w="${cw.reduce((a,b)=>a+b,0)}" w:type="dxa"/>${B}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cw.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
  x+=`<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${spec.cols.map((c,i)=>cell(c.t2?[c.t,c.t2]:c.t,cw[i],{fill:'092749',color:'FFFFFF',b:1})).join('')}</w:tr>`;
  spec.rows.forEach((r,ri)=>{x+=`<w:tr><w:trPr><w:trHeight w:val="${rh}" w:hRule="atLeast"/><w:cantSplit/></w:trPr>${spec.cols.map((c,i)=>cell(r[i]??'',cw[i],{fill:spec.shade?.includes(i)?'E8E8E8':ri%2?'F4F7FB':null,jc:c.al==='left'?'left':'center'})).join('')}</w:tr>`});
  return x+'</w:tbl>'}
export function tableDOCX(A,spec){const land=!!spec.land,usable=(land?297:210)-24;
  let body=docxHeader(A,spec.title,spec.meta,usable)+docxTable(spec,usable);
  if(spec.foot?.length)body+=para(spec.foot.map(([k,v],i)=>run((i?'          ':'')+k+': ',{b:1,size:10})+run(v??'__________',{size:10})).join(''),{before:300,after:400});
  if(spec.sigs?.length)body+=para(spec.sigs.map((s,i)=>run((i?'                    ':'')+'______________________',{size:10})).join(''),{before:400,after:0})+para(spec.sigs.map((s,i)=>run((i?'                    ':'')+s.padEnd(22,' '),{size:9})).join(''),{after:0});
  const sect=`<w:sectPr><w:pgSz w:w="${land?16838:11906}" w:h="${land?11906:16838}"${land?' w:orient="landscape"':''}/><w:pgMar w:top="680" w:right="680" w:bottom="680" w:left="680" w:header="340" w:footer="340" w:gutter="0"/></w:sectPr>`;
  const doc=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}${sect}</w:body></w:document>`;
  const files=[{name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'},
    {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'},
    {name:'word/document.xml',data:doc},
    {name:'word/_rels/document.xml.rels',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${A.logo?'<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.jpeg"/>':''}</Relationships>`}];
  if(A.logo)files.push({name:'word/media/logo.jpeg',data:A.logo.bytes});
  return zip(files)}

/* ---------- ID cards (PDF, 10 per A4 page, credit-card size) ---------- */
export function idCardsPDF(A,list){const p=new PDF(false),cw=85.6,ch=54,gx=8,gy=3,mx=(p.W-2*cw-gx)/2,my=(p.H-5*ch-4*gy)/2;
  list.forEach((s,i)=>{const k=i%10;if(i&&!k)p.add();const x=mx+(k%2)*(cw+gx),y=my+Math.floor(k/2)*(ch+gy);
    p.rect(x,y,cw,ch,{fill:'#ffffff',stroke:'#9aa8bd',w:.3});
    const K=s.kind,band=K==='teacher'?'#037087':K==='staff'?'#8a6a2f':'#092749';p.rect(x,y,cw,13,{fill:band});p.rect(x,y+13,cw,.8,{fill:K==='staff'?'#092749':'#bf9048'});
    if(A.logo){const h=11,w=h*A.logo.w/A.logo.h;p.rect(x+2,y+1,w+1.2,h,{fill:'#ffffff'});p.image(A.logo,x+2.6,y+1,w,h)}
    p.text(x+cw/2+5,y+6,A.name.toUpperCase(),{size:10.5,bold:true,align:'center',color:'#ffffff',max:cw-22});
    p.text(x+cw/2+5,y+10.6,K==='teacher'?'TEACHER IDENTITY CARD':K==='staff'?'STAFF IDENTITY CARD':'STUDENT IDENTITY CARD',{size:6.5,bold:true,align:'center',color:K==='staff'?'#fff3d6':'#e2bd7c'});
    const px=x+3.5,py=y+17,pw=21,ph=28;p.rect(px-.5,py-.5,pw+1,ph+1,{stroke:'#bf9048',w:.5});
    if(s.photo)p.image(s.photo,px,py,pw,ph);else{p.rect(px,py,pw,ph,{fill:'#eef2f7'});p.text(px+pw/2,py+ph/2+1,'PHOTO',{size:7,align:'center',color:'#8090a8'})}
    const fx=px+pw+4,fw=cw-(fx-x)-3,half=fw/2;let fy=py+1.6;const P=s.phones||[];const fld=(k,v,xx,w,b)=>{p.text(xx,fy,k,{size:5.8,color:'#5a6a82'});p.text(xx,fy+3.3,v||'-',{size:b?8.5:7.8,bold:!!b,max:w,color:'#0a1f3a'})};
    if(K){fld('Name',s.name,fx,fw,1);fy+=5.8;fld("Father's / husband's name",s.father,fx,fw);fy+=5.8;fld(K==='staff'?'Staff no.':'Teacher no.',s.no,fx,half-2);fld(K==='staff'?'Job title':'Subjects',s.what,fx+half,half);fy+=5.8;fld('CNIC',s.cnic,fx,half-1);fld('Cell',s.phone,fx+half,half)}
    else{fld('Name',s.name,fx,fw,1);fy+=5.8;fld("Father's name",s.father,fx,fw);fy+=5.8;fld('Roll no.',s.roll,fx,half-2);fld('Class',s.cls,fx+half,half);fy+=5.8;fld('B-Form / CNIC',s.cnic,fx,half-1);if(P[0])fld(P[0][0],P[0][1],fx+half,half);fy+=5.8;if(P[1])fld(P[1][0],P[1][1],fx,half-1)}
    p.rect(x,y+ch-5.5,cw,5.5,{fill:K==='teacher'?'#092749':K==='staff'?'#8a6a2f':'#037087'});const foot=[A.phone,A.address].filter(Boolean).join('  |  ')||A.tagline||'';
    p.text(x+cw/2,y+ch-1.8,foot,{size:6,align:'center',color:'#ffffff',max:cw-4});
    p.line(x+cw-22,y+ch-9.2,x+cw-3,y+ch-9.2,{color:'#5a6a82',w:.2});p.text(x+cw-12.5,y+ch-6.4,'Principal',{size:5.5,align:'center',color:'#5a6a82'})});
  return p.output()}

/* ---------- report card (PDF) ---------- */
export function reportCardPDF(A,R){const p=new PDF(false),m=12,W=p.W-2*m;let y=pdfHeader(p,A,'REPORT CARD  -  '+R.series,null);
  const ph=34,pw=26;if(R.photo)p.image(R.photo,p.W-m-pw,y,pw,ph);p.rect(p.W-m-pw-.5,y-.5,pw+1,ph+1,{stroke:'#bf9048',w:.5});
  [['Student name',R.name],["Father's name",R.father],['Roll number',R.roll],['Class',R.cls],['Issued on',R.date]].forEach(([k,v],i)=>{p.text(m,y+5+i*6.4,k,{size:9.5,bold:true});p.text(m+38,y+5+i*6.4,v||'-',{size:9.5,max:W-pw-45})});
  y+=ph+6;const cols=[{t:'Subject',w:0,al:'left'},{t:'Test',w:52,al:'left'},{t:'Date',w:24},{t:'Total',w:16},{t:'Obtained',w:20},{t:'%',w:14},{t:'Highest',w:18}],cw=widths(cols,W),rh=7.5;
  let x=m;cols.forEach((c,i)=>{p.rect(x,y,cw[i],8,{fill:'#092749'});p.text(c.al==='left'?x+1.8:x+cw[i]/2,y+5.3,c.t,{size:9,bold:true,color:'#ffffff',align:c.al==='left'?'left':'center'});x+=cw[i]});y+=8;
  R.rows.forEach((r,ri)=>{x=m;r.forEach((v,i)=>{p.rect(x,y,cw[i],rh,{fill:ri%2?'#f4f7fb':null,stroke:'#8090a8',w:.2});p.text(cols[i].al==='left'?x+1.8:x+cw[i]/2,y+rh/2+1.2,String(v??''),{size:9,align:cols[i].al==='left'?'left':'center',max:cw[i]-2.5,bold:i===4});x+=cw[i]});y+=rh});
  x=m;const tot=['Total','','',R.total,R.obtained,R.pct,''];tot.forEach((v,i)=>{p.rect(x,y,cw[i],8,{fill:'#e6eef5',stroke:'#8090a8',w:.2});p.text(i===0?x+1.8:x+cw[i]/2,y+5.3,String(v),{size:9.5,bold:true,align:i===0?'left':'center'});x+=cw[i]});y+=16;
  const box=(bx,lbl,val,col)=>{p.rect(bx,y,40,18,{fill:'#f4f7fb',stroke:'#c9d3e0'});p.text(bx+20,y+6,lbl,{size:8,align:'center',color:'#5a6a82'});p.text(bx+20,y+14,val,{size:14,bold:true,align:'center',color:col||'#092749'})};
  box(m,'Percentage',R.pct);box(m+46,'Grade',R.grade,'#037087');box(m+92,'Attendance',R.att);box(m+138,'Result',R.result,R.result==='Pass'?'#15803d':'#c0262d');y+=30;
  p.text(m,y,'Remarks:',{size:10,bold:true});p.line(m+18,y+.5,p.W-m,y+.5,{color:'#999999'});p.line(m,y+9,p.W-m,y+9,{color:'#999999'});y+=30;
  p.line(m,y,m+60,y,{color:'#333333'});p.text(m,y+4.5,"Parent's signature",{size:9,color:'#333333'});p.line(p.W-m-60,y,p.W-m,y,{color:'#333333'});p.text(p.W-m-60,y+4.5,"Principal's signature",{size:9,color:'#333333'});
  p.text(p.W/2,p.H-8,'Grades: A1 80%+  |  A 70%+  |  B 60%+  |  C 50%+  |  D 40%+  |  E 33%+  |  F below 33% (fail)',{size:7.5,align:'center',color:'#666666'});
  return p.output()}

/* ---------- fee challan: bank, student and office copies on one landscape page ---------- */
export function challanPDF(A,C){const p=new PDF(true),gap=7,mx=7,cw=(p.W-2*mx-2*gap)/3,top=7,H=p.H-2*top;
  const navy='#092749',gold='#bf9048',mute='#5a6a82',ink='#0a1f3a';
  ['BANK COPY','STUDENT COPY','OFFICE COPY'].forEach((label,i)=>{const x=mx+i*(cw+gap),R=x+cw;let y=top;
    if(i){const sx=x-gap/2;for(let d=top;d<top+H;d+=4)p.line(sx,d,sx,d+2,{color:'#9aa8bd',w:.25})}
    p.rect(x,y,cw,H,{stroke:'#9aa8bd',w:.3});
    p.rect(x,y,cw,17,{fill:navy});
    if(A.logo){const h=13,w=h*A.logo.w/A.logo.h;p.rect(x+2,y+2,w+1.2,h,{fill:'#ffffff'});p.image(A.logo,x+2.6,y+2,w,h)}
    p.text(x+cw/2+6,y+7.5,A.name.toUpperCase(),{size:11,bold:true,align:'center',color:'#ffffff',max:cw-26});
    p.text(x+cw/2+6,y+13,'FEE CHALLAN',{size:8,bold:true,align:'center',color:'#e2bd7c'});
    y+=17;p.rect(x,y,cw,6,{fill:gold});p.text(x+3,y+4.2,label,{size:8,bold:true,color:'#1d1406'});p.text(R-3,y+4.2,'No. '+C.no,{size:8,bold:true,align:'right',color:'#1d1406'});
    y+=10;const contact=[A.address,A.phone].filter(Boolean).join('  |  ');if(contact){p.text(x+cw/2,y,contact,{size:6.5,align:'center',color:mute,max:cw-6});y+=4}
    // where to pay
    const B=C.bank||{};const bl=B.name?[['Bank',B.name+(B.branch?', '+B.branch:'')],['Account title',B.title],['Account no.',B.acc]].filter(r=>r[1]):[['Pay at','Academy office (cash)']];
    const bh=4+bl.length*4.4;p.rect(x+3,y,cw-6,bh,{fill:'#f4f7fb',stroke:'#c9d3e0',w:.25});
    bl.forEach(([k,v],j)=>{p.text(x+5,y+4.2+j*4.4,k+':',{size:7,bold:true,color:ink});p.text(x+26,y+4.2+j*4.4,v,{size:7,color:ink,max:cw-31})});y+=bh+5;
    // student
    const f=(k,v,xx,w)=>{p.text(xx,y,k,{size:6.3,color:mute});p.text(xx,y+3.8,v||'-',{size:8.4,bold:true,color:ink,max:w})};const hw=(cw-8)/2;
    f('Student name',C.name,x+4,cw-8);y+=9;f("Father's name",C.father,x+4,cw-8);y+=9;f('Class',C.cls,x+4,hw);f('Roll no.',C.roll,x+4+hw,hw);y+=9;
    f('Fee month',C.month,x+4,hw);f('Issued on',C.issued,x+4+hw,hw);y+=9;
    p.rect(x+3,y-2.6,cw-6,8,{fill:'#fdf6e9',stroke:gold,w:.3});p.text(x+5,y+2.6,'Due date',{size:7.5,bold:true,color:ink});p.text(R-5,y+2.6,C.due,{size:9,bold:true,align:'right',color:'#c0262d'});y+=10;
    // amounts
    const rows=[['Monthly fee ('+C.month+')',C.fee]];if(C.paidNow)rows.push([(C.paid?'Paid for ':'Paid so far for ')+C.month,'- '+C.paidNow]);if(C.arrears)rows.push(['Previous balance (arrears)',C.arrears]);
    rows.forEach(([k,v])=>{p.line(x+3,y+1.6,R-3,y+1.6,{color:'#dde3ec',w:.2});p.text(x+5,y,k,{size:7.8,color:ink,max:cw-34});p.text(R-5,y,String(v).startsWith('- ')?'- Rs '+String(v).slice(2):'Rs '+v,{size:8,align:'right',color:ink});y+=5.6});
    p.rect(x+3,y-3.8,cw-6,7.4,{fill:navy});p.text(x+5,y+1,'Total payable by due date',{size:8,bold:true,color:'#ffffff'});p.text(R-5,y+1,'Rs '+C.total,{size:9.5,bold:true,align:'right',color:'#ffffff'});y+=7.4;
    if(C.lateFee){p.text(x+5,y+.6,'After due date (late fee Rs '+C.lateFee+')',{size:7.2,color:'#c0262d',max:cw-34});p.text(R-5,y+.6,'Rs '+C.after,{size:7.6,bold:true,align:'right',color:'#c0262d'});y+=5.4}
    y+=2.5;
    // previous months box
    if(C.hist?.length){p.text(x+4,y,'Previous months',{size:7,bold:true,color:mute});y+=1.6;const hc=[cw*.3,cw*.2,cw*.2,cw*.3-6].map(Number),hy=y;let hx=x+3;
      ['Month','Fee','Paid','Status'].forEach((t,k)=>{p.rect(hx,y,hc[k],4.6,{fill:'#e6eef5',stroke:'#c9d3e0',w:.2});p.text(hx+hc[k]/2,y+3.3,t,{size:6.3,bold:true,align:'center',color:ink});hx+=hc[k]});y+=4.6;
      C.hist.forEach(r=>{hx=x+3;r.forEach((t,k)=>{p.rect(hx,y,hc[k],4.4,{stroke:'#c9d3e0',w:.2});p.text(hx+hc[k]/2,y+3.1,String(t),{size:6.3,align:'center',color:k===3?(t==='Paid'?'#15803d':t==='Unpaid'?'#c0262d':'#8a5a00'):ink,bold:k===3,max:hc[k]-1});hx+=hc[k]});y+=4.4})}
    p.text(x+4,top+H-17,i===1?'Keep this copy as proof of payment.':i===0?'Please deposit before the due date.':'For academy record.',{size:6.5,color:mute,max:cw-8});
    // signatures
    const sy=top+H-9;p.line(x+5,sy,x+cw/2-4,sy,{color:'#333333',w:.25});p.line(x+cw/2+4,sy,R-5,sy,{color:'#333333',w:.25});
    p.text(x+5,sy+3.6,'Depositor',{size:6.5,color:mute});p.text(x+cw/2+4,sy+3.6,i===0?'Bank officer / stamp':'Office / cashier',{size:6.5,color:mute});
    // PAID stamp
    if(C.paid){const sw=50,sh=18,sx=x+cw/2-sw/2,sy2=top+H-50;p.rect(sx,sy2,sw,sh,{stroke:'#15803d',w:1.1});p.rect(sx+1.2,sy2+1.2,sw-2.4,sh-2.4,{stroke:'#15803d',w:.35});
      p.text(sx+sw/2,sy2+9.4,'PAID',{size:20,bold:true,align:'center',color:'#15803d'});p.text(sx+sw/2,sy2+14,C.paidInfo||'',{size:6,align:'center',color:'#15803d',max:sw-3});if(C.note)p.text(sx+sw/2,sy2+sh+4,C.note,{size:6.5,align:'center',color:'#c0262d',max:cw-8})}
  });
  return p.output()}
