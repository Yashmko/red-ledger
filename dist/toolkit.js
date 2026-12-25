/* Pure offline graph, sketch and portable-backup helpers. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RedLedgerToolkit=api})(globalThis,function(){
'use strict';
const PAPERS=['auto','torn','ruled','sticky','receipt','polaroid'];
const SHAPES=['auto','square','portrait','landscape','strip','round','tag','scrap'];
const SHAPE_SIZES={square:[184,184],portrait:[158,226],landscape:[232,142],strip:[116,238],round:[194,194],tag:[178,220],scrap:[192,160]};
function paperShape(n,hash=0){
 if(SHAPES.includes(n.paperShape)&&n.paperShape!=='auto')return n.paperShape;
 const s={sticky:'square',ruled:'portrait',receipt:'strip',polaroid:'square',torn:'scrap'}[n.paperStyle];
 return s||(n.type==='photo'?'square':['scrap','landscape','portrait','square'][Math.abs(hash)%4])
}
function paperMetrics(n,hash=0){const shape=paperShape(n,hash),[w,h]=SHAPE_SIZES[shape],scale=Number.isFinite(n.scale)?clamp(n.scale,.45,2.3):Number.isFinite(n.width)?clamp(n.width/w,.45,2.3):1;return{shape,w,h,scale,width:w*scale,height:h*scale}}
function resizeScale(startScale,startRadius,radius){return clamp(startScale*Math.max(1,radius)/Math.max(1,startRadius),.45,2.3)}
const INKS=['red','charcoal','cream'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
function direct(edges,root){const nodes=new Set([root]),ids=new Set();for(const e of edges){if(e.a===root||e.b===root){nodes.add(e.a===root?e.b:e.a);ids.add(e.id)}}return{nodes,edges:ids}}
function path(edges,from,to){
 if(from===to)return{nodes:new Set([from]),edges:new Set(),sequence:[from]};
 const adj=new Map();for(const e of edges){if(!adj.has(e.a))adj.set(e.a,[]);if(!adj.has(e.b))adj.set(e.b,[]);adj.get(e.a).push({node:e.b,edge:e.id});adj.get(e.b).push({node:e.a,edge:e.id})}
 const queue=[from],seen=new Map([[from,null]]);for(let i=0;i<queue.length;i++){const id=queue[i];for(const next of adj.get(id)||[]){if(seen.has(next.node))continue;seen.set(next.node,{parent:id,edge:next.edge});queue.push(next.node);if(next.node===to){const ns=[],es=new Set();let p=to;while(p!==from){ns.push(p);const step=seen.get(p);es.add(step.edge);p=step.parent}ns.push(from);ns.reverse();return{nodes:new Set(ns),edges:es,sequence:ns}}}}return null
}
function strokePath(points,kind='pen'){
 if(!points.length)return '';
 const f=p=>Math.round(p*10)/10;
 let d='M '+f(points[0].x)+' '+f(points[0].y);
 if(points.length===1)return d;
 for(let i=1;i<points.length-1;i++){const a=points[i],b=points[i+1];d+=' Q '+f(a.x)+' '+f(a.y)+' '+f((a.x+b.x)/2)+' '+f((a.y+b.y)/2)}
 const tip=points.at(-1);d+=' L '+f(tip.x)+' '+f(tip.y);
 if(kind==='arrow'){
  let prev=points[points.length-2];for(let i=points.length-2;i>=0;i--){prev=points[i];if(Math.hypot(tip.x-prev.x,tip.y-prev.y)>10)break}
  const dx=tip.x-prev.x,dy=tip.y-prev.y,len=Math.hypot(dx,dy);if(len>.5){const ux=dx/len,uy=dy/len,head=clamp(len*.8,9,18),spread=head*.5;
   d+=' M '+f(tip.x-ux*head-uy*spread)+' '+f(tip.y-uy*head+ux*spread)+' L '+f(tip.x)+' '+f(tip.y)+' L '+f(tip.x-ux*head+uy*spread)+' '+f(tip.y-uy*head-ux*spread)}
 }return d
}
function distanceToSegment(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,n=dx*dx+dy*dy,t=n?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/n,0,1):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)}
function closestStroke(strokes,p,threshold){let best=null,dist=threshold;for(const s of strokes){for(let i=1;i<s.points.length;i++){const d=distanceToSegment(p,s.points[i-1],s.points[i]);if(d<=dist){best=s;dist=d}}}return best}
function sanitizeStroke(s,uid){
 if(!s||!['pen','arrow'].includes(s.kind)||!Array.isArray(s.points)||s.points.length<2||s.points.length>1500)return null;
 if(s.points.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
 const points=s.points.map(p=>({x:clamp(p.x,-100000,100000),y:clamp(p.y,-100000,100000)}));
 return{id:uid(),kind:s.kind,color:INKS.includes(s.color)?s.color:'red',width:clamp(num(s.width,2.4),1,8),points}
}
function strokeBounds(strokes){const boxes=[];for(const s of strokes){let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;for(const p of s.points){left=Math.min(left,p.x);right=Math.max(right,p.x);top=Math.min(top,p.y);bottom=Math.max(bottom,p.y)}if(Number.isFinite(left)){const pad=s.kind==='arrow'?20:4;boxes.push({x:left-pad,y:top-pad,w:Math.max(1,right-left)+pad*2,h:Math.max(1,bottom-top)+pad*2,angle:0})}}return boxes}
function inspectBackup(data){
 if(!data||data.format!=='red-ledger'||![1,2].includes(data.version))throw Error('Not a Red Ledger backup');
 const boards=data.version===1?[data.board]:data.boards;
 if(!Array.isArray(boards)||!boards.length||boards.length>50)throw Error('Invalid board list (maximum 50)');
 const assets=data.assets||{};if(typeof assets!=='object'||Array.isArray(assets))throw Error('Invalid attachments');
 let pinCount=0,edgeCount=0,strokeCount=0,assetCount=0,pointCount=0;
 for(const b of boards){
  if(!b||!Array.isArray(b.nodes)||!Array.isArray(b.edges)||!Array.isArray(b.strokes||[])||b.nodes.length>3000)throw Error('Invalid board data');
  pinCount+=b.nodes.length;edgeCount+=b.edges.length;strokeCount+=(b.strokes||[]).length;
  if(pinCount>5000||edgeCount>15000||strokeCount>1500)throw Error('Backup exceeds safe board limits');
  const ids=new Set();
  for(const n of b.nodes){if(!n||typeof n.id!=='string'||ids.has(n.id)||!['note','photo','link','file'].includes(n.type)||!Number.isFinite(n.x)||!Number.isFinite(n.y))throw Error('Invalid pin');ids.add(n.id);
   if(n.asset){if(typeof n.asset.id!=='string'||!Object.hasOwn(assets,n.asset.id)||typeof assets[n.asset.id]!=='string'||!/^data:[^,]*;base64,/.test(assets[n.asset.id]))throw Error('Missing or invalid attachment');assetCount++}
  }
  for(const e of b.edges)if(!e||!ids.has(e.a)||!ids.has(e.b)||e.a===e.b)throw Error('A string points to a missing pin');
  for(const s of b.strokes||[]){if(!sanitizeStroke(s,()=>''))throw Error('Invalid drawing');pointCount+=s.points.length;if(pointCount>750000)throw Error('Too many drawing points')}
 }
 return{boards,assets,active:data.active||boards[0].id,pinCount,edgeCount,strokeCount,assetCount};
}
const text=(v,max=12000)=>String(v??'').slice(0,max);
const safeURL=v=>{try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
function attachmentBlob(data,type,maxFile=15*1024*1024){
 if(typeof data!=='string'||!/^data:[^,]*;base64,/.test(data))throw Error('Invalid attachment');
 const base=data.slice(data.indexOf(',')+1);if(base.length>Math.ceil(maxFile*4/3)+4)throw Error('Attachment too large');
 let decoded;try{decoded=atob(base)}catch{throw Error('Damaged attachment data')}
 if(decoded.length>maxFile)throw Error('Attachment too large');return new Blob([Uint8Array.from(decoded,c=>c.charCodeAt(0))],{type:type||'application/octet-stream'})
}
function prepareImport(checked,uid){
 const imported=[],staged=[];let active=null;
 const colors=['ivory','ochre','rose','sage','blue'];
 for(const rawBoard of checked.boards){
  const b={id:uid(),name:(text(rawBoard.name,86)||'Untitled')+' (imported)',nodes:[],edges:[],strokes:[],view:null},map=new Map();
  if(rawBoard.id===checked.active)active=b.id;
  for(const raw of rawBoard.nodes){
   const n={id:uid(),type:raw.type,title:text(raw.title,160)||'Untitled',body:text(raw.body),x:clamp(num(raw.x),-100000,100000),y:clamp(num(raw.y),-100000,100000),color:colors.includes(raw.color)?raw.color:'ivory',tag:text(raw.tag,70),url:safeURL(raw.url),asset:null,tilt:clamp(num(raw.tilt),-4,4),appearanceSeed:text(raw.appearanceSeed||raw.id,180),paperStyle:PAPERS.includes(raw.paperStyle)?raw.paperStyle:'auto'};
   if(Number.isFinite(raw.width))n.width=clamp(raw.width,105,340);
   if(SHAPES.includes(raw.paperShape))n.paperShape=raw.paperShape;
   if(Number.isFinite(raw.scale))n.scale=clamp(raw.scale,.45,2.3);
   if(Number.isFinite(raw.angle))n.angle=clamp(raw.angle,-35,35);
   if(raw.asset){const a=raw.asset,type=text(a.type,100);
    if(raw.type==='photo'&&!/^image\/(jpeg|png|webp|gif)$/.test(type))throw Error('Unsupported photo type');
    const blob=attachmentBlob(checked.assets[a.id],type),id=uid();staged.push({id,blob});n.asset={id,name:text(a.name,255)||'attachment',type:blob.type,size:blob.size}
   }
   b.nodes.push(n);map.set(raw.id,n.id)
  }
  for(const raw of rawBoard.edges)b.edges.push({id:uid(),appearanceSeed:text(raw.appearanceSeed||raw.id,180),a:map.get(raw.a),b:map.get(raw.b),label:text(raw.label,100),style:raw.style==='dashed'?'dashed':'solid'});
  b.strokes=(rawBoard.strokes||[]).map(s=>sanitizeStroke(s,uid));imported.push(b);
 }
 return{imported,staged,active:active||imported[0].id};
}
return{PAPERS,SHAPES,paperShape,paperMetrics,resizeScale,INKS,direct,path,strokePath,closestStroke,sanitizeStroke,strokeBounds,inspectBackup,attachmentBlob,prepareImport}
});
