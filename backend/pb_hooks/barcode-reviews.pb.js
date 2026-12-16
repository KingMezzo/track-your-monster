onRecordUpdate(e=>{
 if(e.record.getString("status")==="approved") {
  const code=e.record.getString("barcode"),id=e.record.getString("catalogId");
  const product=e.app.findFirstRecordByData("catalog_products","catalogId",id);
  const matches=e.app.findRecordsByFilter("catalog_barcodes","barcode = {:code}","",1,0,{code});
  if(matches.length && matches[0].getString("product")!==product.id)throw new BadRequestError("Barcode gehört bereits zu einer anderen Sorte.");
  if(!matches.length){const r=new Record(e.app.findCollectionByNameOrId("catalog_barcodes"));r.load({barcode:code,product:product.id,source:"Admin review"});e.app.save(r);}
 }
 return e.next();
},"barcode_reviews");
