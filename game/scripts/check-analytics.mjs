import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=html.match(/<script id="togi-analytics">([\s\S]*?)<\/script>/)?.[1];
assert.ok(code);
const path='/face-pottery-workshop/';
function boot({hostname='choi-seungpyo.github.io',protocol='https:',pathname=path,
  doNotTrack,globalPrivacyControl,prerendering=false}={}){
 const sent=[],scripts=[],handlers={};
 const window={};
 const document={prerendering,
  addEventListener(name,callback){handlers[name]=callback;},
  createElement(){return {setAttribute(k,v){this[k]=v;}};},
  head:{appendChild(script){scripts.push(script);}}
 };
 runInNewContext(code,{window,document,location:{hostname,protocol,pathname},
   navigator:{doNotTrack,globalPrivacyControl}});
 function load(){window.goatcounter.count=event=>sent.push({...event});scripts[0].onload();}
 return {window,sent,scripts,handlers,load};
}
test('production queues two separate visit metrics and events',()=>{
 const b=boot();
 assert.equal(b.scripts.length,1);
 assert.equal(b.scripts[0]['data-goatcounter'],'https://face-pottery-workshop.goatcounter.com/count');
 assert.equal(b.window.goatcounter.no_onload,true);
 b.window.togiTrack('workshop_start');
 b.window.togiTrack('not-allowed');
 assert.deepEqual(b.sent,[]);
 b.load();
 b.window.togiTrack('workshop_complete');
 assert.deepEqual(b.sent.map(({path,event,no_session})=>[path,event,no_session]),[
  [path,false,false],['page_load',true,true],
  ['workshop_start',true,true],['workshop_complete',true,true]
 ]);
 assert.ok(b.sent.every(v=>v.referrer===''));
});
test('local, unrelated, insecure and privacy opt-out contexts never load analytics',()=>{
 for(const opts of [{hostname:'localhost'},{pathname:'/elsewhere/'},{protocol:'http:'},
   {doNotTrack:'1'},{globalPrivacyControl:true}]){
  const b=boot(opts);assert.equal(b.scripts.length,0);assert.equal(b.window.togiTrack,undefined);
 }
});
test('prerender only records after activation and failures are harmless',()=>{
 const b=boot({prerendering:true});b.load();assert.equal(b.sent.length,0);
 b.handlers.prerenderingchange();assert.equal(b.sent.length,2);
 const f=boot();f.scripts[0].onerror();f.window.togiTrack('workshop_start');assert.equal(f.sent.length,0);
 b.window.goatcounter.count=()=>{throw Error('unavailable')};
 assert.doesNotThrow(()=>b.window.togiTrack('workshop_complete'));
});
