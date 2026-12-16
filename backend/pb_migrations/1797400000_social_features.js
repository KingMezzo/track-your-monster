// Apply after importing backend/schema/friends.json.
migrate(app => {
  const products = app.findCollectionByNameOrId("catalog_products");
  products.fields.add(new SelectField({name:"rarity", maxSelect:1, values:["common","bombastic","legendary"]}));
  app.save(products);
  const profiles = app.findCollectionByNameOrId("friend_profiles");
  profiles.fields.add(new BoolField({id:"boolsharemedals",name:"shareAchievements"}));
  profiles.fields.add(new BoolField({id:"boolleagueon01",name:"leagueEnabled"}));
  app.save(profiles);
  const definitions = new Collection({name:"achievement_definitions",type:"base",
    listRule:null,viewRule:null,createRule:null,updateRule:null,deleteRule:null,
    fields:[
      {name:"slug",type:"text",required:true,max:80,pattern:"^[a-z0-9-]+$"},
      {name:"title",type:"text",required:true,max:80},
      {name:"description",type:"text",max:300},
      {name:"symbol",type:"text",max:8},
      {name:"active",type:"bool"},
      {name:"rule",type:"select",required:true,maxSelect:1,values:["collection_count","rarity_count"]},
      {name:"rarity",type:"select",maxSelect:1,values:["common","bombastic","legendary"]},
      {name:"threshold",type:"number",required:true,min:1,max:5000,onlyInt:true}
    ],indexes:["CREATE UNIQUE INDEX idx_achievement_slug ON achievement_definitions (slug)"]});
  app.save(definitions);
  for(const values of [
    {slug:"first-find",title:"Erster Fund",description:"Eine Sorte dokumentiert",symbol:"\u25c6",rule:"collection_count",threshold:1},
    {slug:"bombastic-find",title:"Bombastischer Fund",description:"Eine bombastische Sorte dokumentiert",symbol:"\u2726",rule:"rarity_count",rarity:"bombastic",threshold:1},
    {slug:"legendary-find",title:"Toxische Legende",description:"Eine legendäre Sorte dokumentiert",symbol:"\u2605",rule:"rarity_count",rarity:"legendary",threshold:1}
  ]) {const r=new Record(definitions);r.load({...values,active:true});app.save(r);}
}, app => {
  app.delete(app.findCollectionByNameOrId("achievement_definitions"));
  const profiles=app.findCollectionByNameOrId("friend_profiles");
  profiles.fields.removeByName("shareAchievements");profiles.fields.removeByName("leagueEnabled");app.save(profiles);
  const products=app.findCollectionByNameOrId("catalog_products");products.fields.removeByName("rarity");app.save(products);
});
