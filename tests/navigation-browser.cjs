module.exports=async({cdp,evaluate,until,click,assert})=>{
  for(const page of ['scan','catalog','vault','health','settings','account']){
    await click(page==='settings'?'.header-settings':page==='account'?'.settings-account-link':'[data-view="'+page+'"]');
    await evaluate('window.scrollTo({top:180,behavior:"instant"});MonsterNavigation.remember();window.__beforeReload=true;');
    const position=await evaluate('scrollY');
    await cdp('Page.reload');
    await until('!window.__beforeReload && !!window.MonsterNavigation && !document.querySelector("#view-'+page+'").classList.contains("hidden") && !MonsterNavigation.restoring');
    assert.ok(Math.abs((await evaluate('scrollY'))-position)<=2,'restored scroll in '+page);
    assert.equal(await evaluate('document.body.classList.contains("scanner-active")'),false,'reload never restarts camera');
  }
  // Corrupt/unknown routes fall back to a real screen.
  const {identifier}=await cdp('Page.addScriptToEvaluateOnNewDocument',{source:'for(const store of [sessionStorage,localStorage])store.setItem("monsterTracker.navigation.v1",JSON.stringify({page:"unknown",apiBase:"https://homecloud.tail25ac71.ts.net:10000"}));'});
  await evaluate('window.__beforeReload=true');await cdp('Page.reload');
  await until('!window.__beforeReload && !!window.MonsterNavigation && !document.querySelector("#view-scan").classList.contains("hidden")');
  await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  console.log('PASS: Main screens and scroll positions survive reload, invalid routes are rejected and camera stays off.');
};
