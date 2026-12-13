(function(){
  "use strict";
  document.addEventListener("DOMContentLoaded",()=>{
    const api=window.MonsterFriends, root=document.getElementById("friends-root");
    let view="home", detail=null, preview=null, found=null, busy=false, notice="", error="", pendingCode="", generation=0;
    const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const button=(label,action,id="",primary=false)=>`<button type="button" class="btn ${primary?"btn-neon":"btn-ghost"}" data-social="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
    const avatar=p=>`<span class="friend-avatar" aria-hidden="true">${({can:"▥",star:"★",leaf:"❧",bolt:"ϟ"})[p.avatar]||"▥"}</span>`;
    const date=value=>value ? new Date(value).toLocaleString("de-DE",{dateStyle:"medium",timeStyle:"short"}) : "";
    const status=p=>p?.shared ? `Sammlung aktualisiert: ${date(p.publishedAt)}` : "Noch keine Sammlung geteilt";
    const heading=(title,desc="")=>`<h2 tabindex="-1" id="social-heading">${esc(title)}</h2>${desc?`<p class="hint">${esc(desc)}</p>`:""}`;
    function cards(entries,reviews){return entries.length?`<div class="shared-grid">${entries.map(x=>{
      const p=window.MonsterDB.byId(x.catalogId);
      return `<article class="shared-card">${p?`<img src="${esc(window.MonsterDB.localImage(p))}" alt="" loading="lazy">`:"<span class=custom-can aria-hidden=true>▥</span>"}<h3>${esc(x.name)}</h3>${reviews?`<p>${x.rating?"★".repeat(x.rating)+"☆".repeat(5-x.rating):"Noch keine Bewertung"}</p><p class="hint">${esc((x.tags||[]).join(" · "))}</p>`:"<p class=hint>Bewertung und Tags nicht freigegeben</p>"}</article>`;
    }).join("")}</div>`:"<p class=hint>Keine Sorten in diesem Stand.</p>";}
    function people(list,kind){return list.length?`<div class="friend-list">${list.map(p=>`<div class="friend-row">${avatar(p)}<div><strong>${esc(p.displayName)}</strong>${kind==="friends"?`<p class=hint>${esc(status(p))}</p>`:""}</div><div class="friend-actions">${kind==="friends"?button("Profil öffnen","open",p.id):kind==="incoming"?button("Annehmen","accept",p.id)+button("Ablehnen","reject",p.id)+button("Blockieren","block",p.id):kind==="outgoing"?button("Zurückziehen","cancel",p.id):button("Entsperren","unblock",p.id)}</div></div>`).join("")}</div>`:"<p class=hint>Hier gibt es gerade keine Einträge.</p>";}
    function compare(){
      const local=window.MonsterCollection.sharedEntries(), remote=detail.publication?.shared?detail.publication.entries:[];
      if(!local.length || !detail.publication?.shared)return heading("Sammlungen vergleichen")+"<p class=hint>Für den Vergleich braucht dieses Gerät eine lokale Sammlung und dein Freund eine freigegebene Sammlung.</p>";
      const mine=new Map(local.filter(x=>x.catalogId).map(x=>[x.catalogId,x])), theirs=new Set(remote.filter(x=>x.catalogId).map(x=>x.catalogId));
      const common=remote.filter(x=>x.catalogId && mine.has(x.catalogId));
      return heading("Euer Geschmack im Vergleich","Deine Angaben stammen von diesem Gerät. Sie werden für den Vergleich nicht hochgeladen. Eigene Sorten ohne gemeinsame Katalog-ID werden getrennt angezeigt.")+
        `<h3>Gemeinsame Sorten</h3>${common.length?common.map(x=>`<div class="compare-row"><strong>${esc(x.name)}</strong><span>Du: ${mine.get(x.catalogId).rating?mine.get(x.catalogId).rating+" / 5":"nicht bewertet"}</span><span>${esc(detail.person.displayName)}: ${detail.publication.shareReviews?(x.rating?x.rating+" / 5":"nicht bewertet"):"Bewertung nicht freigegeben"}</span></div>`).join(""):"<p class=hint>Noch keine gemeinsamen Katalogsorten.</p>"}`+
        `<h3>Nur bei dir</h3>${cards(local.filter(x=>!x.catalogId || !theirs.has(x.catalogId)),true)}<h3>Nur bei ${esc(detail.person.displayName)}</h3>${cards(remote.filter(x=>!x.catalogId || !mine.has(x.catalogId)),detail.publication.shareReviews)}`;
    }
    function content(d){
      if(view==="home")return `<div class="social-heading">${heading("Dein Freundeskreis")}${button("Freund hinzufügen","add","",true)}</div><div class="social-toolbar">${button(`Anfragen (${d.incoming.length})`,"requests")}${button("Mein Profil & Freigaben","profile")}${button("Aktualisieren","refresh")}</div><div class=panel>${d.friends.length?people(d.friends,"friends"):"<h3>Noch keine Freunde.</h3><p class=hint>Teile deinen Freundescode oder füge einen Freund per Code hinzu. Erst bestätigte Freunde sehen deine Freigaben.</p>"}</div>`;
      if(view==="requests")return heading("Deine Anfragen")+`<div class=panel><h3>Eingegangen</h3>${people(d.incoming,"incoming")}<h3>Gesendet</h3>${people(d.outgoing,"outgoing")}</div>`;
      if(view==="add")return heading("Freund hinzufügen")+`<div class=account-layout><div class=panel><form id=friend-search><label class=label for=friend-code>Freundescode</label><input id=friend-code class="input w-full" required minlength=16 maxlength=19 autocomplete=off autocapitalize=characters value="${esc(pendingCode)}"><button class="btn btn-neon mt-3" type=submit>Profil suchen</button></form>${found?`<div class=friend-preview>${avatar(found.person)}<h3>${esc(found.person.displayName)}</h3><p class=hint>${found.relationship==="accepted"?"Ihr seid bereits befreundet.":found.relationship==="pending"?(found.direction==="outgoing"?"Anfrage bereits gesendet.":"Es liegt bereits eine Anfrage vor."):"Freunde sehen deine Sammlung erst nach Annahme und deiner ausdrücklichen Freigabe."}</p>${found.relationship==="none"?button("Anfrage senden","request","",true):found.relationship==="accepted"?button("Profil öffnen","open",found.person.id):button("Zu den Anfragen","requests")}</div>`:""}</div><div class=panel><h3>Dein Freundescode</h3><p class=friend-code>${esc(d.code.match(/.{1,4}/g).join(" "))}</p><div class=social-toolbar>${button("Code kopieren","copy")}${button("Link teilen","share")}</div><p class=hint>Ein Freundescode ist kein Registrierungscode.</p></div></div>`;
      if(view==="profile")return heading("Dein Profil")+`<div class=account-layout><div class=panel><form id=friend-profile><label class=label for=friend-name>Anzeigename</label><input class="input w-full" id=friend-name maxlength=32 value="${esc(d.self.displayName)}"><label class="label mt-3" for=friend-avatar>Symbol</label><select class="input w-full" id=friend-avatar>${[["can","Dose"],["star","Stern"],["leaf","Blatt"],["bolt","Blitz"]].map(([v,n])=>`<option value=${v} ${d.self.avatar===v?"selected":""}>${n}</option>`).join("")}</select><label class="label mt-3" for=friend-favorite>Lieblingssorte</label><select id=friend-favorite class="input w-full"><option value="">Keine ausgewählt</option>${window.MonsterDB.CATALOG.map(p=>`<option value="${esc(p.id)}" ${d.self.favoriteCatalogId===p.id?"selected":""}>${esc(p.sub)}</option>`).join("")}</select><button class="btn btn-ghost mt-3" type=submit>Profil speichern</button></form></div><div class=panel><h3>Deine Freigabe</h3><p class=hint>${esc(status(d.publication))}</p><p>${d.publication.shared?(d.publication.source===api.source?"Dieses Gerät veröffentlicht automatisch.":"Ein anderes Gerät veröffentlicht diese Sammlung."):"Deine Sammlung ist noch nicht freigegeben."}</p><p class=hint>${esc(api.state.sync)}</p><label class=share-option><input id=friend-reviews type=checkbox ${!d.publication.shared||d.publication.shareReviews?"checked":""}> Bewertungen und Tags mit der Sortenliste teilen</label>${button("Freigabevorschau öffnen","preview","",true)}${d.publication.shared?button("Freigabe beenden & Kopie löschen","revoke"):""}<p class=hint>Gilt für alle bestätigten Freunde. Notizen, Mengen und Verlauf bleiben privat.</p></div></div><details class=panel><summary>Freundescode und blockierte Kontakte</summary><p class=friend-code>${esc(d.code)}</p><div class=social-toolbar>${button("Code kopieren","copy")}${button("Neuen Code erstellen","rotate")}</div><h3>Blockierte Kontakte</h3>${people(d.blocks,"blocks")}</details>`;
      if(view==="preview")return heading("Das sehen deine Freunde",`${preview.entries.length} Sorten von diesem Gerät. Bisher online: ${d.publication.entries.length} Sorten. Diese Kopie ersetzt den bisherigen Freigabestand.`)+`<div class=panel><p>${preview.reviews?"Sortennamen, Bewertungen und Tags werden geteilt.":"Nur die Sortennamen werden geteilt."}</p>${preview.takeover?"<p class=account-message>Du wechselst das veröffentlichende Gerät. Die bisherige Sammlungskopie wird durch den Stand dieses Geräts ersetzt.</p>":""}${!preview.entries.length?"<p class=hint>Dieses Gerät hat eine leere Sammlung. Mit der Bestätigung veröffentlichst du eine leere Sortenliste.</p>":""}<p class=hint>Spätere Änderungen an diesen Angaben werden von diesem Gerät automatisch aktualisiert.</p>${button("Bestätigen & freigeben","publish","",true)}</div>${cards(preview.entries,preview.reviews)}`;
      if(view==="friend" && detail){const p=detail.publication;return heading(detail.person.displayName)+`<div class=panel>${avatar(detail.person)}<p class=hint>${esc(status(p))}</p><p>Lieblingssorte: ${esc(window.MonsterDB.byId(detail.person.favoriteCatalogId)?.sub || "Keine ausgewählt")}</p>${p?.shared?button("Sammlungen vergleichen","compare","",true):""}<details><summary>Kontakt verwalten</summary><div class=social-toolbar>${button("Freundschaft beenden","remove",detail.person.id)}${button("Blockieren","block",detail.person.id)}</div></details></div>${p?.shared?cards(p.entries,p.shareReviews):"<p class=hint>Dein Freund hat noch keine Sammlung geteilt.</p>"}`;}
      if(view==="compare" && detail)return compare();
      return "";
    }
    function render(force=false){
      const s=api.state;root.classList.toggle("hidden",s.phase==="guest");
      if(s.phase==="guest"){root.replaceChildren();detail=null;found=null;preview=null;++generation;view="home";return;}
      if(!force && ["profile","add"].includes(view) && root.querySelector("form")?.contains(document.activeElement) && !busy)return;
      root.innerHTML=`${view!=="home"?button("Zurück zur Übersicht","home"):""}<p id=social-notice role=status class="social-notice ${notice?"":"hidden"}">${esc(notice)}</p><p role=alert class="account-message ${error||s.error?"":"hidden"}">${esc(error||s.error)}</p>${s.phase==="loading"?"<p role=status>Freundeskreis wird geladen …</p>":s.data?content(s.data):button("Erneut versuchen","refresh")}`;
      root.setAttribute("aria-busy",String(busy || s.phase==="loading"));
      if(busy)root.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
    }
    function go(next){view=next;error="";notice="";render(true);root.querySelector("#social-heading")?.focus();}
    async function run(fn){if(busy)return;busy=true;error="";notice="";root.querySelectorAll("button").forEach(el=>el.disabled=true);const ticket=generation;try{const result=await fn();if(ticket!==generation)return;return result;}catch(e){if(ticket===generation)error=e.message;}finally{if(ticket===generation){busy=false;render(true);}}}
    async function dispatch(action,id){
      const d=api.state.data;if(!d && action!=="refresh")return;
      if(["home","add","requests","profile","compare"].includes(action)){if(action==="add"){found=null;pendingCode="";}go(action);return;}
      if(action==="preview"){const reviews=!!document.getElementById("friend-reviews").checked;preview={reviews,entries:api.selected(reviews),revision:d.publication.revision,takeover:!!d.publication.source&&d.publication.source!==api.source};go("preview");return;}
      if(["remove","block","revoke","rotate"].includes(action) && !confirm(({remove:"Freundschaft beenden? Ihr könnt eure Freigaben danach nicht mehr sehen.",block:"Kontakt blockieren? Anfragen und Freundschaft werden beendet.",revoke:"Freigabe beenden? Die online gespeicherte Sammlungskopie wird gelöscht. Deine lokale Sammlung bleibt erhalten.",rotate:"Neuen Freundescode erstellen? Der bisherige Code und alte Links funktionieren danach nicht mehr."})[action]))return;
      await run(async()=>{
        if(action==="refresh"){detail=null;view="home";await api.load();return;}
        if(action==="open"){detail=await api.perform({action:"view",target:id});view="friend";return;}
        if(action==="publish"){await api.publish(preview.reviews,preview.takeover,preview.revision,preview.entries);view="profile";notice="Sammlung freigegeben. Freunde können diesen Stand jetzt sehen.";return;}
        if(action==="copy" || action==="share"){
          const link=new URL(location.href);link.hash="friend="+d.code;
          if(action==="share" && navigator.share)await navigator.share({title:"Track your Monster – Freund hinzufügen",url:link.href});
          else{try{await navigator.clipboard.writeText(action==="copy"?d.code:link.href);notice=action==="copy"?"Freundescode kopiert.":"Freundeslink kopiert.";}catch(_){notice="Kopieren nicht möglich. Dein Code: "+d.code;}}return;
        }
        await api.perform(action==="request"?{action,code:pendingCode}:action==="revoke"?{action,revision:d.publication.revision}:{action,target:id});
        if(action==="request"){view="requests";found=null;notice="Anfrage gesendet. Dein Freund muss sie noch annehmen.";}
        else if(["remove","block"].includes(action)){detail=null;view="home";notice=action==="block"?"Kontakt blockiert.":"Freundschaft beendet.";}
        else{notice=({accept:"Freundschaft bestätigt.",reject:"Anfrage abgelehnt.",cancel:"Anfrage zurückgezogen.",unblock:"Kontakt entsperrt. Es besteht noch keine neue Freundschaft.",revoke:"Freigabe beendet und Sammlungskopie gelöscht.",rotate:"Neuer Freundescode erstellt."})[action]||"Gespeichert.";}
      });
    }
    root.addEventListener("click",e=>{const b=e.target.closest("[data-social]");if(b)dispatch(b.dataset.social,b.dataset.id);});
    root.addEventListener("submit",e=>{
      e.preventDefault();
      if(e.target.id==="friend-search"){
        pendingCode=document.getElementById("friend-code").value.replace(/[\s-]/g,"").toUpperCase();found=null;
        run(async()=>{found=await api.perform({action:"lookup",code:pendingCode});});
      }else if(e.target.id==="friend-profile"){
        const body={action:"profile",displayName:document.getElementById("friend-name").value,avatar:document.getElementById("friend-avatar").value,favoriteCatalogId:document.getElementById("friend-favorite").value};
        run(async()=>{await api.perform(body);notice="Profil gespeichert.";});
      }
    });
    window.addEventListener("monster:friends",()=>{
      if(api.state.phase==="guest"){busy=false;notice="";error="";}
      if(api.state.phase==="loading" && ["friend","compare"].includes(view)){detail=null;view="home";}
      render();
    });
    // A link only fills the search field. Sending a request always needs a click.
    if(location.hash.startsWith("#friend=")){
      const code=location.hash.slice(8);history.replaceState(null,"",location.pathname+location.search);
      if(/^[A-Za-z0-9]{16}$/.test(code)){pendingCode=code.toUpperCase();view="add";document.querySelector('[data-view="friends"]').click();}
    }
    render();
  });
})();
