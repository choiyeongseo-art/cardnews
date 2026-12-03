import {W,H,fields,sample,extract,localRouteHints,newSlides,slideCopy,headlineVariant,caption,draw,uid,font,safeURL} from './model.js';
import {readProject,download,zip,copyBundle,markdown,backupZip,figmaZip,png,allPng,allSvg,pptx} from './exports.js';

const $=id=>document.getElementById(id);
const selectors=['input','review','editor','exports'];
const previewStep={review:1,editor:2,export:3}[new URLSearchParams(location.search).get('preview')];
const storeKey='busan-fandom-1';
const blank=()=>({version:1,input:{notice:'',links:'',captions:'',poster:''},sources:[],evidence:{},info:{},unverified:[],assets:{},slides:[],count:7,caption:'',selected:0});
let p=blank(),step=0,activeLayer='',undo=[],saveTimer,paintToken=0;
const html=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function status(text='',error=false){
  $('status').textContent=text;
  $('status').toggleAttribute('data-error',error);
}
function snapshot(){
  undo.push(JSON.stringify(p));
  if(undo.length>20)undo.shift();
}
function save(){
  if(Number.isInteger(previewStep))return;
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{
    try{localStorage.setItem(storeKey,JSON.stringify(p));$('save-state').textContent='이 브라우저에 저장됨';}
    catch{$('save-state').textContent='저장 공간 부족 · 백업 파일을 내려받으세요';}
  },160);
}
function inputs(){
  for(const key of ['notice','links','captions'])$(key).value=p.input[key]||'';
  $('poster-name').textContent=p.assets[p.input.poster]?.name||'';
}
function section(n,clear=true){
  const changed=step!==n;
  step=n;
  if(clear)status();
  for(const [i,id] of selectors.entries())$(id).hidden=i!==n;
  document.querySelectorAll('[data-step]').forEach(b=>{
    const i=Number(b.dataset.step);
    b.disabled=(i===1&&!p.sources.length)||(i>1&&!p.slides.length);
    if(i===n)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
  });
  if(n===1)review();
  if(n===2)editor();
  if(n===3)exportsPage();
  if(changed)window.scrollTo(0,0);
  save();
}
async function addImage(file){
  if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('PNG, JPG 또는 WebP 이미지를 선택해 주세요.');
  if(file.size>18*1024*1024)throw Error('18MB 이하 이미지를 선택해 주세요.');
  const image=await createImageBitmap(file);
  const scale=Math.min(1,1440/Math.max(image.width,image.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  image.close();
  const id=uid();
  p.assets[id]={name:file.name,data:canvas.toDataURL(file.type==='image/png'?'image/png':'image/jpeg',.86)};
  return id;
}
function initProject(){
  if(Number.isInteger(previewStep)){
    p.input.notice=sample;
    p.sources=[{kind:'notice',title:'가상 행사 예시',text:sample,url:'',date:''}];
    Object.assign(p,extract(p.sources));
    p.slides=newSlides(p.info,p.count);
    p.caption=caption(p.info);
    p.unverified=fields.filter(([key])=>!p.info[key]).map(([,label])=>label);
    $('save-state').textContent='예시 미리보기';
    inputs();
    section(previewStep);
    return;
  }
  try{
    const value=localStorage.getItem(storeKey);
    if(value)p=validate(JSON.parse(value));
  }catch{}
  inputs();
  section(location.search.includes('canva=connected')&&p.slides.length?3:0);
}
function validate(raw){
  if(raw?.version!==1||!Array.isArray(raw.slides)||raw.slides.length>8||!raw.input||!raw.info)throw Error('이 생성기의 프로젝트 파일을 선택해 주세요.');
  const assets=Object.fromEntries(Object.entries(raw.assets||{}).filter(([id,v])=>/^[\w-]{1,80}$/.test(id)&&typeof v?.name==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[\da-z+/=]+$/i.test(v?.data||'')));
  const color=c=>/^#[\da-f]{6}$/i.test(c||'')?c:'#222222';
  const number=(v,min,max,fallback)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
  const slides=raw.slides.map(s=>({id:uid(),topic:String(s.topic||'카드'),guide:String(s.guide||''),copyIndex:number(s.copyIndex,0,2,0),layers:(Array.isArray(s.layers)?s.layers:[]).slice(0,80).filter(l=>['text','image','shape'].includes(l.type)).map(l=>({
    id:uid(),name:String(l.name||'레이어'),type:l.type,value:String(l.value||''),x:number(l.x,-W,W,0),y:number(l.y,-H,H,0),
    w:number(l.w,1,W,W),h:number(l.h,1,H,H),size:number(l.size,12,160,36),weight:l.weight>=600?700:400,
    font:['Malgun Gothic','Noto Sans KR','Arial','Apple SD Gothic Neo'].includes(l.font)?l.font:font,
    align:['left','center','right'].includes(l.align)?l.align:'left',color:color(l.color),zoom:number(l.zoom,1,3,1),asset:typeof l.asset==='string'&&Object.hasOwn(assets,l.asset)?l.asset:''
  }))}));
  const info=Object.fromEntries(fields.map(([key])=>[key,String(raw.info[key]||'')]));
  const sources=(Array.isArray(raw.sources)?raw.sources:[]).slice(0,18).map(s=>({kind:String(s.kind||'article'),title:String(s.title||''),url:safeURL(s.url),date:String(s.date||''),text:String(s.text||''),note:String(s.note||'')}));
  const evidence=Object.fromEntries(fields.map(([key])=>[key,(Array.isArray(raw.evidence?.[key])?raw.evidence[key]:[]).slice(0,60).filter(e=>Number.isInteger(e.index)&&sources[e.index]).map(e=>({index:e.index,value:String(e.value||''),stamp:String(e.stamp||'')}))]));
  const inputData=Object.fromEntries(['notice','links','captions','poster'].map(k=>[k,String(raw.input[k]||'')]));
  return {...blank(),info,sources,evidence,assets,slides,input:inputData,caption:String(raw.caption||''),count:[6,7,8].includes(raw.count)?raw.count:7,selected:Math.max(0,Math.min(slides.length-1,Number(raw.selected)||0)),unverified:(Array.isArray(raw.unverified)?raw.unverified:[]).map(String)};
}
const apiPath=path=>new URL('api/'+path,location.href);
async function getLink(url){
  let fallback=true;
  try{
    const response=await fetch(apiPath('source?url='+encodeURIComponent(url)),{signal:AbortSignal.timeout(24000)});
    if(response.headers.get('content-type')?.includes('application/json')){
      fallback=false;
      const item=await response.json();
      if(response.ok)return item;
      throw Error(item.error);
    }
  }catch(e){if(!fallback)throw e;}
  // GitHub Pages has no application server. Request the public article reader directly.
  const parsed=new URL(url);
  const youtube=/^(?:(?:www|m)\.)?youtube\.com$|^youtu\.be$|^www\.youtube-nocookie\.com$/.test(parsed.hostname);
  const response=await fetch('https://r.jina.ai/'+url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(13000)});
  if(!response.ok)throw Error('공개 본문을 열 수 없어요.');
  const {data}=await response.json();
  if(!data?.content?.trim()||/^warning:/i.test(data.content.trim()))throw Error('공개 본문을 열 수 없어요.');
  return {kind:youtube?'youtube':'article',title:data.title||parsed.hostname,url,date:data.publishedTime||'',text:data.content.slice(0,45000),note:youtube?'공개 페이지 텍스트 · 자막은 직접 추가해 주세요.':'원문을 확인하고 공식 출처 여부를 선택해 주세요.'};
}
async function analyze(){
  const links=[...new Set(p.input.links.split(/\s+/).filter(Boolean))];
  if(!p.input.notice.trim()&&!links.length&&!p.input.captions.trim()){status('공지, 링크 또는 자막을 하나 이상 넣어 주세요.',true);return;}
  if(links.length>8){status('링크는 한 번에 8개까지 추가할 수 있어요.',true);return;}
  const button=$('analyze');
  button.disabled=true;
  status(links.length?'링크 본문과 행사 정보를 확인하고 있어요.':'행사 정보를 정리하고 있어요.');
  try{
    const sources=[];
    if(p.input.notice.trim())sources.push({kind:'notice',title:'붙여넣은 공지',text:p.input.notice.slice(0,65000),url:'',date:''});
    if(p.input.captions.trim())sources.push({kind:'transcript',title:'직접 제공한 자막',text:p.input.captions.slice(0,65000),url:links.length===1&&/(youtu\.be|youtube\.com)/.test(links[0])?safeURL(links[0]):'',date:''});
    const results=await Promise.allSettled(links.map(u=>safeURL(u)?getLink(safeURL(u)):Promise.reject(Error('유효하지 않은 주소'))));
    const failed=[];
    results.forEach((r,index)=>{if(r.status==='fulfilled'){sources.push(r.value);}else failed.push(links[index]);});
    if(!sources.length){
      status('링크에서 자료를 가져오지 못했어요. 기사 본문을 붙여넣거나 YouTube 자막을 추가해 주세요.',true);
      return;
    }
    snapshot();
    p.sources=sources;
    Object.assign(p,extract(sources));
    for(const {key,title,url,value} of localRouteHints(p.info.venue)){
      const index=p.sources.push({kind:'guide',title,url,date:'',text:value,note:'행사장과 매장의 공식 동선 자료'})-1;
      p.evidence[key].push({index,value,stamp:''});
      if(!p.info[key])p.info[key]=value;
    }
    if(!p.slides.length)p.count=p.info.draw&&p.info.bonus.split('\n').length>=3?8:p.info.concept?7:6;
    section(1);
    if(failed.length)status(failed.length+'개 링크를 열 수 없었어요. 자료 입력에서 해당 본문이나 자막을 추가할 수 있어요.',true);
  }finally{button.disabled=false;}
}
const kindLabel={notice:'붙여넣은 공지',official:'공식 출처',article:'기사·웹 문서',youtube:'YouTube',transcript:'직접 제공한 자막',guide:'부산 동선 참고'};
function evidenceLink(src,stamp){
  if(!src.url)return '';
  const url=new URL(src.url);
  if(stamp&&/(?:youtube\.com|youtu\.be)$/.test(url.hostname)){
    const seconds=stamp.split(':').map(Number).reduce((s,n)=>s*60+n,0);
    if(Number.isFinite(seconds))url.searchParams.set('t',Math.floor(seconds)+'s');
  }
  return '<a href="'+html(url.href)+'" target="_blank" rel="noopener noreferrer">'+html(stamp||'원문')+'</a>';
}
function review(){
  const cards=p.sources.map((s,i)=>'<div class="field"><strong>'+html(s.title)+'</strong>'+(s.kind==='notice'?'':'<small>'+html([kindLabel[s.kind],s.date,s.note].filter(Boolean).join(' · '))+'</small>')+evidenceLink(s,'')+(['article','official'].includes(s.kind)?'<label><input type="checkbox" data-official="'+i+'" '+(s.kind==='official'?'checked':'')+'> 공식 출처로 표시</label>':'')+'</div>').join('');
  const details=fields.map(([key,label])=>{
    const e=p.evidence[key]||[];
    const sources=e.slice(0,12).map((v,i)=>{
      const s=p.sources[v.index];if(!s||s.kind==='notice')return '';
      return '<div><button class="chip" data-field="'+key+'" data-evidence="'+i+'" title="'+html(v.value)+'">'+html(v.value.length>49?v.value.slice(0,49)+'…':v.value)+'</button><small>'+html(s.title+(s.date?' · '+s.date:''))+' '+evidenceLink(s,v.stamp)+'</small></div>';
    }).join('');
    const clash=new Set(e.map(x=>x.index)).size>1&&new Set(e.map(x=>x.value)).size>1;
    return '<div class="field"><label for="info-'+key+'">'+label+'</label><textarea id="info-'+key+'" rows="'+(['bonus','goods','concept'].includes(key)?3:2)+'" placeholder="확인 필요">'+html(p.info[key])+'</textarea>'+(clash?'<small>출처별 정보가 달라요. 아래 후보에서 채택할 문구를 선택하세요.</small>':'')+sources+'</div>';
  }).join('');
  $('review').innerHTML='<div class="section-heading"><div><h2>행사 정보 검토</h2><p>원문을 열어 확인하고 카드에 쓸 정보를 고르세요.</p></div></div><h3>가져온 자료</h3><div class="fields">'+cards+'</div><h3 style="margin-top:20px">카드에 넣을 정보</h3><div class="fields">'+details+'</div><div class="actions"><label for="count">카드 수</label><select id="count" style="width:auto;background:var(--gray)"><option value="6">6장</option><option value="7">7장</option><option value="8">8장</option></select><button id="make" class="primary">카드 만들기</button></div>';
  $('count').value=p.count;
  $('count').addEventListener('change',e=>{p.count=Number(e.target.value);save();});
  $('review').querySelectorAll('[data-official]').forEach(b=>b.addEventListener('change',()=>{
    p.sources[Number(b.dataset.official)].kind=b.checked?'official':'article';
    save();
    review();
    status('공식 출처 표시를 갱신했어요. 아래 후보에서 사용할 값을 선택할 수 있어요.');
  }));
  for(const [key] of fields)$('info-'+key).addEventListener('input',e=>{p.info[key]=e.target.value;save();});
  $('review').querySelectorAll('[data-evidence]').forEach(b=>b.addEventListener('click',()=>{
    const key=b.dataset.field;
    const value=p.evidence[key][Number(b.dataset.evidence)].value;
    $('info-'+key).value=value;p.info[key]=value;save();
  }));
  $('make').addEventListener('click',()=>{
    if(!p.info.name.trim()){status('작품·행사명을 확인해 주세요.',true);$('info-name').focus();return;}
    if(p.slides.length&&!confirm('새 카드로 바꾸시겠어요? 이전 편집 내용은 실행 취소로 되돌릴 수 있어요.'))return;
    snapshot();
    p.unverified=fields.filter(([key])=>!String(p.info[key]||'').trim()).map(([,label])=>label);
    p.slides=newSlides(p.info,p.count,p.input.poster);p.caption=caption(p.info);
    p.selected=0;activeLayer='';section(2);
  });
}
async function paint(){
  const token=++paintToken;
  const target=$('artboard');
  if(!target)return;
  const buffer=document.createElement('canvas');
  const warnings=await draw(buffer,p.slides[p.selected],p.assets);
  if(token!==paintToken)return;
  target.getContext('2d').drawImage(buffer,0,0);
  $('overflow').textContent=warnings.length?'레이아웃 확인 · '+warnings.join(', '):'';
  $('overflow').hidden=!warnings.length;
}
let inspectorObserver;
function editor(){
  inspectorObserver?.disconnect();
  const s=p.slides[p.selected];
  if(!s)return;
  if(!s.layers.some(l=>l.id===activeLayer))activeLayer=(s.layers.find(l=>l.name==='메인 카피')||s.layers.at(-1))?.id;
  $('editor').innerHTML='<div class="section-heading"><div><h2>카드 편집</h2><p>글자, 도형, 이미지를 선택해 수정하세요.</p></div><button id="to-export" class="primary">내보내기</button></div><div class="editor-grid"><nav class="slide-list" aria-label="카드 목록">'+p.slides.map((v,i)=>'<button data-slide="'+i+'" '+(i===p.selected?'aria-current="true"':'')+'>'+String(i+1).padStart(2,'0')+' '+html(v.topic)+'</button>').join('')+'</nav><div class="preview"><canvas id="artboard" width="1080" height="1350" aria-label="카드 미리보기"></canvas><div class="toolbar" style="margin-top:10px"><button id="earlier" '+(!p.selected?'disabled':'')+'>앞으로</button><button id="later" '+(p.selected===p.slides.length-1?'disabled':'')+'>뒤로</button><button id="duplicate" '+(p.slides.length>=8?'disabled':'')+'>장 복제</button><button id="delete-slide" '+(p.slides.length<=6?'disabled':'')+'>장 삭제</button><button id="undo" '+(!undo.length?'disabled':'')+'>실행 취소</button></div></div><div class="panel inspector"><p id="overflow" class="warning" hidden></p><h3>'+html(s.topic)+'</h3><p style="margin-bottom:12px">'+html(s.guide)+'</p><label for="layers">편집할 요소</label><select id="layers" class="layers">'+s.layers.map(l=>'<option value="'+html(l.id)+'">'+html(l.name)+'</option>').join('')+'</select><div id="layer-controls"></div><div class="toolbar"><button id="add-text">텍스트 추가</button><button id="add-shape">도형 추가</button><label class="chip" for="layer-image">이미지 추가</label><input id="layer-image" type="file" accept="image/png,image/jpeg,image/webp" hidden></div><button id="regenerate" style="margin-top:10px">이 장 카피 다시 생성</button></div></div>';
  $('to-export').onclick=()=>section(3);
  $('editor').querySelectorAll('[data-slide]').forEach(b=>b.onclick=()=>{p.selected=Number(b.dataset.slide);activeLayer='';editor();save();});
  const move=delta=>{snapshot();const to=p.selected+delta;[p.slides[p.selected],p.slides[to]]=[p.slides[to],p.slides[p.selected]];p.selected=to;editor();save();};
  $('earlier').onclick=()=>move(-1);
  $('later').onclick=()=>move(1);
  $('duplicate').onclick=()=>{snapshot();const d=structuredClone(s);d.id=uid();d.layers.forEach(l=>l.id=uid());p.slides.splice(p.selected+1,0,d);p.selected++;editor();save();};
  $('delete-slide').onclick=()=>{snapshot();p.slides.splice(p.selected,1);p.selected=Math.min(p.selected,p.slides.length-1);activeLayer='';editor();save();};
  $('undo').onclick=()=>{p=JSON.parse(undo.pop());activeLayer='';inputs();section(p.slides.length?2:1);};
  $('layers').value=activeLayer||'';
  $('layers').onchange=e=>{activeLayer=e.target.value;layerControls(s);};
  const add=l=>{snapshot();l.id=uid();s.layers.push(l);activeLayer=l.id;editor();save();};
  $('add-text').onclick=()=>add({type:'text',name:'추가 텍스트',value:'텍스트를 입력하세요',x:80,y:1040,w:880,size:38,weight:400,color:'#222222',align:'left',font});
  $('add-shape').onclick=()=>add({type:'shape',name:'추가 도형',x:80,y:1120,w:400,h:100,color:'#e7e7e7'});
  $('layer-image').onchange=async e=>{
    try{const id=await addImage(e.target.files[0]);add({type:'image',name:p.assets[id].name,asset:id,x:610,y:800,w:390,h:390,zoom:1});}
    catch(err){status(err.message,true);}
  };
  $('regenerate').onclick=()=>{
    const pack=slideCopy(p.info,p.count).find(x=>x[0]===s.topic);
    if(!pack){status('이 장에 적용할 자동 카피를 찾을 수 없어요.',true);return;}
    snapshot();
    const title=s.layers.find(l=>l.name==='메인 카피');
    s.copyIndex=((s.copyIndex||0)+1)%3;
    if(title)title.value=headlineVariant(s.topic,p.info,s.copyIndex,pack[1]);
    const existing=s.layers.filter(l=>/^본문 \d+$/.test(l.name));
    existing.forEach((l,i)=>l.value=pack[2][i]||'');
    for(const [index,value] of pack[2].slice(existing.length,8).entries()){
      const n=index+existing.length;
      s.layers.push({id:uid(),type:'text',name:'본문 '+(n+1),value,x:80,y:(s.topic==='표지'?476:371)+n*100,w:920,size:35,color:'#222222',align:'left',weight:400,font});
    }
    save();editor();status('이 장의 카피를 검토한 정보로 다시 만들었어요.');
  };
  const artboard=$('artboard');
  const inspector=$('editor').querySelector('.inspector');
  const alignInspector=()=>{
    if(!artboard.clientHeight)return;
    const bottom=artboard.getBoundingClientRect().bottom;
    inspector.style.setProperty('--inspector-height', (bottom-inspector.getBoundingClientRect().top)+'px');
  };
  inspectorObserver=new ResizeObserver(alignInspector);
  inspectorObserver.observe(artboard);
  alignInspector();
  layerControls(s);void paint();
}
function layerControls(s){
  const l=s.layers.find(x=>x.id===activeLayer);
  const output=$('layer-controls');
  if(!l){output.innerHTML='';return;}
  const field=(key,label,type='number',extra='')=>'<div class="field"><label for="prop-'+key+'">'+label+'</label><input id="prop-'+key+'" data-property="'+key+'" value="'+html(l[key])+'" type="'+type+'" '+extra+'></div>';
  const select=(key,label,choices)=>'<div class="field"><label for="prop-'+key+'">'+label+'</label><select id="prop-'+key+'" data-property="'+key+'">'+Object.entries(choices).map(([v,t])=>'<option value="'+v+'" '+(String(l[key])===v?'selected':'')+'>'+html(t)+'</option>').join('')+'</select></div>';
  output.innerHTML=(l.type==='text'?'<label for="layer-value">텍스트</label><textarea id="layer-value" data-property="value" rows="3">'+html(l.value)+'</textarea>':'')+'<div class="fields">'+field('x','가로 위치','number','min="-1080" max="1080"')+field('y','세로 위치','number','min="-1350" max="1350"')+field('w','너비','number','min="1" max="1080"')+(l.type==='text'?field('size','글자 크기','number','min="12" max="160"')+select('font','글꼴',{'Malgun Gothic':'맑은 고딕','Noto Sans KR':'Noto Sans KR','Arial':'Arial','Apple SD Gothic Neo':'Apple SD Gothic Neo'})+select('weight','굵기',{400:'보통',700:'굵게'})+select('align','정렬',{left:'왼쪽',center:'가운데',right:'오른쪽'}):field('h','높이','number','min="1" max="1350"'))+(l.type==='image'?field('zoom','크롭 확대','number','min="1" max="3" step=".1"'):field('color','색상','color'))+'</div><div class="toolbar" style="margin-bottom:10px">'+(l.type==='image'?'<label class="chip" for="swap-image">이미지 교체</label><input id="swap-image" type="file" accept="image/png,image/jpeg,image/webp" hidden>':'')+'<button id="remove-layer">요소 삭제</button></div>';
  for(const more of output.querySelectorAll('[data-property]')){
    more.addEventListener('focus',()=>{snapshot();$('undo').disabled=false;});
    more.addEventListener('input',()=>{
      const k=more.dataset.property;
      if(more.type==='number'){
        if(more.value==='')return;
        const n=Number(more.value);
        if(!Number.isFinite(n)||n<Number(more.min)||n>Number(more.max))return;
        l[k]=n;
      }else l[k]=k==='weight'?Number(more.value):more.value;
      save();void paint();
    });
    more.addEventListener('blur',()=>{if(more.type==='number')more.value=l[more.dataset.property];});
  }
  $('remove-layer').onclick=()=>{snapshot();s.layers.splice(s.layers.indexOf(l),1);activeLayer='';editor();save();};
  if($('swap-image'))$('swap-image').onchange=async e=>{try{snapshot();l.asset=await addImage(e.target.files[0]);save();void paint();}catch(err){status(err.message,true);}};
}
const extLink=(title,url)=>'<a class="chip" target="_blank" rel="noopener noreferrer" href="'+url+'">'+title+'</a>';
const exportCard=(title,desc,buttons)=>'<article class="export-card"><h3>'+title+'</h3><p>'+desc+'</p><div class="toolbar">'+buttons+'</div></article>';
const action=(id,text)=>'<button id="'+id+'">'+text+'</button>';
async function copy(text){
  if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);return;}
  const a=document.createElement('textarea');a.value=text;document.body.append(a);a.select();
  const ok=document.execCommand('copy');a.remove();if(!ok)throw Error('클립보드에 복사할 수 없어요. TXT 다운로드를 이용해 주세요.');
}
const readJson=async(url,options)=>{
  const r=await fetch(url,options);
  const j=await r.json();
  if(!r.ok)throw Error(j.error?.message||j.error||'Canva 요청을 완료하지 못했어요.');
  return j;
};
async function canvaImport(){
  const item=await readJson(apiPath('canva/import'),{method:'POST',body:await pptx(p)});
  let job=item.job;
  for(let i=0;i<20&&job?.id&&!['success','failed'].includes(job.status);i++){
    status('Canva에서 디자인을 만드는 중이에요.');
    await new Promise(resolve=>setTimeout(resolve,1500));
    ({job}=await readJson(apiPath('canva/job?id='+encodeURIComponent(job.id))));
  }
  const url=safeURL(job?.result?.designs?.[0]?.urls?.edit_url);
  if(!url||new URL(url).hostname!=='www.canva.com')throw Error('Canva 가져오기를 완료하지 못했어요. PPTX를 직접 올려 주세요.');
  status('Canva 디자인이 준비됐어요.');
  $('status').insertAdjacentHTML('beforeend',' '+extLink('Canva 디자인 열기',html(url)));
}
function exportsPage(){
  $('exports').innerHTML='<div class="section-heading"><div><h2>내보내기</h2><p>발행 파일과 편집용 파일을 원하는 도구로 가져가세요.</p></div></div><div class="export-grid">'+
  exportCard('인스타그램 게시','세로 4:5 PNG와 발행용 캡션.',action('png','선택 장 PNG')+action('png-zip','전체 PNG ZIP')+action('caption-text','캡션 TXT'))+
  exportCard('ChatGPT에서 카피 다듬기','장별 카피, 디자인 가이드, 출처를 한 번에 전달하세요.',action('copy','카피와 수정 요청 복사')+action('md','Markdown')+action('txt','TXT')+action('copy-json','JSON')+extLink('ChatGPT 열기','https://chatgpt.com/'))+
  exportCard('Figma에서 편집','플러그인을 한 번 설치한 다음 레이어 ZIP을 불러오세요.',action('figma-json','레이어 ZIP')+action('svg','장별 SVG ZIP')+'<a class="chip" href="./figma-plugin.zip" download>가져오기 플러그인</a>'+extLink('Figma 열기','https://www.figma.com/'))+
  exportCard('Canva에서 편집','PPTX를 Canva에 올린 뒤 글자, 도형과 사진을 선택해 편집하세요.',action('pptx','편집용 PPTX')+extLink('Canva 열기','https://www.canva.com/')+'<span id="canva-action"></span>')+
  exportCard('프로젝트 백업','출처와 이미지, 편집 내용을 보관하고 이 생성기에서 다시 열 수 있어요.',action('backup-zip','프로젝트 ZIP')+action('backup-json','프로젝트 JSON'))+
  '<article class="export-card"><h3>발행 캡션</h3><label for="caption" class="subtle">추가 안내와 해시태그를 편집하세요.</label><textarea id="caption" rows="5">'+html(p.caption)+'</textarea>'+action('caption-copy','캡션 복사')+'</article></div>';
  $('caption').oninput=e=>{p.caption=e.target.value;save();};
  const use=(id,task)=>{$(id).onclick=async()=>{
    const b=$(id);b.disabled=true;
    try{await task();}catch(e){status(e.message,true);}finally{b.disabled=false;}
  };};
  use('png',async()=>download(String(p.selected+1).padStart(2,'0')+'-card.png',await png(p.slides[p.selected],p.assets),'image/png'));
  use('png-zip',async()=>download('busan-instagram-cards.zip',await allPng(p)));
  use('caption-text',()=>download('caption.txt',p.caption));
  use('caption-copy',async()=>{await copy(p.caption);status('캡션을 복사했어요.');});
  use('copy',async()=>{await copy('아래 부산 덕질 카드뉴스 카피를 다듬어 줘. 출처와 확인된 사실은 유지하고 장별 제목과 본문을 짧게 정리해 줘.\n\n'+markdown(p));status('카피와 수정 요청을 복사했어요.');});
  use('md',()=>download('card-copy.md',markdown(p)));
  use('txt',()=>download('card-copy.txt',markdown(p).replace(/^#+ /gm,'')));
  use('copy-json',()=>download('card-copy.json',JSON.stringify(copyBundle(p),null,2),'application/json'));
  use('figma-json',()=>download('figma-layers.zip',figmaZip(p)));
  use('svg',async()=>download('card-vectors.zip',await allSvg(p)));
  use('pptx',async()=>download('busan-cards-editable.pptx',await pptx(p)));
  use('backup-zip',()=>download('busan-project.zip',backupZip(p)));
  use('backup-json',()=>download('busan-project.json',JSON.stringify(p,null,2),'application/json'));
  readJson(apiPath('canva/status')).then(c=>{
    if(step!==3||!$('canva-action')||!c.configured)return;
    if(c.connected){$('canva-action').innerHTML=action('canva-import','계정으로 바로 가져오기');use('canva-import',canvaImport);}
    else $('canva-action').innerHTML='<a class="chip" href="'+html(apiPath('canva/connect').href)+'">Canva 계정 연결</a>';
  }).catch(()=>{});
}
document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>section(Number(b.dataset.step)));
for(const key of ['notice','links','captions'])$(key).oninput=e=>{p.input[key]=e.target.value;save();};
$('sample').onclick=()=>{p.input.notice=sample;inputs();save();status();};
$('poster').onchange=async e=>{if(!e.target.files.length)return;try{p.input.poster=await addImage(e.target.files[0]);inputs();save();}catch(err){status(err.message,true);}};
$('transcript').onchange=async e=>{if(!e.target.files.length)return;const file=e.target.files[0];if(file.size>1024*1024){status('1MB 이내 자막 파일을 선택해 주세요.',true);return;}p.input.captions=await file.text();inputs();save();};
$('backup').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{if(file.size>100*1024*1024)throw Error('100MB 이하 백업을 선택해 주세요.');const read=validate(await readProject(file));snapshot();p=read;activeLayer='';inputs();section(p.slides.length?2:0);status('프로젝트를 불러왔어요.');}
  catch(err){status(err.message,true);}finally{e.target.value='';}
};
$('analyze').onclick=analyze;
initProject();
