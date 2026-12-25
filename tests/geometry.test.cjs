const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../dist/geometry.js');
const nodes=[{x:32,y:48,w:170,h:120,angle:-8},{x:270,y:180,w:200,h:165,angle:7},{x:510,y:65,w:150,h:130,angle:-3}];
const b=G.bounds(nodes);
const near=(a,b)=>Math.abs(a-b)<1e-7;
function inside(v,w,h){const p=G.safeInsets(w,h);assert.ok(b.left*v.z+v.x>=p.left-1e-7);assert.ok(b.right*v.z+v.x<=w-p.right+1e-7);assert.ok(b.top*v.z+v.y>=p.top-1e-7);assert.ok(b.bottom*v.z+v.y<=h-p.bottom+1e-7)}
test('fit includes rotated paper corners in landscape and a short phone viewport',()=>{
 for(const [w,h] of [[1000,650],[470,240]])inside(G.fitView(b,w,h),w,h)
});
test('panning all notes at fit never pushes a note outside any frame edge',()=>{
 const w=1000,h=650,v=G.fitView(b,w,h);
 for(const x of [-100000,100000])for(const y of [-100000,100000])inside(G.boundView({...v,x,y},b,w,h),w,h);
});
test('zoomed camera may traverse wide content but cannot pan beyond occupied extents',()=>{
 const w=400,h=220,z=2,p=G.safeInsets(w,h);
 const a=G.boundView({x:-1e6,y:-1e6,z},b,w,h),c=G.boundView({x:1e6,y:1e6,z},b,w,h);
 assert.ok(near(a.x+b.right*z,w-p.right));assert.ok(near(c.x+b.left*z,p.left));
 assert.ok(near(a.y+b.bottom*z,h-p.bottom));assert.ok(near(c.y+b.top*z,p.top));
});
test('dragging a tilted note to extremes keeps every corner within board',()=>{
 const vw=700,vh=420,v={x:100,y:80,z:1.12},w=170,h=115,angle=-8,p=G.padding(vw,vh),r=G.rotatedOffsets(w,h,angle);
 for(const x of [-1e5,1e5])for(const y of [-1e5,1e5]){const n=G.boundedPin(x,y,w,h,angle,v,vw,vh);
 assert.ok((n.x+r.left)*v.z+v.x>=p-1e-7);assert.ok((n.x+r.right)*v.z+v.x<=vw-p+1e-7);
 assert.ok((n.y+r.top)*v.z+v.y>=p-1e-7);assert.ok((n.y+r.bottom)*v.z+v.y<=vh-p+1e-7)}
});
test('an oversized zoomed card keeps its centre inside the frame',()=>{
 const v={x:0,y:0,z:3},w=240,h=170,vw=410,vh=220,n=G.boundedPin(1e6,-1e6,w,h,8,v,vw,vh);
 assert.ok((n.x+w/2)*v.z<=vw-G.padding(vw,vh)+1e-7);assert.ok((n.y+h/2)*v.z>=G.padding(vw,vh)-1e-7);
});
test('empty board fit remains finite',()=>{assert.deepEqual(G.fitView(null,400,200),{x:108,y:40,z:1})});
