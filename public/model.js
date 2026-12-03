export const W = 1080;
export const H = 1350;
export const font = 'Malgun Gothic';
export const fields = [
  ['name','작품·행사명','행사명|작품명|아티스트명|팝업명|전시명'],
  ['period','행사 기간','행사 기간|운영 기간|기간|일정'],
  ['venue','행사 장소·층수','행사 장소|장소|위치|개최 장소'],
  ['concept','콘셉트·포토존','콘셉트|컨셉|세계관|포토존|볼거리|행사 소개'],
  ['booking','예약 오픈·방문 팁','사전 예약|사전예약|예약 오픈|예약 일정|예약|방문 팁'],
  ['bookingUrl','공식 예약 URL','예약 링크|예약 URL|공식 예약처'],
  ['queue','현장 대기·입장','현장 대기|현장 웨이팅|웨이팅|대기 등록|입장 방법|입장 방식'],
  ['hours','운영시간·입장 마감','운영 시간|운영시간|영업시간|관람 시간|입장 마감'],
  ['goods','굿즈·가격','굿즈|MD|상품|판매 품목|한정 굿즈'],
  ['limit','구매 수량 제한','구매 수량 제한|구매 제한|수량 제한|구매 가능 수량'],
  ['bonus','방문·구매 특전','방문 특전|입장 특전|구매 특전|특전|증정품|SNS 인증|이벤트'],
  ['draw','럭키드로우','럭키 드로우|럭키드로우|뽑기'],
  ['route','역 출구·도보 경로','역 출구|교통|오시는 길|도보 경로|지하철'],
  ['spots','인근 덕질 스팟','주변 덕질 스팟|인근 덕질 스팟|연계 코스|주변 코스']
];
export const sample = `[편집 체험용 가상 행사]
행사명: 달빛 우체국 팝업 (가상)
행사 기간: 12월 18일~12월 27일
장소: 부산 서면 가상 전시장 2층
콘셉트: 달빛 아래 편지를 보내는 우체국 테마
포토존: 대형 우체통과 편지 배경
사전예약: 12월 10일 오후 8시 오픈
현장 대기: 1층 입구에서 번호표 발급
운영시간: 11:00~20:00, 입장 마감 19:30
굿즈: 편지 스티커 5,000원 · 키링 12,000원
구매 수량 제한: 키링 1인 2개
방문 특전: 방문 시 엽서 1장, 소진 시 종료
구매 특전: 30,000원 이상 구매 시 포토카드 1장 (랜덤)
럭키드로우: 50,000원 이상 구매 시 1회
역 출구: 체험용 예시이므로 방문 정보 없음`;
export const themes = {ink:'#21372e',green:'#275343',light:'#e7f3ea',pink:'#f6dce7',gray:'#f3f4f3'};
export const uid = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
export const safeURL = raw => {
  try { const url = new URL(raw); return ['https:','http:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''; } catch { return ''; }
};
export function extract(sources) {
  const evidence = Object.fromEntries(fields.map(([key]) => [key, []]));
  for (const [index, src] of sources.entries()) {
    let stamp = '';
    for (const original of (src.text || '').split(/\n/)) {
      const line = original.trim().replace(/^[\s•●◆▶✔✓*#>\-]+/u,'').replace(/\*\*/g,'');
      if (!line) continue;
      if (/\d\d:\d\d(?:[.,]\d+)?\s+-->/.test(line)) { stamp = line.split(' -->')[0].split(/[.,]/)[0]; continue; }
      for (const [key,,labels] of fields) {
        const prefixed = line.match(new RegExp('^(?:\\[|【)?(?:'+labels+')(?:\\]|】)?\\s*[:：|–-]\\s*(.+)$','iu'));
        const heading = line.match(new RegExp('^(?:\\[|【)?(?:'+labels+')(?:\\]|】)?\\s+(.+)$','iu'));
        const sentence = line.length < 500 && ({
          period:/\d{1,2}\s*월\s*\d{1,2}\s*일.{0,60}(?:까지|~|～).{0,20}(?:운영|열린|개최|진행)|(?:운영|개최)\s*기간.{0,35}\d/,
          venue:/(?:부산|서면|센텀시티|남포).{0,50}(?:층|홀|백화점|전시장|몰|타워).{0,25}(?:에서|에 위치)/,
          booking:/(?:사전\s*예약|예매).{0,60}(?:오픈|시작|가능)/,
          queue:/(?:현장 대기|웨이팅).{0,55}(?:등록|번호표|캐치테이블|접수)/,
          hours:/(?:운영시간|운영 시간|입장 마감).{0,25}\d{1,2}:\d{2}/,
          limit:/(?:1인|인당|계정당).{0,16}\d+\s*(?:개|점|장)/,
          goods:/(?:굿즈|키링|아크릴|스티커|포토카드).{0,55}[\d,]+\s*원/,
          bonus:/(?:특전|증정|포토카드|엽서).{0,65}(?:증정|랜덤|소진|제공)|(?:구매 시|방문 시).{0,65}(?:증정|제공)/,
          draw:/럭키\s*드로우.{0,60}(?:참여|구매|회|진행)/,
          route:/\d+\s*번\s*출구.{0,30}도보\s*\d+\s*분/,
        })[key]?.test(line);
        const value = (prefixed?.[1] || heading?.[1] || (sentence ? line : '')).trim();
        if (value && value.length < 650 && !evidence[key].some(e => e.index === index && e.value === value)) evidence[key].push({index,value,stamp});
      }
    }
    if (!evidence.name.some(e=>e.index===index) && src.title && !['notice','transcript','guide'].includes(src.kind)) {
      const value=src.title.match(/「([^」]+)」/)?.[1] || src.title.split(/\s[|:]\s/)[0];
      evidence.name.push({index,value,stamp:''});
    }
  }
  const rank = {'official':3,'notice':2,'article':1,'youtube':1,'transcript':1};
  const info = {};
  for (const [key] of fields) {
    const group = evidence[key];
    const ranked = [...group].sort((a,b) => (rank[sources[b.index].kind]||0) - (rank[sources[a.index].kind]||0) || (Date.parse(sources[b.index].date)||0) - (Date.parse(sources[a.index].date)||0));
    const selection = ranked[0] ? ranked.filter(x=>x.index===ranked[0].index) : [];
    const multi = ['concept','goods','bonus','draw','queue','hours','route','spots','limit','booking'].includes(key);
    info[key] = (multi ? selection.slice(0,6).map(x=>x.value).join('\n') : selection[0]?.value) || '';
  }
  return {info,evidence};
}
const localPlaces=[
  {
    match:/삼정\s*타워|중앙대로\s*672/,
    route:['삼정타워 공식 교통 안내','https://samjungtower.com/main/13','서면역 2번 출구에서 삼정타워로 이동'],
    spots:['애니플러스 공식 매장 안내','https://shop.aniplustv.com/offline-shop','같은 건물 9층 애니플러스 부산 서면점'],
    sameEvent:/애니\s*플러스|(?:^|\s)9\s*층/
  },
  {
    match:/롯데\s*백화점\s*부산\s*본점|가야대로\s*772/,
    route:['비짓부산 롯데백화점 부산본점 안내','https://www.visitbusan.net/kr/index.do?lang_cd=ko&menuCd=DOM_000000201003001000&uc_seq=541','서면역 지하 연결통로에서 백화점 입구까지 도보 3분'],
    spots:['애니메이트 공식 부산점 안내','https://www.animate.co.jp/en/shop/busan/','같은 건물 지하 1층 애니메이트 부산점'],
    sameEvent:/애니\s*메이트/
  }
];
export function localRouteHints(venue){
  const place=localPlaces.find(p=>p.match.test(venue||''));
  if(!place)return [];
  return ['route','spots'].filter(key=>key==='route'||!place.sameEvent.test(venue)).map(key=>{
    const [title,url,value]=place[key];
    return {key,title,url,value};
  });
}
const text = (name,value,x,y,w,size,color=themes.ink,weight=400) => ({id:uid(),type:'text',name,value,x,y,w,size,color,weight,font,align:'left'});
const rect = (name,x,y,w,h,color) => ({id:uid(),type:'shape',name,x,y,w,h,color});
const split = value => String(value||'').split(/\n/).map(s=>s.trim()).filter(Boolean);
const labeled = (label,v) => v ? split(v).map((x,i) => i ? x : label+'  '+x) : [];
export function slideCopy(info, count) {
  const i = info;
  const title = i.name || '행사명 입력';
  const cover = ['표지','부산, '+title+(title.length<21?'\n덕질 일정 챙겨!':''),[i.period,i.venue,...split(i.route || i.spots).slice(0,1)].filter(Boolean),'공식 포스터가 있으면 오른쪽 아래에 배치. 기간과 장소는 헤드라인 바로 아래에 표시.'];
  const overview = ['행사 개요','여기서 뭐 하고 놀까?',split(i.concept).slice(0,3),'포토존이나 콘셉트 이미지가 있으면 사용. 주요 볼거리를 짧은 줄로 배치.'];
  const entry = ['예약·입장','예약부터 체크!',[...labeled('예약',i.booking),...labeled('현장 대기',i.queue),...labeled('운영',i.hours)],'예약 날짜와 시각이 첫 줄에 오도록 배치. 대기 방식과 입장 마감은 다음 줄.'];
  const goods = ['굿즈·MD','장바구니 열기 전 체크',[...split(i.goods),...labeled('구매 제한',i.limit)],'굿즈 사진과 가격을 가까이 배치. 수량 제한은 작아도 읽기 쉽게 표시.'];
  const bonus = ['특전·이벤트','특전 조건 저장각!',[...split(i.bonus),...(count===8 ? [] : labeled('럭키드로우',i.draw))],'연분홍 바탕으로 특전 카드 강조. 구매 금액, 증정품, 랜덤·소진 조건을 함께 표시.'];
  const draw = ['럭키드로우','럭키드로우도 챙겨!',split(i.draw),'참여 금액과 횟수를 큰 글씨로 표시.'];
  const route = ['부산 덕질 동선','부산 덕질 동선, 이대로',[...labeled('행사장',i.venue),...split(i.route),...split(i.spots).slice(0,2)],'역 출구부터 행사장, 다음 스팟 순으로 표시. 지도 캡처는 사용 권한 확인 후 추가.'];
  const cta = ['저장·공유','덕질 메이트 소환!',[i.booking&&'예약 시간과 예약 화면 챙기기',i.hours&&'입장 마감 다시 확인하기',(i.bonus||i.draw)&&'특전 수령 조건 확인하기',i.route&&'역 출구와 입구 위치 확인하기','저장해 두고 당일에 꺼내자. 같이 갈 덕질 메이트도 태그!'].filter(Boolean),'저장과 친구 태그 문구가 가장 먼저 보이도록 연녹색 여백과 굵은 글씨를 사용.'];
  if(count===6){cover[2].push(...overview[2].slice(0,1));return [cover,entry,goods,bonus,route,cta];}
  return [cover,overview,entry,goods,bonus,...(count===8?[draw]:[]),route,cta];
}
const alternateHeadlines={
  '표지':['부산 덕질 일정\n{행사명}','{행사명}\n부산 방문 전 저장!'],
  '행사 개요':['이번 팝업, 뭐가 있냐면','현장 볼거리 한눈에'],
  '예약·입장':['예약 시간부터 찜!','입장 전에 이건 보고 가자'],
  '굿즈·MD':['굿즈 정리해 왔어요','사고 싶은 굿즈부터 체크'],
  '특전·이벤트':['특전, 조건까지 챙겨!','결제 전에 특전 확인!'],
  '럭키드로우':['럭키드로우 참여 전에','럭키드로우 체크리스트'],
  '부산 덕질 동선':['덕질 원정 동선 저장!','행사장 가는 길 모아보기'],
  '저장·공유':['같이 갈 메이트 태그!','당일에 다시 볼 카드']
};
export function headlineVariant(topic,info,index,original){
  const next=alternateHeadlines[topic]?.[(index-1)%2];
  return next ? next.replace('{행사명}',info.name) : original;
}
export function newSlides(info,count,poster) {
  return slideCopy(info,count).map(([topic,headline,lines,guide],index) => {
    const cover = index===0;
    const accent = topic==='특전·이벤트' || topic==='럭키드로우' ? themes.pink : themes.light;
    const slides = [
      rect('캔버스 배경',0,0,W,H,'#ffffff'),
      rect('포인트 배경',0,0,W,cover?430:320,accent),
      text('주제',topic,76,74,900,38,themes.green,700),
      text('메인 카피',headline,76,145,928,cover?69:65,themes.ink,700),
      ...lines.slice(0,8).map((line,k)=>text('본문 '+(k+1),line,80,(cover?476:371)+k*100,920,cover?38:35)),
    ];
    if(cover && poster) slides.splice(2,0,{id:uid(),type:'image',name:'포스터',asset:poster,x:620,y:835,w:365,h:412,zoom:1});
    return {id:uid(),topic,guide,layers:slides};
  });
}
export function caption(info) {
  const list = [info.period,info.venue,info.booking&&'예약 '+info.booking,info.bookingUrl,info.hours&&'운영 '+info.hours,info.bonus&&'특전 '+info.bonus].filter(Boolean);
  return ['부산 '+(info.name||'덕질 일정')+' 🎟️', ...list,'저장해 두고 당일에 꺼내자. 같이 갈 덕질 메이트도 태그!', '#부산팝업 #부산전시 #부산덕질'].join('\n\n');
}
export function wrap(ctx,text,maxWidth) {
  return String(text).split('\n').flatMap(paragraph => {
    if (!paragraph) return [''];
    const pieces = paragraph.match(/\S+\s*|\s+/gu) || [];
    const lines = [];
    let line = '';
    for (const piece of pieces) {
      if (ctx.measureText(line+piece.trimEnd()).width<=maxWidth) {line+=piece;continue;}
      if (line) {lines.push(line.trimEnd());line='';}
      for (const char of Array.from(piece.trimEnd())) {
        if (line && ctx.measureText(line+char).width>maxWidth) {lines.push(line.trimEnd());line='';}
        line+=char;
      }
      if (/\s$/.test(piece)) line+=' ';
    }
    if (line) lines.push(line.trimEnd());
    return lines;
  });
}
export const layoutFont = l => l.weight+' '+l.size+'px "'+l.font+'", "Malgun Gothic", sans-serif';
export const stepHeight = l => l.size*1.26;
export async function draw(canvas,slide,assets) {
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');
  const warnings=[];
  const bounds=[];
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,W,H);
  const imageLayers=await Promise.all(slide.layers.map(l=>l.type==='image' && assets[l.asset]?new Promise(resolve=>{
    const img=new Image();
    img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=assets[l.asset].data;
  }):null));
  slide.layers.forEach((layer,index) => {
    const {type,x,y,w,h,color} = layer;
    if(type==='text'){
      ctx.font=layoutFont(layer);ctx.fillStyle=color;ctx.textBaseline='top';ctx.textAlign=layer.align;
      const tx=x+(layer.align==='center'?w/2:layer.align==='right'?w:0);
      const lines=wrap(ctx,layer.value,w);
      const height=lines.length*stepHeight(layer);
      if(x<0||y<0||x+w>W||y+height>H)warnings.push(layer.name+' 위치 또는 줄바꿈');
      if(layer.value.trim()){
        if(bounds.some(b=>x<b.x+b.w && x+w>b.x && y<b.y+b.h && y+height>b.y))warnings.push(layer.name+' 텍스트 겹침');
        bounds.push({x,y,w,h:height});
      }
      lines.forEach((line,n)=>ctx.fillText(line,tx,y+n*stepHeight(layer)));
    } else if(type==='shape') {
      ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
    } else if(imageLayers[index]) {
      const img=imageLayers[index];
      const scale=Math.max(w/img.width,h/img.height)*(layer.zoom||1);
      const sw=w/scale,sh=h/scale;
      ctx.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,x,y,w,h);
    }
  });
  return warnings;
}
