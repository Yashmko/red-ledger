const {test}=require('node:test'),assert=require('node:assert/strict'),T=require('../dist/toolkit.js');
const e=[{id:'ab',a:'a',b:'b'},{id:'bc',a:'b',b:'c'},{id:'cd',a:'c',b:'d'},{id:'ae',a:'a',b:'e'},{id:'ec',a:'e',b:'c'}];
test('focus highlights only direct neighbors and their threads',()=>{const x=T.direct(e,'b');assert.deepEqual([...x.nodes],['b','a','c']);assert.deepEqual([...x.edges],['ab','bc'])});
test('trace finds a minimum-hop path, supports reverse links and handles disconnected notes',()=>{const x=T.path(e,'d','a');assert.equal(x.edges.size,3);assert.deepEqual(x.sequence[0],'d');assert.equal(x.sequence.at(-1),'a');assert.equal(T.path(e,'a','z'),null);assert.equal(T.path(e,'a','a').edges.size,0)});
test('handwritten arrow has a shaft and a distinct direction head',()=>{const p=[{x:0,y:0},{x:12,y:2},{x:40,y:12}];assert.match(T.strokePath(p,'pen'),/^M 0 0 Q/);assert.equal(T.strokePath(p,'arrow').split(' M ').length,2)});
test('eraser hits near a line segment, not just sampled endpoints',()=>{const a={id:'a',points:[{x:0,y:0},{x:100,y:0}]},b={id:'b',points:[{x:0,y:100},{x:100,y:100}]};assert.equal(T.closestStroke([a,b],{x:50,y:4},8).id,'a');assert.equal(T.closestStroke([a,b],{x:50,y:40},8),null)});
test('stroke validation and bounds include arrows and reject unsafe points',()=>{const s=T.sanitizeStroke({kind:'arrow',color:'red',width:2,points:[{x:0,y:0},{x:20,y:10}]},()=> 'new');assert.equal(s.id,'new');assert.deepEqual(T.strokeBounds([s]),[{x:-20,y:-20,w:60,h:50,angle:0}]);assert.equal(T.sanitizeStroke({kind:'pen',points:[{x:NaN,y:0},{x:2,y:1}]},()=>''),null)});
const board={id:'b1',name:'Test',nodes:[{id:'n1',type:'note',x:0,y:0},{id:'n2',type:'photo',x:10,y:5,asset:{id:'p1',type:'image/jpeg'}}],edges:[{a:'n1',b:'n2'}],strokes:[{kind:'arrow',points:[{x:0,y:0},{x:1,y:2}]}]};
test('backup supports old single board and current archive, counts attachments and sketches',()=>{const assets={p1:'data:image/jpeg;base64,AAAA'},old=T.inspectBackup({format:'red-ledger',version:1,board,assets}),modern=T.inspectBackup({format:'red-ledger',version:2,boards:[board,{...board,id:'b2'}],assets,active:'b2'});assert.equal(old.pinCount,2);assert.equal(old.assetCount,1);assert.equal(modern.strokeCount,2);assert.equal(modern.edgeCount,2);assert.equal(modern.active,'b2')});
test('malformed backups are rejected before any state writes',()=>{assert.throws(()=>T.inspectBackup({format:'red-ledger',version:1,board,assets:{}}),/attachment/);assert.throws(()=>T.inspectBackup({format:'red-ledger',version:1,board:{...board,edges:[{a:'n1',b:'missing'}]},assets:{p1:'data:image/jpeg;base64,AAAA'}}),/missing pin/)});
test('real photo bytes, a styled note, a link and drawing survive a portable archive conversion',async()=>{
 const fs=require('node:fs'),path=require('node:path'),bytes=fs.readFileSync(path.join(__dirname,'../dist/game-room.webp'));
 const image='data:image/webp;base64,'+bytes.toString('base64');
 const raw={...board,nodes:[{id:'n1',type:'note',x:12,y:45,title:'Notebook',body:'An idea',width:260,angle:-14,paperStyle:'ruled',color:'ivory'},{id:'n2',type:'photo',x:210,y:110,title:'Photo',paperStyle:'polaroid',asset:{id:'p1',name:'room.webp',type:'image/webp',size:bytes.length}}],edges:[{id:'e1',a:'n1',b:'n2',label:'evidence',style:'dashed'}],strokes:[{id:'s1',kind:'arrow',color:'red',width:2.8,points:[{x:25,y:35},{x:75,y:62}]}]};
 const json=JSON.stringify({format:'red-ledger',version:2,boards:[raw],active:raw.id,assets:{p1:image}});
 let i=0;const result=T.prepareImport(T.inspectBackup(JSON.parse(json)),()=> 'import-'+(++i));const b=result.imported[0];assert.notEqual(b.id,raw.id);assert.equal(b.nodes[0].paperStyle,'ruled');assert.equal(b.nodes[0].width,260);assert.equal(b.nodes[0].angle,-14);assert.equal(b.nodes[0].appearanceSeed,'n1');assert.equal(b.edges[0].a,b.nodes[0].id);assert.equal(b.edges[0].b,b.nodes[1].id);assert.equal(b.edges[0].style,'dashed');assert.deepEqual(b.strokes[0].points,raw.strokes[0].points);assert.equal(b.nodes[1].asset.id,result.staged[0].id);assert.deepEqual(Buffer.from(await result.staged[0].blob.arrayBuffer()),bytes);assert.equal(raw.nodes[1].asset.id,'p1')
});
test('attachment decoding refuses damaged or oversized data before import',()=>{assert.throws(()=>T.attachmentBlob('data:image/jpeg;base64,!!','image/jpeg'),/Damaged/);assert.throws(()=>T.attachmentBlob('data:image/jpeg;base64,QUJDRA==','image/jpeg',2),/too large/)});
test('size scales both dimensions without changing silhouette or aspect ratio',()=>{
 for(const shape of T.SHAPES.filter(s=>s!=='auto')){
  const small=T.paperMetrics({paperShape:shape,scale:.65}),large=T.paperMetrics({paperShape:shape,scale:1.7});
  assert.equal(small.shape,large.shape);
  assert.ok(Math.abs(large.width/small.width-1.7/.65)<1e-9);
  assert.ok(Math.abs(large.height/small.height-1.7/.65)<1e-9);
 }
 assert.equal(T.resizeScale(1,100,200),2);assert.equal(T.resizeScale(1,100,1000),2.3);assert.equal(T.resizeScale(1,100,0),.45);
});
test('shape is independent of material and legacy widths still load',()=>{
 const n={type:'note',paperStyle:'ruled',paperShape:'round',scale:1.25};
 assert.equal(T.paperMetrics(n).shape,'round');assert.equal(T.paperMetrics(n).width,T.paperMetrics(n).height);
 assert.equal(T.paperMetrics({paperStyle:'ruled',width:260}).width,260);
 const raw={id:'b',name:'Shapes',nodes:[{id:'n',x:0,y:0,type:'note',...n}],edges:[]};
 let i=0;const imported=T.prepareImport(T.inspectBackup({format:'red-ledger',version:2,boards:[raw],assets:{}}),()=>String(++i)).imported[0].nodes[0];
 assert.equal(imported.scale,1.25);assert.equal(imported.paperShape,'round');assert.equal(imported.paperStyle,'ruled');
});
