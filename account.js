/* Username-only PocketBase accounts. Personal collection storage is never read here. */
(function () {
  "use strict";
  const KEY = "monsterTracker.auth.v1";
  const base = (window.MonsterConfig?.apiBase || "").replace(/\/$/, "");
  let epoch = 0, pending, auth = null;
  let state = { phase: "guest", member: null, profile: null, preferences: null, error: "" };
  const emit = () => window.dispatchEvent(new CustomEvent("monster:account", {detail: state}));
  const error = (kind, message) => Object.assign(new Error(message), {kind});
  function clearStored() { try { localStorage.removeItem(KEY); } catch (_) {} }
  function session(value) {
    if (!value || typeof value.token !== "string" || !value.token ||
        value.record?.collectionName !== "members" ||
        !/^[a-z0-9]{15}$/.test(value.record.id) || typeof value.record.username !== "string") {
      throw error("invalid", "Die Anmeldung konnte nicht bestätigt werden.");
    }
    return { token: value.token, record: {id:value.record.id, username:value.record.username, collectionName:"members"} };
  }
  async function request(path, {body, token} = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(base + path, {
        method: body === undefined ? "GET" : "POST", cache: "no-store", credentials: "omit",
        headers: {...(body === undefined ? {} : {"Content-Type":"application/json"}), ...(token ? {Authorization:token} : {})},
        ...(body === undefined ? {} : {body:JSON.stringify(body)}), signal:controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const failure = error(response.status === 401 || response.status === 403 ? "auth" : "server", "Anfrage fehlgeschlagen.");
        failure.status = response.status;
        // Only a small allowlist of public validation messages may reach the UI.
        const allowed = ["Einladung nicht verfügbar.", "Benutzername bereits vergeben.", "Passwort stimmt nicht.",
          "Dieser Code ist nicht verfügbar.", "Das ist dein eigener Code.",
          "Dieses Profil ist nicht mehr verfügbar.", "Dieser Kontakt ist nicht verfügbar.",
          "Diese Anfrage ist nicht mehr verfügbar.", "Diese Freundschaft ist nicht mehr verfügbar.",
          "Der Freigabestand hat sich geändert. Bitte prüfe die Vorschau erneut.",
          "Ein anderes Gerät veröffentlicht. Bitte bestätige den Gerätewechsel.",
          "Zu viele Kontakte oder offene Anfragen.", "Höchstens 300 Sorten freigeben.",
          "Bitte prüfe dein Profil.", "Sorte nicht im Katalog."];
        failure.publicMessage = allowed.includes(data.message) ? data.message : "";
        throw failure;
      }
      return data;
    } catch (failure) {
      if (failure.kind) throw failure;
      throw error("network", "Keine Verbindung zum Konto. Versuche es mit aktiver Verbindung erneut.");
    } finally { clearTimeout(timer); }
  }
  function accept(value) {
    auth = session(value);
    // Persist only the token and minimal identity; never passwords, codes or profile contents.
    try { localStorage.setItem(KEY, JSON.stringify({apiBase:base, ...auth})); } catch (_) {}
    state = {phase:"loading",member:auth.record,profile:null,preferences:null,error:""};
    emit();
  }
  function expire() {
    auth = null; clearStored();
    state = {phase:"guest",member:null,profile:null,preferences:null,error:"Bitte melde dich erneut an."};
    emit();
  }
  async function details(ticket) {
    const current = auth;
    if (!current) return;
    try {
      const filter = encodeURIComponent('owner = "' + current.record.id + '"');
      const [profiles, preferences] = await Promise.all([
        request("/api/collections/member_profiles/records?perPage=2&filter="+filter,{token:current.token}),
        request("/api/collections/member_preferences/records?perPage=2&filter="+filter,{token:current.token})
      ]);
      if (ticket !== epoch) return;
      const own = result => {
        if (!Array.isArray(result.items) || result.items.some(row => row.owner !== current.record.id) || result.items.length > 1) {
          throw error("invalid", "Kontodaten konnten nicht sicher zugeordnet werden.");
        }
        return result.items[0] || null;
      };
      const profile = own(profiles), prefs = own(preferences);
      state = {phase:"ready",member:current.record,
        profile:profile ? {displayName:String(profile.displayName||""),avatar:String(profile.avatar||""),favoriteCatalogId:String(profile.favoriteCatalogId||"")} : null,
        preferences:prefs ? {shareCollection:prefs.shareCollection===true,shareReviews:prefs.shareReviews===true} : null,error:""};
      emit();
    } catch (failure) {
      if (ticket !== epoch) return;
      if (failure.kind === "auth") { expire(); return; }
      state = {...state, phase:"unavailable",profile:null,preferences:null,
        error:failure.kind==="network" ? failure.message : "Deine Kontodaten konnten nicht geladen werden."};
      emit();
    }
  }
  async function signIn(username, password) {
    const ticket = ++epoch;
    auth = null; clearStored();
    state = {phase:"signing-in",member:null,profile:null,preferences:null,error:""}; emit();
    try {
      const value = await request("/api/collections/members/auth-with-password", {
        body:{identity:username.trim().toLowerCase(),password}
      });
      if (ticket !== epoch) return false;
      accept(value);
      await details(ticket);
      return ticket === epoch && !!auth;
    } catch (failure) {
      if (ticket !== epoch) return false;
      state = {phase:"guest",member:null,profile:null,preferences:null,
        error:failure.kind==="network" ? failure.message : "Benutzername oder Passwort stimmt nicht."};
      emit(); return false;
    }
  }
  async function restore() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (_) {}
    if (!saved) return;
    if (saved.apiBase !== base) { clearStored(); return; }
    try { session(saved); } catch (_) { clearStored(); return; }
    const ticket = ++epoch;
    state = {...state,phase:"restoring",error:""}; emit();
    try {
      const value = await request("/api/collections/members/auth-refresh",{token:saved.token,body:{}});
      if (ticket !== epoch) return;
      accept(value); await details(ticket);
    } catch (failure) {
      if (ticket !== epoch) return;
      if (failure.kind==="auth" || failure.status===404 || failure.kind==="invalid") expire();
      else { state = {phase:"offline",member:null,profile:null,preferences:null,error:failure.message}; emit(); }
    }
  }
  async function register({username,password,inviteCode}) {
    try {
      const result = await request("/api/tym/register", {body:{username:username.trim().toLowerCase(),password,inviteCode:inviteCode.trim()}});
      if (result.registered !== true) throw error("invalid","Registrierung konnte nicht bestätigt werden.");
      return result;
    } catch (failure) {
      if (failure.kind === "network") throw error("network","Keine Bestätigung vom Server. Falls das Konto bereits erstellt wurde, versuche die Anmeldung.");
      if (failure.status===404) throw error("unavailable","Die Registrierung ist noch nicht verfügbar.");
      if (failure.status===429) throw error("limit","Zu viele Versuche. Bitte warte etwas.");
      throw error("registration", failure.publicMessage || "Registrierung fehlgeschlagen. Prüfe Einladung, Benutzername und Passwort.");
    }
  }
  window.MonsterAccount = {
    get state() { return state; },
    start() { return pending || (pending = restore()); },
    signIn, register,
    async deleteAccount(password) {
      const current=auth, ticket=epoch;
      if(!current)throw error("auth","Bitte melde dich erneut an.");
      try {
        const result=await request("/api/tym/friends",{token:current.token,body:{action:"delete-account",password}});
        if(result.deleted!==true)throw error("invalid","Die Kontolöschung wurde nicht bestätigt.");
        if(ticket===epoch)window.MonsterAccount.signOut();
        return true;
      } catch(failure) {
        if(failure.status===404)throw error("unavailable","Kontolöschung auf dem Server noch nicht eingerichtet.");
        throw error("deletion",failure.publicMessage || (failure.kind==="network" ? "Keine Bestätigung vom Server. Verbindung prüfen und erneut versuchen." : "Konto konnte nicht gelöscht werden. Bitte erneut versuchen."));
      }
    },
    // Keep the bearer token inside this module; social calls never expose it to UI code.
    async social(body) {
      const current=auth, ticket=epoch;
      if(!current || state.phase!=="ready")throw error("auth","Bitte melde dich erneut an.");
      try {
        const result=await request("/api/tym/friends",{token:current.token,...(body===undefined?{}:{body})});
        if(ticket!==epoch)throw error("auth","Die Anmeldung hat sich geändert.");
        return result;
      } catch(failure) {
        if(ticket===epoch && failure.status===401)expire();
        throw failure;
      }
    },
    async refresh() {
      if (!auth) { pending = restore(); return pending; }
      const ticket = ++epoch;
      state = {...state,phase:"loading",profile:null,preferences:null,error:""}; emit();
      await details(ticket);
    },
    signOut() {
      ++epoch; auth=null;clearStored();
      state={phase:"guest",member:null,profile:null,preferences:null,error:""};emit();
    }
  };
  window.addEventListener("storage", event => {
    if (event.key === KEY) {
      ++epoch; auth=null; state={phase:"guest",member:null,profile:null,preferences:null,error:""};emit();
      pending=restore();
    }
  });
})();
