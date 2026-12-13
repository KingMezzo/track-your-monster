(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", () => {
    const account = window.MonsterAccount;
    const $ = id => document.getElementById(id);
    let mode = "login";
    let action = 0;
    let suppressError = false;
    function switchMode(next, focus = true) {
      mode=next;
      suppressError=true;
      $("account-login").classList.toggle("hidden",next!=="login");
      $("account-register").classList.toggle("hidden",next!=="register");
      $("registration-success").classList.add("hidden");
      $("account-result").textContent="";
      $("account-result").classList.remove("is-error");
      $("login-password").value="";
      $("register-password").value="";$("register-confirm").value="";$("register-code").value="";
      render();
      if (focus) $(next==="register" ? "register-code" : "login-username").focus();
    }
    function render() {
      const s=account.state;
      const signed=!!s.member;
      const waiting=["restoring","signing-in"].includes(s.phase);
      $("account-guest").classList.toggle("hidden",signed);
      $("account-member").classList.toggle("hidden",!signed);
      $("account-loading").classList.toggle("hidden",!waiting);
      $("account-forms").classList.toggle("hidden",waiting);
      $("account-error").textContent=s.error;
      $("account-error").classList.toggle("hidden",suppressError || !s.error || (!signed && mode==="register"));
      $("account-reconnect").classList.toggle("hidden",s.phase!=="offline");
      $("account-identity").textContent=s.member?.username || "";
      $("account-display-name").textContent=s.profile?.displayName || s.member?.username || "";
      $("account-profile-name").textContent=s.phase==="loading" ? "Wird geladen …" : s.phase==="unavailable" ? "Nicht verfügbar" : s.profile?.displayName || "Noch kein Anzeigename";
      const favorite=window.MonsterDB.byId(s.profile?.favoriteCatalogId);
      $("account-favorite").textContent=s.phase==="loading" ? "Wird geladen …" : s.phase==="unavailable" ? "Nicht verfügbar" : favorite ? favorite.sub : s.profile?.favoriteCatalogId ? "Sorte derzeit nicht im Katalog" : "Keine Lieblingssorte gewählt";
      $("account-profile-status").textContent=s.phase==="loading" ? "Profil wird geladen …" :
        s.phase==="unavailable" ? "Profil gerade nicht verfügbar." :
        s.profile ? "" : "Dein Profil ist noch nicht eingerichtet.";
      const prefs=s.preferences;
      $("account-share-collection").textContent=prefs ? (prefs.shareCollection ? "Aktiviert" : "Deaktiviert") : "Nicht verfügbar";
      $("account-share-reviews").textContent=prefs ? (prefs.shareCollection && prefs.shareReviews ? "Aktiviert" : "Deaktiviert") : "Nicht verfügbar";
      $("account-preferences-status").textContent=s.phase==="loading" ? "Freigaben werden geladen …" : !prefs ? "Deine Freigaben konnten noch nicht geladen werden." : "";
      $("account-refresh").disabled=s.phase==="loading";
      $("account-member").setAttribute("aria-busy",String(s.phase==="loading"));
    }
    $("account-show-register").addEventListener("click",()=>switchMode("register"));
    $("account-show-login").addEventListener("click",()=>switchMode("login"));
    $("registration-continue").addEventListener("click",()=>{switchMode("login",false);$("login-password").focus();});
    $("account-login").addEventListener("submit",async e=>{
      e.preventDefault();
      const ticket=++action;
      suppressError=false;
      $("account-result").textContent="";
      const username=$("login-username").value,password=$("login-password").value;
      $("login-password").value="";
      const ok=await account.signIn(username,password);
      if(ticket!==action)return;
      if(ok)$("account-display-name").focus();
      else $("login-password").focus();
    });
    $("account-register").addEventListener("submit",async e=>{
      e.preventDefault();
      if($("register-password").value!==$("register-confirm").value) {
        $("account-result").classList.add("is-error");
        $("account-result").textContent="Die Passwörter stimmen nicht überein.";$("register-confirm").focus();return;
      }
      const ticket=++action;
      const data={username:$("register-username").value,password:$("register-password").value,inviteCode:$("register-code").value};
      $("register-password").value="";$("register-confirm").value="";
      $("register-submit").disabled=true;$("account-show-login").disabled=true;
      $("account-result").textContent="Konto wird erstellt …";
      $("account-result").classList.remove("is-error");
      try {
        await account.register(data);
        if(ticket!==action)return;
        switchMode("login");
        $("login-username").value=data.username.trim().toLowerCase();
        $("account-login").classList.add("hidden");
        $("registration-success").classList.remove("hidden");
        $("registration-success-title").focus();
      } catch(failure) {
        if(ticket===action){$("account-result").textContent=failure.message;$("account-result").classList.add("is-error");}
      } finally { $("register-submit").disabled=false;$("account-show-login").disabled=false; }
    });
    $("account-logout").addEventListener("click",()=>{
      ++action;account.signOut();switchMode("login",false);
      $("login-username").value="";$("register-username").value="";
      $("login-username").focus();
    });
    $("account-refresh").addEventListener("click",()=>account.refresh());
    $("account-reconnect").addEventListener("click",()=>account.refresh());
    window.addEventListener("monster:account",render);
    window.addEventListener("monster:catalog",render);
    render();account.start();
  });
})();
