migrate(app => {
  if (app.findAllCollections().some(collection => collection.name === "auszeichnungen")) return;
  const products = app.findCollectionByNameOrId("catalog_products");
  const fields = [
    {
      "name": "kennung",
      "type": "text",
      "required": true,
      "max": 80,
      "pattern": "^[a-z0-9-]+$"
    },
    {
      "name": "name",
      "type": "text",
      "required": true,
      "max": 80
    },
    {
      "name": "beschreibung",
      "type": "text",
      "max": 300
    },
    {
      "name": "symbol",
      "type": "text",
      "max": 8
    },
    {
      "name": "aktiv",
      "type": "bool"
    },
    {
      "name": "bedingung",
      "type": "select",
      "required": true,
      "maxSelect": 1,
      "values": [
        "Sorten sammeln",
        "Seltenheit sammeln",
        "Bestimmte Sorten sammeln"
      ]
    },
    {
      "name": "anzahl",
      "type": "number",
      "required": true,
      "min": 1,
      "max": 5000,
      "onlyInt": true
    },
    {
      "name": "seltenheit",
      "type": "select",
      "maxSelect": 1,
      "values": [
        "Gewöhnlich",
        "Bombastisch",
        "Toxisch legendär"
      ]
    },
    {
      "name": "sorten",
      "type": "relation",
      "maxSelect": 1000,
      "cascadeDelete": false
    },
    {
      "name": "medaillenfarbe",
      "type": "select",
      "maxSelect": 1,
      "values": [
        "Grau",
        "Grün",
        "Gold"
      ]
    },
    {
      "name": "reihenfolge",
      "type": "number",
      "onlyInt": true
    },
    {
      "name": "vorher_verbergen",
      "type": "bool"
    },
    {
      "name": "nur_fuer_mich",
      "type": "bool"
    }
  ];
  fields.find(field => field.name === "sorten").collectionId = products.id;
  const collection = new Collection({
    name:"auszeichnungen",type:"base",fields,
    indexes:["CREATE UNIQUE INDEX idx_auszeichnungen_kennung ON auszeichnungen (kennung)"]
  });
  const catalog = new Map(app.findAllRecords(products).map(row => [row.getString("catalogId"), row.id]));
  const rarities = {common:"Gewöhnlich",bombastic:"Bombastisch",legendary:"Toxisch legendär"};
  const colors = {common:"Grau",bombastic:"Grün",legendary:"Gold"};
  app.save(collection);
  for (const old of app.findAllRecords("achievement_definitions")) {
    const keys = [...new Set(old.getString("catalogIds").split(/[\s,]+/).filter(Boolean))];
    if (keys.some(key => !catalog.has(key))) {
      throw new Error("Unbekannte Katalogkennung bei Auszeichnung "+old.getString("slug"));
    }
    const rarityRule = old.getString("rule") === "rarity_count";
    const rarity = old.getString("rarity");
    const row = new Record(collection);
    row.load({
      kennung:old.getString("slug"),name:old.getString("title"),beschreibung:old.getString("description"),
      symbol:old.getString("symbol"),aktiv:old.getBool("active"),
      bedingung:keys.length ? "Bestimmte Sorten sammeln" : rarityRule ? "Seltenheit sammeln" : "Sorten sammeln",
      anzahl:old.getInt("threshold"),seltenheit:rarityRule ? rarities[rarity] || "" : "",
      sorten:keys.map(key => catalog.get(key)),medaillenfarbe:colors[old.getString("badgeTier") || rarity] || "",
      reihenfolge:old.getInt("sortOrder"),vorher_verbergen:old.getBool("hideUntilEarned"),nur_fuer_mich:old.getBool("privateBadge")
    });
    app.save(row);
  }
});
