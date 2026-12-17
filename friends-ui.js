(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", () => {
    const api = window.MonsterFriends;
    const friendsRoot = document.getElementById("friends-root");
    const accountRoot = document.getElementById("account-social-root");
    const settingsRoot=document.getElementById("settings-social-root");
    const accountEvents=(name,handler)=>[accountRoot,settingsRoot].forEach(root=>root.addEventListener(name,handler));
    const title = document.getElementById("friends-title");
    const headingActions = document.getElementById("friends-heading-actions");
    const navigation = window.MonsterNavigation;
    let restorePending = true, lastData = null, detailRequest = 0, activeOwner = "", profileDraft = null, detailTarget = "";
    let view = "home", accountView = "profile", detail = null, found = null, shareDraft = null;
    let busy = false, notice = "", error = "", pendingCode = "", linkedCode = "", generation = 0, messageArea = "friends";
    const esc = x => String(x ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const button = (label, action, id = "", primary = false) => `<button type="button" class="btn ${primary ? "btn-neon" : "btn-ghost"}" data-social="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
    const textButton = (label, action, id = "") => `<button type="button" class="account-text-button" data-social="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
    const date = value => value ? new Date(value).toLocaleString("de-DE", {dateStyle:"medium",timeStyle:"short"}) : "";
    const status = p => p?.shared ? `Aktualisiert am ${date(p.publishedAt)}` : "Sammlung nicht geteilt";
    const varietyCount = n => `${n} ${n === 1 ? "Sorte" : "Sorten"}`;

    function cards(entries, reviews) {
      if (!entries.length) return '<p class="hint">Keine Sorten in diesem Stand.</p>';
      return `<div class="shared-grid">${entries.map(x => {
        const p = window.MonsterDB.byId(x.catalogId);
        return `<article class="shared-card" data-rarity="${rarityTier(p)}">${p ? `<img src="${esc(window.MonsterDB.localImage(p))}" alt="" loading="lazy">` : '<div class="custom-product-label">Eigene Sorte</div>'}<h3>${esc(p?.sub || x.name)}</h3>${rarity(p)}${reviews ? `<p>${x.rating ? "★".repeat(x.rating) + "☆".repeat(5 - x.rating) : "Noch keine Bewertung"}</p>${x.tags?.length ? `<p class="hint">${esc(x.tags.join(" · "))}</p>` : ""}` : ""}</article>`;
      }).join("")}</div>`;
    }

    function people(list, kind) {
      if (!list.length) return '<p class="hint">Hier gibt es gerade keine Einträge.</p>';
      return `<div class="friend-list">${list.map(p => {
        if (kind === "friends") return `<button type="button" class="friend-row friend-open" data-social="open" data-id="${esc(p.id)}"><span class="friend-info"><strong>${esc(p.displayName)}</strong><span class="hint">${esc(status(p))}</span></span><span class="row-arrow" aria-hidden="true">→</span></button>`;
        return `<div class="friend-row"><strong>${esc(p.displayName)}</strong><div class="friend-actions">${kind === "incoming" ? button("Annehmen", "accept", p.id) + textButton("Ablehnen", "reject", p.id) + `<details class="contact-menu"><summary aria-label="Kontaktoptionen für ${esc(p.displayName)}">⋯</summary>${textButton("Blockieren", "block", p.id)}</details>` : kind === "outgoing" ? textButton("Zurückziehen", "cancel", p.id) : textButton("Entsperren", "unblock", p.id)}</div></div>`;
      }).join("")}</div>`;
    }

    function outgoing(d) {
      return d.outgoing.length ? `<details class="outgoing-requests"><summary>Gesendete Anfragen (${d.outgoing.length})</summary>${people(d.outgoing, "outgoing")}</details>` : "";
    }

    let compareFilter="common", selectedCan="";
    function comparison() {
      const publication=detail.publication;
      if(!publication?.shared)return '<p class="hint">Sammlung nicht freigegeben.</p>';
      const local=window.MonsterCollection.sharedEntries(),remote=publication.entries;
      const mine=new Set(local.filter(x=>x.catalogId).map(x=>x.catalogId));
      const theirs=new Set(remote.filter(x=>x.catalogId).map(x=>x.catalogId));
      const groups={common:remote.filter(x=>x.catalogId && mine.has(x.catalogId)),me:local.filter(x=>!x.catalogId || !theirs.has(x.catalogId)),them:remote.filter(x=>!x.catalogId || !mine.has(x.catalogId))};
      const labels={common:"Gemeinsam",me:"Nur ich",them:"Nur Freund"};
      const rows=groups[compareFilter].slice().sort((a,b)=>a.name.localeCompare(b.name,"de"));
      const selected=rows.find(x=>x.key===selectedCan);
      return `<div class="comparison-visual"><div class="comparison-owners"><span class="comparison-owner owner-me">Du</span><span class="comparison-owner owner-them">${esc(detail.person.displayName)}</span></div><section class="vending-machine" aria-labelledby="vending-title"><div class="vending-marquee"><h2 id="vending-title">DOSENVERGLEICH</h2><span class="vending-power"><span aria-hidden="true">&#9679;</span> BEREIT</span></div><div class="vending-body"><div class="vending-glass"><div class="vending-shelves">${rows.map((x,i)=>{const product=window.MonsterDB.byId(x.catalogId);return `<button type="button" data-rarity="${rarityTier(product)}" class="vending-slot ${selectedCan===x.key?'slot-selected':''}" data-social="select-can" data-id="${esc(x.key)}" aria-pressed="${selectedCan===x.key}"><span class="slot-code">${String(i+1).padStart(2,'0')}</span><span class="vending-can-image">${product?`<img src="${esc(window.MonsterDB.localImage(product))}" alt="" loading="lazy">`:'&#9670;'}</span><span class="vending-product-name">${esc(product?.sub || x.name)}</span></button>`;}).join("") || '<p class="vending-empty">Keine Sorten in diesem Fach.</p>'}${Array.from({length:Math.max(0,12-rows.length)},()=>'<span class="machine-empty-bay" aria-hidden="true"><i></i></span>').join('')}</div></div><aside class="vending-touch"><div class="machine-speaker" aria-hidden="true"></div><span class="machine-panel-label">TOUCH</span><div class="vending-filters" aria-label="Vergleich filtern">${Object.keys(labels).map(key=>`<button type="button" class="filter-btn ${compareFilter===key?'selected':''}" data-social="compare-filter" data-id="${key}" aria-pressed="${compareFilter===key}">${labels[key]} <span>${groups[key].length}</span></button>`).join("")}</div><div class="vending-display" aria-live="polite">${selected?`<strong>${esc(window.MonsterDB.byId(selected.catalogId)?.sub || selected.name)}</strong>${rarity(window.MonsterDB.byId(selected.catalogId))}${compareFilter==='me' || compareFilter==='common'?`<p>Du: ${local.find(x=>x.catalogId && x.catalogId===selected.catalogId || x.key===selected.key)?.rating || '\u2013'} / 5</p>`:''}${compareFilter!=='me'?`<p>${esc(detail.person.displayName)}: ${publication.shareReviews?(selected.rating || '\u2013')+' / 5':'Bewertung privat'}</p>`:''}`:'Tippe auf eine Dose für Details.'}</div><div class="machine-payment" aria-hidden="true"><span>▰</span><i></i></div><div class="machine-keypad" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="machine-return" aria-hidden="true"></div></aside></div><div class="vending-base"><div class="machine-output"><span class="vending-tray" aria-hidden="true"><span>PUSH</span></span><span class="machine-output-label">DEIN SAMMLUNGSVERGLEICH</span></div><span class="vending-light" aria-hidden="true"></span></div></section></div>`;
    }
    function rarityTier(product) {
      return ["common","bombastic","legendary"].includes(product?.rarity)?product.rarity:"unset";
    }
    function rarity(product) {
      const names={common:"Gewöhnlich",bombastic:"Bombastisch",legendary:"Toxisch legendär"},value=product?.rarity;
      return `<span class="rarity rarity-${names[value]?value:'unset'}"><svg class="rarity-crown" viewBox="0 0 32 26" aria-hidden="true"><path d="M3 7l7 5 6-9 6 9 7-5-4 15H7z"/><path d="M8 18h16M12 14h.1M20 14h.1"/></svg><span>${names[value] || 'Nicht eingestuft'}</span></span>`;
    }
    function trophyArt(rule,large=false) {
      return `<span class="trophy-art ${large?'trophy-large':''}" aria-hidden="true"><span class="trophy-orbit"></span><svg class="trophy-crest" viewBox="0 0 200 210" fill="none"><path class="trophy-laurel" d="M52 161C15 135 16 79 38 55M148 161c37-26 36-82 14-106M36 116l-15-9m15 26-15-2m24 19-16 3m4-52-12-13m14-3-7-15m126 46 15-9m-15 26 15-2m-24 19 16 3m-4-52 12-13m-14-3 7-15"/><path class="trophy-ribbon" d="m63 145-9 49 24-11 13 20 9-48 9 48 13-20 24 11-9-49"/><path class="trophy-shield" d="M100 30 157 55v58c0 34-32 58-57 71-25-13-57-37-57-71V55z"/><path class="trophy-facet" d="M100 38v135M51 60l49 29 49-29M51 110l49-21 49 21"/><path class="trophy-inner" d="m100 45 43 20v47c0 25-23 46-43 57-20-11-43-32-43-57V65z"/><path class="trophy-crown" d="m70 28-5-18 20 9L100 3l15 16 20-9-5 18z"/><path class="trophy-jewel" d="m100 17 5 6-5 6-5-6zM97 153l3-4 3 4-3 4z"/></svg><span class="trophy-core ${large?'award-symbol':''}">${esc(rule.symbol || '◆')}</span><span class="trophy-spark spark-one">✦</span><span class="trophy-spark spark-two">✧</span><span class="trophy-spark spark-three">✦</span></span>`;
    }
    function badgeTier(rule) {
      const tier=rule.badgeTier || rule.rarity;
      return ["common","bombastic","legendary"].includes(tier) ? tier : "common";
    }
    function badgeCount(rule,ids) {
      if(rule.rule==="catalog_complete") return window.MonsterDB.CATALOG.filter(item=>window.MonsterCollection.collectedIds().includes(item.id)).length;
      return ids.filter(id=>(!rule.catalogIds?.length || rule.catalogIds.includes(id)) &&
        (rule.rule==="collection_count" || (rule.rule==="rarity_count" && rule.rarity && window.MonsterDB.byId(id)?.rarity===rule.rarity))).length;
    }
    function medalCards(rules,rows=null) {
      if(rules===null)return '<p class="hint">Abzeichen sind privat.</p>';
      const ids=rows ? [...new Set(rows.map(x=>x.catalogId).filter(id=>window.MonsterDB.byId(id)))] : [];
      return `<div class="medal-grid">${rules.map(rule=>{
        const count=badgeCount(rule,ids);
        const threshold=rule.rule==="catalog_complete" ? window.MonsterDB.CATALOG.length : rule.threshold;
        const unlocked=rows===null || (threshold>0 && count>=threshold);
        if (!unlocked && rule.hideUntilEarned) return '';
        return `<article class="medal-card ${unlocked?'medal-earned':'medal-locked'} rarity-${badgeTier(rule)}"><span class="medal-card-kicker">${unlocked?'ERRUNGENSCHAFT':'NOCH GESPERRT'}</span>${unlocked?`<button type="button" class="medal-replay" data-social="preview-award" data-id="${esc(rule.slug)}" aria-label="${esc(rule.title)} ansehen">${trophyArt(rule)}</button>`:trophyArt(rule)}<strong>${esc(rule.title)}</strong><p>${esc(rule.description)}</p><small class="medal-card-status">${unlocked?'✦ Freigeschaltet':Math.min(count,threshold)+' / '+threshold}</small></article>`;
      }).join('') || '<p class="hint">Noch keine Abzeichen.</p>'}</div>`;
    }
    const completeBadge={slug:"katalog-komplett",title:"Katalog komplett",description:"Alle aktuellen Sorten in deiner Katalogsammlung.",symbol:"★",rule:"catalog_complete",threshold:1,badgeTier:"legendary",privateBadge:true};
    function achievementRules(data) {
      return [...(data.achievementDefinitions || []).filter(rule=>rule.slug!==completeBadge.slug),completeBadge];
    }
    function eligibleEntries(){
      const rejected=new Set((api.state.data?.barcodeReviews || []).filter(x=>x.status==="rejected").map(x=>x.barcode));
      const codes=(window.MonsterCollection.barcodeEntries?.() || []).filter(x=>!rejected.has(x.barcode.padStart(14,"0")));
      const ids=new Set(codes.filter(x=>window.MonsterSharedBarcodes?.[x.barcode.padStart(14,"0")]===x.catalogId).map(x=>x.catalogId));
      return window.MonsterCollection.sharedEntries().filter(x=>ids.has(x.catalogId));
    }
    let awardQueue=[], showingAward=false, awardOwner="", awardDialog=null, celebratedActivity="";
    const pointsToast=document.createElement("div");
    pointsToast.className="league-points-toast";
    pointsToast.setAttribute("role","status");
    pointsToast.setAttribute("popover","manual");
    document.body.append(pointsToast);
    let toastTimer, toastAnimation, pendingPoints=0;
    function hidePoints(){
      clearTimeout(toastTimer);
      toastAnimation?.cancel();
      pointsToast.hidePopover?.();
      pointsToast.classList.remove("visible");
      pendingPoints=0;
    }
    function raisePoints(){
      if(!pendingPoints) return;
      pointsToast.hidePopover?.();
      pointsToast.showPopover?.();
    }
    window.addEventListener("monster:league-points",event=>{
      pendingPoints+=event.detail;
      clearTimeout(toastTimer);
      toastAnimation?.cancel();
      pointsToast.textContent=`+${pendingPoints} ${pendingPoints===1?"Ligapunkt":"Ligapunkte"}`;
      pointsToast.classList.add("visible");
      raisePoints();
      const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
      if(!reduced) toastAnimation=pointsToast.animate([{opacity:0,translate:"0 -8px"},{opacity:1,translate:"0 0"}],{duration:220,easing:"ease-out"});
      toastTimer=setTimeout(()=>{
        if(reduced){hidePoints();return;}
        toastAnimation=pointsToast.animate([{opacity:1},{opacity:0,translate:"0 -5px"}],{duration:200,easing:"ease-in",fill:"forwards"});
        toastAnimation.onfinish=hidePoints;
      },2200);
    });
    function flame() {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 5 6 6 6 10 1-1 2-2 2-3 1 2 2 4 2 6a10 10 0 0 1-20 0c0-4 3-7 5-9 0 3 1 4 2 4 2-2 3-5 3-8Z"/></svg>';
    }
    function checkAwards(){
      const d=api.state.data;
      if(api.state.phase==="guest"){hidePoints();awardQueue=[];awardDialog?.close();awardOwner="";return;}
      if(!d || !["ready","loading"].includes(api.state.phase))return;
      if(awardOwner!==d.self.id){hidePoints();awardQueue=[];awardDialog?.close();awardOwner=d.self.id;celebratedActivity="";}
      const rows=eligibleEntries(),ids=new Set(rows.map(x=>x.catalogId));
      const earned=achievementRules(d).filter(r=>{const target=r.rule==="catalog_complete"?window.MonsterDB.CATALOG.length:r.threshold;return target>0 && badgeCount(r,[...ids])>=target;});
      const key="monsterTracker.awards.v1:"+window.MonsterConfig.apiBase+":"+d.self.id;
      try{
        const old=JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key,JSON.stringify(earned.map(r=>r.slug)));
        awardQueue=awardQueue.filter(r=>r.activity || earned.some(x=>x.slug===r.slug));
        if(Array.isArray(old))awardQueue.push(...earned.filter(r=>!old.includes(r.slug) && !awardQueue.some(x=>x.slug===r.slug)));
      }catch(_){}
      if(awardDialog && !awardDialog.dataset.activity && !earned.some(r=>r.slug===awardDialog.dataset.slug))awardDialog.close();
      const season=d.leagueSeason, day=season?.day;
      if(api.state.phase==="ready" && d.settings?.leagueEnabled && d.publication.shared && season?.activeDates?.includes(day) && celebratedActivity!==day){
        celebratedActivity=day;
        const activityKey=key+":activity";
        let seen=false;
        try {
          seen=localStorage.getItem(activityKey)===day;
          localStorage.setItem(activityKey,day);
        }catch(_){}
        if(!seen)awardQueue.push({slug:"activity-"+day,activity:day,title:"Flamme entfacht",description:"Heute warst du in der Freundesliga aktiv."});
      }
      showAward();
    }
    function showAward(){
      if(showingAward || !awardQueue.length || document.querySelector('.modal:not(.hidden)') || document.querySelector('dialog[open]'))return;
      const r=awardQueue.shift(),dialog=document.createElement('dialog');showingAward=true;awardDialog=dialog;
      dialog.className="award-dialog rarity-"+badgeTier(r);
      dialog.dataset.slug=r.slug;
      if(r.activity) dialog.dataset.activity=r.activity;
      dialog.setAttribute('aria-labelledby','award-title');
      dialog.setAttribute('aria-describedby','award-description');
      const particles=Array.from({length:18},(_,i)=>{const angle=i*Math.PI/9;return `<i style="--px:${Math.round(Math.cos(angle)*145)}px;--py:${Math.round(Math.sin(angle)*130)}px;--turn:${i*37}deg;--delay:${(i%5)*.045}s"></i>`;}).join('');
      dialog.innerHTML=`<div class="award-scene"><div class="award-burst" aria-hidden="true"></div><div class="award-particles" aria-hidden="true">${particles}</div><span class="award-eyebrow">${r.activity?"SAMMLUNGSAKTIVITÄT":"✦ ABZEICHEN FREIGESCHALTET ✦"}</span><div class="award-stage">${r.activity?`<span class="league-flame lit ignite">${flame()}</span>`:trophyArt(r,true)}</div><div class="award-copy"><span class="award-divider" aria-hidden="true">◆</span><h2 id="award-title">${esc(r.title)}</h2><p id="award-description">${esc(r.description)}</p></div><button class="btn btn-neon award-continue" autofocus>Weiter <span aria-hidden="true">→</span></button></div>`;
      const previous=document.activeElement;
      dialog.querySelector('button').onclick=()=>dialog.close();
      dialog.addEventListener('close',()=>{dialog.remove();showingAward=false;awardDialog=null;previous?.focus();showAward();});document.body.append(dialog);dialog.showModal();
      raisePoints();
    }
    window.addEventListener("monster:friends",checkAwards);
    window.addEventListener("monster:collection",checkAwards);
    window.addEventListener("monster:catalog",checkAwards);
    window.addEventListener("monster:modal-closed",showAward);
    document.addEventListener("click",()=>setTimeout(showAward,0));
    function socialFeatures(d) {
      const settings=d.settings || {};
      return `<section class="panel"><h2>Deine Abzeichen</h2>${medalCards(achievementRules(d),eligibleEntries())}<p class="hint">Freunde sehen Abzeichen nur bei geteilter Sammlung und aktivierter Sichtbarkeit. Katalog komplett ist nur auf diesem Gerät sichtbar.</p></section><section class="panel profile-feature-settings"><h2>Freundesfeatures</h2><form id="social-settings"><label class="sharing-setting"><span>Abzeichen für Freunde sichtbar</span><input class="sharing-switch" role="switch" type="checkbox" name="shareAchievements" ${settings.shareAchievements?'checked':''}></label><label class="sharing-setting"><span><strong>An der monatlichen Freundesliga teilnehmen</strong><small>Freunde in der Liga sehen deine Punkte und dein Level.</small></span><input class="sharing-switch" role="switch" type="checkbox" name="leagueEnabled" ${settings.leagueEnabled?'checked':''} ${!d.publication.shared?'disabled':''}></label><p class="hint">${d.publication.shared?"Neue Aktionen zählen nach dem ersten Abgleich mit deiner Sammlung.":"Für die Liga zuerst die Sammlung teilen."}</p><button type="submit" class="btn btn-neon">Freundesfeatures speichern</button></form></section>`;
    }
    function league(d) {
      const season=d.leagueSeason, self=d.league?.find(x=>x.id===d.self.id);
      if (!season) return '<section class="panel"><h2>Freundesliga</h2><p class="hint">Die Monatsliga ist gerade nicht verfügbar.</p></section>';
      if (!self) return `<section class="panel league-card"><h2>Freundesliga</h2><p>${d.publication.shared?"Aktiviere die Freundesliga und sammle Punkte auf dem monatlichen Ligapfad.":"Teile deine Sammlung und aktiviere die Freundesliga, um mitzumachen."}</p><button type="button" class="btn btn-neon" data-goto="settings">Zu den Einstellungen</button>${seasonHistory(season)}</section>`;
      const days=Math.ceil((Date.parse(season.endsAt)-Date.now())/86400000);
      const next=season.levels[self.level], start=season.levels[self.level-1];
      const progress=next===undefined ? 100 : Math.round(100*(self.points-start)/(next-start));
      return `<section class="panel league-card">
        <div class="league-card-heading"><div><p class="eyebrow">${esc(monthName(season.month))}</p><h2>${view==="league"?"Dein Monat":"Freundesliga"}</h2></div><span class="league-time">${days>1?`Noch ${days} Tage`:days===1?"Letzter Tag":"Monat beendet"}</span></div>
        ${api.state.phase==="stale"?`<p class="hint">Zuletzt bestätigter Stand. ${textButton("Erneut versuchen","refresh")}</p>`:""}
        <p class="league-score"><strong>${self.points}</strong> Punkte <span>Level ${self.level}</span></p>
        <progress value="${progress}" max="100" aria-label="Fortschritt zum nächsten Level"></progress>
        <p class="hint">${next===undefined?"Höchstes Level erreicht":`Noch ${next-self.points} Punkte bis Level ${self.level+1}`}</p>
        <div class="league-card-footer"><strong>${d.league.length>1?`Platz ${self.rank} von ${d.league.length}`:"Noch keine Freunde in der Liga"}</strong>${view==="league"?"":button("Ligapfad ansehen →","league","",true)}</div>
      </section>`;
    }
    const monthName=month=>new Date(month+"-01T00:00:00Z").toLocaleDateString("de-DE",{month:"long",year:"numeric",timeZone:"UTC"});
    function leagueActivity(d) {
      const season=d.leagueSeason;
      if (!season?.weekStart || !d.league.some(p=>p.id===d.self.id)) return "";
      const monday=Date.parse(season.weekStart+"T00:00:00Z");
      const dates=new Set(season.activeDates);
      return `<section class="panel league-details"><h2>Sammlungsaktivität</h2><ol class="league-flames">${["Mo","Di","Mi","Do","Fr","Sa","So"].map((label,i)=>{
        const date=new Date(monday+i*86400000).toISOString().slice(0,10);
        const lit=dates.has(date), ignite=awardDialog?.dataset.activity===date;
        return `<li><span class="league-flame${lit?" lit":""}${ignite?" ignite":""}" role="img" aria-label="${lit?"Aktiv":"Keine Aktivität"}">${flame()}</span><span>${label}</span></li>`;
      }).join("")}</ol><p class="hint">${dates.size} von 7 Tagen aktiv</p></section>`;
    }
    const leagueCopy={
      find:["Neue Sorte scannen","Bestätigte Katalogsorte · beim ersten Fund"],
      rating:["Sorte bewerten","Erste Bewertung einer Katalogsorte"],
      tag:["Geschmackstag ergänzen","Erster Tag für eine bewertete Katalogsorte"],
      shelf:["Monatsregal","Wähle vorhandene Sorten aus deiner Sammlung"],
      compare:["Dosenvergleich öffnen","Mit einem bestätigten Freund"],
      activity:["Sammlungsaktivität","An 3 verschiedenen Tagen in einer Woche aktiv"]
    };
    const leagueMedals=["","","Bronze","Silber","Gold"];
    function seasonHistory(season) {
      if (!season.history.length) return "";
      return `<details class="panel league-details" id="league-history"><summary>Saisonrückblick · ${esc(monthName(season.history[0].month))}</summary><ul>${season.history.map(x=>`<li><strong>${esc(monthName(x.month))}</strong><span>${x.points} Punkte · Level ${x.level}${x.rank && x.participants>1?` · Platz ${x.rank} von ${x.participants}`:""}</span>${leagueMedals[x.level-1]?`<span class="league-medal" data-level="${x.level}">◆ ${leagueMedals[x.level-1]}</span>`:""}</li>`).join("")}</ul></details>`;
    }
    function leaguePath(d) {
      const season=d.leagueSeason, self=d.league.find(x=>x.id===d.self.id);
      if (!self) return league(d);
      const groups=new Map(season.levels.map((points,i)=>[points,{level:i+1,people:[]}]));
      for (const person of d.league) {
        if (!groups.has(person.points)) groups.set(person.points,{people:[]});
        groups.get(person.points).people.push(person);
      }
      const stops=[...groups].sort(([a],[b])=>b-a);
      const shelf=season.tasks.find(x=>x.kind==="shelf");
      const options=d.publication.entries.filter(x=>x.catalogId && !season.shelf.includes(x.catalogId));
      const shelfForm=shelf.count<shelf.limit && options.length ? `<form id="league-shelf-form" class="league-shelf-form"><label class="sr-only" for="league-shelf-sort">Sorte fürs Monatsregal</label><select class="input" id="league-shelf-sort" name="sort" required><option value="">Sorte auswählen</option>${options.map(x=>`<option value="${esc(x.catalogId)}">${esc(window.MonsterDB.byId(x.catalogId)?.sub || x.name)}</option>`).join("")}</select><button class="btn btn-neon" type="submit">Ins Monatsregal</button></form>` : "";
      return `${league(d)}
        <section class="panel league-board"><div class="league-card-heading"><h2>Ligapfad</h2>${textButton("Meine Position","league-center")}</div>
        <div class="league-path" tabindex="0" aria-label="Ligapfad, höchste Punktzahl zuerst"><ol>${stops.map(([points,stop],i)=>`<li class="league-stop${points<=self.points?" reached":""}" style="--gap:${Math.min(96,Math.round(((stops[i-1]?.[0] ?? points)-points)*.65))}px">${stop.level?`<div class="league-milestone" data-level="${stop.level}"><strong>◆ Level ${stop.level}</strong><span>${points} Punkte${leagueMedals[stop.level-1]?` · ${leagueMedals[stop.level-1]}`:""}</span></div>`:""}${stop.people.length?`<ul class="league-players">${stop.people.map(person=>`<li class="league-player${person.id===d.self.id?" league-self":""}">${profileImage(person.favoriteCatalogId,person.displayName)}<div><strong>${person.id===d.self.id?"Du":esc(person.displayName)}</strong><small>Platz ${person.rank} · ${person.points} Punkte</small></div></li>`).join("")}</ul>`:""}</li>`).join("")}</ol></div></section>
        <details class="panel league-details" id="league-tasks"><summary>So bekommst du Punkte</summary><ul>${season.tasks.filter(task=>Object.hasOwn(leagueCopy,task.kind)).map(task=>{
          const [name,help]=leagueCopy[task.kind];
          const progress=task.kind==="activity" ? `${Math.min(season.activityDays,3)} von 3 Tagen` : `${task.count} / ${task.limit} ${task.weekly?"diese Woche":"diesen Monat"}`;
          return `<li><strong>${name} <span class="text-neon">+${task.points}</span></strong><span>${help} · ${progress}</span>${task.kind==="shelf"?shelfForm:""}</li>`;
        }).join("")}</ul><p class="hint">Die Woche beginnt montags. Wochenfortschritt startet auch am Monatsanfang neu. Für Punkte zählt der Tag der Bestätigung durch den Server (UTC). Bewertungen und Tags bleiben entsprechend deiner Freigabe privat. Die Liga sieht nur Gesamtpunkte, Level und Rang.</p></details>
        <details class="panel league-details" id="league-ledger"><summary>Deine Punkte</summary>${season.events.length?`<ul>${season.events.filter(e=>Object.hasOwn(leagueCopy,e.kind)).map(e=>`<li><strong>+${e.points} · ${esc(leagueCopy[e.kind][0])}</strong><span>${esc(e.label)} · ${esc(e.day.slice(8,10))}.${esc(e.day.slice(5,7))}.</span></li>`).join("")}</ul>`:'<p class="hint">Du hast diesen Monat noch keine Punkte gesammelt.</p>'}</details>
        ${seasonHistory(season)}`;
    }
    function centerLeague() {
      const path=friendsRoot.querySelector(".league-path"), self=path?.querySelector(".league-self");
      if (self) path.scrollTop+=self.getBoundingClientRect().top-path.getBoundingClientRect().top-(path.clientHeight-self.offsetHeight)/2;
    }

    function friendsContent(d) {
      if (view === "league") return leaguePath(d);
      if (view === "home") return `${d.incoming.length ? `<button type="button" class="request-link" data-social="requests"><span>${d.incoming.length === 1 ? "Eine neue Anfrage" : d.incoming.length + " neue Anfragen"}</span><span aria-hidden="true">→</span></button>` : ""}${d.friends.length ? people(d.friends, "friends") : '<div class="social-empty"><h2>Noch keine Freunde</h2><p class="hint">Füge einen Freund per Code hinzu oder teile deinen eigenen Code.</p></div>'}${outgoing(d)}${league(d)}${leagueActivity(d)}`;
      if (view === "requests") return `<h2>Eingegangen</h2>${d.incoming.length ? people(d.incoming, "incoming") : '<p class="hint">Keine offenen Anfragen.</p>'}${outgoing(d)}`;
      if (view === "add") return `<div class="social-options"><button type="button" class="option-row" data-social="code-entry"><span><strong>Code eingeben</strong><span class="hint">Einen Freund über seinen Code finden</span></span><span aria-hidden="true">→</span></button><button type="button" class="option-row" data-social="share-code"><span><strong>Eigenen Code teilen</strong><span class="hint">Deinen Freund einladen, dich hinzuzufügen</span></span><span aria-hidden="true">→</span></button></div>`;
      if (view === "code-entry") {
        if (!found) return `<div class="panel social-form-panel"><form id="friend-search"><label class="label" for="friend-code">Freundescode</label><input id="friend-code" class="input w-full" required minlength="16" maxlength="19" autocomplete="off" autocapitalize="characters" value="${esc(pendingCode)}"><button class="btn btn-neon mt-3" type="submit">Profil suchen</button></form></div>`;
        const relationship = found.relationship;
        return `<div class="panel social-form-panel"><h2>${esc(found.person.displayName)}</h2><p class="hint">${relationship === "accepted" ? "Ihr seid bereits befreundet." : relationship === "pending" ? (found.direction === "outgoing" ? "Anfrage bereits gesendet." : "Es liegt bereits eine Anfrage vor.") : "Nach der Annahme seid ihr befreundet. Deine Sammlung bleibt privat, bis du sie freigibst."}</p>${relationship === "none" ? button("Anfrage senden", "request", "", true) : relationship === "accepted" ? button("Sammlung öffnen", "open", found.person.id, true) : button("Zu den Anfragen", "requests", "", true)}${textButton("Anderen Code eingeben", "change-code")}</div>`;
      }
      if (view === "share-code") return `<div class="panel social-form-panel"><h2>Dein Freundescode</h2><p class="friend-code">${esc(d.code.match(/.{1,4}/g).join(" "))}</p><div class="social-toolbar">${button("Code kopieren", "copy", "", true)}${button("Link teilen", "share")}</div><p class="hint">Dein Freund kann den Code unter „Hinzufügen → Code eingeben“ nutzen.</p></div>`;
      if (view === "friend" && detail) {
        const p = detail.publication, favorite = window.MonsterDB.byId(detail.person.favoriteCatalogId);
        return `<section class="panel"><h2>Abzeichen</h2>${medalCards(detail.achievements ?? null)}</section><div class="friend-collection-header"><div><p class="hint">${esc(status(p))}</p>${favorite ? `<p class="hint">Lieblingssorte: ${esc(favorite.sub)}</p>` : ""}</div><div class="friend-actions">${p?.shared ? button("Sammlungen vergleichen", "compare", "", true) : ""}<details class="contact-menu"><summary>Kontakt verwalten</summary>${textButton("Freundschaft beenden", "remove", detail.person.id)}${textButton("Blockieren", "block", detail.person.id)}</details></div></div>${p?.shared ? `${!p.shareReviews ? '<p class="hint">Bewertungen und Tags sind nicht freigegeben.</p>' : ""}${cards(p.entries, p.shareReviews)}` : '<div class="social-empty"><p class="hint">Dein Freund hat noch keine Sammlung geteilt.</p></div>'}`;
      }
      if (view === "compare" && detail) return comparison();
      return "";
    }

    const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${name === "lock" ? '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>' : name === "people" ? '<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M22 21v-3a7 7 0 0 0-5-6"/>' : '<path d="M4 5h16v14H4zM8 9h8M8 13h5"/>'}</svg>`;
    function profileImage(favorite, name, editor = false) {
      const product = window.MonsterDB.byId(favorite);
      return `<div class="profile-picture" ${editor ? 'id="profile-picture-preview"' : ""}>${product ? `<img src="${esc(window.MonsterDB.localImage(product))}" alt="Lieblingsmonster: ${esc(product.sub)}">` : `<span class="profile-initial" aria-label="Noch keine Lieblingssorte">${esc(Array.from(name || "?")[0].toUpperCase())}</span>`}</div>`;
    }
    function profileEditor(d) {
      const favorite = profileDraft?.favoriteCatalogId ?? d.self.favoriteCatalogId;
      return `${textButton("← Mein Profil", "profile")}<div class="panel profile-editor"><form id="friend-profile">${profileImage(favorite, d.self.displayName, true)}<label class="label" for="friend-name">Anzeigename</label><input class="input w-full" id="friend-name" maxlength="32" value="${esc(profileDraft?.displayName ?? d.self.displayName)}"><label class="label mt-3" for="friend-favorite">Dein Lieblingsmonster</label><select id="friend-favorite" class="input w-full"><option value="">Noch keines ausgewählt</option>${favorite && !window.MonsterDB.CATALOG.some(x => x.id === favorite) ? `<option value="${esc(favorite)}" selected>${esc(window.MonsterDB.byId(favorite)?.sub || favorite)}</option>` : ""}${window.MonsterDB.CATALOG.map(x => `<option value="${esc(x.id)}" ${favorite === x.id ? "selected" : ""}>${esc(x.sub)}</option>`).join("")}</select><button class="btn btn-neon w-full mt-4" type="submit">Speichern</button></form></div>`;
    }
    function visualAccount(d) {
      const p = d.publication, favorite = window.MonsterDB.byId(d.self.favoriteCatalogId);
      const sharing = shareDraft ?? {collection:p.shared, reviews:p.shared && p.shareReviews};
      const reviews = sharing.reviews;
      const rows = p.shared ? p.entries : api.selected(reviews);
      const pictures = rows.map(x => window.MonsterDB.byId(x.catalogId)).filter(Boolean).slice(0, 3);
      const changed = sharing.collection !== p.shared || (sharing.collection && reviews !== p.shareReviews);
      return `<div class="account-dashboard"><section class="panel profile-hero">${profileImage(d.self.favoriteCatalogId, d.self.displayName)}<h2>${esc(d.self.displayName)}</h2><p class="profile-favorite">${esc(favorite?.sub || "Wähle dein Lieblingsmonster")}</p>${button("Profil bearbeiten", "edit-profile")}</section>${socialFeatures(d)}<section class="panel sharing-card ${p.shared ? "sharing-active" : ""}"><div class="sharing-card-heading"><span class="sharing-icon">${icon(p.shared ? "people" : "lock")}</span><div><h2>Deine Sammlung</h2><p id="account-share-state">${p.shared ? "Mit Freunden geteilt" : "Nur für dich"}</p></div></div><div class="sharing-preview"><div class="sharing-thumbnails" aria-hidden="true">${pictures.length ? pictures.map(x => `<img src="${esc(window.MonsterDB.localImage(x))}" alt="">`).join("") : icon("collection")}</div><div><strong>${varietyCount(rows.length)}</strong><span>${p.shared ? "Für bestätigte Freunde sichtbar" : "Noch nicht geteilt"}</span></div></div>${sharingControls(p, sharing, changed)}${p.shared && p.source !== api.source ? '<p class="hint">Wird von einem anderen Gerät aktualisiert.</p>' : p.shared && api.state.sync && api.state.sync !== "Freigabe aktuell" ? `<p class="hint" role="status">${esc(api.state.sync)}</p>` : ""}</section></div><details class="account-advanced"><summary>Freundescode & blockierte Kontakte</summary>${textButton("Meinen Freundescode anzeigen", "share-code")}<h2>Blockierte Kontakte</h2>${people(d.blocks, "blocks")}</details>`;
    }

    function sharingControls(p, sharing, changed) {
      return `<label class="sharing-setting" for="friend-collection"><span><strong>Dosen teilen</strong><small>Sortenliste für bestätigte Freunde</small></span><input id="friend-collection" class="sharing-switch" role="switch" type="checkbox" ${sharing.collection ? "checked" : ""}></label><label class="sharing-setting" for="friend-reviews"><span><strong>Bewertungen & Tags teilen</strong><small>${sharing.collection ? "Zusätzlich zur Sortenliste" : "Dosen teilen zuerst einschalten"}</small></span><input id="friend-reviews" class="sharing-switch" role="switch" type="checkbox" ${sharing.reviews ? "checked" : ""} ${sharing.collection ? "" : "disabled"}></label><div class="sharing-footer"><button type="button" class="btn btn-neon" data-social="save-sharing" ${changed || (sharing.collection && p.source !== api.source) ? "" : "disabled"}>Einstellungen aktualisieren</button><p class="sharing-privacy">${icon("lock")}<span>Notizen, Mengen & Verlauf bleiben privat</span></p></div>`;
    }
    function accountContent(d) {
      if (accountView === "edit") return profileEditor(d);
      return visualAccount(d);
    }

    function messages(area) {
      const failure = (messageArea === area && error) || api.state.error;
      return `${notice && messageArea === area ? `<p id="${area}-notice" role="status" class="social-notice">${esc(notice)}</p>` : ""}${failure ? `<p role="alert" class="account-message">${esc(failure)}</p>` : ""}`;
    }

    function persistLocation() {
      const owner=api.state.data?.self.id;
      if(!owner)return;
      navigation.social(owner,view,detail?.person.id || detailTarget);
      navigation.account(owner,accountView);
    }
    async function reloadDetail(target) {
      detailTarget=target;
      const ticket=++detailRequest, owner=api.state.data?.self.id, screen=view;
      const person=api.state.data?.friends.find(p=>p.id===target);
      if(!person){detail=null;detailTarget="";view="home";error="Dieses Profil ist nicht mehr verfügbar.";render(true);navigation.restoreScroll();return;}
      if(!person.shared && detail)detail.publication=null;
      try {
        const result=await window.MonsterAccount.social({action:"view",target});
        if(ticket!==detailRequest || owner!==api.state.data?.self.id || screen!==view)return;
        detail=result;render();navigation.restoreScroll();
      }catch(failure){
        if(ticket!==detailRequest || owner!==api.state.data?.self.id || screen!==view)return;
        detail=null;detailTarget="";view="home";error=failure.publicMessage || "Sammlung gerade nicht verfügbar.";render(true);navigation.restoreScroll();
      }
    }
    function restoreLocation() {
      if(!restorePending)return false;
      restorePending=false;
      const saved=navigation.initial, owner=api.state.data?.self.id;
      if(navigation.page!==saved.page)return false;
      if(saved.page==="account" && saved.account?.owner===owner && saved.account.view==="edit")accountView="edit";
      if(saved.page==="friends" && saved.social?.owner===owner && ["home","requests","add","code-entry","share-code","friend","compare","league"].includes(saved.social.view)) {
        view=saved.social.view;
        if(["friend","compare"].includes(view)){
          if(/^[a-z0-9]{15}$/.test(saved.social.target)){reloadDetail(saved.social.target);return true;}
          view="home";
        }
      }
      render(true);if(view==="league")centerLeague();navigation.restoreScroll();return false;
    }

    function render(force = false) {
      const s = api.state, guest = s.phase === "guest";
      const scroll=window.scrollY;
      friendsRoot.classList.toggle("hidden", guest);
      if (guest) {
        friendsRoot.replaceChildren(); accountRoot.replaceChildren(); settingsRoot.replaceChildren(); headingActions.replaceChildren();
        detail = found = null; detailTarget="";view = "home"; accountView = "profile"; title.textContent = "Freunde";
        document.getElementById("account-title").textContent = "Konto & Freigaben";
        ++generation; return;
      }
      persistLocation();
      title.textContent = ({home:"Freunde",requests:"Anfragen",add:"Hinzufügen","code-entry":"Freund finden","share-code":"Dein Code",friend:detail?.person.displayName,compare:"Vergleich",league:"Freundesliga"})[view] || "Freunde";
      headingActions.innerHTML = view === "home" && s.phase === "ready" ? button("Hinzufügen", "add", "", true) : "";
      document.getElementById("account-title").textContent = accountView === "edit" ? "Profil bearbeiten" : "Profil";
      for (const [area, root] of [["friends", friendsRoot], ["account", accountRoot]]) {
        if (!force && (root.contains(document.activeElement) || (area==="account" && settingsRoot.contains(document.activeElement))) && document.activeElement.matches("input,select,textarea") && !busy) continue;
        const back = area === "friends" && view !== "home" ? textButton(view === "code-entry" || view === "share-code" ? "← Hinzufügen" : view === "compare" ? "← Sammlung" : "← Freunde", "back") : "";
        const pathOffset=root.querySelector(".league-path")?.scrollTop;
        const openDetails=[...root.querySelectorAll(".league-details[open]")].map(x=>x.id);
        root.innerHTML = back + messages(area) + (s.phase === "loading" && !s.data ? '<p class="hint" role="status">Wird geladen …</p>' : s.data ? (area === "friends" ? (["friend","compare"].includes(view) && !detail ? '<p role="status">Sammlung wird geladen …</p>' : friendsContent(s.data)) : accountContent(s.data)) : button("Erneut versuchen", "refresh"));
        if (pathOffset!==undefined && root.querySelector(".league-path")) root.querySelector(".league-path").scrollTop=pathOffset;
        for (const id of openDetails) {const details=root.querySelector("#"+id);if(details) details.open=true;}
        if(area==="account") {
          settingsRoot.replaceChildren();
          root.querySelectorAll('.sharing-card,.profile-feature-settings').forEach(node=>settingsRoot.append(node));
          if(navigation.page==="settings")root.querySelectorAll('#account-notice,.account-message').forEach(node=>settingsRoot.prepend(node));
        }
        root.setAttribute("aria-busy", String(busy || s.phase === "loading"));
        if (busy) root.querySelectorAll("button,input,select").forEach(el => el.disabled = true);
      }
      if (busy) headingActions.querySelectorAll("button").forEach(el => el.disabled = true);
      animateScreens();
      window.scrollTo({top:scroll,behavior:"instant"});
    }

    let transitionKey="";
    function animateScreens(){
      const key=navigation.page+":"+view+":"+accountView;
      if(key===transitionKey)return;transitionKey=key;
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      const root=document.querySelector('.view:not(.hidden)');
      root?.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:240,easing:'cubic-bezier(.16,1,.3,1)'});
    }
    function go(next) { ++detailRequest; if(!["friend","compare"].includes(next))detailTarget="";view = next; error = notice = ""; render(true); title.focus({preventScroll:true}); window.scrollTo({top:0,behavior:"instant"}); navigation.settled(); }
    function navigateFriends(next) { document.querySelector('[data-view="friends"]').click(); go(next); }
    async function run(fn, area) {
      if (busy) return;
      busy = true; error = notice = ""; messageArea = area;
      for (const root of [friendsRoot, accountRoot, settingsRoot, headingActions]) root.querySelectorAll("button,input,select").forEach(el => el.disabled = true);
      const ticket = generation;
      try { await fn(); } catch (e) { if (ticket === generation && e.name !== "AbortError") error = e.message; }
      finally { if (ticket === generation) { busy = false; render(true); } }
    }

    async function dispatch(action, id, area) {
      if (busy) return;
      const d = api.state.data;
      if (!d && action !== "refresh") return;
      if (action === "league-center") {centerLeague();return;}
      if(action === "compare-filter") { if(!["common","me","them"].includes(id))return;compareFilter=id;selectedCan="";render(true);friendsRoot.querySelector(`[data-social="compare-filter"][data-id="${id}"]`)?.focus();return; }
      if(action === "select-can") {selectedCan=id;render(true);[...friendsRoot.querySelectorAll('[data-social="select-can"]')].find(x=>x.dataset.id===id)?.focus();return;}
      if(action === "preview-award") {
        const rule=achievementRules(d).find(x=>x.slug===id);
        if(rule){awardQueue.push(rule);showAward();}return;
      }
      if (action === "back") { go(["code-entry","share-code"].includes(view) ? "add" : view === "compare" ? "friend" : "home"); return; }
      if (["home","add","requests","code-entry","share-code","compare","league"].includes(action)) {
        if (action === "add") { found = null; pendingCode = ""; }
        if (area === "account") navigateFriends(action); else go(action);
        if (action === "league") centerLeague();
        if (action === "compare" && d.leagueSeason && d.settings?.leagueEnabled && d.publication.shared && detail?.publication?.shared) {
          api.recordComparison(detail.person.id);
        }
        return;
      }
      if (action === "change-code") { found = null; go("code-entry"); return; }
      if (action === "edit-profile") { accountView = "edit"; profileDraft=null; error = notice = ""; render(true); document.getElementById("friend-name").focus({preventScroll:true}); navigation.settled();return; }
      if (action === "profile") { accountView = "profile"; profileDraft=null; error = notice = ""; render(true); document.getElementById("account-title").focus({preventScroll:true});navigation.settled();return; }
      if (action === "rotate") return;
      if (["remove","block","revoke"].includes(action) && !confirm(({remove:"Freundschaft beenden? Ihr könnt eure Freigaben danach nicht mehr sehen.",block:"Kontakt blockieren? Anfragen und Freundschaft werden beendet.",revoke:"Freigabe beenden? Die geteilte Sammlung wird gelöscht. Deine lokale Sammlung bleibt erhalten."})[action])) return;
      await run(async () => {
        if (action === "refresh") { await api.load(); return; }
        if (action === "open") { detail = await api.perform({action:"view",target:id}); view = "friend"; compareFilter="common";selectedCan=""; title.focus(); window.scrollTo({top:0}); return; }
        if (action === "save-sharing") {
          const sharing = shareDraft ?? {collection:d.publication.shared, reviews:d.publication.shared && d.publication.shareReviews};
          if (sharing.collection) {
            const takeover = !!d.publication.source && d.publication.source !== api.source;
            if (takeover && !confirm("Die geteilte Sammlung durch den Stand dieses Geräts ersetzen?")) return;
            await api.publish(sharing.reviews, takeover, d.publication.revision);
          } else await api.perform({action:"revoke", revision:d.publication.revision});
          shareDraft = null; notice = "Einstellungen gespeichert."; return;
        }
        if (action === "copy" || action === "share") {
          const link = new URL(location.href); link.hash = "friend=" + d.code;
          if (action === "share" && navigator.share) await navigator.share({title:"Track your Monster – Freund hinzufügen",url:link.href});
          else try { await navigator.clipboard.writeText(action === "copy" ? d.code : link.href); notice = action === "copy" ? "Freundescode kopiert." : "Freundeslink kopiert."; }
          catch (_) { notice = "Kopieren nicht möglich. Dein Code: " + d.code; }
          return;
        }
        await api.perform(action === "request" ? {action,code:pendingCode} : action === "revoke" ? {action,revision:d.publication.revision} : {action,target:id});
        if (action === "request") { view = "requests"; found = null; notice = "Anfrage gesendet. Dein Freund muss sie noch annehmen."; }
        else if (["remove","block"].includes(action)) { detail = null; view = "home"; notice = action === "block" ? "Kontakt blockiert." : "Freundschaft beendet."; }
        else { if (action === "revoke") shareDraft = null; notice = ({accept:"Freundschaft bestätigt.",reject:"Anfrage abgelehnt.",cancel:"Anfrage zurückgezogen.",unblock:"Kontakt entsperrt. Es besteht noch keine neue Freundschaft.",revoke:"Freigabe beendet. Deine Sammlung ist wieder privat."})[action] || "Gespeichert."; }
      }, area);
    }

    function onClick(e) {
      const b = e.target.closest("[data-social]");
      if (b) dispatch(b.dataset.social,b.dataset.id,(accountRoot.contains(b) || settingsRoot.contains(b)) ? "account" : "friends");
    }
    friendsRoot.addEventListener("click", onClick); accountEvents("click", onClick); headingActions.addEventListener("click", onClick);
    friendsRoot.addEventListener("input",e=>{if(e.target.id==="friend-code")pendingCode=e.target.value;});
    friendsRoot.addEventListener("submit", e => {
      if (e.target.id==="league-shelf-form") {
        e.preventDefault();
        const target=e.target.elements.sort.value;
        if (target) run(async()=>{if ((await api.perform({action:"league-shelf",target})).changed) notice="Sorte im Monatsregal.";}, "friends");
        return;
      }
      if (e.target.id !== "friend-search") return;
      e.preventDefault();
      if (busy) return;
      pendingCode = document.getElementById("friend-code").value.replace(/[\s-]/g, "").toUpperCase(); found = null;
      run(async () => { found = await api.perform({action:"lookup",code:pendingCode}); }, "friends");
    });
    accountEvents("submit", e => {
      if(e.target.id === "social-settings") {
        e.preventDefault();if(busy)return;
        const form=e.target;
        const settings={action:"social-settings",shareAchievements:form.elements.shareAchievements.checked,leagueEnabled:form.elements.leagueEnabled.checked && !form.elements.leagueEnabled.disabled};
        run(async()=>{await api.perform(settings);notice="Freundesfeatures gespeichert.";},"account");return;
      }
      if (e.target.id !== "friend-profile") return;
      e.preventDefault();
      if (busy) return;
      // The deployed hook still expects this legacy field; there is no avatar UI.
      const body = {action:"profile",displayName:document.getElementById("friend-name").value,avatar:"can",favoriteCatalogId:document.getElementById("friend-favorite").value};
      run(async () => { await api.perform(body); accountView = "profile"; profileDraft=null; notice = "Profil gespeichert."; }, "account");
    });
    function captureProfile() {
      if(accountView==="edit" && document.getElementById("friend-name"))profileDraft={displayName:document.getElementById("friend-name").value,favoriteCatalogId:document.getElementById("friend-favorite").value};
    }
    accountEvents("input",captureProfile);
    accountEvents("change", e => {
      captureProfile();
      if (["friend-collection","friend-reviews"].includes(e.target.id)) {
        const p = api.state.data.publication;
        shareDraft = shareDraft ?? {collection:p.shared, reviews:p.shared && p.shareReviews};
        if (e.target.id === "friend-collection") { shareDraft.collection = e.target.checked; if (!shareDraft.collection) shareDraft.reviews = false; }
        else shareDraft.reviews = e.target.checked;
        const target = e.target.id; render(true); document.getElementById(target)?.focus();
      }
      if (e.target.id === "friend-favorite") {
        const picture = document.getElementById("profile-picture-preview");
        if (picture) picture.outerHTML = profileImage(e.target.value, document.getElementById("friend-name").value, true);
      }
    });
    window.addEventListener("monster:friends", () => {
      if (api.state.phase === "guest") { busy = false; notice = error = ""; shareDraft = null; }
      if(api.state.phase==="ready") {
        if(activeOwner!==api.state.data.self.id){activeOwner=api.state.data.self.id;profileDraft=null;}
        const restored=restorePending;
        if(restored)restoreLocation();
        else if(lastData!==api.state.data && !busy && ["friend","compare"].includes(view) && detail && navigation.page==="friends")reloadDetail(detail.person.id);
        lastData=api.state.data;
      }
      if (api.state.phase === "ready" && linkedCode) { pendingCode = linkedCode; linkedCode = ""; navigateFriends("code-entry"); }
      render();
    });
    window.addEventListener("monster:view", e => {
      if(e.detail.restoring)return;
      restorePending=false;++detailRequest;
      if (e.detail.name === "friends") { view = "home"; detailTarget="";detail = found = null; notice = error = ""; }
      if (e.detail.name === "account") { accountView = "profile"; shareDraft = null; notice = error = ""; }
      render(true);
    });
    window.addEventListener("monster:account",()=>{
      if(["guest","offline"].includes(window.MonsterAccount.state.phase) && ["friends","account"].includes(navigation.page))navigation.restoreScroll();
      if(window.MonsterAccount.state.phase==="guest" && activeOwner){
        ++detailRequest;activeOwner="";lastData=null;profileDraft=null;restorePending=false;navigation.clearPrivate();
      }
    });
    window.addEventListener("monster:history",()=>{
      ++detailRequest;restorePending=true;detail=null;detailTarget="";found=null;view="home";accountView="profile";
      error=notice="";shareDraft=null;
      if(api.state.phase==="ready")restoreLocation();
      else if(["friends","account"].includes(navigation.page))navigation.restoreScroll();
      render(true);
    });
    // Links fill a search field only. Sending a request always needs a click.
    if (location.hash.startsWith("#friend=")) {
      const code = location.hash.slice(8); history.replaceState(history.state,"",location.pathname + location.search);
      if (/^[A-Za-z0-9]{16}$/.test(code)) {
        linkedCode = code.toUpperCase(); document.querySelector('[data-view="friends"]').click();
        if (api.state.phase === "ready") { pendingCode = linkedCode; linkedCode = ""; go("code-entry"); }
      }
    }
    render();
    if(["friends","account"].includes(navigation.page) && window.MonsterAccount.state.phase==="guest")navigation.restoreScroll();
  });
})();
