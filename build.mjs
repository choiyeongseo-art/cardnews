import {cp,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';

await mkdir('dist/server',{recursive:true});
await mkdir('dist/pages',{recursive:true});
const pluginFiles=['manifest.json','code.js','ui.html','README.txt'];
const appFiles=(await readdir('public',{withFileTypes:true})).filter(x=>x.isFile()).map(x=>x.name);
const {zip}=await import('./public/exports.js');
const bundle=zip(Object.fromEntries(await Promise.all(pluginFiles.map(async name=>[name,new Uint8Array(await readFile('figma-plugin/'+name))]))));
await writeFile('public/figma-plugin.zip',Buffer.from(await bundle.arrayBuffer()));
await cp('public','dist/pages',{recursive:true});
const mime={'.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.xml':'text/xml','.zip':'application/zip'};
const assets=Object.fromEntries(await Promise.all([...appFiles,'figma-plugin.zip'].filter((v,i,a)=>a.indexOf(v)===i).map(async name=>{
  const type=mime[name.slice(name.lastIndexOf('.'))]||'application/octet-stream';
  return ['/'+name,{type,data:(await readFile('public/'+name)).toString('base64')}];
})));
const code=(await readFile('server-api.mjs','utf8')).replace(/\bexport /g,'');
const handler=`
const assets=${JSON.stringify(assets)};
export default { async fetch(request,env) {
  const answer=await api(request,env);
  if(answer)return answer;
  const url=new URL(request.url);
  const key=url.pathname==='/'?'/index.html':url.pathname;
  const file=assets[key];
  if(!file||!['GET','HEAD'].includes(request.method))return new Response('Not found',{status:404});
  const bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0));
  return new Response(request.method==='HEAD'?null:bytes,{headers:{'content-type':file.type,'x-content-type-options':'nosniff'}});
}};
`;
await writeFile('dist/server/index.js',code+'\n'+handler);
