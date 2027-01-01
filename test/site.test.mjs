import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,relative,resolve,dirname} from 'node:path';
const app=fileURLToPath(new URL('../app/',import.meta.url));
const read=file=>readFileSync(file,'utf8');

test('each screen has an accessible name and local navigation works',()=>{
  for(const page of ['index.html','desk/index.html','audit/index.html']){
    const filename=join(app,page),html=read(filename);
    assert.equal(html.match(/<h1[ >]/g)?.length,1);
    assert.ok(html.includes('Skip to '));
    assert.match(html,/<meta name="viewport"/);
    assert.match(html,/<html lang="en"/);
    const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(ids).size,ids.length);
    for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){
      const url=m[1];
      if(url.startsWith('https:'))continue;
      assert.ok(!url.startsWith('//'));
      const [loc,anchor]=url.split('#');
      const path=loc.split('?')[0];
      let file=path?resolve(dirname(filename),path):filename;
      assert.ok(!relative(app,file).startsWith('..'));
      if(!existsSync(file)&&file.includes('evidence'))file=join(app,'..','evidence',file.split(/[/\\]/).at(-1));
      assert.ok(existsSync(file),'Missing dependency '+url);
      if(statSync(file).isDirectory())file=join(file,'index.html');
      assert.ok(existsSync(file));
      if(anchor)assert.ok(read(file).includes('id="'+anchor+'"'),url);
    }
  }
});
test('the distributable contains no account references or external runtime imports',()=>{
  const inspect=dir=>{
    for(const name of readdirSync(dir)){
      const f=join(dir,name);
      if(statSync(f).isDirectory()){inspect(f);continue}
      if(!/\.(m?js|css|html|json|svg)$/.test(name))continue;
      const source=read(f);
      assert.doesNotMatch(source,/@gmail\.com|github_pat_|BEGIN PRIVATE KEY|bearer [a-z0-9_-]{18,}/i);
      if(name.endsWith('.html')){
        assert.doesNotMatch(source,/<script[^>]+src="https?:|<iframe|<form\b/i);
      }
    }
  };
  inspect(app);
});
