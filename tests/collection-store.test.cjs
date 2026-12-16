const test=require('node:test'),assert=require('node:assert/strict');
const {consolidate}=require('../collection-store.js');
const item=(count,rating,note,stamp)=>({count,rating,note,tags:[note],first:stamp,last:stamp,reviewUpdated:stamp});
test('one variety merges catalog and multiple barcode entries without losing private metadata or historical caffeine',()=>{
  const state={cans:{'catalog:white':item(2,3,'A',1),'0506':item(1,5,'B',2),'506':item(4,4,'C',3),original:item(1,2,'D',4)},
    log:[{ean:'0506',mg:155,ts:5},{ean:'506',mg:160,ts:6}],custom:{}};
  const result=consolidate(state,key=>key==='original'?'original':'white');
  assert.equal(result.changed,true);assert.equal(Object.keys(state.cans).length,2);
  assert.equal(state.cans['catalog:white'].count,7);assert.equal(state.cans['catalog:white'].rating,4);
  assert.equal(state.cans['catalog:white'].note,'A\n\nB\n\nC');assert.deepEqual(state.cans['catalog:white'].tags,['A','B','C']);
  assert.deepEqual(state.log.map(x=>x.mg),[155,160]);assert.deepEqual(state.log.map(x=>x.ts),[5,6]);
  assert.ok(state.log.every(x=>x.ean==='catalog:white'));assert.equal(consolidate(state,k=>k).changed,false);
});
test('different unknown barcodes remain separate even with the same product name',()=>{
  const state={cans:{a:item(1,3,'Same',1),b:item(1,3,'Same',1)},log:[],custom:{}};
  assert.equal(consolidate(state,k=>k).changed,false);assert.equal(Object.keys(state.cans).length,2);
});
test('an explicitly removed rating wins over an older rating and duplicate notes are preserved once',()=>{
  const state={cans:{a:item(1,5,'Note',1),b:item(2,0,'Note',2)},log:[],custom:{}};
  consolidate(state,()=>1);assert.equal(state.cans.a.rating,0);assert.equal(state.cans.a.note,'Note');
});

test('scanned barcodes survive a merge into an older catalog entry without log entries',()=>{
 const state={cans:{'catalog:white':item(1,0,'',1),'12345678':{...item(1,0,'',2),barcodes:['87654321']}},log:[],custom:{}};
 consolidate(state,()=> 'white');
 assert.deepEqual(state.cans['catalog:white'].barcodes,['12345678','87654321']);
});
