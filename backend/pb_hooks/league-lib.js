// League state is private. The friends endpoint projects public standings separately.
const table = "league_seasons";
const levels = [0, 40, 80, 140, 200];
const rules = {
  find:{points:20,limit:5},
  rating:{points:10,limit:10},
  tag:{points:5,limit:10},
  shelf:{points:20,limit:5},
  compare:{points:10,limit:1,weekly:true},
  activity:{points:10,limit:1,weekly:true}
};
const find = (app, name, filter, params) => app.findRecordsByFilter(name, filter, "", 0, 0, params);
const season = (app, owner, month) => find(app, table, "owner = {:owner} && month = {:month}", {owner,month})[0];
const collection = (app, owner) => find(app,"league_collections","owner = {:owner}",{owner})[0];
const record = (app,name,fields) => {const row=new Record(app.findCollectionByNameOrId(name));row.load(fields);return row;};
const json = (row, key, fallback) => JSON.parse(row?.getString(key) || "null") ?? fallback;
const level = points => levels.filter(target => points >= target).length;
const retired = event => event.kind==="favorite" || event.kind==="sharing";
const scoredPoints = row => (row?.getInt("points") || 0) - json(row,"events",[]).filter(retired).reduce((sum,event)=>sum+event.points,0);

function period(now) {
  const day = now.toISOString().slice(0,10), month = day.slice(0,7);
  const monday = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate() - (now.getUTCDay()+6)%7));
  const week = monday.toISOString().slice(0,10);
  return {day,month,weekStart:week,week:week < month+"-01" ? month+"-01" : week,
    endsAt:new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1)).toISOString()};
}
function standings(app, people, month) {
  const rows = people.map(({id,displayName,favoriteCatalogId}) => {
    const points = scoredPoints(season(app,id,month));
    return {id,displayName,favoriteCatalogId,points,level:level(points)};
  }).sort((a,b) => b.points-a.points || a.displayName.localeCompare(b.displayName));
  let rank=0;
  return rows.map((row,i) => {
    if (i===0 || row.points!==rows[i-1].points) rank=i+1;
    return {...row,rank};
  });
}
function freeze(app, owner, people, current) {
  const rows = find(app,table,"owner = {:owner} && month < {:month}",{owner,month:current.month});
  return rows.sort((a,b) => b.getString("month").localeCompare(a.getString("month"))).map(row => {
    const month=row.getString("month");
    let result=json(row,"result",null);
    const points=result ? row.getInt("points") : scoredPoints(row);
    if (!result) {
      const final=standings(app,people,month);
      result={rank:final.find(p => p.id===owner)?.rank ?? null,participants:final.length};
      row.load({result,points,events:json(row,"events",[]).filter(event=>!retired(event))});
      app.save(row);
    }
    return {month,points,level:level(points),...result};
  });
}
function overview(app, owner, people, now) {
  const current=period(now), history=freeze(app,owner,people,current);
  let row=season(app,owner,current.month);
  if (people.length && !row) {
    row=record(app,table,{owner,month:current.month,points:0,events:[]});
    app.save(row);
  }
  const events=json(row,"events",[]);
  const activeDates=events.filter(e => e.kind==="day" && e.day>=current.week).map(e=>e.day);
  const tasks=Object.keys(rules).map(kind => ({
    kind,...rules[kind],count:events.filter(e => e.kind===kind && (!rules[kind].weekly || e.day>=current.week)).length
  }));
  return {
    league:standings(app,people,current.month),
    leagueSeason:{...current,levels,tasks,activityDays:activeDates.length,activeDates,history,
      shelf:events.filter(e => e.kind==="shelf").map(e => e.key),
      events:events.filter(e => e.kind!=="day" && !retired(e)).reverse().map(({kind,label,day,points}) => ({kind,label,day,points}))}
  };
}
function score(app, owner, now, apply) {
  const current=period(now);
  const row=season(app,owner,current.month) || record(app,table,{owner,month:current.month,points:0,events:[]});
  const events=json(row,"events",[]).filter(event=>!retired(event)), before=events.length;
  function award(kind,key,label) {
    const rule=rules[kind];
    const relevant=events.filter(e => e.kind===kind && (!rule.weekly || e.day>=current.week));
    if (relevant.length>=rule.limit || relevant.some(e => e.key===key)) return false;
    events.push({kind,key,label,day:current.day,points:rule.points});
    return true;
  }
  function active() {
    if (events.some(e => e.kind==="day" && e.day===current.day)) return;
    events.push({kind:"day",day:current.day,points:0});
    if (events.filter(e => e.kind==="day" && e.day>=current.week).length>=3) {
      award("activity",current.week,"An 3 Tagen in dieser Woche aktiv");
    }
  }
  apply(award,active);
  if (events.length===before) return {changed:false};
  row.load({events,points:events.reduce((sum,e) => sum+e.points,0)});
  app.save(row);
  return {changed:true,pointsEarned:events.slice(before).reduce((sum,event)=>sum+event.points,0)};
}
function resetSource(app, owner) {
  const row=collection(app,owner);
  if (row?.getString("source")) {row.set("source","");app.save(row);}
}
function sync(app, owner, pub, body, qualifiedIds, now) {
  if (body.source!==pub.source || body.revision!==pub.revision) {
    throw new ApiError(409,"Freigabestand geändert. Bitte aktualisieren.");
  }
  const products=new Map(pub.entries.filter(x => x.catalogId).map(x => [x.catalogId,x.name]));
  if (!Array.isArray(body.entries) || body.entries.length!==products.size) throw new BadRequestError("Ungültiger Sammlungsstand.");
  const ids=new Set();
  for (const entry of body.entries) {
    if (!entry || !products.has(entry.id) || ids.has(entry.id) || typeof entry.rated!=="boolean" ||
        typeof entry.tagged!=="boolean" || (entry.tagged && !entry.rated)) throw new BadRequestError("Ungültiger Sammlungsstand.");
    ids.add(entry.id);
  }
  const row=collection(app,owner) || record(app,"league_collections",{owner});
  const baseline=row.getString("source")!==pub.source, seen=json(row,"seen",{});
  const before=JSON.stringify(seen);
  // Flags record the first action even after the monthly cap, so toggling entries cannot bank points.
  const result=score(app,owner,now,(award,active) => {
    for (const {id,rated,tagged} of body.entries) {
      const flags=seen["catalog:"+id] || (seen["catalog:"+id]={});
      const name=products.get(id);
      for (const [kind,done] of [["find",baseline || qualifiedIds.has(id)],["rating",rated],["tag",tagged]]) {
        if (!done || flags[kind]) continue;
        flags[kind]=true;
        if (!baseline && award(kind,id,name)) active();
      }
    }
  });
  if (baseline || before!==JSON.stringify(seen)) {row.load({source:pub.source,seen});app.save(row);}
  return result;
}
module.exports={period,freeze,overview,score,sync,resetSource};
