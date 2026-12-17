/* Social state stays in memory; only device consent is persisted. */
(function(){
  "use strict";
  const account=window.MonsterAccount, base=window.MonsterConfig.apiBase;
  let state={phase:"guest",data:null,error:"",sync:""}, owner="", epoch=0, busy=false, timer, seasonTimer, loading, leagueSignature="";
  const emit=()=>window.dispatchEvent(new CustomEvent("monster:friends"));
  function announcePoints(result, ticket){
    if(ticket===epoch && Number.isInteger(result.pointsEarned) && result.pointsEarned>0){
      window.dispatchEvent(new CustomEvent("monster:league-points",{detail:result.pointsEarned}));
    }
  }
  let source="", consent={};
  try {
    source=localStorage.getItem("monsterTracker.publishDevice.v1") || crypto.randomUUID();
    localStorage.setItem("monsterTracker.publishDevice.v1",source);
    consent=JSON.parse(localStorage.getItem("monsterTracker.publishConsent.v1")) || {};
  }catch(_){source="";}
  const consentKey=()=>base+":"+owner;
  function remember(value){consent[consentKey()]=value;try{localStorage.setItem("monsterTracker.publishConsent.v1",JSON.stringify(consent));}catch(_){}}
  function message(e){
    if(e.status===409)return "Freigabe geändert. Einstellungen erneut aktualisieren.";
    if(e.publicMessage)return e.publicMessage;
    if(e.kind==="network")return "Keine Verbindung. Die Freundesdaten konnten nicht bestätigt werden. Versuche es erneut.";
    if(e.status===404)return "Die Freundesfunktion ist auf dem Server noch nicht eingerichtet.";
    if(e.status===401)return "Bitte melde dich erneut an.";
    if(e.status===429)return "Zu viele Versuche. Bitte warte etwas.";
    return "Aktion nicht bestätigt. Bitte aktualisiere den Stand und versuche es erneut.";
  }
  function selected(reviews){return window.MonsterCollection.sharedEntries().map(x=>({key:x.key,catalogId:x.catalogId,name:x.name,...(reviews?{rating:x.rating,tags:x.tags}:{})}));}
  function signature(entries){return JSON.stringify(entries.map(x=>({key:x.key,name:x.catalogId?"":x.name,rating:x.rating,tags:x.tags})).sort((a,b)=>a.key.localeCompare(b.key)));}
  async function load(){
    if(!owner)return;
    const ticket=epoch;
    if(loading)return loading;
    state={...state,phase:"loading",error:""};emit();
    loading=(async()=>{
      try{
        const data=await account.social();
        if(ticket!==epoch)return;
        if(data.self?.id!==owner || !Array.isArray(data.friends) || !data.publication)throw Error("invalid");
        state={phase:"ready",data,error:"",sync:state.sync};emit();schedule();
        clearTimeout(seasonTimer);
        const day=Date.parse(data.leagueSeason?.day+"T00:00:00Z");
        const remaining=(data.settings?.leagueEnabled && Number.isFinite(day) ? day+86400000 : Date.parse(data.leagueSeason?.endsAt))-Date.now();
        if (remaining>0) seasonTimer=setTimeout(load,Math.min(remaining+1000,2147483647));
      }catch(e){if(ticket===epoch){
        const stale=e.kind==="network" && state.data;
        state={phase:stale?"stale":"error",data:stale || null,error:message(e),sync:""};emit();
      }}
      finally{if(ticket===epoch)loading=null;}
    })();
    return loading;
  }
  async function perform(body){
    if(busy)throw Error("Eine Änderung wird gerade gespeichert. Versuche es gleich erneut.");
    busy=true;const ticket=epoch;
    try{
      const result=await account.social(body);
      if(ticket!==epoch)throw Error("changed");
      if(!["view","lookup"].includes(body.action)) {
        if (body.action==="revoke" || body.takeover || (body.action==="social-settings" && body.leagueEnabled!==state.data?.settings?.leagueEnabled)) leagueSignature="";
        if(body.action==="publish")remember(true);
        if(body.action==="revoke")remember(false);
        if (!body.action.startsWith("league-") || result.changed) await load();
        if (body.action.startsWith("league-")) announcePoints(result,ticket);
        if(["profile","publish","revoke"].includes(body.action))await account.refresh();
      }
      return result;
    }catch(e){if(ticket===epoch && e.status===409){remember(false);await load();}throw Object.assign(new Error(message(e)),{status:e.status});}
    finally{if(ticket===epoch)busy=false;}
  }
  async function recordComparison(target){
    const ticket=epoch;
    try {
      const result=await account.social({action:"league-compare",target});
      if (ticket===epoch && result.changed) await load();
      announcePoints(result,ticket);
    }catch(_) {
      // The comparison remains usable and a later opening can retry the points.
    }
  }
  let registering=false;const registered=new Set();
  async function registerBarcodes(){
    if(registering || state.phase!=="ready" || busy)return;
    registering=true;const ticket=epoch;
    try {
      for(const row of window.MonsterCollection.barcodeEntries?.() || []){
        if(ticket!==epoch)break;
        if(registered.has(owner+":"+row.barcode+":"+row.catalogId))continue;
        if(state.data.barcodeReviews?.some(x=>x.barcode===row.barcode.padStart(14,"0") && x.catalogId===row.catalogId))continue;
        registered.add(owner+":"+row.barcode+":"+row.catalogId);
        try{await perform({action:"barcode-submit",...row});}catch(e){registered.delete(owner+":"+row.barcode+":"+row.catalogId);throw e;}
      }
    }catch(_){}finally{registering=false;}
  }
  window.addEventListener("monster:barcode",registerBarcodes);
  window.addEventListener("monster:friends",registerBarcodes);
  window.addEventListener("monster:catalog",registerBarcodes);
  function schedule(){clearTimeout(timer);timer=setTimeout(sync,900);}
  async function syncLeague(p, ticket) {
    if (!state.data.leagueSeason || !state.data.settings?.leagueEnabled) return false;
    const shared=new Set(p.entries.map(x=>x.catalogId).filter(Boolean));
    const entries=window.MonsterCollection.sharedEntries().filter(x=>shared.has(x.catalogId))
      .map(x=>({id:x.catalogId,rated:x.rating>0,tagged:x.rating>0 && x.tags.length>0}));
    if (entries.length!==shared.size) return false;
    const barcodeStatus=(window.MonsterCollection.barcodeEntries?.() || []).map(x=>[
      x.barcode,x.catalogId,window.MonsterSharedBarcodes?.[x.barcode.padStart(14,"0")]
    ]);
    const key=JSON.stringify([p.revision,state.data.leagueSeason.month,entries,barcodeStatus,state.data.barcodeReviews]);
    if (key===leagueSignature) return false;
    const result=await account.social({action:"league-sync",source,revision:p.revision,entries});
    if (ticket===epoch) leagueSignature=key;
    return result;
  }
  async function sync(){
    await registerBarcodes();
    let p=state.data?.publication;
    if(busy){schedule();return;}
    if(state.phase!=="ready" || !source || !consent[consentKey()] || !p?.shared || p.source!==source)return;
    const entries=selected(p.shareReviews);
    const publishing=signature(entries)!==signature(p.entries);
    const ticket=epoch;busy=true;
    let published=false;
    if(publishing){state.sync="Änderungen werden geteilt …";emit();}
    try{
      if (publishing) {
        const result=await account.social({action:"publish",source,revision:p.revision,shareReviews:p.shareReviews,entries});
        if(ticket!==epoch)return;
        p=state.data.publication=result.publication;
        published=true;
      }
      const leagueResult=await syncLeague(p,ticket);
      if (leagueResult?.changed && ticket===epoch) {
        await load();
        announcePoints(leagueResult,ticket);
      }
      if(ticket===epoch && state.phase==="ready" && state.sync!=="Freigabe aktuell"){state.sync="Freigabe aktuell";emit();}
    }catch(e){if(ticket===epoch){
      if(e.status===409){
        if (publishing && !published) remember(false);
        state.sync="Freigabestand geändert. Einstellungen erneut aktualisieren.";
      } else state.sync="Änderungen noch nicht geteilt. Bei der nächsten Verbindung erneut versuchen.";
      emit();
    }}
    finally{if(ticket===epoch)busy=false;}
  }
  function accountChanged(){
    const id=["ready","loading"].includes(account.state.phase) && account.state.member ? account.state.member.id : "";
    if(account.state.phase==="loading" && !owner)return;
    if(id===owner)return;
    owner=id;++epoch;loading=null;busy=false;leagueSignature="";clearTimeout(timer);clearTimeout(seasonTimer);
    state={phase:id?"loading":"guest",data:null,error:"",sync:""};emit();if(id)load();
  }
  window.MonsterFriends={get state(){return state;},get source(){return source;},load,perform,selected,recordComparison,
    publish(reviews,takeover=false,revision=state.data.publication.revision,entries=selected(reviews)){
      if(!source)return Promise.reject(new Error("Speicher ist gesperrt. Bitte erlaube lokalen Speicher für die Freigabe."));
      return perform({action:"publish",entries,source,revision,shareReviews:reviews,takeover});
    }};
  window.addEventListener("monster:account",accountChanged);
  window.addEventListener("monster:collection",schedule);
  window.addEventListener("monster:catalog",schedule);
  window.addEventListener("storage",e=>{if(e.key==="monsterTracker.v1")load();});
  window.addEventListener("online",()=>{if(owner)load();});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden && owner)load();});
})();
