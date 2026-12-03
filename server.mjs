import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {api} from './server-api.mjs';

const root=fileURLToPath(new URL('./public/',import.meta.url));
const mime={'.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.xml':'text/xml','.zip':'application/zip'};
const port=Number(process.env.PORT||4177);
const server=createServer(async(incoming,outgoing)=>{
  try{
    const url=new URL(incoming.url,'http://127.0.0.1:'+port);
    const headers=new Headers(incoming.headers);
    const body=incoming.method==='POST'?Readable.toWeb(incoming):undefined;
    const response=await api(new Request(url,{method:incoming.method,headers,body,...(body?{duplex:'half'}:{})}),process.env);
    if(response){
      outgoing.statusCode=response.status;
      for(const [k,v] of response.headers)if(k!=='set-cookie')outgoing.setHeader(k,v);
      const cookies=response.headers.getSetCookie();if(cookies.length)outgoing.setHeader('set-cookie',cookies);
      outgoing.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const target=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!target.startsWith(root.endsWith(sep)?root:root+sep)){outgoing.writeHead(404).end();return;}
    const content=await readFile(target);
    outgoing.writeHead(200,{'content-type':mime[extname(target)]||'application/octet-stream'}).end(content);
  }catch(e){
    outgoing.writeHead(e.code==='ENOENT'||e.code==='EISDIR'?404:500,{'content-type':'text/plain; charset=utf-8'}).end('페이지를 열 수 없어요.');
  }
});
server.listen(port,'127.0.0.1',()=>console.log('Busan Fandom Studio: http://127.0.0.1:'+port+'/'));
