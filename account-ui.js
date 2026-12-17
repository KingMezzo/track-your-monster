(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", () => {
    const account = window.MonsterAccount;
    const $ = id => document.getElementById(id);
    let mode = "login";
    let action = 0;
    let suppressError = false;
    let deleting = false;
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
      if(!matchMedia("(prefers-reduced-motion: reduce)").matches) $(next==="register"?"account-register":"account-login").animate([{opacity:0,transform:"translateY(8px)"},{opacity:1,transform:"none"}],{duration:220,easing:"ease-out"});
      if (focus) $(next==="register" ? "register-code" : "login-username").focus();
    }
    function render() {
      const s=account.state;
      const signed=!!s.member;
      const waiting=["restoring","signing-in"].includes(s.phase);
      $("account-guest").classList.toggle("hidden",signed);
      $("account-member").classList.toggle("hidden",!signed);
      $("account-settings-guest").classList.toggle("hidden",signed);
      $("friends-guest-intro").classList.toggle("hidden",signed);
      $("account-delete-form").classList.toggle("hidden",!signed);
      $("account-delete-login").classList.toggle("hidden",signed);
      $("account-delete-submit").disabled=deleting || s.phase==="loading";
      if(!signed)$("account-delete-password").value="";
      $("account-loading").classList.toggle("hidden",!waiting);
      $("account-forms").classList.toggle("hidden",waiting);
      $("account-error").textContent=s.error;
      $("account-error").classList.toggle("hidden",suppressError || !s.error || (!signed && mode==="register"));
      $("account-reconnect").classList.toggle("hidden",s.phase!=="offline");
      $("account-identity").textContent=s.member?.username || "";
      $("account-settings-error").textContent=s.error;
      $("account-settings-error").classList.toggle("hidden",!s.error);
      $("account-refresh").classList.toggle("hidden",s.phase!=="unavailable");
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
      if(ok)$("friends-title").focus();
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
      document.querySelector('[data-view="friends"]').click();
      $("login-username").focus();
    });
    $("account-refresh").addEventListener("click",()=>account.refresh());
    $("account-reconnect").addEventListener("click",()=>account.refresh());
    $("account-delete-form").addEventListener("submit",async e=>{
      e.preventDefault();if(deleting)return;
      const owner=account.state.member?.id;
      const password=$("account-delete-password").value;
      $("account-delete-password").value="";deleting=true;render();
      $("account-delete-result").textContent="Konto wird gelöscht …";
      try {
        await account.deleteAccount(password);
        try {
          const key="monsterTracker.publishConsent.v1";
          const values=JSON.parse(localStorage.getItem(key)) || {};
          delete values[window.MonsterConfig.apiBase+":"+owner];
          localStorage.setItem(key,JSON.stringify(values));
        }catch(_){}
        $("account-delete-details").open=false;
        $("account-delete-result").textContent="Onlinekonto gelöscht. Deine lokale Sammlung bleibt erhalten.";
      }catch(failure){$("account-delete-result").textContent=failure.message;}
      finally{deleting=false;render();}
    });
    window.addEventListener("monster:account",render);
    window.addEventListener("monster:catalog",render);
    render();account.start();
  });
})();
