// Server-only helpers. All public responses are explicit projections.
const find = (app, table, filter, params) => app.findRecordsByFilter(table, filter, "", 0, 0, params || {});
const own = (app, table, owner) => find(app, table, "owner = {:owner}", {owner})[0];
const create = (app, table, values) => { const r = new Record(app.findCollectionByNameOrId(table)); r.load(values); app.save(r); return r; };
const avatars = ["can", "star", "leaf", "bolt"];
const tags = ["Fruchtig", "Süß", "Sauer", "Herb", "Würzig", "Erfrischend", "Zu süß", "Top Sorte", "Nie wieder"];
const monthly = require("./league-lib.js");
function identity(app, id, minimal) {
  const member = app.findRecordById("members", id), p = own(app, "member_profiles", id);
  return {id, displayName:p?.getString("displayName") || member.getString("username"),
    avatar:avatars.includes(p?.getString("avatar")) ? p.getString("avatar") : "can",
    ...(!minimal ? {favoriteCatalogId:p?.getString("favoriteCatalogId") || ""} : {})};
}
function social(app, id) {
  return own(app, "friend_profiles", id) || create(app, "friend_profiles", {owner:id, code:$security.randomString(16).toUpperCase()});
}
function relation(app, a, b) { return find(app, "friend_links", "pair = {:pair}", {pair:[a,b].sort().join(":")})[0]; }
function blocked(r) { return r && (r.getBool("blockA") || r.getBool("blockB")); }
function blockedBy(r, id) { return r.getBool(r.getString("a") === id ? "blockA" : "blockB"); }
function publication(app, id, owner) {
  const p = own(app, "friend_publications", id);
  if (!p) return owner ? {revision:0, source:"", shared:false, shareReviews:false, entries:[], publishedAt:""} : null;
  const shared = p.getBool("shared");
  return {revision:p.getInt("revision"), shared, shareReviews:shared && p.getBool("shareReviews"),
    entries:shared ? JSON.parse(p.getString("snapshot") || "[]") : [], publishedAt:shared ? p.getString("publishedAt") : "",
    ...(owner ? {source:p.getString("source")} : {})};
}
function definitions(app) {
  if (app.findAllCollections().some(collection => collection.name==="auszeichnungen")) {
    const catalog=new Map(find(app,"catalog_products","").map(row=>[row.id,row.getString("catalogId")]));
    const rarities={"Gewöhnlich":"common","Bombastisch":"bombastic","Toxisch legendär":"legendary"};
    const colors={Grau:"common","Grün":"bombastic",Gold:"legendary"};
    return find(app,"auszeichnungen","aktiv = true").map(row=>{
      const condition=row.getString("bedingung");
      const specific=condition==="Bestimmte Sorten sammeln";
      const rarity=condition==="Sorten sammeln" ? "" : rarities[row.getString("seltenheit")] || "";
      const ids=specific ? row.getStringSlice("sorten").map(id=>catalog.get(id)).filter(Boolean) : [];
      if (specific && !ids.length) return null;
      return {
        slug:row.getString("kennung"),title:row.getString("name"),description:row.getString("beschreibung"),
        symbol:row.getString("symbol"),rule:condition==="Seltenheit sammeln" || rarity ? "rarity_count" : "collection_count",
        rarity,threshold:row.getInt("anzahl"),catalogIds:ids,
        badgeTier:colors[row.getString("medaillenfarbe")] || "common",sortOrder:row.getInt("reihenfolge"),
        hideUntilEarned:row.getBool("vorher_verbergen"),privateBadge:row.getBool("nur_fuer_mich")
      };
    }).filter(Boolean).sort((a,b)=>a.sortOrder-b.sortOrder || a.slug.localeCompare(b.slug));
  }
  return find(app,"achievement_definitions","active = true").map(r=>({
    slug:r.getString("slug"),title:r.getString("title"),description:r.getString("description"),
    symbol:r.getString("symbol"),rule:r.getString("rule"),rarity:r.getString("rarity"),threshold:r.getInt("threshold"),
    catalogIds:r.getString("catalogIds").split(/[\s,]+/).filter(Boolean),
    badgeTier:r.getString("badgeTier"),sortOrder:r.getInt("sortOrder"),
    hideUntilEarned:r.getBool("hideUntilEarned"),privateBadge:r.getBool("privateBadge")
  })).sort((a,b)=>a.sortOrder-b.sortOrder || a.slug.localeCompare(b.slug));
}
function qualified(app,id,rows) {
 const approved=new Set(find(app,"barcode_reviews","owner = {:id}",{id}).filter(r=>{
 if(r.getString("status")==="rejected")return false;
 const b=find(app,"catalog_barcodes","barcode = {:code}",{code:r.getString("barcode")})[0];
 return b && app.findRecordById("catalog_products",b.getString("product")).getString("catalogId")===r.getString("catalogId");
 }).map(r=>r.getString("catalogId")));
 return rows.filter(x=>approved.has(x.catalogId));
}
function earned(app, rows, rules) {
  const products=new Map(find(app,"catalog_products","").map(p=>[p.getString("catalogId"),p]));
  const ids=[...new Set(rows.map(x=>x.catalogId).filter(id=>products.has(id)))];
  return rules.filter(rule=>{
    if (rule.privateBadge) return false;
    const candidates=rule.catalogIds.length ? ids.filter(id=>rule.catalogIds.includes(id)) : ids;
    const count=rule.rule==="collection_count" ? candidates.length : rule.rule==="rarity_count" && rule.rarity ? candidates.filter(id=>products.get(id).getString("rarity")===rule.rarity).length : 0;
    return rule.threshold>0 && count>=rule.threshold;
  });
}
function features(app,id) {
  const s=social(app,id);
  return {shareAchievements:s.getBool("shareAchievements"),leagueEnabled:s.getBool("leagueEnabled")};
}
function medals(app,id,rules) {
  const pub=publication(app,id,false);
  return features(app,id).shareAchievements && pub?.shared ? earned(app,qualified(app,id,pub.entries),rules) : null;
}
function contacts(app,id) {
  return find(app,"friend_links","(a = {:id} || b = {:id}) && status = 'accepted'",{id})
    .filter(r => !blocked(r)).map(r => r.getString("a")===id ? r.getString("b") : r.getString("a"));
}
function leaguePeople(app,id,friendIds) {
  if (!features(app,id).leagueEnabled || !publication(app,id,false)?.shared) return [];
  return [identity(app,id,false),...friendIds.flatMap(friend => {
    if (!features(app,friend).leagueEnabled || !publication(app,friend,false)?.shared) return [];
    return [identity(app,friend,false)];
  })];
}
function closeSeasons(app,owners,now) {
  const period=monthly.period(now);
  for (const id of new Set(owners)) monthly.freeze(app,id,leaguePeople(app,id,contacts(app,id)),period);
}
function overview(app, id) {
  const friends=[], incoming=[], outgoing=[], blocks=[], rules=definitions(app);
  for (const r of find(app, "friend_links", "a = {:id} || b = {:id}", {id})) {
    const other = r.getString("a") === id ? r.getString("b") : r.getString("a");
    // Deleted accounts never leave an accessible social profile.
    let p; try { p = identity(app, other, false); } catch (_) { continue; }
    if (blocked(r)) { if (blockedBy(r,id)) blocks.push(p); continue; }
    if (r.getString("status") === "accepted") {
      const pub = publication(app,other,false);
      friends.push({...p, leagueEnabled:features(app,other).leagueEnabled, shared:!!pub?.shared, publishedAt:pub?.publishedAt || "", varieties:pub?.shared ? pub.entries.length : null});
    } else if (r.getString("status") === "pending") {
      (r.getString("sender") === id ? outgoing : incoming).push(p);
    }
  }
  for (const list of [friends,incoming,outgoing,blocks]) list.sort((a,b)=>a.displayName.localeCompare(b.displayName));
  const settings=features(app,id), pub=publication(app,id,true);
  const self=identity(app,id,false);
  const people=settings.leagueEnabled && pub.shared ? [self,...friends.filter(p=>p.leagueEnabled && p.shared)] : [];
  return {barcodeReviews:find(app,"barcode_reviews","owner = {:id}",{id}).map(r=>({barcode:r.getString("barcode"),catalogId:r.getString("catalogId"),status:r.getString("status")})),settings,achievementDefinitions:rules,...monthly.overview(app,id,people,new Date()),self,code:social(app,id).getString("code"),publication:pub,friends,incoming,outgoing,blocks};
}
function lookup(app,id,code) {
  if (typeof code !== "string" || !/^[A-Z0-9]{16}$/.test(code)) throw new BadRequestError("Dieser Code ist nicht verfügbar.");
  const target=find(app,"friend_profiles","code = {:code}",{code})[0];
  if (!target) throw new BadRequestError("Dieser Code ist nicht verfügbar.");
  const other=target.getString("owner");
  if (other===id) throw new BadRequestError("Das ist dein eigener Code.");
  const r=relation(app,id,other);
  if (blocked(r)) throw new BadRequestError("Dieser Code ist nicht verfügbar.");
  let person; try { person=identity(app,other,true); } catch (_) { throw new BadRequestError("Dieser Code ist nicht verfügbar."); }
  return {person, relationship:r?.getString("status") || "none", direction:r?.getString("sender")===id ? "outgoing" : "incoming"};
}
function entries(app, input, reviews) {
  if (!Array.isArray(input) || input.length>300) throw new BadRequestError("Höchstens 300 Sorten freigeben.");
  const seen={};
  return input.map(x=>{
    if (!x || Object.keys(x).some(k=>!["key","catalogId","name","rating","tags"].includes(k)) ||
        typeof x.key!=="string" || !/^(catalog:[a-z0-9-]{1,100}|custom:[a-z0-9-]{1,80})$/.test(x.key) || seen[x.key]) throw new BadRequestError("Ungültige Sortenliste.");
    seen[x.key]=true;
    let name, catalogId="";
    if(x.key.startsWith("catalog:")) {
      catalogId=x.key.slice(8);
      const product=find(app,"catalog_products","catalogId = {:id}",{id:catalogId})[0];
      if(!product || x.catalogId!==catalogId) throw new BadRequestError("Sorte nicht im Katalog.");
      name=product.getString("name");
    } else {
      if(x.catalogId || typeof x.name!=="string" || !x.name.trim() || x.name.length>100) throw new BadRequestError("Ungültiger Sortenname.");
      name=x.name.trim();
    }
    const result={key:x.key,catalogId,name};
    if(reviews) {
      if(!Number.isInteger(x.rating) || x.rating<0 || x.rating>5 || !Array.isArray(x.tags) || x.tags.some(t=>!tags.includes(t)) || x.tags.length>tags.length) throw new BadRequestError("Ungültige Bewertung oder Tags.");
      result.rating=x.rating;result.tags=[...new Set(x.tags)].sort();
    }
    return result;
  }).sort((a,b)=>a.key.localeCompare(b.key));
}
function act(app,id,body) {
  const action=body.action, now=new Date();
  if(action==="delete-account") {
    if(Object.keys(body).some(k=>!["action","password"].includes(k)))throw new BadRequestError("Ungültige Kontoaktion.");
    const member=app.findRecordById("members",id);
    if(typeof body.password!=="string" || body.password.length>128 || !member.validatePassword(body.password))throw new BadRequestError("Passwort stimmt nicht.");
    closeSeasons(app,contacts(app,id),now);
    for(const table of ["member_profiles","member_preferences","friend_profiles","friend_publications","barcode_reviews","league_collections","league_seasons"]) {
      for(const row of find(app,table,"owner = {:id}",{id}))app.delete(row);
    }
    for(const row of find(app,"friend_links","a = {:id} || b = {:id} || sender = {:id}",{id}))app.delete(row);
    for(const row of find(app,"registration_codes","usedBy = {:id}",{id}))app.delete(row);
    app.delete(member);
    return {deleted:true};
  }
  if(action==="barcode-submit") {
    if(typeof body.barcode!=="string" || !/^(?:\d{8}|\d{12,14})$/.test(body.barcode) || typeof body.catalogId!=="string" || !find(app,"catalog_products","catalogId = {:id}",{id:body.catalogId}).length)throw new BadRequestError("Ungültiger Barcode oder Sorte.");
    const barcode=body.barcode.padStart(14,"0");
    let r=find(app,"barcode_reviews","owner = {:id} && barcode = {:barcode}",{id,barcode})[0];
    if(r && r.getString("catalogId")===body.catalogId)return {status:r.getString("status")};
    const known=find(app,"catalog_barcodes","barcode = {:barcode}",{barcode})[0];
    const confirmed=known && app.findRecordById("catalog_products",known.getString("product")).getString("catalogId")===body.catalogId;
    if(r){r.load({catalogId:body.catalogId,status:confirmed?"approved":"pending"});app.save(r);return {status:r.getString("status")};}
    if(find(app,"barcode_reviews","owner = {:id}",{id}).length>=500)throw new BadRequestError("Zu viele Einreichungen.");
    r=create(app,"barcode_reviews",{owner:id,barcode,catalogId:body.catalogId,status:confirmed?"approved":"pending"});return {status:r.getString("status")};
  }
  if(action==="lookup")return lookup(app,id,body.code);
  if(action==="view") {
    const r=relation(app,id,body.target);
    if(!r || blocked(r) || r.getString("status")!=="accepted") throw new ForbiddenError("Dieses Profil ist nicht mehr verfügbar.");
    return {achievements:medals(app,body.target,definitions(app)),person:identity(app,body.target,false), publication:publication(app,body.target,false)};
  }
  if (["league-sync","league-shelf","league-compare"].includes(action)) {
    const pub=publication(app,id,true);
    if (!features(app,id).leagueEnabled || !pub.shared) throw new ForbiddenError("Aktiviere zuerst die Freundesliga.");
    if (action==="league-sync") {
      const verified=new Set(qualified(app,id,pub.entries).map(x=>x.catalogId));
      return monthly.sync(app,id,pub,body,verified,now);
    }
    if (action==="league-shelf") {
      const product=pub.entries.find(x=>x.catalogId && x.catalogId===body.target);
      if (!product) throw new BadRequestError("Diese Sorte ist nicht in deiner geteilten Sammlung.");
      return monthly.score(app,id,now,(award,active) => {if (award("shelf",product.catalogId,product.name)) active();});
    }
    if (typeof body.target!=="string" || !contacts(app,id).includes(body.target) || !publication(app,body.target,false)?.shared) {
      throw new ForbiddenError("Dieser Dosenvergleich ist nicht verfügbar.");
    }
    return monthly.score(app,id,now,(award,active) => {award("compare","compare","Dosenvergleich geöffnet");active();});
  }
  if(action==="social-settings") {
    if(typeof body.shareAchievements!=="boolean" || typeof body.leagueEnabled!=="boolean" || Object.keys(body).some(k=>!["action","shareAchievements","leagueEnabled"].includes(k)))throw new BadRequestError("Ungültige Einstellungen.");
    if(body.leagueEnabled && !publication(app,id,true).shared)throw new BadRequestError("Für die Liga zuerst die Sammlung freigeben.");
    const record=social(app,id);
    if (record.getBool("leagueEnabled")!==body.leagueEnabled) {
      closeSeasons(app,[id,...contacts(app,id)],now);
      monthly.resetSource(app,id);
    }
    record.load({shareAchievements:body.shareAchievements,leagueEnabled:body.leagueEnabled});app.save(record);return {saved:true};
  }
  if(action==="profile") {
    if(typeof body.displayName!=="string" || body.displayName.trim().length>32 || !avatars.includes(body.avatar) || typeof body.favoriteCatalogId!=="string") throw new BadRequestError("Bitte prüfe dein Profil.");
    if(body.favoriteCatalogId && !find(app,"catalog_products","catalogId = {:id}",{id:body.favoriteCatalogId}).length) throw new BadRequestError("Sorte nicht im Katalog.");
    const p=own(app,"member_profiles",id) || create(app,"member_profiles",{owner:id});
    p.load({displayName:body.displayName.trim(),avatar:body.avatar,favoriteCatalogId:body.favoriteCatalogId});app.save(p);return {saved:true};
  }
  if(action==="publish" || action==="revoke") {
    let p=own(app,"friend_publications",id);
    const revision=p?.getInt("revision") || 0;
    if(body.revision!==revision) throw new ApiError(409,"Der Freigabestand hat sich geändert. Bitte prüfe die Vorschau erneut.");
    const wasShared=!!p?.getBool("shared");
    const sourceChanged=!!p?.getString("source") && p.getString("source")!==body.source;
    if(action==="publish") {
      if(typeof body.source!=="string" || !/^[a-z0-9-]{20,80}$/.test(body.source) || typeof body.shareReviews!=="boolean") throw new BadRequestError("Bitte prüfe die Freigabe.");
      if(p?.getString("source") && p.getString("source")!==body.source && body.takeover!==true) throw new ApiError(409,"Ein anderes Gerät veröffentlicht. Bitte bestätige den Gerätewechsel.");
      const snapshot=JSON.stringify(entries(app,body.entries,body.shareReviews));
      const changed=!p?.getBool("shared") || p.getString("snapshot")!==snapshot || p.getBool("shareReviews")!==body.shareReviews;
      if (!wasShared) closeSeasons(app,[id,...contacts(app,id)],now);
      if (sourceChanged) monthly.resetSource(app,id);
      if(!p)p=create(app,"friend_publications",{owner:id,revision:0});
      p.load({source:body.source,shared:true,shareReviews:body.shareReviews,snapshot,revision:revision+1,
        publishedAt:changed ? new Date().toISOString() : p.getString("publishedAt")});
    } else {
      if (wasShared) closeSeasons(app,[id,...contacts(app,id)],now);
      monthly.resetSource(app,id);
      if(!p)p=create(app,"friend_publications",{owner:id});
      p.load({shared:false,shareReviews:false,snapshot:"[]",source:"",publishedAt:"",revision:revision+1});
    }
    app.save(p);
    const prefs=own(app,"member_preferences",id) || create(app,"member_preferences",{owner:id});
    prefs.load({shareCollection:action==="publish",shareReviews:action==="publish" && body.shareReviews});app.save(prefs);
    return {publication:publication(app,id,true)};
  }
  if(action==="request") {
    const result=lookup(app,id,body.code), other=result.person.id;
    let r=relation(app,id,other);
    if(r?.getString("status")==="accepted" || r?.getString("status")==="pending")return {saved:true};
    if(find(app,"friend_links","(a = {:id} || b = {:id}) && status != ''",{id}).length>=500)throw new BadRequestError("Zu viele Kontakte oder offene Anfragen.");
    if(!r)r=create(app,"friend_links",{pair:[id,other].sort().join(":"),a:[id,other].sort()[0],b:[id,other].sort()[1]});
    r.load({status:"pending",sender:id});app.save(r);return {saved:true};
  }
  if(!["accept","reject","cancel","remove","block","unblock"].includes(action) || typeof body.target!=="string" || !/^[a-z0-9]{15}$/.test(body.target) || body.target===id) throw new BadRequestError("Ungültige Freundesaktion.");
  let r=relation(app,id,body.target);
  if(!r)throw new ForbiddenError("Dieser Kontakt ist nicht verfügbar.");
  const status=r.getString("status"), sender=r.getString("sender");
  if (action==="accept" || (status==="accepted" && ["remove","block"].includes(action))) {
    closeSeasons(app,[id,body.target],now);
  }
  if(action==="unblock") { if(!blockedBy(r,id))throw new ForbiddenError();r.set(r.getString("a")===id?"blockA":"blockB",false); }
  else if(action==="block") { r.set(r.getString("a")===id?"blockA":"blockB",true);r.set("status","");r.set("sender",""); }
  else {
    if(blocked(r))throw new ForbiddenError("Dieser Kontakt ist nicht verfügbar.");
    if(action==="accept" || action==="reject") {
      if(status!=="pending" || sender===id)throw new ForbiddenError("Diese Anfrage ist nicht mehr verfügbar.");
      r.set("status",action==="accept"?"accepted":"");
    }else if(action==="cancel") {
      if(status!=="pending" || sender!==id)throw new ForbiddenError("Diese Anfrage ist nicht mehr verfügbar.");r.set("status","");
    }else { if(status!=="accepted")throw new ForbiddenError("Diese Freundschaft ist nicht mehr verfügbar.");r.set("status",""); }
  }
  app.save(r);return {saved:true};
}
module.exports={overview,act};
