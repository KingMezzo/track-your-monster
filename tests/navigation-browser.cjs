module.exports=async({cdp,evaluate,until,click,assert})=>{
  for(const page of ['scan','catalog','vault','health','settings','account']){
    await click(page==='settings'?'.header-settings':page==='health'?'[data-goto="health"]':page==='account'?'[data-view="account"]':'[data-view="'+page+'"]');
    await evaluate('window.scrollTo({top:180,behavior:"instant"});MonsterNavigation.remember();window.__beforeReload=true;');
    const position=await evaluate('scrollY');
    await cdp('Page.reload');
    await until('!window.__beforeReload && !!window.MonsterNavigation && !document.querySelector("#view-'+page+'").classList.contains("hidden") && !MonsterNavigation.restoring');
    assert.ok(Math.abs((await evaluate('scrollY'))-position)<=2,'restored scroll in '+page);
    assert.equal(await evaluate('document.body.classList.contains("scanner-active")'),false,'reload never restarts camera');
  }
  await click('[data-view="catalog"]');await click('[data-goto="health"]');
  const length=await evaluate('history.length');await click('[data-goto="health"]');
  assert.equal(await evaluate('history.length'),length,'current tab creates no duplicate history entry');
  await evaluate('history.back()');await until('!document.querySelector("#view-catalog").classList.contains("hidden") && !MonsterNavigation.restoring');
  await evaluate('history.forward()');await until('!document.querySelector("#view-health").classList.contains("hidden") && !MonsterNavigation.restoring');
  await evaluate('window.__beforeReload=true');await cdp('Page.reload');
  await until('!window.__beforeReload && !!window.MonsterNavigation && !document.querySelector("#view-health").classList.contains("hidden") && !MonsterNavigation.restoring');
  await evaluate('history.back()');await until('!document.querySelector("#view-catalog").classList.contains("hidden") && !MonsterNavigation.restoring');
  // Corrupt/unknown routes fall back to a real screen.
  const {identifier}=await cdp('Page.addScriptToEvaluateOnNewDocument',{source:'history.replaceState(null,"");for(const store of [sessionStorage,localStorage])store.setItem("monsterTracker.navigation.v1",JSON.stringify({page:"unknown",apiBase:"https://homecloud.tail25ac71.ts.net:10000"}));'});
  await evaluate('window.__beforeReload=true');await cdp('Page.reload');
  await until('!window.__beforeReload && !!window.MonsterNavigation && !document.querySelector("#view-scan").classList.contains("hidden")');
  await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  console.log('PASS: Main screens and scroll positions survive reload, invalid routes are rejected and camera stays off.');
};
