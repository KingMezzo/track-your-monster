/* Browser account flow against deterministic API fixtures; never writes to the Pi. */
module.exports = async function installAccountFlow({socket,cdp,evaluate,until,click,input,screenshot,assert}) {
  const calls=[];
  let id='aaaaaaaaaaaaaaa', username='testuser', profileName='Alex', expired=false;
  const password='Testing-password-2026';
  const other={id:'ccccccccccccccc',displayName:'Alex & <Freund>',avatar:'star',favoriteCatalogId:'original'};
  const peerSettings={reviews:true};
  let publication={revision:0,source:'',shared:false,shareReviews:false,entries:[],publishedAt:''};
  let settings={shareAchievements:false,leagueEnabled:false};
  const achievementDefinitions=[{slug:'first-find',title:'Erster Fund',description:'Eine Sorte dokumentiert',symbol:'*',rule:'collection_count',threshold:1}];
  let relation='incoming', ownName='', ownAvatar='can', ownFavorite='';
  const now=new Date(), month=now.toISOString().slice(0,7);
  const endsAt=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1)).toISOString();
  const leagueEvents=[],shelf=[];
  const day=now.toISOString().slice(0,10), weekStart=new Date(Date.parse(day)-(now.getUTCDay()+6)%7*86400000).toISOString().slice(0,10);
  const tasks=()=>[['find',20,5],['rating',10,10],['tag',5,10],['shelf',20,5],['compare',10,1,true],['activity',10,1,true]].map(([kind,points,limit,weekly])=>({kind,points,limit,weekly,count:leagueEvents.filter(x=>x.kind===kind).length}));
  function league(){
    if (!settings.leagueEnabled || !publication.shared) return [];
    const points=35+leagueEvents.reduce((sum,e)=>sum+e.points,0);
    const people=[{id,displayName:ownName||username,favoriteCatalogId:ownFavorite,points,level:points>=40?2:1}];
    if (relation==='accepted' && peerSettings.available!==false) people.push({...other,points:52,level:2});
    return people.sort((a,b)=>b.points-a.points).map((person,i)=>({...person,rank:i+1}));
  }
  const socialState=()=>({settings,achievementDefinitions,league:league(),leagueSeason:{month,day,weekStart,endsAt,levels:[0,40,80,140,200],activityDays:Number(!!leagueEvents.length),activeDates:leagueEvents.length?[day]:[],shelf,events:leagueEvents,tasks:tasks(),history:[{month:'2026-01',points:100,level:3,rank:2,participants:3}]},self:{id,displayName:ownName||username,avatar:ownAvatar,favoriteCatalogId:ownFavorite},code:'ABCDEFGHIJKLMNOP',publication,
    friends:relation==='accepted' && peerSettings.available!==false?[{...other,shared:true,publishedAt:'2026-12-13T10:00:00Z'}]:[],incoming:relation==='incoming'?[other]:[],outgoing:relation==='outgoing'?[other]:[],blocks:relation==='blocked'?[other]:[]});
  socket.addEventListener('message',async event=>{
    const message=JSON.parse(event.data);
    if(message.method!=='Fetch.requestPaused')return;
    const {requestId,request}=message.params;
    const route=new URL(request.url).pathname;
    const body=request.postData?JSON.parse(request.postData):{};
    calls.push({route,body,method:request.method});
    let status=200,data={};
    const identity=()=>({token:'account-session-token',record:{id,username,collectionName:'members'}});
    if(request.method==='OPTIONS'){status=204;}
    else if(route.endsWith('/auth-with-password')){
      if(body.identity===username && body.password===password)data=identity();
      else {status=400;data={message:'Failed to authenticate.'};}
    }else if(route.endsWith('/auth-refresh')){
      if(expired){status=401;}else data=identity();
    }else if(route==='/api/tym/register'){
      if(body.inviteCode!=='FRIENDS-2026-TEST'){status=400;data={message:'Einladung nicht verfügbar.'};}
      else {id='bbbbbbbbbbbbbbb';username=body.username;profileName='';status=201;data={registered:true,id};}
    }else if(route==='/api/tym/friends'){
      if(body.action==='delete-account'){
        if(body.password!==password){status=400;data={message:'Passwort stimmt nicht.'};}
        else data={deleted:true};
      }else if(request.method==='GET')data=socialState();
      else if(body.action==='lookup')data={person:other,relationship:relation==='accepted'?'accepted':relation==='none'?'none':'pending',direction:relation};
      else if(body.action==='view')data={person:other,publication:{shared:true,shareReviews:peerSettings.reviews,publishedAt:'2026-12-13T10:00:00Z',entries:[{key:'catalog:original',catalogId:'original',name:'Original',rating:5,tags:['Fruchtig']},{key:'catalog:mango-loco',catalogId:'mango-loco',name:'Mango Loco',rating:0,tags:[]},{key:'custom:other',catalogId:'',name:'Eigene Sorte',rating:3,tags:[]}].map(x=>peerSettings.reviews?x:{key:x.key,catalogId:x.catalogId,name:x.name})}};
      else if(body.action==='social-settings'){settings={shareAchievements:body.shareAchievements,leagueEnabled:body.leagueEnabled};data={saved:true};}
      else if(body.action==='league-sync'){data={changed:false};}
      else if(body.action==='league-shelf' && !shelf.includes(body.target)){
        shelf.push(body.target);leagueEvents.push({kind:'shelf',label:'Original',points:20,day:now.toISOString().slice(0,10)});data={changed:true,pointsEarned:20};
      }
      else if(body.action==='league-compare' && !leagueEvents.some(x=>x.kind==='compare')){
        leagueEvents.push({kind:'compare',label:'Dosenvergleich geöffnet',points:10,day:now.toISOString().slice(0,10)});data={changed:true,pointsEarned:10};
      }
      else if(body.action.startsWith('league-')){data={changed:false};}
      else if(body.action==='profile'){ownName=body.displayName;ownAvatar=body.avatar;ownFavorite=body.favoriteCatalogId;data={saved:true};}
      else if(body.action==='publish'){publication={...body,shared:true,revision:body.revision+1,publishedAt:'2026-12-13T10:00:00Z'};data={publication};}
      else if(body.action==='revoke'){publication={revision:publication.revision+1,source:'',shared:false,shareReviews:false,entries:[],publishedAt:''};data={publication};}
      else{relation=({accept:'accepted',reject:'none',cancel:'none',request:'outgoing',remove:'none',block:'blocked',unblock:'none'})[body.action]||relation;data={saved:true};}
    }else if(route.includes('/member_profiles/')){
      data={items:[{id:'profile',owner:id,displayName:profileName,avatar:'',favoriteCatalogId:'ultra-white'}]};
    }else if(route.includes('/member_preferences/')){
      data={items:[{id:'prefs',owner:id,shareCollection:false,shareReviews:false}]};
    }else{status=404;}
    await cdp('Fetch.fulfillRequest',{requestId,responseCode:status,
      responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Cache-Control',value:'no-store'},{name:'Access-Control-Allow-Methods',value:'GET,POST,OPTIONS'},{name:'Access-Control-Allow-Headers',value:'Content-Type,Authorization'}],
      body:status===204?'':Buffer.from(JSON.stringify(data)).toString('base64')});
  });
  await cdp('Fetch.enable',{patterns:[{urlPattern:'https://homecloud.tail25ac71.ts.net:10000/api/*'}]});
  return async function run(){
    await click('[data-view="friends"]');
    await screenshot('account-login');
    assert.equal(await evaluate('document.querySelector("#account-login").classList.contains("hidden")'),false);
    await input('#login-username','testuser');await input('#login-password','wrong-password');
    await evaluate('document.querySelector("#account-login").requestSubmit()');
    await until('MonsterAccount.state.phase==="guest" && !!MonsterAccount.state.error');
    assert.match(await evaluate('document.querySelector("#account-error").textContent'),/Benutzername oder Passwort/);
    await input('#login-username','TESTUSER');await input('#login-password',password);
    await evaluate('document.querySelector("#account-login").requestSubmit()');
    await until('MonsterAccount.state.phase==="ready"');
    assert.equal(await evaluate('MonsterAccount.state.profile.displayName'),'Alex');
    assert.equal(await evaluate('document.querySelector("#view-friends #account-member")'),null);
    assert.equal(await evaluate('document.querySelector("#login-password").value'),'');
    const personal='{"private":"unchanged"}';
    await evaluate('localStorage.setItem("monsterTracker.v1",'+JSON.stringify(personal)+')');
    assert.equal(await evaluate('localStorage.getItem("monsterTracker.auth.v1").includes('+JSON.stringify(password)+')'),false);
    await screenshot('account-profile');
    await cdp('Page.reload');
    await until('window.MonsterAccount?.state.phase==="ready"');
    assert.ok(calls.some(c=>c.route.endsWith('/auth-refresh')));
    await click('[data-view="friends"]');
    await click('.header-settings');await click('[data-view="account"]');await click('#account-logout');
    assert.equal(await evaluate('localStorage.getItem("monsterTracker.auth.v1")'),null);
    assert.equal(await evaluate('localStorage.getItem("monsterTracker.v1")'),personal);
    await click('#account-show-register');
    await input('#register-code','FRIENDS-2026-TEST');
    await input('#register-username','new_user');
    await input('#register-password',password);await input('#register-confirm','different-password');
    const before=calls.filter(c=>c.route==='/api/tym/register' && c.method==='POST').length;
    await evaluate('document.querySelector("#account-register").requestSubmit()');
    assert.match(await evaluate('document.querySelector("#account-result").textContent'),/stimmen nicht/);
    assert.equal(calls.filter(c=>c.route==='/api/tym/register' && c.method==='POST').length,before);
    await input('#register-confirm',password);
    await evaluate('document.querySelector("#account-register").requestSubmit()');
    await until('!document.querySelector("#registration-success").classList.contains("hidden")');
    assert.match(await evaluate('document.querySelector("#registration-success").textContent'),/Registrierung war erfolgreich/);
    assert.equal(await evaluate('document.activeElement.id'),'registration-success-title');
    await screenshot('registration-success');
    await click('#registration-continue');
    assert.equal(await evaluate('document.querySelector("#register-code").value'),'');
    assert.equal(await evaluate('document.querySelector("#register-password").value'),'');
    assert.equal(await evaluate('localStorage.getItem("monsterTracker.auth.v1")'),null);
    await input('#login-password',password);
    await evaluate('document.querySelector("#account-login").requestSubmit()');
    await until('MonsterAccount.state.phase==="ready"');
    assert.equal(await evaluate('document.querySelector("#account-identity").textContent'),'new_user');
    await until('MonsterFriends.state.phase==="ready"');
    await require('./friends-browser-flow.cjs')({cdp,evaluate,until,click,input,screenshot,assert,calls,peerSettings});
    for(const width of [320,390,768,1440]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<760});
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'account overflow at '+width);
    }
    await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await screenshot('account-profile-mobile');
    expired=true;
    await cdp('Page.reload');
    await until('window.MonsterAccount?.state.phase==="guest" && !!MonsterAccount.state.error');
    await click('[data-view="friends"]');
    assert.equal(await evaluate('localStorage.getItem("monsterTracker.auth.v1")'),null);
    assert.equal(await evaluate('document.querySelector("#account-identity").textContent'),'');
    await click('#account-show-register');
    for(const width of [320,390]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'register overflow at '+width);
    }
    await screenshot('account-register-mobile');
    expired=false;
    await click('#account-show-login');await input('#login-username',username);await input('#login-password',password);
    await evaluate('document.querySelector("#account-login").requestSubmit()');await until('MonsterAccount.state.phase==="ready"');
    await click('.header-settings');await click('#account-delete-details summary');
    const localBeforeDeletion=await evaluate('localStorage.getItem("monsterTracker.v1")');
    await input('#account-delete-password','wrong-password');await evaluate('document.querySelector("#account-delete-form").requestSubmit()');
    await until('document.querySelector("#account-delete-result").textContent.includes("Passwort stimmt nicht")');
    assert.equal(await evaluate('MonsterAccount.state.phase'),'ready');
    await input('#account-delete-password',password);await evaluate('document.querySelector("#account-delete-form").requestSubmit()');
    await until('document.querySelector("#account-delete-result").textContent.includes("Onlinekonto gelöscht")');
    assert.equal(await evaluate('MonsterAccount.state.phase'),'guest');
    assert.equal(await evaluate('MonsterFriends.state.data'),null);
    assert.equal(await evaluate('localStorage.getItem("monsterTracker.auth.v1")'),null);
    assert.equal(await evaluate('localStorage.getItem("monsterTracker.v1")'),localBeforeDeletion);
    assert.equal(await evaluate('document.querySelector("#account-delete-password").value'),'');
    assert.ok(calls.filter(c=>c.route==='/api/tym/register' && c.method==='POST').every(c=>Object.keys(c.body).sort().join(',')==='inviteCode,password,username'));
    console.log('PASS: Account UI login, invalid credentials, token refresh, logout, registration, password clearing, local-data preservation and mobile layouts (API fixtures, no real account writes).');
  };
};
