/* UI flow with intercepted API responses. Real authorization is tested separately in PocketBase. */
module.exports=async({cdp,evaluate,until,click,input,screenshot,assert,calls})=>{
  const action=async(name)=>{await until('!document.querySelector("#friends-root").matches("[aria-busy=true]")');await click('[data-social="'+name+'"]');};
  await action('requests');await action('accept');
  await until('document.querySelector("#social-notice")?.textContent.includes("bestätigt")');
  await action('home');
  assert.equal(await evaluate('document.querySelector("#friends-root strong").textContent'),'Alex & <Freund>','names are text, never HTML');
  assert.equal(await evaluate('document.querySelectorAll("#friends-root script").length'),0);
  await action('open');await until('document.querySelector("#social-heading")?.textContent==="Alex & <Freund>"');
  await screenshot('friend-collection');
  await action('compare');assert.match(await evaluate('document.querySelector("#friends-root").textContent'),/lokale Sammlung/);
  await action('home');await action('profile');
  await input('#friend-name','Mein Profil');await input('#friend-avatar','leaf','change');
  await evaluate('document.querySelector("#friend-profile").requestSubmit()');
  await until('document.querySelector("#social-notice")?.textContent.includes("Profil gespeichert")');
  assert.equal(await evaluate('MonsterFriends.state.data.self.displayName'),'Mein Profil');
  // Give the real app a local collection, including private fields that must never travel.
  await evaluate(`localStorage.setItem('monsterTracker.v1',JSON.stringify({cans:{'catalog:original':{count:17,rating:4,tags:['Fruchtig'],note:'NEVER UPLOAD THIS NOTE',first:1}},log:[{ts:1,mg:160}],custom:{}}))`);
  await cdp('Page.reload');await until('window.MonsterFriends?.state.phase==="ready"');
  await click('[data-view="friends"]');await action('profile');
  const publishes=()=>calls.filter(c=>c.route==='/api/tym/friends' && c.body.action==='publish');
  assert.equal(publishes().length,0,'no publication without explicit consent');
  await action('preview');assert.match(await evaluate('document.querySelector("#friends-root").textContent'),/1 Sorten von diesem Gerät/);
  await action('publish');await until('MonsterFriends.state.data.publication.shared');
  assert.equal(publishes().length,1);
  const payload=JSON.stringify(publishes()[0].body);
  assert.ok(!/NEVER UPLOAD|"(?:note|count|log|mg|first|ean)"\s*:/.test(payload),payload);
  assert.equal(publishes()[0].body.entries[0].rating,4);
  // A local rating change automatically updates the permitted copy after consent.
  await click('[data-view="vault"]');await click('.can-card');await click('[data-star="5"]');
  await until('MonsterFriends.state.data.publication.entries[0].rating===5');
  const publishedBeforeNote=publishes().length;
  await input('#detail-note','STILL PRIVATE');
  await evaluate('new Promise(resolve=>setTimeout(resolve,1300))');
  assert.equal(publishes().length,publishedBeforeNote,'note changes never trigger a publication');
  await click('[data-close="modal-detail"]');await click('[data-view="friends"]');await action('home');
  await action('open');await until('document.querySelector("#social-heading")?.textContent==="Alex & <Freund>"');await action('compare');
  assert.match(await evaluate('document.querySelector("#friends-root").textContent'),/Gemeinsame Sorten/);
  await screenshot('friend-comparison');
  for(const width of [320,390,768,1440]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<760});
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'comparison overflow at '+width);
  }
  await action('home');await action('profile');
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await screenshot('friend-profile-mobile');
  for(const width of [320,390,768,1440]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<760});
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'profile overflow at '+width);
  }
  await evaluate('window.confirm=()=>true');await action('revoke');await until('!MonsterFriends.state.data.publication.shared');
  assert.equal(await evaluate('MonsterFriends.state.data.publication.entries.length'),0);
  await action('home');await action('open');await until('document.querySelector("#social-heading")?.textContent==="Alex & <Freund>"');await action('block');
  await until('MonsterFriends.state.data.blocks.length===1');await action('profile');await action('unblock');await until('MonsterFriends.state.data.blocks.length===0');
  await action('home');await action('add');await input('#friend-code','QRST UVWX YZAB CDEF');
  await evaluate('document.querySelector("#friend-search").requestSubmit()');await until('!!document.querySelector("[data-social=request]")');
  const requestsBefore=calls.filter(c=>c.body.action==='request').length;
  assert.equal(requestsBefore,0,'lookup never sends a request');
  await action('request');await until('MonsterFriends.state.data.outgoing.length===1');await action('cancel');await until('MonsterFriends.state.data.outgoing.length===0');
  // A second device/source does not overwrite the published collection at login.
  await evaluate(`localStorage.removeItem('monsterTracker.publishConsent.v1');localStorage.setItem('monsterTracker.publishDevice.v1','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')`);
  await cdp('Page.reload');await until('window.MonsterFriends?.state.phase==="ready"');
  assert.equal(publishes().length,publishedBeforeNote,'no hidden re-publication after revocation or source change');
  console.log('PASS: Friends UI requests, profiles, explicit publication, automatic rating updates, private notes, comparison, revocation, blocking, code search and mobile layouts.');
};
