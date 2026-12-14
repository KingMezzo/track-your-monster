/* Store location only: no form values, passwords, codes or profile responses. */
(function () {
  "use strict";
  const key="monsterTracker.navigation.v1", base=window.MonsterConfig.apiBase;
  const pages=["scan","catalog","vault","friends","health","settings","account"];
  let state={page:"scan",scroll:0,social:null,account:null}, restoring=true, version=0;
  try {
    const raw=JSON.parse(sessionStorage.getItem(key) || localStorage.getItem(key));
    if(raw?.apiBase===base && pages.includes(raw.page))state={...state,...raw,
      scroll:Number.isFinite(raw.scroll)?Math.max(0,Math.min(raw.scroll,100000)):0};
  }catch(_){}
  const initial=JSON.parse(JSON.stringify(state));
  function save() {
    const value=JSON.stringify({...state,apiBase:base});
    try {sessionStorage.setItem(key,value);}catch(_){}
    try {localStorage.setItem(key,value);}catch(_){}
  }
  function remember() {
    if(restoring || document.body.classList.contains("scanner-active"))return;
    state.scroll=Math.round(window.scrollY);save();
  }
  function restoreScroll() {
    const y=state.scroll, ticket=version;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(ticket!==version)return;
      window.scrollTo({top:y,behavior:"instant"});restoring=false;
    }));
  }
  window.MonsterNavigation={
    initial,
    get page(){return state.page;},
    get restoring(){return restoring;},
    pageChanged(page,restore=false){
      if(!pages.includes(page))return false;
      state.page=page;
      if(!restore){++version;state.scroll=0;restoring=false;save();}
      return true;
    },
    social(owner,view,target=""){
      if(!/^[a-z0-9]{15}$/.test(owner))return;
      state.social={owner,view,target:/^[a-z0-9]{15}$/.test(target)?target:""};save();
    },
    account(owner,view){if(/^[a-z0-9]{15}$/.test(owner)){state.account={owner,view};save();}},
    clearPrivate(){state.social=null;state.account=null;save();},
    restoreScroll,
    settled(){++version;restoring=false;remember();},
    remember
  };
  let timer;
  window.addEventListener("scroll",()=>{clearTimeout(timer);timer=setTimeout(remember,150);},{passive:true});
  window.addEventListener("pagehide",remember);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)remember();});
})();
