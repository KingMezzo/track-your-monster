migrate(app=>{
 const c=new Collection({name:"barcode_reviews",type:"base",listRule:null,viewRule:null,createRule:null,updateRule:null,deleteRule:null,
 fields:[{name:"owner",type:"text",required:true,max:15},{name:"barcode",type:"text",required:true,max:14},{name:"catalogId",type:"text",required:true,max:100},{name:"status",type:"select",required:true,maxSelect:1,values:["pending","approved","rejected"]}],
 indexes:["CREATE UNIQUE INDEX idx_review_owner_barcode ON barcode_reviews (owner,barcode)"]});app.save(c);
},app=>app.delete(app.findCollectionByNameOrId("barcode_reviews")));
