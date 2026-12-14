const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../account.js'),'utf8');
const identity={id:'aaaaaaaaaaaaaaa',username:'testuser',collectionName:'members'};
const response=()=>({token:'test-token',record:{...identity,email:'',extra:'do not persist'}});
function setup(handler,storage=new Map()) {
  const calls=[],events={};
  const window={MonsterConfig:{apiBase:'https://private.test'},dispatchEvent(){},addEventListener:(name,fn)=>events[name]=fn};
  vm.runInNewContext(source,{
    window,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    CustomEvent:class{},AbortController,setTimeout,clearTimeout,
    fetch:async(url,options)=>{
      calls.push({url,options});
      const result=await handler(url,options);
      return {ok:(result.status||200)<400,status:result.status||200,json:async()=>result.data};
    }
  });
  return {account:window.MonsterAccount,storage,calls,events};
}
function normal(url){
  if(url.includes('auth-'))return {data:response()};
  if(url.includes('member_profiles'))return {data:{items:[{owner:identity.id,displayName:'Alex',favoriteCatalogId:'ultra-white'}]}};
  if(url.includes('member_preferences'))return {data:{items:[{owner:identity.id,shareCollection:false,shareReviews:false}]}};
  throw Error('unexpected path');
}
test('login uses members only, loads own data and never stores passwords or private collection',async()=>{
  const s=setup(normal);s.storage.set('monsterTracker.v1','private unchanged');
  assert.equal(await s.account.signIn(' TestUser ','secret password'),true);
  assert.equal(s.account.state.profile.displayName,'Alex');
  assert.equal(s.storage.get('monsterTracker.v1'),'private unchanged');
  const stored=s.storage.get('monsterTracker.auth.v1');
  assert.ok(!stored.includes('secret password')&&!stored.includes('extra')&&!stored.includes('Alex'));
  const login=JSON.parse(s.calls[0].options.body);
  assert.equal(login.identity,'testuser');
  assert.equal(s.calls[0].options.credentials,'omit');
  assert.ok(s.calls.every(call=>!call.options.body?.includes('private unchanged')));
  s.account.signOut();
  assert.equal(s.account.state.member,null);
  assert.equal(s.account.state.profile,null);
  assert.equal(s.storage.has('monsterTracker.auth.v1'),false);
  assert.equal(s.storage.get('monsterTracker.v1'),'private unchanged');
});
test('failed credentials do not authenticate and display a generic error',async()=>{
  const s=setup(()=>({status:400,data:{message:'do not echo this'}}));
  assert.equal(await s.account.signIn('bad','wrong'),false);
  assert.equal(s.account.state.member,null);
  assert.match(s.account.state.error,/Benutzername oder Passwort/);
});
test('logout invalidates a pending login response',async()=>{
  let finish;
  const s=setup(()=>new Promise(resolve=>finish=resolve));
  const pending=s.account.signIn('testuser','password');
  s.account.signOut();finish({data:response()});await pending;
  assert.equal(s.account.state.member,null);
  assert.equal(s.storage.has('monsterTracker.auth.v1'),false);
});
test('restore validates the saved token with the server before reading profile',async()=>{
  const storage=new Map([['monsterTracker.auth.v1',JSON.stringify({apiBase:'https://private.test',...response(),record:identity})]]);
  const s=setup(normal,storage);
  await s.account.start();
  assert.match(s.calls[0].url,/members\/auth-refresh/);
  assert.equal(s.calls[0].options.headers.Authorization,'test-token');
  assert.equal(s.account.state.phase,'ready');
});
test('offline restore preserves token but exposes no unverified identity or profile',async()=>{
  const storage=new Map([['monsterTracker.auth.v1',JSON.stringify({apiBase:'https://private.test',token:'old',record:identity})]]);
  const s=setup(()=>{throw Error('offline');},storage);
  await s.account.start();
  assert.equal(s.account.state.phase,'offline');
  assert.equal(s.account.state.member,null);
  assert.ok(storage.has('monsterTracker.auth.v1'));
});
test('expired session clears identity and stored token',async()=>{
  const storage=new Map([['monsterTracker.auth.v1',JSON.stringify({apiBase:'https://private.test',token:'old',record:identity})]]);
  const s=setup(()=>({status:401,data:{}}),storage);
  await s.account.start();
  assert.equal(s.account.state.phase,'guest');
  assert.equal(storage.has('monsterTracker.auth.v1'),false);
});
test('a different account owner returned by the API is never rendered',async()=>{
  const s=setup(url=>url.includes('auth-')?{data:response()}:{data:{items:[{owner:'bbbbbbbbbbbbbbb',displayName:'Secret'}]}});
  await s.account.signIn('testuser','password');
  assert.equal(s.account.state.phase,'unavailable');
  assert.equal(s.account.state.profile,null);
  assert.equal(s.account.state.preferences,null);
});
test('register transmits only required fields and does not sign in or publish anything',async()=>{
  const s=setup(()=>({status:201,data:{registered:true,id:identity.id}}));
  await s.account.register({username:' NewUser ',password:'long password',inviteCode:' CODE-1234 '});
  const body=JSON.parse(s.calls[0].options.body);
  assert.deepEqual(Object.keys(body).sort(),['inviteCode','password','username']);
  assert.equal(body.inviteCode,'CODE-1234');
  assert.equal(body.username,'newuser');
  assert.equal(s.account.state.member,null);
  assert.equal(s.storage.size,0);
});
test('registration failures never echo arbitrary server text or credentials',async()=>{
  const s=setup(()=>({status:400,data:{message:'secret details'}}));
  await assert.rejects(s.account.register({username:'new',password:'password',inviteCode:'CODE-1234'}),/Prüfe Einladung/);
});
test('account deletion sends no target ID and clears the session only after confirmed deletion',async()=>{
  const s=setup(url=>url.endsWith('/api/tym/friends')?{data:{deleted:true}}:normal(url));
  await s.account.signIn('testuser','test password');s.storage.set('monsterTracker.v1','private collection');
  await s.account.deleteAccount('confirm password');
  const body=JSON.parse(s.calls.at(-1).options.body);assert.deepEqual(body,{action:'delete-account',password:'confirm password'});
  assert.equal(s.account.state.phase,'guest');assert.equal(s.storage.get('monsterTracker.auth.v1'),undefined);
  assert.equal(s.storage.get('monsterTracker.v1'),'private collection');
});
test('failed or unconfirmed account deletion preserves the current session and local data',async()=>{
  const s=setup(url=>url.endsWith('/api/tym/friends')?{status:400,data:{message:'Passwort stimmt nicht.'}}:normal(url));
  await s.account.signIn('testuser','test password');
  await assert.rejects(s.account.deleteAccount('wrong'),/Passwort stimmt nicht/);
  assert.equal(s.account.state.phase,'ready');assert.ok(s.storage.get('monsterTracker.auth.v1'));
});
