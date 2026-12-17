migrate(app => {
  const owner = {name:"owner",type:"text",required:true,max:15};
  app.save(new Collection({
    name:"league_collections",type:"base",
    fields:[owner,{name:"source",type:"text",max:80},{name:"seen",type:"json",maxSize:500000}],
    indexes:["CREATE UNIQUE INDEX idx_league_collection_owner ON league_collections (owner)"]
  }));
  app.save(new Collection({
    name:"league_seasons",type:"base",
    fields:[owner,{name:"month",type:"text",required:true,max:7},{name:"points",type:"number",onlyInt:true,min:0},
      {name:"events",type:"json",maxSize:500000},{name:"result",type:"json",maxSize:1000}],
    indexes:["CREATE UNIQUE INDEX idx_league_season_owner_month ON league_seasons (owner, month)"]
  }));
}, app => {
  app.delete(app.findCollectionByNameOrId("league_seasons"));
  app.delete(app.findCollectionByNameOrId("league_collections"));
});
