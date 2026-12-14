(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", () => {
    const api = window.MonsterFriends;
    const friendsRoot = document.getElementById("friends-root");
    const accountRoot = document.getElementById("account-social-root");
    const title = document.getElementById("friends-title");
    const headingActions = document.getElementById("friends-heading-actions");
    let view = "home", accountView = "profile", detail = null, preview = null, found = null;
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
        return `<article class="shared-card">${p ? `<img src="${esc(window.MonsterDB.localImage(p))}" alt="" loading="lazy">` : '<div class="custom-product-label">Eigene Sorte</div>'}<h3>${esc(x.name)}</h3>${reviews ? `<p>${x.rating ? "★".repeat(x.rating) + "☆".repeat(5 - x.rating) : "Noch keine Bewertung"}</p>${x.tags?.length ? `<p class="hint">${esc(x.tags.join(" · "))}</p>` : ""}` : ""}</article>`;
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

    function comparison() {
      const local = window.MonsterCollection.sharedEntries(), publication = detail.publication;
      if (!local.length || !publication?.shared) return '<p class="hint">Für den Vergleich braucht dieses Gerät eine lokale Sammlung und dein Freund eine freigegebene Sammlung.</p>';
      const remote = publication.entries;
      const mine = new Map(local.filter(x => x.catalogId).map(x => [x.catalogId, x]));
      const theirs = new Set(remote.filter(x => x.catalogId).map(x => x.catalogId));
      const common = remote.filter(x => x.catalogId && mine.has(x.catalogId));
      return `<p class="hint">Vergleich mit ${esc(detail.person.displayName)}. Deine Angaben bleiben auf diesem Gerät.</p><h2>Gemeinsame Sorten</h2>${common.length ? common.map(x => `<div class="compare-row"><strong>${esc(x.name)}</strong><span>Du: ${mine.get(x.catalogId).rating ? mine.get(x.catalogId).rating + " / 5" : "nicht bewertet"}</span><span>${esc(detail.person.displayName)}: ${publication.shareReviews ? (x.rating ? x.rating + " / 5" : "nicht bewertet") : "Bewertung nicht freigegeben"}</span></div>`).join("") : '<p class="hint">Noch keine gemeinsamen Katalogsorten.</p>'}<h2 class="comparison-heading">Nur bei dir</h2>${cards(local.filter(x => !x.catalogId || !theirs.has(x.catalogId)), true)}<h2 class="comparison-heading">Nur bei ${esc(detail.person.displayName)}</h2>${cards(remote.filter(x => !x.catalogId || !mine.has(x.catalogId)), publication.shareReviews)}<p class="hint">Eigene Sorten ohne gemeinsame Katalog-ID werden getrennt angezeigt.</p>`;
    }

    function friendsContent(d) {
      if (view === "home") return `${d.incoming.length ? `<button type="button" class="request-link" data-social="requests"><span>${d.incoming.length === 1 ? "Eine neue Anfrage" : d.incoming.length + " neue Anfragen"}</span><span aria-hidden="true">→</span></button>` : ""}${d.friends.length ? people(d.friends, "friends") : '<div class="social-empty"><h2>Noch keine Freunde</h2><p class="hint">Füge einen Freund per Code hinzu oder teile deinen eigenen Code.</p></div>'}${outgoing(d)}`;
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
        return `<div class="friend-collection-header"><div><p class="hint">${esc(status(p))}</p>${favorite ? `<p class="hint">Lieblingssorte: ${esc(favorite.sub)}</p>` : ""}</div><div class="friend-actions">${p?.shared ? button("Vergleichen", "compare") : ""}<details class="contact-menu"><summary>Kontakt verwalten</summary>${textButton("Freundschaft beenden", "remove", detail.person.id)}${textButton("Blockieren", "block", detail.person.id)}</details></div></div>${p?.shared ? `${!p.shareReviews ? '<p class="hint">Bewertungen und Tags sind nicht freigegeben.</p>' : ""}${cards(p.entries, p.shareReviews)}` : '<div class="social-empty"><p class="hint">Dein Freund hat noch keine Sammlung geteilt.</p></div>'}`;
      }
      if (view === "compare" && detail) return comparison();
      return "";
    }

    function accountContent(d) {
      if (accountView === "preview") return `${textButton("← Zurück zu den Freigaben", "profile")}<div class="panel"><h2>Das sehen deine Freunde</h2><p>${varietyCount(preview.entries.length)} ${preview.reviews ? "mit Bewertungen und Tags" : "ohne Bewertungen und Tags"}.</p><p class="hint">Nur bestätigte Freunde sehen diese Angaben. Notizen, Mengen und Verlauf bleiben privat.</p>${preview.takeover ? '<p class="account-message">Dieses Gerät übernimmt die Freigabe. Die bisherige Sammlung wird durch den Stand dieses Geräts ersetzt.</p>' : ""}${!preview.entries.length ? '<p class="account-message">Dieses Gerät hat eine leere Sammlung. Mit der Bestätigung wird auch die geteilte Sortenliste leer.</p>' : ""}<p class="hint">Bisher geteilt: ${varietyCount(d.publication.entries.length)}. Änderungen werden nach der Bestätigung automatisch geteilt.</p>${button("Bestätigen & freigeben", "publish", "", true)}</div>${cards(preview.entries, preview.reviews)}`;
      const p = d.publication, favorite = d.self.favoriteCatalogId;
      const missingFavorite = favorite && !window.MonsterDB.CATALOG.some(x => x.id === favorite);
      return `<div class="account-layout"><div class="panel"><h2>Profil</h2><form id="friend-profile"><label class="label" for="friend-name">Anzeigename</label><input class="input w-full" id="friend-name" maxlength="32" value="${esc(d.self.displayName)}"><label class="label mt-3" for="friend-favorite">Lieblingssorte</label><select id="friend-favorite" class="input w-full"><option value="">Keine ausgewählt</option>${missingFavorite ? `<option value="${esc(favorite)}" selected>${esc(window.MonsterDB.byId(favorite)?.sub || favorite)}</option>` : ""}${window.MonsterDB.CATALOG.map(x => `<option value="${esc(x.id)}" ${favorite === x.id ? "selected" : ""}>${esc(x.sub)}</option>`).join("")}</select><button class="btn btn-ghost mt-3" type="submit">Profil speichern</button></form></div><div class="panel"><h2>Sammlungsfreigabe</h2><p id="account-share-state" class="sharing-state ${p.shared ? "is-shared" : ""}">${p.shared ? "Mit Freunden geteilt" : "Sammlung privat"}</p><p class="hint">${p.shared ? "Bestätigte Freunde sehen deine Sortenliste." : "Deine Freunde sehen deine Sammlung erst nach deiner Bestätigung."}</p><label class="share-option"><input id="friend-reviews" type="checkbox" ${!p.shared || p.shareReviews ? "checked" : ""}> Bewertungen und Tags teilen</label>${button("Vorschau öffnen", "preview", "", true)}${p.shared ? textButton("Freigabe beenden", "revoke") : ""}${p.shared && p.source !== api.source ? '<p class="hint">Deine Freigabe stammt von einem anderen Gerät. In der Vorschau kannst du zu diesem Gerät wechseln.</p>' : p.shared && api.state.sync && api.state.sync !== "Freigabe aktuell" ? `<p class="hint" role="status">${esc(api.state.sync)}</p>` : ""}</div></div><details class="account-advanced"><summary>Weitere Kontoeinstellungen</summary>${textButton("Eigenen Freundescode anzeigen", "share-code")}${textButton("Neuen Freundescode erstellen", "rotate")}<h2>Blockierte Kontakte</h2>${people(d.blocks, "blocks")}</details>`;
    }

    function messages(area) {
      const failure = (messageArea === area && error) || api.state.error;
      return `${notice && messageArea === area ? `<p id="${area}-notice" role="status" class="social-notice">${esc(notice)}</p>` : ""}${failure ? `<p role="alert" class="account-message">${esc(failure)}</p>` : ""}`;
    }

    function render(force = false) {
      const s = api.state, guest = s.phase === "guest";
      friendsRoot.classList.toggle("hidden", guest);
      if (guest) {
        friendsRoot.replaceChildren(); accountRoot.replaceChildren(); headingActions.replaceChildren();
        detail = found = preview = null; view = "home"; accountView = "profile"; title.textContent = "Freunde";
        document.getElementById("account-title").textContent = "Konto & Freigaben";
        ++generation; return;
      }
      title.textContent = ({home:"Freunde",requests:"Anfragen",add:"Hinzufügen","code-entry":"Freund finden","share-code":"Dein Code",friend:detail?.person.displayName,compare:"Vergleich"})[view] || "Freunde";
      headingActions.innerHTML = view === "home" && s.phase === "ready" ? button("Hinzufügen", "add", "", true) : "";
      document.getElementById("account-title").textContent = accountView === "preview" ? "Freigabe prüfen" : "Konto & Freigaben";
      for (const [area, root] of [["friends", friendsRoot], ["account", accountRoot]]) {
        if (!force && root.contains(document.activeElement) && document.activeElement.matches("input,select,textarea") && !busy) continue;
        const back = area === "friends" && view !== "home" ? textButton(view === "code-entry" || view === "share-code" ? "← Hinzufügen" : view === "compare" ? "← Sammlung" : "← Freunde", "back") : "";
        root.innerHTML = back + messages(area) + (s.phase === "loading" ? '<p class="hint" role="status">Wird geladen …</p>' : s.data ? (area === "friends" ? friendsContent(s.data) : accountContent(s.data)) : button("Erneut versuchen", "refresh"));
        root.setAttribute("aria-busy", String(busy || s.phase === "loading"));
        if (busy) root.querySelectorAll("button,input,select").forEach(el => el.disabled = true);
      }
      if (busy) headingActions.querySelectorAll("button").forEach(el => el.disabled = true);
    }

    function go(next) { view = next; error = notice = ""; render(true); title.focus(); window.scrollTo({top:0}); }
    function navigateFriends(next) { document.querySelector('[data-view="friends"]').click(); go(next); }
    async function run(fn, area) {
      if (busy) return;
      busy = true; error = notice = ""; messageArea = area;
      for (const root of [friendsRoot, accountRoot, headingActions]) root.querySelectorAll("button,input,select").forEach(el => el.disabled = true);
      const ticket = generation;
      try { await fn(); } catch (e) { if (ticket === generation && e.name !== "AbortError") error = e.message; }
      finally { if (ticket === generation) { busy = false; render(true); } }
    }

    async function dispatch(action, id, area) {
      if (busy) return;
      const d = api.state.data;
      if (!d && action !== "refresh") return;
      if (action === "back") { go(["code-entry","share-code"].includes(view) ? "add" : view === "compare" ? "friend" : "home"); return; }
      if (["home","add","requests","code-entry","share-code","compare"].includes(action)) {
        if (action === "add") { found = null; pendingCode = ""; }
        if (area === "account") navigateFriends(action); else go(action);
        return;
      }
      if (action === "change-code") { found = null; go("code-entry"); return; }
      if (action === "profile") { accountView = "profile"; error = notice = ""; render(true); document.getElementById("account-title").focus(); return; }
      if (action === "preview") {
        const reviews = document.getElementById("friend-reviews").checked;
        preview = {reviews,entries:api.selected(reviews),revision:d.publication.revision,takeover:!!d.publication.source && d.publication.source !== api.source};
        accountView = "preview"; error = notice = ""; render(true); document.getElementById("account-title").focus(); window.scrollTo({top:0}); return;
      }
      if (["remove","block","revoke","rotate"].includes(action) && !confirm(({remove:"Freundschaft beenden? Ihr könnt eure Freigaben danach nicht mehr sehen.",block:"Kontakt blockieren? Anfragen und Freundschaft werden beendet.",revoke:"Freigabe beenden? Die geteilte Sammlung wird gelöscht. Deine lokale Sammlung bleibt erhalten.",rotate:"Neuen Freundescode erstellen? Alte Codes und Links funktionieren danach nicht mehr."})[action])) return;
      await run(async () => {
        if (action === "refresh") { await api.load(); return; }
        if (action === "open") { detail = await api.perform({action:"view",target:id}); view = "friend"; title.focus(); window.scrollTo({top:0}); return; }
        if (action === "publish") { await api.publish(preview.reviews,preview.takeover,preview.revision,preview.entries); accountView = "profile"; notice = "Sammlung freigegeben. Freunde können diesen Stand jetzt sehen."; return; }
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
        else notice = ({accept:"Freundschaft bestätigt.",reject:"Anfrage abgelehnt.",cancel:"Anfrage zurückgezogen.",unblock:"Kontakt entsperrt. Es besteht noch keine neue Freundschaft.",revoke:"Freigabe beendet. Deine Sammlung ist wieder privat.",rotate:"Neuer Freundescode erstellt."})[action] || "Gespeichert.";
      }, area);
    }

    function onClick(e) {
      const b = e.target.closest("[data-social]");
      if (b) dispatch(b.dataset.social,b.dataset.id,accountRoot.contains(b) ? "account" : "friends");
    }
    friendsRoot.addEventListener("click", onClick); accountRoot.addEventListener("click", onClick); headingActions.addEventListener("click", onClick);
    friendsRoot.addEventListener("submit", e => {
      if (e.target.id !== "friend-search") return;
      e.preventDefault();
      if (busy) return;
      pendingCode = document.getElementById("friend-code").value.replace(/[\s-]/g, "").toUpperCase(); found = null;
      run(async () => { found = await api.perform({action:"lookup",code:pendingCode}); }, "friends");
    });
    accountRoot.addEventListener("submit", e => {
      if (e.target.id !== "friend-profile") return;
      e.preventDefault();
      if (busy) return;
      // The deployed hook still expects this legacy field; there is no avatar UI.
      const body = {action:"profile",displayName:document.getElementById("friend-name").value,avatar:"can",favoriteCatalogId:document.getElementById("friend-favorite").value};
      run(async () => { await api.perform(body); notice = "Profil gespeichert."; }, "account");
    });
    window.addEventListener("monster:friends", () => {
      if (api.state.phase === "guest") { busy = false; notice = error = ""; }
      if (api.state.phase === "loading" && ["friend","compare"].includes(view)) { detail = null; view = "home"; }
      if (api.state.phase === "ready" && linkedCode) { pendingCode = linkedCode; linkedCode = ""; navigateFriends("code-entry"); }
      render();
    });
    window.addEventListener("monster:view", e => {
      if (e.detail.name === "friends") { view = "home"; detail = found = null; notice = error = ""; }
      if (e.detail.name === "account") { accountView = "profile"; notice = error = ""; }
      render(true);
    });
    // Links fill a search field only. Sending a request always needs a click.
    if (location.hash.startsWith("#friend=")) {
      const code = location.hash.slice(8); history.replaceState(null,"",location.pathname + location.search);
      if (/^[A-Za-z0-9]{16}$/.test(code)) {
        linkedCode = code.toUpperCase(); document.querySelector('[data-view="friends"]').click();
        if (api.state.phase === "ready") { pendingCode = linkedCode; linkedCode = ""; go("code-entry"); }
      }
    }
    render();
  });
})();
