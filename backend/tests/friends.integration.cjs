/* Isolated native PocketBase test, never connects to the Pi or Docker. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net');
const {spawn}=require('node:child_process');const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), temp=fs.mkdtempSync(path.join(os.tmpdir(),'tym-friends-'));
const hooks=path.join(temp,'hooks'), migrations=path.join(temp,'migrations');fs.mkdirSync(hooks);fs.mkdirSync(migrations);
for(const name of ['friends.pb.js','friends-lib.js','barcode-reviews.pb.js','league-lib.js'])fs.copyFileSync(path.join(root,'pb_hooks',name),path.join(hooks,name));
fs.writeFileSync(path.join(hooks,'rollback.pb.js'),`onRecordDelete(e=>{if(e.record.getBool('blockDeletion'))throw new Error('test rollback');return e.next();},'member_preferences');`);
const schema=JSON.parse(fs.readFileSync(path.join(root,'schema/friends.json'),'utf8'));
const importSchema=structuredClone(schema);
// Dashboard rejects/deduplicates schemas without explicit collection and field IDs.
assert.ok(importSchema.every(c=>c.id && c.name && c.fields.every(f=>f.id && f.name)));
assert.equal(new Set(importSchema.map(c=>c.id)).size,importSchema.length);
for(const c of importSchema)assert.equal(new Set(c.fields.map(f=>f.id)).size,c.fields.length);
// The isolated base schema includes the existing social tables before feature migration.
fs.copyFileSync(path.join(root,'pb_migrations','1797400000_social_features.js'),path.join(migrations,'1797400000_social_features.js'));
fs.copyFileSync(path.join(root,'pb_migrations','1797500000_barcode_reviews.js'),path.join(migrations,'1797500000_barcode_reviews.js'));
fs.copyFileSync(path.join(root,'pb_migrations','1797600000_monthly_league.js'),path.join(migrations,'1797600000_monthly_league.js'));
fs.copyFileSync(path.join(root,'pb_migrations','1797700000_achievement_options.js'),path.join(migrations,'1797700000_achievement_options.js'));
fs.copyFileSync(path.join(root,'pb_migrations','1797800000_auszeichnungen.js'),path.join(migrations,'1797800000_auszeichnungen.js'));
// Preserve migrated fields when exercising the repeatable Dashboard import below.
const profileSchema=importSchema.find(c=>c.name==='friend_profiles');
profileSchema.fields.push({id:'boolsharemedals',name:'shareAchievements',type:'bool'},{id:'boolleagueon01',name:'leagueEnabled',type:'bool'});
const text=(name,max=100,required=false)=>({name,type:'text',max,required});
schema.unshift(
  {name:'members',type:'auth',authRule:'',passwordAuth:{enabled:true,identityFields:['username']},fields:[text('username',24,true)],indexes:['CREATE UNIQUE INDEX idx_test_username ON members (username)']},
  {name:'member_profiles',type:'base',fields:[text('owner',15,true),text('displayName',32),text('avatar',40),text('favoriteCatalogId')]},
  {name:'member_preferences',type:'base',fields:[text('owner',15,true),{name:'shareCollection',type:'bool'},{name:'shareReviews',type:'bool'},{name:'blockDeletion',type:'bool'}]},
  {name:'catalog_products',type:'base',fields:[text('catalogId'),text('name')]},
  {name:'catalog_barcodes',type:'base',fields:[text('barcode'),text('product'),text('source')]},
  {name:'registration_codes',type:'base',fields:[text('usedBy'),text('code')]}
);
fs.writeFileSync(path.join(migrations,'1700000000_test.js'),`migrate(app=>{
  for(const s of ${JSON.stringify(schema)})app.save(new Collection(s));
  const auth=app.findCollectionByNameOrId('members');auth.fields.getByName('email').required=false;app.save(auth);
  const admin=new Record(app.findCollectionByNameOrId('_superusers'));admin.load({email:'import-test@example.test',password:'Isolated-import-test-123'});app.save(admin);
  for(const username of ['alice','bob','charlie']){const r=new Record(app.findCollectionByNameOrId('members'));r.load({username,password:'Test-only-password-123'});app.save(r);}
  const p=new Record(app.findCollectionByNameOrId('catalog_products'));p.load({catalogId:'original',name:'Original'});app.save(p);
});`);
let child,log='',base;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function call(route,token,body,expected=200){
  const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await r.json();assert.equal(r.status,expected,JSON.stringify(data));return data;
}
const social=(token,body,status)=>call('/api/tym/friends',token,body,status);
(async()=>{
  const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));base='http://127.0.0.1:'+port;
  child=spawn(path.join(root,'.test-runtime','pocketbase.exe'),['serve','--http=127.0.0.1:'+port,'--dir='+path.join(temp,'data'),'--hooksDir='+hooks,'--migrationsDir='+migrations],{windowsHide:true});
  child.stdout.on('data',x=>log+=x);child.stderr.on('data',x=>log+=x);
  let started=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok){started=true;break;}}catch{}await sleep(100);}
  assert.ok(started,log);
  const admin=await call('/api/collections/_superusers/auth-with-password',null,{identity:'import-test@example.test',password:'Isolated-import-test-123'});
  const imported=await fetch(base+'/api/collections/import',{method:'PUT',headers:{Authorization:admin.token,'Content-Type':'application/json'},body:JSON.stringify({collections:importSchema,deleteMissing:false})});
  assert.equal(imported.status,204,await imported.text());
  const repeated=await fetch(base+'/api/collections/import',{method:'PUT',headers:{Authorization:admin.token,'Content-Type':'application/json'},body:JSON.stringify({collections:importSchema,deleteMissing:false})});
  assert.equal(repeated.status,204,await repeated.text());
  const collections=await call('/api/collections?perPage=100',admin.token);
  for(const c of importSchema){const actual=collections.items.find(x=>x.name===c.name);assert.equal(actual.id,c.id);for(const f of c.fields)assert.equal(actual.fields.find(x=>x.name===f.name).id,f.id);}
  assert.ok(collections.items.some(x=>x.name==='members'),'existing collections preserved');
  console.log('PASS: Dashboard-required collection/field IDs, real HTTP schema import, safe repeated import and preserved existing collections.');
  const users={};for(const name of ['alice','bob','charlie'])users[name]=await call('/api/collections/members/auth-with-password',null,{identity:name,password:'Test-only-password-123'});
  const a=users.alice.token,b=users.bob.token,c=users.charlie.token,aid=users.alice.record.id,bid=users.bob.record.id;
  await social(null,undefined,401);
  let A=await social(a),B=await social(b);assert.equal(A.code.length,16);
  assert.equal((await social(a)).code,A.code,'code stable');
  for(const table of ['friend_profiles','friend_links','friend_publications'])await call('/api/collections/'+table+'/records',c,undefined,403);
  await social(a,{action:'lookup',code:A.code},400);
  const preview=await social(a,{action:'lookup',code:B.code});assert.equal(preview.person.id,bid);assert.equal(preview.person.favoriteCatalogId,undefined);
  await social(a,{action:'view',target:bid},403);
  await social(a,{action:'request',code:B.code});await social(a,{action:'request',code:B.code});
  A=await social(a);B=await social(b);assert.equal(A.outgoing.length,1);assert.equal(B.incoming.length,1);
  await social(a,{action:'accept',target:bid},403);
  await social(c,{action:'accept',target:aid},403);
  await social(b,{action:'request',code:A.code});assert.equal((await social(b)).incoming.length,1,'cross request never auto accepts');
  await social(b,{action:'reject',target:aid});assert.equal((await social(a)).outgoing.length,0);
  await social(a,{action:'request',code:B.code});await social(a,{action:'cancel',target:bid});assert.equal((await social(b)).incoming.length,0);
  await social(a,{action:'request',code:B.code});await social(b,{action:'accept',target:aid});
  assert.equal((await social(a)).friends.length,1);
  await social(a,{action:'profile',displayName:'<script>safe text</script>',avatar:'star',favoriteCatalogId:'original'});
  const body={action:'publish',source:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',revision:0,shareReviews:true,
    entries:[{key:'catalog:original',catalogId:'original',name:'spoof',rating:4,tags:['Fruchtig']},{key:'custom:abc',catalogId:'',name:'Eigene Sorte',rating:0,tags:[]}]};
  await social(a,{...body,entries:[{...body.entries[0],note:'MUST NOT LEAK'}]},400);
  await social(a,{...body,entries:[body.entries[0],body.entries[0]]},400);
  const published=await social(a,body);assert.equal(published.publication.revision,1);
  const view=await social(b,{action:'view',target:aid});assert.equal(view.publication.entries[0].name,'Original');assert.equal(view.publication.source,undefined);assert.equal(view.publication.entries[0].rating,4);
  await social(c,{action:'view',target:aid},403);
  assert.equal(view.achievements,null,'medals private by default');
  assert.deepEqual((await social(a)).league,[],'league requires opt in');
  await social(b,{action:'social-settings',shareAchievements:false,leagueEnabled:true},400);
  await social(a,{action:'social-settings',shareAchievements:true,leagueEnabled:true});
  await social(a,{action:'barcode-submit',barcode:'12345678',catalogId:'original'});
  assert.deepEqual((await social(b,{action:'view',target:aid})).achievements,[],'pending codes do not earn medals');
  const review=(await call('/api/collections/barcode_reviews/records',admin.token)).items[0];
  await call('/api/collections/barcode_reviews/records',c,undefined,403);
  const approval=await fetch(base+'/api/collections/barcode_reviews/records/'+review.id,{method:'PATCH',headers:{Authorization:admin.token,'Content-Type':'application/json'},body:JSON.stringify({status:'approved'})});assert.equal(approval.status,200,await approval.text());
  assert.equal((await call('/api/collections/catalog_barcodes/records',admin.token)).items[0].barcode,'00000012345678');
  await social(b,{action:'barcode-submit',barcode:'12345678',catalogId:'original'});
  const awarded=await social(b,{action:'view',target:aid});assert.equal(awarded.achievements[0].slug,'first-find');
  await call('/api/collections/achievement_definitions/records',c,undefined,403);
  const product=(await call('/api/collections/catalog_products/records',admin.token)).items[0];
  const rarityUpdate=await fetch(base+'/api/collections/catalog_products/records/'+product.id,{method:'PATCH',headers:{Authorization:admin.token,'Content-Type':'application/json'},body:JSON.stringify({rarity:'legendary'})});assert.equal(rarityUpdate.status,200);
  assert.ok((await social(b,{action:'view',target:aid})).achievements.some(x=>x.slug==='legendary-find'),'database rarity change updates medals');
  const badge={name:'New database badge',beschreibung:'Editable',symbol:'X',aktiv:true,bedingung:'Bestimmte Sorten sammeln',anzahl:1,sorten:[product.id]};
  await call('/api/collections/auszeichnungen/records',c,undefined,403);
  await call('/api/collections/auszeichnungen/records',admin.token,{...badge,kennung:'test-new',medaillenfarbe:'Gold'});
  await call('/api/collections/auszeichnungen/records',admin.token,{...badge,kennung:'test-other',seltenheit:'Gewöhnlich'});
  await call('/api/collections/auszeichnungen/records',admin.token,{...badge,kennung:'test-private',nur_fuer_mich:true});
  assert.ok((await social(b,{action:'view',target:aid})).achievements.some(x=>x.slug==='test-new'),'new database definition needs no app change');
  assert.ok(!(await social(b,{action:'view',target:aid})).achievements.some(x=>['test-other','test-private'].includes(x.slug)));
  assert.equal((await social(a)).league[0].points,0,'existing collection does not earn retroactive points');
  await social(b,{...body,shareReviews:false,entries:[body.entries[0]]});
  await social(b,{action:'social-settings',shareAchievements:false,leagueEnabled:true});
  const league=(await social(a)).league;assert.equal(league.length,2);assert.ok(league.every(x=>x.rank===1),'ties have equal rank');
  for (const table of ['league_collections','league_seasons']) await call('/api/collections/'+table+'/records',c,undefined,403);
  const baseline={action:'league-sync',source:body.source,revision:1,entries:[{id:'original',rated:false,tagged:false}]};
  assert.equal((await social(b,baseline)).changed,false,'first sync establishes a baseline');
  const reviewed={...baseline,entries:[{id:'original',rated:true,tagged:true}]};
  assert.equal((await social(b,reviewed)).changed,true,'private review flags earn points');
  assert.equal((await social(b,reviewed)).changed,false,'retries do not add points');
  await social(b,{...reviewed,revision:0},409);
  await social(b,{...reviewed,entries:[{id:'foreign',rated:true,tagged:false}]},400);
  assert.equal((await social(b,{action:'league-shelf',target:'original'})).pointsEarned,20);
  assert.equal((await social(b,{action:'league-shelf',target:'original'})).changed,false);
  assert.equal((await social(b,{action:'league-compare',target:aid})).pointsEarned,10);
  await social(b,{action:'league-compare',target:users.charlie.record.id},403);
  const points=await social(b);
  assert.equal(points.league[0].points,45);
  assert.equal(points.league[0].level,2);
  assert.equal(points.leagueSeason.activityDays,1,'multiple actions on one day count once');
  assert.deepEqual(points.leagueSeason.activeDates,[points.leagueSeason.day]);
  assert.ok(!points.leagueSeason.tasks.some(task=>['favorite','sharing'].includes(task.kind)));
  await social(b,{action:'league-favorite'},400);
  await social(b,{action:'league-sharing'},400);
  assert.equal(points.leagueSeason.events.reduce((sum,e)=>sum+e.points,0),45);
  assert.deepEqual((await social(a)).leagueSeason.events,[],'other users never see the points history');
  assert.equal((await social(a,{action:'view',target:bid})).publication.entries[0].rating,undefined);
  const past=new Date(points.leagueSeason.month+'-01T00:00:00Z');past.setUTCMonth(past.getUTCMonth()-1);
  const month=past.toISOString().slice(0,7);
  await call('/api/collections/league_seasons/records',admin.token,{owner:aid,month,points:100,events:[]});
  await call('/api/collections/league_seasons/records',admin.token,{owner:bid,month,points:140,events:[]});
  await social(b,{action:'social-settings',shareAchievements:false,leagueEnabled:false});
  assert.equal((await social(a)).league.length,1,'opting out removes friend');
  assert.deepEqual((await social(a)).leagueSeason.history[0],{month,points:100,level:3,rank:2,participants:2});
  await social(b,{action:'league-shelf',target:'original'},403);
  await social(b,{action:'social-settings',shareAchievements:false,leagueEnabled:true});
  assert.equal((await social(b)).league[0].points,45,'rejoining keeps current points');
  await social(c,{...body,entries:[]});
  await social(c,{action:'social-settings',shareAchievements:false,leagueEnabled:true});
  await social(c,{...baseline,entries:[]});
  await social(c,{...body,revision:1,entries:[{...body.entries[0],rating:0,tags:[]}]});
  const found={...baseline,revision:2};
  assert.equal((await social(c,found)).changed,false,'unverified finds do not earn points');
  await social(c,{action:'barcode-submit',barcode:'12345678',catalogId:'original'});
  assert.equal((await social(c,found)).changed,true,'a newly verified sort earns points');
  assert.equal((await social(c,found)).changed,false,'verified finds count once');
  assert.equal((await social(c)).league[0].points,20);
  await social(a,{action:'social-settings',shareAchievements:'yes',leagueEnabled:true},400);
  await social(a,body,409);
  const noReviews=await social(a,{...body,revision:1,shareReviews:false});assert.equal(noReviews.publication.entries[0].rating,undefined);
  const same=await social(a,{...body,revision:2,shareReviews:false});assert.equal(same.publication.publishedAt,noReviews.publication.publishedAt,'identical publication keeps status time');
  await social(a,{...body,revision:3,source:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'},409);
  await social(a,{...body,revision:3,source:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',takeover:true});
  await social(a,{action:'revoke',revision:4});assert.equal((await social(b,{action:'view',target:aid})).publication.shared,false);
  assert.deepEqual((await social(a)).publication.entries,[]);assert.deepEqual((await social(a)).league,[],'revoked publication removes league');assert.equal((await social(b,{action:'view',target:aid})).achievements,null);
  await social(b,{action:'block',target:aid});assert.equal((await social(a)).friends.length,0);
  await social(a,{action:'view',target:bid},403);await social(a,{action:'lookup',code:B.code},400);
  await social(a,{action:'unblock',target:bid},403);await social(b,{action:'unblock',target:aid});
  assert.equal((await social(a)).friends.length,0,'unblock does not recreate friendship');
  await social(a,{action:'request',code:B.code});await social(b,{action:'accept',target:aid});await social(a,{action:'remove',target:bid});
  await social(b,{action:'view',target:aid},403);
  await social(a,{action:'rotate'},400);assert.equal((await social(a)).code,A.code,'friend codes cannot be regenerated');
  await social(a,{action:'request',code:B.code});await social(b,{action:'accept',target:aid});
  await social(a,{...body,revision:5});
  await call('/api/collections/registration_codes/records',admin.token,{usedBy:aid,code:'consumed-test-code'});
  await call('/api/collections/registration_codes/records',admin.token,{usedBy:'',code:'unused-test-code'});
  await social(a,{action:'delete-account',password:'incorrect'},400);
  assert.equal((await social(a)).friends.length,1,'bad password preserves account and relationships');
  await social(a,{action:'delete-account',password:'Test-only-password-123',target:users.charlie.record.id},400);
  const prefs=(await call('/api/collections/member_preferences/records?perPage=100',admin.token)).items.find(x=>x.owner===aid);
  async function blockDeletion(value){const response=await fetch(base+'/api/collections/member_preferences/records/'+prefs.id,{method:'PATCH',headers:{Authorization:admin.token,'Content-Type':'application/json'},body:JSON.stringify({blockDeletion:value})});assert.equal(response.status,200);}
  await blockDeletion(true);await social(a,{action:'delete-account',password:'Test-only-password-123'},400);
  assert.equal((await social(a)).friends.length,1,'failed delete rolled relationships back');
  assert.ok((await call('/api/collections/member_profiles/records',admin.token)).items.some(x=>x.owner===aid),'previously deleted profile was rolled back');
  await blockDeletion(false);
  const deleted=await social(a,{action:'delete-account',password:'Test-only-password-123'});assert.equal(deleted.deleted,true);
  await social(a,undefined,401);assert.equal((await social(b)).friends.length,0);
  for(const name of ['member_profiles','member_preferences','friend_profiles','friend_publications','league_collections','league_seasons']) {
    const records=await call('/api/collections/'+name+'/records?perPage=100',admin.token);
    assert.ok(records.items.every(x=>x.owner!==aid),name+' deleted owner data');
  }
  const links=await call('/api/collections/friend_links/records?perPage=100',admin.token);assert.ok(links.items.every(x=>x.a!==aid&&x.b!==aid&&x.sender!==aid));
  const codes=await call('/api/collections/registration_codes/records',admin.token);assert.equal(codes.totalItems,1);assert.equal(codes.items[0].code,'unused-test-code');
  assert.equal((await call('/api/collections/catalog_products/records',admin.token)).totalItems,1,'shared catalog preserved');
  assert.equal((await social(c)).self.id,users.charlie.record.id,'other accounts preserved');
  console.log('PASS: Native PocketBase: three accounts, private collections, requests, acceptance, rejection, cancellation, blocks, removal, profile, publication, revocation, CAS revisions, source takeover, duplicate/idempotent operations, redaction and stable friend codes.');
})().catch(e=>{console.error(e);console.error(log);process.exitCode=1;}).finally(()=>{child?.kill();console.log('Isolated test data:',temp);});
