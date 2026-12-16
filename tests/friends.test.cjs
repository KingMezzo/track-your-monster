const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../friends.js'),'utf8');
const id='aaaaaaaaaaaaaaa',source='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const row={key:'catalog:original',catalogId:'original',name:'Original',rating:4,tags:['Fruchtig']};
function setup({publication,consented=false,barcodes=[]}={}){
  const events={},timers=new Map(),storage=new Map([['monsterTracker.publishDevice.v1',source]]),calls=[];
  if(consented)storage.set('monsterTracker.publishConsent.v1',JSON.stringify({['https://private.test:'+id]:true}));
  let entries=[row],fail=false,delay=null;const reviews=[];
  let pub=publication||{revision:0,source:'',shared:false,shareReviews:false,entries:[]};
  const data=()=>structuredClone({barcodeReviews:reviews,self:{id},friends:[],incoming:[],outgoing:[],blocks:[],publication:pub});
  const account={state:{phase:'ready',member:{id}},refresh:async()=>{},social:async body=>{
    calls.push(body);
    if(delay)return delay;
    if(fail)throw {kind:'network'};
    if(!body)return data();
    if(body.action==='barcode-submit'){reviews.push({...body,barcode:body.barcode.padStart(14,'0'),status:'pending'});return {status:'pending'};}
    if(body.action==='publish'){pub={revision:pub.revision+1,source:body.source,shared:true,shareReviews:body.shareReviews,entries:body.entries};return {publication:structuredClone(pub)};}
    if(body.action==='revoke'){pub={...pub,shared:false,source:'',entries:[],revision:pub.revision+1};return {publication:structuredClone(pub)};}
  }};
  const window={MonsterConfig:{apiBase:'https://private.test'},MonsterAccount:account,MonsterCollection:{barcodeEntries:()=>barcodes,sharedEntries:()=>structuredClone(entries)},dispatchEvent(){},addEventListener:(name,fn)=>events[name]=fn};
  let timer=0;
  vm.runInNewContext(code,{window,document:{addEventListener(){},hidden:false},crypto:{randomUUID:()=>source},CustomEvent:class{},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},setTimeout:fn=>{timers.set(++timer,fn);return timer;},clearTimeout:n=>timers.delete(n)});
  const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
  return {api:window.MonsterFriends,account,events,calls,storage,flush,
    async login(){events['monster:account']();await flush();},
    async tick(){const work=[...timers.values()];timers.clear();for(const f of work)await f();await flush();},
    set entries(v){entries=v;},set fail(v){fail=v;},set delay(v){delay=v;},get data(){return data();}};
}
test('opening an account never publishes without consent; revoked sharing stays stopped',async()=>{
  const s=setup();await s.login();await s.tick();assert.equal(s.calls.filter(Boolean).length,0);
  await s.api.publish(true);assert.equal(s.data.publication.shared,true);
  await s.api.perform({action:'revoke',revision:1});s.entries=[{...row,rating:5}];s.events['monster:collection']();await s.tick();
  assert.equal(s.calls.filter(x=>x?.action==='publish').length,1);
});
test('only the confirmed source updates sharing; private-only changes do not publish',async()=>{
  const s=setup({consented:true,publication:{revision:1,source,shared:true,shareReviews:false,entries:[{key:row.key,catalogId:row.catalogId,name:row.name}]}});
  await s.login();s.entries=[{...row,rating:5,tags:['Süß']}];await s.tick();assert.equal(s.calls.filter(Boolean).length,0);
  s.entries=[row,{key:'custom:abc',catalogId:'',name:'Eigene Sorte',rating:3,tags:[]}];s.events['monster:collection']();await s.tick();
  const sent=s.calls.find(x=>x?.action==='publish');assert.equal(sent.entries.length,2);assert.equal(sent.entries[0].rating,undefined);
});
test('a different device cannot overwrite a publication on login',async()=>{
  const s=setup({consented:true,publication:{revision:1,source:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',shared:true,shareReviews:true,entries:[]}});
  await s.login();await s.tick();assert.equal(s.calls.filter(Boolean).length,0);
});
test('offline permitted changes are retried on reconnection without persisting friend data',async()=>{
  const s=setup({consented:true,publication:{revision:1,source,shared:true,shareReviews:true,entries:[row]}});
  await s.login();s.fail=true;s.entries=[{...row,rating:5}];await s.tick();assert.match(s.api.state.sync,/noch nicht geteilt/);
  s.fail=false;s.events.online();await s.flush();await s.tick();assert.equal(s.data.publication.entries[0].rating,5);
  assert.ok([...s.storage.keys()].every(k=>/publishDevice|publishConsent/.test(k)));
});
test('logging out clears data and discards a late server response',async()=>{
  const s=setup();await s.login();let resolve;s.delay=new Promise(r=>resolve=r);const load=s.api.load();
  s.account.state={phase:'guest',member:null};s.events['monster:account']();resolve(s.data);await load;
  assert.equal(s.api.state.phase,'guest');assert.equal(s.api.state.data,null);
});

test('unknown scanned assignments submit automatically, retry after reconnect, and never publish a collection',async()=>{
 const codes=[],s=setup({barcodes:codes});
 await s.login();s.fail=true;codes.push({barcode:'12345678',catalogId:'original'});
 s.events['monster:barcode']();await s.flush();
 s.fail=false;s.events.online();await s.flush();await s.tick();
 assert.equal(s.calls.filter(x=>x?.action==='barcode-submit').length,2);
 assert.equal(s.calls.filter(x=>x?.action==='publish').length,0);
 s.events['monster:barcode']();await s.flush();
 assert.equal(s.calls.filter(x=>x?.action==='barcode-submit').length,2);
});
