// Read-only consistent catalog snapshot. Never includes personal records.
routerAdd("GET", "/api/tym/catalog", (e) => {
  let payload;
  $app.runInTransaction((app) => {
    const records = app.findRecordsByFilter("catalog_products", "", "catalogId", 5001, 0);
    const barcodeRecords = app.findRecordsByFilter("catalog_barcodes", "", "barcode", 100001, 0);
    if (records.length > 5000 || barcodeRecords.length > 100000) throw new BadRequestError("Catalog too large");
    const ids = {};
    const products = records.map((r) => {
      ids[r.id] = r.getString("catalogId");
      return {
        id: r.getString("catalogId"), name: r.getString("brand"),
        rarity: r.getString("rarity"), sub: r.getString("name"), line: r.getString("line"),
        accent: r.getString("accent"), aliases: JSON.parse(toString(r.get("aliases")) || "[]"),
        ml: r.getFloat("volumeMl"), mg: r.getFloat("caffeineMg"),
        estimated: r.getBool("estimated"), active: r.getBool("active"),
        image: "/api/files/catalog_products/" + r.id + "/" + r.getString("image")
      };
    });
    const barcodes = barcodeRecords.map((r) => ({
      barcode: r.getString("barcode"), catalogId: ids[r.getString("product")]
    }));
    payload = { schemaVersion: 1, products, barcodes };
    payload.revision = $security.sha256(JSON.stringify(payload));
  });
  e.response.header().set("Cache-Control", "no-store");
  return e.json(200, payload);
});
