figma.showUI(__html__,{width:360,height:165});
function rgb(hex){
  const safe=/^#[0-9a-f]{6}$/i.test(hex)?hex:'#21372e';
  return {r:parseInt(safe.slice(1,3),16)/255,g:parseInt(safe.slice(3,5),16)/255,b:parseInt(safe.slice(5,7),16)/255};
}
async function chooseFont(layer,fonts){
  const heavy=layer.weight>=600;
  const families=[layer.font,'Pretendard Variable','Noto Sans KR','Noto Sans CJK KR','Malgun Gothic','Apple SD Gothic Neo','Arial','Inter'];
  const styles=heavy?['Bold','SemiBold','Medium','Regular']:['Regular','Book','Normal','Medium'];
  for(const family of families){
    for(const style of styles){
      const option=fonts.find(f=>f.family===family&&f.style.toLowerCase()===style.toLowerCase());
      if(!option)continue;
      try{await figma.loadFontAsync(option);return option;}catch{}
    }
  }
  const fallback={family:'Roboto',style:'Regular'};
  await figma.loadFontAsync(fallback);return fallback;
}
figma.ui.onmessage=async payload=>{
  const frames=[];
  const imageCache=new Map();
  const notes=new Set();
  try{
    const fonts=(await figma.listAvailableFontsAsync()).map(f=>f.fontName);
    const center=figma.viewport.center;
    for(const [index,card] of payload.slides.entries()){
      const frame=figma.createFrame();frames.push(frame);
      frame.name=String(index+1).padStart(2,'0')+' '+card.topic;
      frame.resize(1080,1350);
      frame.x=Math.round(center.x+(index%3)*1140-540);frame.y=Math.round(center.y+Math.floor(index/3)*1410-675);
      for(const layer of card.layers.slice(0,80)){
        let node;
        if(layer.type==='text'){
          const selected=await chooseFont(layer,fonts);
          if(selected.family!==layer.font)notes.add('일부 글꼴은 사용 가능한 글꼴로 바뀌었어요.');
          node=figma.createText();
          node.fontName=selected;
          node.fontSize=layer.size;
          node.characters=Array.isArray(layer.lines)?layer.lines.join('\n'):layer.value;
          node.lineHeight={unit:'PIXELS',value:layer.lineHeight||layer.size*1.26};
          node.textAlignHorizontal=String(layer.align||'left').toUpperCase();
          node.textAutoResize='HEIGHT';
          node.resize(layer.w,Math.max(1,node.height));
          node.fills=[{type:'SOLID',color:rgb(layer.color)}];
        }else if(layer.type==='shape'){
          node=figma.createRectangle();node.resize(layer.w,layer.h);node.fills=[{type:'SOLID',color:rgb(layer.color)}];
        }else if(layer.type==='image'&&payload.assets[layer.asset]){
          if(!imageCache.has(layer.asset)){
            const image=figma.createImage(new Uint8Array(payload.assets[layer.asset]));
            imageCache.set(layer.asset,{image,dimensions:await image.getSizeAsync()});
          }
          const {image,dimensions}=imageCache.get(layer.asset);
          const scale=Math.max(layer.w/dimensions.width,layer.h/dimensions.height)*(layer.zoom||1);
          const fw=layer.w/(scale*dimensions.width),fh=layer.h/(scale*dimensions.height);
          node=figma.createRectangle();node.resize(layer.w,layer.h);
          node.fills=[{type:'IMAGE',imageHash:image.hash,scaleMode:'CROP',imageTransform:[[fw,0,(1-fw)/2],[0,fh,(1-fh)/2]]}];
        }
        if(!node)continue;
        frame.appendChild(node);node.name=layer.name;node.x=layer.x;node.y=layer.y;
      }
    }
    figma.currentPage.selection=frames;figma.viewport.scrollAndZoomIntoView(frames);
    figma.ui.postMessage(frames.length+'장을 가져왔어요. '+[...notes].join(' '));
  }catch(e){
    for(const frame of frames)frame.remove();
    figma.ui.postMessage('가져오는 중 문제가 생겼어요. '+e.message);
  }
};
