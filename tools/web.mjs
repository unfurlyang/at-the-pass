// Build an allowlisted static directory or run a local, read-only preview.
import {copyFileSync,existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {join,extname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url)),app=join(root,'app');
const MIME={'.html':'text/html','.txt':'text/plain','.css':'text/css','.mjs':'text/javascript',
  '.js':'text/javascript','.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json',
  '.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const dir=join(app,'evidence');
mkdirSync(dir,{recursive:true});
for(const name of ['baseline','after','challenge','heldout']){
  const filename=name+'.json';
  const source=readFileSync(join(root,'evidence',filename));
  if(!JSON.parse(source))throw new Error('Missing evidence');
  writeFileSync(join(dir,filename),source);
}
const target=join(root,'artifacts','site'),entries=new Map();
function collect(from){
  for(const file of readdirSync(from,{withFileTypes:true})){
    if(file.name.startsWith('.'))continue;
    const path=join(from,file.name);
    if(file.isDirectory()){collect(path);continue}
    const type=MIME[extname(file.name)];
    if(!file.isFile()||!type)throw new Error('Unexpected web file '+file.name);
    const name=relative(app,path).replaceAll('\\','/');
    entries.set('/'+name,{path,type});
  }
}
collect(app);
if(process.argv.includes('--build')){
  if(existsSync(target)){
    const review=(dir)=>{
      for(const file of readdirSync(dir,{withFileTypes:true})){
        const path=join(dir,file.name);
        if(file.isDirectory())review(path);
        else if(!file.isFile()||!entries.has('/'+relative(target,path).replaceAll('\\','/')))
          throw new Error('Unrecognized build artifact. Use a clean artifacts/site directory.');
      }
    };
    review(target);
  }
  for(const [name,{path}] of entries){
    const dst=join(target,name);
    mkdirSync(join(dst,'..'),{recursive:true});
    copyFileSync(path,dst);
  }
  console.log('Built '+entries.size+' static files in artifacts/site');
}
if(!process.argv.includes('--build')&&!process.argv.includes('--evidence')){
  const port=Number(process.env.PORT||4318);
  if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT.');
  const server=createServer((req,res)=>{
    const path=(req.url||'').split('?')[0];
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
    if(entries.has(path+'/index.html')){
      res.writeHead(301,{Location:path+'/'});res.end();return;
    }
    const item=entries.get(path.endsWith('/')?path+'index.html':path);
    if(!item){res.writeHead(404);res.end('Page not found');return}
    res.writeHead(200,{'Content-Type':item.type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});
    res.end(req.method==='HEAD'?undefined:readFileSync(item.path));
  });
  server.listen(port,'127.0.0.1',()=>console.log('Local http://127.0.0.1:'+port+'/'));
}
