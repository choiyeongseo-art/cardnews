import { W,H,wrap,layoutFont,stepHeight,draw } from './model.js?v=pretendard-139';
const te=new TextEncoder();
const td=new TextDecoder();
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n;});
const crc=bytes=>{let c=0xffffffff;for(const byte of bytes)c=(c>>>8)^crcTable[(c^byte)&255];return (c^0xffffffff)>>>0;};
export function zip(files) {
  const entries=Object.entries(files);
  const locals=[],central=[];
  let offset=0,size=0;
  for(const [name,content] of entries) {
    const key=te.encode(name),data=typeof content==='string'?te.encode(content):content;
    const sum=crc(data);
    const local=new Uint8Array(30),l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,0x21,true);
    l.setUint32(14,sum,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,key.length,true);
    locals.push(local,key,data);
    const c=new Uint8Array(46),v=new DataView(c.buffer);
    v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint16(14,0x21,true);
    v.setUint32(16,sum,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,key.length,true);v.setUint32(42,offset,true);
    central.push(c,key);offset+=local.length+key.length+data.length;size+=c.length+key.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);
  return new Blob([...locals,...central,end],{type:'application/zip'});
}
export async function readProject(file){
  if(!file.name.toLowerCase().endsWith('.zip'))return JSON.parse(await file.text());
  const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);
  let pos=0;
  while(pos+30<=bytes.length && v.getUint32(pos,true)===0x04034b50){
    const method=v.getUint16(pos+8,true),size=v.getUint32(pos+18,true),nameSize=v.getUint16(pos+26,true),extra=v.getUint16(pos+28,true);
    const name=td.decode(bytes.subarray(pos+30,pos+30+nameSize));
    const start=pos+30+nameSize+extra;
    if(start+size>bytes.length)break;
    if(name==='project.json' && method===0)return JSON.parse(td.decode(bytes.subarray(start,start+size)));
    pos=start+size;
  }
  throw Error('이 생성기에서 내려받은 프로젝트 ZIP을 선택해 주세요.');
}
export function download(name,body,type='text/plain;charset=utf-8'){
  const href=URL.createObjectURL(body instanceof Blob?body:new Blob([body],{type}));
  const a=document.createElement('a');a.href=href;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(href),3000);
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');
const parsed=data=>{const mime=data.slice(5,data.indexOf(';'));return {ext:mime==='image/jpeg'?'jpeg':mime.split('/')[1],bytes:Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0))};};
const nameAt=(i,ext)=>String(i+1).padStart(2,'0')+'-card.'+ext;
export function copyBundle(p) {
  return {title:p.info.name,slides:p.slides.map((s,i)=>({number:i+1,topic:s.topic,headline:s.layers.find(l=>l.name==='메인 카피')?.value||'',text:s.layers.filter(l=>l.type==='text'&&!['메인 카피','주제'].includes(l.name)).map(l=>l.value),design:s.guide})),caption:p.caption,sources:p.sources.map(({kind,title,url,date,text})=>({kind,title,url,date,...(url?{}:{text})})),evidence:p.evidence,unverified:p.unverified};
}
export function markdown(p){
  const b=copyBundle(p);
  return ['# '+(b.title||'부산 카드뉴스'),...b.slides.flatMap(s=>['## '+s.number+'장 · '+s.topic,s.headline,...s.text.map(t=>'- '+t),'디자인 가이드 · '+s.design]),'## 발행 캡션',b.caption,'## 출처',...b.sources.map(s=>'- '+[s.title,s.date,s.url].filter(Boolean).join(' · ')),'## 확인 필요',...b.unverified.map(x=>'- '+x)].join('\n\n');
}
const imageFiles=assets=>Object.fromEntries(Object.entries(assets).map(([id,a])=>{const d=parsed(a.data);return ['images/'+id+'.'+d.ext,d.bytes];}));
export const backupZip=p=>zip({'project.json':JSON.stringify(p,null,2),...imageFiles(p.assets)});
function layout(s) {
  const ctx=document.createElement('canvas').getContext('2d');
  return s.layers.map(l=>{if(l.type!=='text')return l;ctx.font=layoutFont(l);return {...l,lines:wrap(ctx,l.value,l.w),lineHeight:stepHeight(l)};});
}
export const figmaZip=p=>zip({'figma-layers.json':JSON.stringify({format:'busan-figma-1',width:W,height:H,slides:p.slides.map(s=>({...s,layers:layout(s)})),assets:p.assets},null,2),...imageFiles(p.assets)});
export async function png(s,assets){
  const c=document.createElement('canvas');
  await draw(c,s,assets);
  const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}
