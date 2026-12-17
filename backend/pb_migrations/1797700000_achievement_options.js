// Add optional fields without modifying existing achievement records.
const achievementFields = [
  {
    "name": "catalogIds",
    "type": "text",
    "max": 4000
  },
  {
    "name": "badgeTier",
    "type": "select",
    "maxSelect": 1,
    "values": [
      "common",
      "bombastic",
      "legendary"
    ]
  },
  {
    "name": "sortOrder",
    "type": "number",
    "onlyInt": true
  },
  {
    "name": "hideUntilEarned",
    "type": "bool"
  },
  {
    "name": "privateBadge",
    "type": "bool"
  }
];
migrate(app => {
  const collection = app.findCollectionByNameOrId("achievement_definitions");
  const constructors = {text:TextField,select:SelectField,number:NumberField,bool:BoolField};
  for (const field of achievementFields) {
    if (!collection.fields.getByName(field.name)) collection.fields.add(new constructors[field.type](field));
  }
  app.save(collection);
});
