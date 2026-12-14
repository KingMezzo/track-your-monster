module.exports=async({cdp,evaluate,until,click,input,screenshot,assert})=>{
  await evaluate(`localStorage.setItem('monsterTracker.v1',JSON.stringify({cans:{
    'catalog:ultra-white':{count:3,rating:3,tags:['Fruchtig'],note:'Katalognotiz',first:1},
    '5060337500401':{count:1,rating:4,tags:['Süß'],note:'Scannotiz',first:2,reviewUpdated:20},
    '05060337500401':{count:2,rating:2,tags:[],note:'Andere Notiz',first:3}
  },log:[{ts:1,ean:'5060337500401',mg:155},{ts:2,ean:'05060337500401',mg:160}],custom:{}}))`);
  await cdp('Page.reload');await until('!!window.MonsterDB && !!document.querySelector("#manual-form")');
  await click('[data-view="vault"]');assert.equal(await evaluate('document.querySelectorAll(".can-card").length'),1);
  const state=await evaluate('JSON.parse(localStorage.getItem("monsterTracker.v1"))');
  assert.equal(state.cans['catalog:ultra-white'].count,6);assert.equal(state.cans['catalog:ultra-white'].rating,4);
  assert.match(state.cans['catalog:ultra-white'].note,/Katalognotiz/);assert.match(state.cans['catalog:ultra-white'].note,/Scannotiz/);
  assert.deepEqual(state.log.map(x=>x.mg),[155,160]);
  await click('[data-view="scan"]');await input('#manual-ean','05060337500401');await evaluate('document.querySelector("#manual-form").requestSubmit()');
  await until('!document.querySelector("#modal-scan").classList.contains("hidden")');
  await evaluate('{const b=document.querySelector("#scan-confirm");b.click();b.click();}');
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("monsterTracker.v1")).cans["catalog:ultra-white"].count'),7,'double confirmation cannot add twice');
  await click('[data-view="vault"]');assert.equal(await evaluate('document.querySelectorAll(".can-card").length'),1);
  await click('[data-view="scan"]');
  // Camera fixture exercises app layout/lifecycle; real camera permissions are not requested.
  await evaluate(`window.Html5Qrcode=class{async start(){document.querySelector('#reader').innerHTML='<video></video>';}async stop(){}clear(){document.querySelector('#reader').replaceChildren();}}`);
  for(const [width,height] of [[390,844],[320,568],[844,390]]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    await evaluate('window.scrollTo({top:150,behavior:"instant"})');
    await click('#btn-scan-start');await until('document.querySelector("#scan-msg").textContent.includes("Rahmen")');
    const box=await evaluate(`(()=>{const p=document.querySelector('.scanner-panel').getBoundingClientRect(),r=document.querySelector('#reader-wrap').getBoundingClientRect();return {p:{top:p.top,bottom:p.bottom},r:{left:r.left,right:r.right,top:r.top,bottom:r.bottom},w:innerWidth,h:innerHeight,y:scrollY}})()`);
    assert.equal(Math.round(box.p.top),0);assert.equal(Math.round(box.p.bottom),height);
    assert.ok(Math.abs((box.r.left+box.r.right)/2-width/2)<2);assert.ok(box.r.top>=0&&box.r.bottom<=height);
    await evaluate('new Promise(r=>setTimeout(r,200))');assert.equal(await evaluate('scrollY'),box.y,'scanner start does not scroll page');
    if(width===390)await screenshot('scanner-centered-mobile');
    await click('#btn-scan-stop');await until('!document.body.classList.contains("scanner-active")');
    assert.equal(await evaluate('document.body.style.overflow'),'');
  }
  console.log('PASS: Legacy duplicates consolidated, barcode rescans stay one entry, double submit guarded, mobile scanner fixed and centered without scrolling (camera fixture).');
};
