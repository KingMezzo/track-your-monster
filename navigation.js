/* Store location only: no form values, passwords, codes or profile responses. */
(function () {
  "use strict";
  const key="monsterTracker.navigation.v1", base=window.MonsterConfig.apiBase;
  const pages=["scan","catalog","vault","friends","health","settings","account"];
  let state={page:"scan",scroll:0,social:null,account:null}, restoring=true, version=0;
  try {
    const raw=history.state?.monsterRoute || JSON.parse(sessionStorage.getItem(key) || localStorage.getItem(key));
    if(raw?.apiBase===base && pages.includes(raw.page))state={...state,...raw,
      scroll:Number.isFinite(raw.scroll)?Math.max(0,Math.min(raw.scroll,100000)):0};
  }catch(_){}
  let initial=JSON.parse(JSON.stringify(state));
  const routeKey=s=>JSON.stringify([s.page,s.page==="friends"?[s.social?.view || "home",s.social?.target || ""]:s.page==="account"?s.account?.view || "profile":""]);
  let currentKey=routeKey(state);
  function writeHistory(push=false) {
    const data={...history.state,monsterRoute:{...state,apiBase:base}};
    try {history[push?"pushState":"replaceState"](data,"");}catch(_){}
  }
  function commitRoute() {
    const next=routeKey(state);
    writeHistory(!restoring && next!==currentKey);currentKey=next;save();
  }
  writeHistory();
  function save() {
    const value=JSON.stringify({...state,apiBase:base});
    try {sessionStorage.setItem(key,value);}catch(_){}
    try {localStorage.setItem(key,value);}catch(_){}
  }
  function remember() {
    if(restoring || document.body.classList.contains("scanner-active"))return;
    state.scroll=Math.round(window.scrollY);save();writeHistory();
  }
  function restoreScroll() {
    const y=state.scroll, ticket=version;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(ticket!==version)return;
      window.scrollTo({top:y,behavior:"instant"});restoring=false;
    }));
  }
  window.MonsterNavigation={
    get initial(){return initial;},
    get page(){return state.page;},
    get restoring(){return restoring;},
    pageChanged(page,restore=false){
      if(!pages.includes(page))return false;
      if(!restore)remember();
      state.page=page;
      if(!restore){
        if(page==="friends" && state.social)state.social={...state.social,view:"home",target:""};
        if(page==="account" && state.account)state.account={...state.account,view:"profile"};
        ++version;state.scroll=0;restoring=false;commitRoute();
      }
      return true;
    },
    social(owner,view,target=""){
      if(!/^[a-z0-9]{15}$/.test(owner))return;
      state.social={owner,view,target:/^[a-z0-9]{15}$/.test(target)?target:""};commitRoute();
    },
    account(owner,view){if(/^[a-z0-9]{15}$/.test(owner)){state.account={owner,view};commitRoute();}},
    clearPrivate(){state.social=null;state.account=null;currentKey=routeKey(state);save();writeHistory();},
    restoreScroll,
    settled(){++version;restoring=false;remember();},
    remember
  };
  window.addEventListener("popstate",e=>{
    const route=e.state?.monsterRoute;
    if(route?.apiBase!==base || !pages.includes(route.page))return;
    ++version;restoring=true;
    state={page:route.page,scroll:Number.isFinite(route.scroll)?Math.max(0,Math.min(route.scroll,100000)):0,social:route.social || null,account:route.account || null};
    initial=JSON.parse(JSON.stringify(state));currentKey=routeKey(state);save();
    window.dispatchEvent(new CustomEvent("monster:history"));
  });
  let timer;
  window.addEventListener("scroll",()=>{clearTimeout(timer);timer=setTimeout(remember,150);},{passive:true});
  window.addEventListener("pagehide",remember);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)remember();});
})();
