const header={'content-type':'application/json; charset=utf-8','cache-control':'no-store'};
const respond=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:header});
const htmlEsc=value=>value.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi,k=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"})[k]||(()=>{const n=k[2]==='x'?parseInt(k.slice(3,-1),16):parseInt(k.slice(2,-1),10);return n<=0x10ffff?String.fromCodePoint(n):'';})());
const videoHosts=new Set(['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com']);
const videoId=u=>u.hostname==='youtu.be'?u.pathname.split('/')[1]:u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1];
const meta=(html,key)=>[...html.matchAll(/<meta\b[^>]+>/gi)].map(m=>Object.fromEntries([...m[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(x=>[x[1],htmlEsc(x[2]??x[3])]))).find(x=>x.property===key||x.name===key||x.itemprop===key)?.content||'';
async function getText(url,fetcher,options={}){
  const response=await fetcher(url,{signal:AbortSignal.timeout(10000),redirect:'error',...options});
  if(!response.ok)throw Error('원문 요청 실패 ('+response.status+')');
  const reader=response.body?.getReader();
  if(!reader)return '';
  const dec=new TextDecoder();
  let result='',total=0;
  try{
    while(total<3500000){
      const {value,done}=await reader.read();if(done)break;
      result+=dec.decode(value,{stream:true});total+=value.byteLength;
    }
    return result+dec.decode();
  }finally{await reader.cancel().catch(()=>{});}
}
export function parsePlayer(html){
  const start=html.match(/(?:var\s+)?ytInitialPlayerResponse\s*=\s*(\{)/);
  if(!start)return {};
  const at=start.index+start[0].length-1;
  let depth=0,quoted=false,escaped=false;
  for(let i=at;i<html.length;i++){
    const c=html[i];
    if(quoted){
      if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;
    }else if(c==='"')quoted=true;
    else if(c==='{')depth++;
    else if(c==='}' && --depth===0){
      try{return JSON.parse(html.slice(at,i+1));}catch{return {};}
    }
  }
  return {};
}
const fmtSeconds=value=>{
  const seconds=Math.max(0,Math.floor(value));
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,'0')).join(':');
};
async function youtube(url,fetcher){
  const id=videoId(url);
  if(!/^[\w-]{11}$/.test(id||''))throw Error('유효한 YouTube 영상 링크를 입력해 주세요.');
  const canonical='https://www.youtube.com/watch?v='+id;
  const html=await getText(canonical,fetcher,{headers:{'accept-language':'ko-KR,ko;q=0.9,en;q=0.5'}});
  const data=parsePlayer(html);
  const video=data.videoDetails||{};
  const micro=data.microformat?.playerMicroformatRenderer||{};
  const title=video.title||meta(html,'og:title');
  const description=video.shortDescription||meta(html,'og:description');
  if(!title||(!description&&!video.videoId))throw Error('유튜브 영상 정보를 가져오지 못했어요.');
  const tracks=data.captions?.playerCaptionsTracklistRenderer?.captionTracks||[];
  const track=tracks.find(t=>t.languageCode==='ko'&&t.kind!=='asr')||tracks.find(t=>t.languageCode==='ko')||tracks.find(t=>t.kind!=='asr')||tracks[0];
  let captions='';
  if(track?.baseUrl){
    try{
      const sub=new URL(track.baseUrl);
      if(sub.protocol==='https:'&&sub.hostname==='www.youtube.com'&&sub.pathname==='/api/timedtext'){
        sub.searchParams.set('fmt','json3');
        const json=JSON.parse(await getText(sub.href,fetcher));
        captions=(json.events||[]).filter(e=>e.segs?.length).map(e=>{
          const t=e.tStartMs/1000;
          return fmtSeconds(t)+' --> '+fmtSeconds(t+(e.dDurationMs||1000)/1000)+'\n'+e.segs.map(x=>x.utf8).join('').trim();
        }).join('\n\n');
      }
    }catch{}
  }
  return {kind:'youtube',title,date:micro.publishDate||meta(html,'datePublished'),url:canonical,text:[description,captions].filter(Boolean).join('\n\n').slice(0,50000),note:captions?'영상 설명 및 확보한 자막':'영상 설명만 확보 · 자막을 직접 추가할 수 있어요.'};
}
const deniedHost=host=>!host.includes('.')||host.startsWith('[')||/^\d[\d.]*$/.test(host)||/\.(?:local|internal|localhost|test|invalid|onion|lan)$/i.test(host);
const directPublishers=new Set(['www.busan.go.kr','www.visitbusan.net','www.newsis.com','www.yna.co.kr','news.kbs.co.kr','www.busan.com','www.kookje.co.kr']);
async function publisherArticle(url,fetcher){
  const html=await getText(url.href,fetcher,{headers:{accept:'text/html','accept-language':'ko-KR,ko;q=0.9'}});
  const cleaned=html.replace(/<(script|style|svg|nav|footer|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const section=cleaned.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]||
    cleaned.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
  if(!section)throw Error('기사 본문을 찾지 못했어요.');
  const content=htmlEsc(section.replace(/<\/?(?:p|li|div|h[1-6]|br|tr)\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,' '));
  const text=content.split('\n').map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n');
  if(text.length<120)throw Error('기사 내용이 충분하지 않아요.');
  const title=meta(html,'og:title')||htmlEsc(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||url.hostname);
  return {kind:'article',title:title.trim().slice(0,210),url:url.href,date:meta(html,'article:published_time')||meta(html,'datePublished'),text:text.slice(0,45000),note:'공개 웹페이지 본문 · 공식 출처 여부를 확인해 주세요.'};
}
export async function readArticle(url,fetcher=fetch){
  const raw=await getText('https://r.jina.ai/'+url.href,fetcher,{headers:{accept:'application/json','X-Timeout':'8'}});
  let data;
  try{data=JSON.parse(raw).data;}catch{}
  if(!data){
    data={title:raw.match(/^Title:\s*(.+)/m)?.[1],publishedTime:raw.match(/^Published Time:\s*(.+)/m)?.[1],content:raw.split('Markdown Content:')[1]};
  }
  const text=data?.content?.trim();
  if(!text||/^warning:/i.test(text)||/^(?:access denied|just a moment|sign in)$/i.test(data.title||''))throw Error('기사 본문을 가져오지 못했어요.');
  return {kind:'article',title:String(data.title||url.hostname).slice(0,210),url:url.href,date:data.publishedTime||'',text:text.slice(0,45000),note:'원문을 확인하고 공식 출처 여부를 선택해 주세요.'};
}
export async function getSource(value,fetcher=fetch){
  const url=new URL(value);
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port||deniedHost(url.hostname))throw Error('공개 기사 또는 YouTube 주소를 입력해 주세요.');
  if(videoHosts.has(url.hostname))return youtube(url,fetcher);
  if(url.protocol==='https:'&&directPublishers.has(url.hostname))return Promise.any([publisherArticle(url,fetcher),readArticle(url,fetcher)]);
  return readArticle(url,fetcher);
}

const enc=new TextEncoder();
const dec=new TextDecoder();
const b64=data=>btoa(String.fromCharCode(...new Uint8Array(data))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const cfg=env=>env.CANVA_CLIENT_ID&&env.CANVA_CLIENT_SECRET;
const cookie=(name,value,tls,ttl)=>name+'='+value+'; Path=/api/canva; HttpOnly; SameSite=Lax; Max-Age='+ttl+(tls?'; Secure':'');
const getCookie=(rq,name)=>(rq.headers.get('cookie')||'').split(/;\s*/).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';
const canvaKey=async secret=>crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode(secret)),'AES-GCM',false,['encrypt','decrypt']);
async function seal(data,secret){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},await canvaKey(secret),enc.encode(JSON.stringify(data)));
  return b64(iv)+'.'+b64(ciphertext);
}
async function unseal(value,secret){
  try{
    const [iv,ciphertext]=value.split('.').map(un64);
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv},await canvaKey(secret),ciphertext);
    return JSON.parse(dec.decode(data));
  }catch{return null;}
}
async function canva(rq,url,env){
  const tail=url.pathname.split('/').at(-1);
  if(tail==='status')return respond({configured:!!cfg(env),connected:!!(cfg(env)&&await unseal(getCookie(rq,'busan_canva'),env.CANVA_CLIENT_SECRET))});
  if(!cfg(env))return respond({error:'Canva 연동이 설정되지 않았어요. PPTX를 올려서 편집할 수 있어요.'},503);
  const secret=env.CANVA_CLIENT_SECRET,tls=url.protocol==='https:';
  const redirect=env.CANVA_REDIRECT_URI||url.origin+'/api/canva/callback';
  if(tail==='connect'){
    const verifier=b64(crypto.getRandomValues(new Uint8Array(48))),state=b64(crypto.getRandomValues(new Uint8Array(18)));
    const challenge=b64(await crypto.subtle.digest('SHA-256',enc.encode(verifier)));
    const params=new URLSearchParams({client_id:env.CANVA_CLIENT_ID,redirect_uri:redirect,response_type:'code',scope:'design:content:write',state,code_challenge:challenge,code_challenge_method:'S256'});
    return new Response(null,{status:302,headers:{location:'https://www.canva.com/api/oauth/authorize?'+params,'set-cookie':cookie('busan_oauth',await seal({state,verifier,expires:Date.now()+600000},secret),tls,600)}});
  }
  if(tail==='callback'){
    const saved=await unseal(getCookie(rq,'busan_oauth'),secret);
    const code=url.searchParams.get('code');
    if(!saved||saved.expires<Date.now()||saved.state!==url.searchParams.get('state')||!code)return respond({error:'Canva 연결을 다시 시작해 주세요.'},400);
    const form=new URLSearchParams({grant_type:'authorization_code',code,code_verifier:saved.verifier,redirect_uri:redirect});
    const token=await fetch('https://api.canva.com/rest/v1/oauth/token',{method:'POST',headers:{authorization:'Basic '+btoa(env.CANVA_CLIENT_ID+':'+secret),'content-type':'application/x-www-form-urlencoded'},body:form});
    const data=await token.json();
    if(!token.ok||!data.access_token)return respond({error:'Canva 인증을 완료하지 못했어요.'},400);
    const headers=new Headers({location:'/?canva=connected'});
    headers.append('set-cookie',cookie('busan_oauth','',tls,0));
    headers.append('set-cookie',cookie('busan_canva',await seal({token:data.access_token,expires:Date.now()+data.expires_in*1000},secret),tls,data.expires_in));
    return new Response(null,{status:302,headers});
  }
  const saved=await unseal(getCookie(rq,'busan_canva'),secret);
  if(!saved||saved.expires<Date.now())return respond({error:'Canva 계정을 다시 연결해 주세요.'},401);
  const auth={authorization:'Bearer '+saved.token};
  if(tail==='import'&&rq.method==='POST'){
    if(rq.headers.get('origin')!==url.origin)return respond({error:'같은 사이트에서 다시 시도해 주세요.'},403);
    const body=await rq.arrayBuffer();
    if(body.byteLength>15*1024*1024)return respond({error:'파일이 커서 직접 업로드가 필요해요.'},413);
    const ret=await fetch('https://api.canva.com/rest/v1/imports',{method:'POST',headers:{...auth,'content-type':'application/octet-stream','Import-Metadata':JSON.stringify({title_base64:btoa('Busan Cards')})},body});
    return respond(await ret.json(),ret.status);
  }
  if(tail==='job'){
    const id=url.searchParams.get('id');
    if(!/^[\w-]{1,100}$/.test(id||''))return respond({error:'잘못된 작업 ID예요.'},400);
    const ret=await fetch('https://api.canva.com/rest/v1/imports/'+id,{headers:auth});
    return respond(await ret.json(),ret.status);
  }
  return respond({error:'지원하지 않는 기능이에요.'},404);
}
export async function api(request,env={}) {
  const url=new URL(request.url);
  try{
    if(url.pathname==='/api/source'&&request.method==='GET')return respond(await getSource(url.searchParams.get('url')));
    if(url.pathname.startsWith('/api/canva/'))return await canva(request,url,env);
  }catch(e){
    const note=url.pathname.startsWith('/api/canva')?'Canva 연결을 완료하지 못했어요. PPTX 다운로드를 이용해 주세요.':'원문을 가져오지 못했어요. 공지 본문이나 자막을 직접 추가해 주세요.';
    return respond({error:note},422);
  }
  return null;
}