export async function allPng(p){
  const files={};
  for(let i=0;i<p.slides.length;i++)files[nameAt(i,'png')]=await png(p.slides[i],p.assets);
  files['caption.txt']=p.caption;
  return zip(files);
}
async function crop(layer,assets){
  const a=assets[layer.asset];if(!a)return null;
  const c=document.createElement('canvas');
  await draw(c,{layers:[{...layer,x:0,y:0}]},assets);
  const out=document.createElement('canvas');out.width=Math.max(1,Math.round(layer.w));out.height=Math.max(1,Math.round(layer.h));
  out.getContext('2d').drawImage(c,0,0,out.width,out.height,0,0,out.width,out.height);
  return out.toDataURL('image/png');
}
export async function allSvg(p){
  const [fontFile,license]=await Promise.all(['./PretendardVariable.woff2','./Pretendard-LICENSE.txt'].map(name=>fetch(new URL(name,import.meta.url))));
  if(!fontFile.ok||!license.ok)throw Error('Pretendard 파일을 읽을 수 없어요.');
  const encoded=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    void fontFile.blob().then(blob=>reader.readAsDataURL(blob),reject);
  });
  const style='<defs><style>@font-face{font-family:Pretendard;src:url(data:font/woff2;base64,'+encoded+') format("woff2");font-weight:45 920}</style></defs>';
  const files={'Pretendard-LICENSE.txt':await license.text()};
  for(let i=0;i<p.slides.length;i++){
    const layers=await Promise.all(layout(p.slides[i]).map(async l=>{
      const {x,y,w,h,color}=l;
      if(l.type==='shape')return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+esc(color)+'"/>';
      if(l.type==='image'){const data=await crop(l,p.assets);return data?'<image x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" href="'+data+'"/>':'';}
      const anchor=l.align==='center'?'middle':l.align==='right'?'end':'start';
      const tx=x+(anchor==='middle'?w/2:anchor==='end'?w:0);
      return '<text xml:space="preserve" text-anchor="'+anchor+'" fill="'+esc(color)+'" font-family="'+esc(l.font)+'" font-weight="'+l.weight+'" font-size="'+l.size+'">'+l.lines.map((line,k)=>'<tspan x="'+tx+'" y="'+(y+l.size+k*l.lineHeight)+'">'+esc(line)+'</tspan>').join('')+'</text>';
    }));
    files[nameAt(i,'svg')]='<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">'+style+layers.join('')+'</svg>';
  }
  return zip(files);
}
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const aNS='http://schemas.openxmlformats.org/drawingml/2006/main';
const pNS='http://schemas.openxmlformats.org/presentationml/2006/main';
const rNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const ns=' xmlns:a="'+aNS+'" xmlns:r="'+rNS+'" xmlns:p="'+pNS+'"';
const rels=arr=>xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+arr.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rNS+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
const emu=x=>Math.round(x*9525);
const rgb=c=>String(c).replace('#','').toUpperCase();
const fill=color=>'<a:solidFill><a:srgbClr val="'+rgb(color)+'"/></a:solidFill>';
const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const geom=(l,height)=>'<a:xfrm><a:off x="'+emu(l.x)+'" y="'+emu(l.y)+'"/><a:ext cx="'+emu(l.w)+'" cy="'+emu(height)+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
const colorMap='<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>';
const masterOverride='<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
export async function pptx(p) {
  const f={};
  const type='application/vnd.openxmlformats-officedocument.presentationml.';
  const overrides=[['/ppt/presentation.xml',type+'presentation.main+xml'],['/ppt/slideMasters/slideMaster1.xml',type+'slideMaster+xml'],['/ppt/slideLayouts/slideLayout1.xml',type+'slideLayout+xml'],['/ppt/theme/theme1.xml','application/vnd.openxmlformats-officedocument.theme+xml']];
  f['_rels/.rels']=rels([['rId1','officeDocument','ppt/presentation.xml']]);
  f['ppt/presentation.xml']=xml+'<p:presentation'+ns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+p.slides.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join('')+'</p:sldIdLst><p:sldSz cx="'+emu(W)+'" cy="'+emu(H)+'" type="custom"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
  f['ppt/_rels/presentation.xml.rels']=rels([['rId1','slideMaster','slideMasters/slideMaster1.xml'],...p.slides.map((_,i)=>['rId'+(i+2),'slide','slides/slide'+(i+1)+'.xml'])]);
  const tree='<p:cSld><p:spTree>'+group+'</p:spTree></p:cSld>';
  f['ppt/slideMasters/slideMaster1.xml']=xml+'<p:sldMaster'+ns+'>'+tree+colorMap+'<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>';
  f['ppt/slideMasters/_rels/slideMaster1.xml.rels']=rels([['rId1','slideLayout','../slideLayouts/slideLayout1.xml'],['rId2','theme','../theme/theme1.xml']]);
  f['ppt/slideLayouts/slideLayout1.xml']=xml+'<p:sldLayout'+ns+' type="blank" preserve="1">'+tree+masterOverride+'</p:sldLayout>';
  f['ppt/slideLayouts/_rels/slideLayout1.xml.rels']=rels([['rId1','slideMaster','../slideMasters/slideMaster1.xml']]);
  const theme=await fetch(new URL('./theme.xml',import.meta.url));if(!theme.ok)throw Error('PPTX 테마 파일을 읽을 수 없어요.');
  f['ppt/theme/theme1.xml']=await theme.text();
  for(let i=0;i<p.slides.length;i++){
    const slide=p.slides[i],num=i+1,relationships=[['rId1','slideLayout','../slideLayouts/slideLayout1.xml']];
    const elements=[];
    for(const [k,l] of layout(slide).entries()){
      const id=k+2;
      const name=esc(l.name);
      if(l.type==='image'){
        const cropped=await crop(l,p.assets);if(!cropped)continue;
        const rid='rId'+(relationships.length+1),file='image-'+num+'-'+id+'.png';
        f['ppt/media/'+file]=parsed(cropped).bytes;
        relationships.push([rid,'image','../media/'+file]);
        elements.push('<p:pic><p:nvPicPr><p:cNvPr id="'+id+'" name="'+name+'"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="'+rid+'"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>'+geom(l,l.h)+'</p:spPr></p:pic>');
        continue;
      }
      const isText=l.type==='text';
      const head='<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="'+name+'"/><p:cNvSpPr'+(isText?' txBox="1"':'')+'/><p:nvPr/></p:nvSpPr>';
      if(!isText){elements.push(head+'<p:spPr>'+geom(l,l.h)+fill(l.color)+'<a:ln><a:noFill/></a:ln></p:spPr></p:sp>');continue;}
      const props='<a:rPr lang="ko-KR" sz="'+Math.round(l.size*75)+'" b="'+(l.weight>=600?'1':'0')+'">'+fill(l.color)+'<a:latin typeface="'+esc(l.font)+'"/><a:ea typeface="'+esc(l.font)+'"/></a:rPr>';
      const align={left:'l',center:'ctr',right:'r'}[l.align]||'l';
      const paragraph=l.lines.map(line=>'<a:p><a:pPr algn="'+align+'"><a:lnSpc><a:spcPts val="'+Math.round(l.lineHeight*75)+'"/></a:lnSpc></a:pPr><a:r>'+props+'<a:t>'+esc(line)+'</a:t></a:r></a:p>').join('');
      elements.push(head+'<p:spPr>'+geom(l,Math.max(l.lineHeight*(l.lines.length+.35),l.size*1.4))+'<a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>'+paragraph+'</p:txBody></p:sp>');
    }
    f['ppt/slides/slide'+num+'.xml']=xml+'<p:sld'+ns+'><p:cSld name="'+esc(slide.topic)+'"><p:spTree>'+group+elements.join('')+'</p:spTree></p:cSld>'+masterOverride+'</p:sld>';
    f['ppt/slides/_rels/slide'+num+'.xml.rels']=rels(relationships);
    overrides.push(['/ppt/slides/slide'+num+'.xml',type+'slide+xml']);
  }
  f['[Content_Types].xml']=xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'+overrides.map(([part,t])=>'<Override PartName="'+part+'" ContentType="'+t+'"/>').join('')+'</Types>';
  return zip(f).slice(0,undefined,'application/vnd.openxmlformats-officedocument.presentationml.presentation');
}
