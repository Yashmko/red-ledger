'use strict';
const G=globalThis.RedLedgerGeometry,T=globalThis.RedLedgerToolkit;
const $=id=>document.getElementById(id), viewport=$('viewport'), world=$('world'), cards=$('cards'), strings=$('strings'), sketches=$('sketches');
const SVG='http://www.w3.org/2000/svg', TYPES=['note','photo','link','file'], COLORS=['ivory','ochre','rose','sage','blue'];
const MAXFILE=15*1024*1024, MAXPHOTO=1600;
const inkHash=s=>[...String(s)].reduce((h,c)=>((h*31+c.charCodeAt(0))>>>0),0);
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const txt=(v,max=12000)=>String(v??'').slice(0,max);
const finite=(v,f=0)=>Number.isFinite(Number(v))?Math.max(-100000,Math.min(100000,Number(v))):f;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const byNode=id=>board()?.nodes.find(n=>n.id===id);
const byEdge=id=>board()?.edges.find(e=>e.id===id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const svg=(tag,attrs)=>{const e=document.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e};
const safeURL=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
let db,state,view={x:0,y:0,z:1},selected=null,mode='select',firstPin=null,editId=null,editType='note',edgeId=null,pendingEdge=null,toastTimer,saveTimer,saveChain=Promise.resolve(),saving=false;
let editSeed='',geometryCache=null,traceRoot=null,traceTarget=null,traceResult=null,inkColor='red',pendingBackup=null;
const isSketchMode=m=>['pen','arrow','erase'].includes(m);
let objects=new Map(), nodesDOM=new Map(), assetEpoch=0,pointers=new Map(),gesture=null,spaceDown=false;
const board=()=>state?.boards.find(b=>b.id===state.active);
const strokes=()=>{const b=board();return b?(b.strokes ||= []):[]};
const say=message=>{const t=$('toast');t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2800)};
const status=s=>{$('saveStatus').textContent=s;$('saveStatus').title=s};
function request(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function txComplete(t){return new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Database transaction aborted'))})}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('red-ledger-local-v1',1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('state');d.createObjectStore('assets')};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error('Close other board tabs and reopen.'))})}
async function get(store,key){const t=db.transaction(store,'readonly');return request(t.objectStore(store).get(key))}
async function put(store,key,value){const t=db.transaction(store,'readwrite');t.objectStore(store).put(value,key);await txComplete(t)}
async function removeAsset(key){if(!key)return;const t=db.transaction('assets','readwrite');t.objectStore('assets').delete(key);await txComplete(t)}
function save(immediate=false){
 if(!state||!db)return;
 clearTimeout(saveTimer);
 const action=()=>{
  saveTimer=null;const snapshot=JSON.parse(JSON.stringify(state));status('Saving…');
  saveChain=saveChain.catch(()=>{}).then(async()=>{try{await put('state','main',snapshot);status('Saved locally');return true}catch(e){status('Save failed');say('Storage is full or unavailable. Export a backup.');console.error(e);return false}});
 };
 if(immediate)action();else saveTimer=setTimeout(action,150);
}
function metrics(n){return T.paperMetrics(n,inkHash(n.appearanceSeed||n.id))}
function cardWidth(n){return metrics(n).width}
function cardHeight(n){return metrics(n).height}
function applyPaper(n,c){
 const m=metrics(n);c.dataset.silhouette=m.shape;
 c.style.width=m.w+'px';c.style.height=m.h+'px';
 c.style.setProperty('--paper-scale',m.scale);
 c.style.setProperty('--paper-shift-x',(m.width-m.w)/2+'px');
 c.style.setProperty('--paper-shift-y',(m.height-m.h)/2+'px');
 c.style.setProperty('--tilt',cardTilt(n)+'deg')
}
function cardTilt(n){return Number.isFinite(n.angle)?clamp(n.angle,-35,35):clamp((Number(n.tilt)||0)*1.7+((inkHash(n.appearanceSeed||n.id)%31)-15)/10,-8,8)}
function makeNode(type,title,body,x,y,color,tag){return {id:uid(),type,title,body,x,y,color,tag:tag||'',url:'',asset:null,tilt:Math.round((Math.random()*8-4)*10)/10}}
function makeEdge(a,b,label=''){return{id:uid(),a,b,label,style:'solid'}}
function starter(){
 const b={id:uid(),name:'Idea Wall',nodes:[],edges:[],strokes:[],view:null};
 const n1=makeNode('note','The master idea','Every idea is a clue. Collect, connect and make something real.',295,139,'ivory','Start here');
 const n2=makeNode('note','Projects','What could I build? Pin a project, break it into smaller thoughts.',556,33,'ochre','Ideas');
 const n3=makeNode('note','Research','Add articles, files, screenshots and questions worth investigating.',533,308,'sage','Explore');
 const n4=makeNode('note','Future plans','What matters most next? Link related plans with a red thread.',71,288,'rose','Goals');
 const n5=makeNode('note','First move','Tap a note to edit. Drag it to rearrange. Use String to connect two pins.',37,47,'ivory','Guide');
 const n6=makeNode('note','What if…','Turn this into something real.',295,355,'ochre','');
 const n7=makeNode('note','Next clue','Find the missing piece.',770,218,'ivory','');
 b.nodes=[n1,n2,n3,n4,n5,n6,n7];b.edges=[makeEdge(n1.id,n2.id,'build'),makeEdge(n1.id,n3.id,'learn'),makeEdge(n1.id,n4.id,'plan'),makeEdge(n5.id,n1.id,''),makeEdge(n6.id,n1.id,'maybe'),makeEdge(n7.id,n3.id,'')];return {version:1,active:b.id,boards:[b]};
}
function cleanBoard(name){return {id:uid(),name:txt(name,100)||'Untitled board',nodes:[],edges:[],strokes:[],view:null}}
function releaseObjects(){for(const u of objects.values())URL.revokeObjectURL(u);objects.clear();assetEpoch++}
function render(){
 if(!board())return;
 invalidateGeometry();releaseObjects();cards.replaceChildren();nodesDOM.clear();selected=null;
 $('boardName').textContent=board().name;document.title=board().name+' — Red Ledger';
 refreshCounts();
 for(const n of board().nodes)makeCard(n);
 renderSketches();renderEdges();applyView();
}
async function displayPhoto(n,img,epoch){
 if(!n.asset)return;try{const blob=await get('assets',n.asset.id);if(!blob||epoch!==assetEpoch)return;
 let u=objects.get(n.asset.id);if(!u){u=URL.createObjectURL(blob);objects.set(n.asset.id,u)}img.src=u;
 }catch(e){img.alt='Photo unavailable'}
}
function makeCard(n){
 const c=el('article','card');c.dataset.id=n.id;c.dataset.color=n.color;c.dataset.kind=n.type;c.dataset.paper=T.PAPERS.includes(n.paperStyle)?n.paperStyle:'auto';c.dataset.shape=String(inkHash(n.appearanceSeed||n.id)%6);c.dataset.material=n.type==='photo'?'photo':String(inkHash(n.appearanceSeed||n.id)%5);applyPaper(n,c);c.style.left=n.x+'px';c.style.top=n.y+'px';c.setAttribute('aria-label',n.title);c.tabIndex=0;
 const content=el('div','paper-content');c.append(el('span','pin'),el('span','tape'),content);content.append(el('span','card-kind',n.type==='photo'?'PHOTOGRAPH':n.type==='file'?'DOCUMENT':n.type==='link'?'SOURCE':'FIELD NOTE'));
 content.append(el('h3','',n.title||'Untitled'));
 const edit=el('button','mini-edit','···');edit.title='Edit pin';edit.setAttribute('aria-label','Edit '+n.title);edit.addEventListener('click',()=>openEditor(n.type,n.id));c.append(edit);
 const size=el('span','card-handle size-handle','↘');size.dataset.handle='resize';size.title='Drag to resize this paper';
 const rotate=el('span','card-handle rotate-handle','↶');rotate.dataset.handle='rotate';rotate.title='Drag to rotate this paper';
 c.append(size,rotate);
 if(n.type==='photo'&&n.asset){const img=el('img');img.alt=n.title;img.draggable=false;img.addEventListener('load',()=>{if(nodesDOM.has(n.id)){invalidateGeometry();renderEdges();applyView()}});content.append(img);displayPhoto(n,img,assetEpoch)}
 if(n.body)content.append(el('p','',n.body));
 if(n.url&&safeURL(n.url)){const a=el('a','',new URL(n.url).hostname+' ↗');a.href=safeURL(n.url);a.target='_blank';a.rel='noopener noreferrer';a.addEventListener('click',e=>e.stopPropagation());content.append(a)}
 if(n.type==='file'&&n.asset){const f=el('button','file-link','↓ '+n.asset.name);f.title='Download '+n.asset.name;f.addEventListener('click',async()=>{try{const blob=await get('assets',n.asset.id);if(blob)download(blob,n.asset.name);else say('File unavailable.')}catch{say('Could not open local file.')}});content.append(f)}
 if(n.tag)content.append(el('span','tag','# '+n.tag));
 c.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();mode==='connect'?selectPin(n.id):mode==='trace'?tracePin(n.id):openEditor(n.type,n.id)}});
 cards.append(c);nodesDOM.set(n.id,c);
}
function anchor(n){
 const m=metrics(n),height=m.height,theta=cardTilt(n)*Math.PI/180,d=9*m.scale-height/2;
 return {x:n.x+cardWidth(n)/2-d*Math.sin(theta),y:n.y+height/2+d*Math.cos(theta)};
}
function edgePath(a,b,id){
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,hash=inkHash(id),bow=(hash%2?1:-1)*(3+hash%9);
 const nx=-dy/len,ny=dx/len;
 const u={x:a.x+dx*.27+nx*bow,y:a.y+dy*.27+ny*bow},v={x:a.x+dx*.74-nx*bow*.45,y:a.y+dy*.74-ny*bow*.45};
 return 'M '+a.x+' '+a.y+' C '+u.x+' '+u.y+' '+v.x+' '+v.y+' '+b.x+' '+b.y;
}
function renderEdges(){
 strings.replaceChildren();
 for(const e of board()?.edges||[]){const a=byNode(e.a),b=byNode(e.b);if(!a||!b)continue;
 const p=anchor(a),q=anchor(b),d=edgePath(p,q,e.appearanceSeed||e.id),g=svg('g',{'data-edge':e.id});
 g.append(svg('path',{d,class:'thread-shadow '+(e.style==='dashed'?'dashed':'')}),svg('path',{d,class:'thread '+(e.style==='dashed'?'dashed':'')}),svg('path',{d,class:'thread-glint '+(e.style==='dashed'?'dashed':'')}));
 if(e.label){const l=svg('text',{x:(p.x+q.x)/2,y:(p.y+q.y)/2-5,class:'edge-label','text-anchor':'middle'});l.textContent=e.label;g.append(l)}
 const hit=svg('path',{d,class:'hit',tabindex:'0',role:'button','aria-label':'Edit string '+(e.label||'connection')});hit.addEventListener('click',ev=>{ev.stopPropagation();if(!isSketchMode(mode)&&mode!=='trace')openEdge(e.id)});hit.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&!isSketchMode(mode)&&mode!=='trace')openEdge(e.id)});g.append(hit);strings.append(g)
 }
 paintTrace()
}
function refreshCounts(){$('count').textContent=board().nodes.length+' pins · '+board().edges.length+' strings'+(strokes().length?' · '+strokes().length+' marks':'')}
function paintTrace(){
 const on=mode==='trace'&&traceResult;
 for(const [id,c] of nodesDOM){c.classList.toggle('trace-dim',!!on&&!traceResult.nodes.has(id));c.classList.toggle('trace-lit',!!on&&traceResult.nodes.has(id));c.classList.toggle('trace-origin',!!on&&id===traceRoot);c.classList.toggle('trace-target',!!on&&id===traceTarget)}
 for(const g of strings.children){const id=g.getAttribute('data-edge');g.classList.toggle('trace-dim',!!on&&!traceResult.edges.has(id));g.classList.toggle('trace-lit',!!on&&traceResult.edges.has(id))}
}
function tracePin(id){
 if(!traceRoot||traceRoot===id||traceTarget){traceRoot=id;traceTarget=null;traceResult=T.direct(board().edges,id);paintTrace();const n=traceResult.edges.size;$('hint').textContent=n+' direct connection'+(n!==1?'s':'')+'. Tap a second pin to trace a path.';return}
 const path=T.path(board().edges,traceRoot,id);
 if(!path){say('No thread path connects those pins.');return}
 traceTarget=id;traceResult=path;paintTrace();$('hint').textContent='Path: '+path.sequence.map(i=>byNode(i)?.title||'Pin').join(' → ')+' · Tap any pin to start again.'
}
function renderSketches(){
 sketches.replaceChildren();for(const s of strokes())sketches.append(sketchPath(s));
}
function sketchPath(s){return svg('path',{d:T.strokePath(s.points,s.kind),class:'sketch-ink ink-'+s.color,'stroke-width':s.width})}
function toWorld(pos){return{x:Math.round((clamp(pos.x,0,viewport.clientWidth)-view.x)/view.z*10)/10,y:Math.round((clamp(pos.y,0,viewport.clientHeight)-view.y)/view.z*10)/10}}
function eraseAt(pos){
 const hit=T.closestStroke(strokes(),toWorld(pos),18/view.z);if(hit){board().strokes=strokes().filter(s=>s.id!==hit.id);invalidateGeometry();renderSketches();refreshCounts();save()}
}
function undoSketch(){if(!strokes().length){say('No sketch to undo.');return}strokes().pop();invalidateGeometry();renderSketches();refreshCounts();save(true)}
function renderInkTools(){
 $('sketchTools').hidden=!isSketchMode(mode);
 document.querySelectorAll('[data-sketch]').forEach(b=>{const active=b.dataset.sketch===mode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
 document.querySelectorAll('[data-ink]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ink===inkColor)))
}

function invalidateGeometry(){geometryCache=null}
function cameraGeometry(){
 if(geometryCache!==null)return geometryCache;
 const nodes=board()?.nodes||[];
 const boxes=nodes.map(n=>({x:n.x,y:n.y,w:cardWidth(n),h:cardHeight(n),angle:cardTilt(n)})).concat(T.strokeBounds(strokes()));
 if(!boxes.length)return null;
 geometryCache=G.bounds(boxes);
 return geometryCache
}
function applyView(){
 view=G.boundView(view,cameraGeometry(),viewport.clientWidth,viewport.clientHeight);
 world.style.transform='translate('+view.x+'px,'+view.y+'px) scale('+view.z+')';
 $('zoomReset').textContent=Math.round(view.z*100)+'%'
}
function commitView(){if(!board())return;board().view={...view,scene:7};save()}
function fit(saveIt=true){
 invalidateGeometry();view=G.fitView(cameraGeometry(),viewport.clientWidth,viewport.clientHeight);
 applyView();if(saveIt)commitView()
}
function loadBoard(){
 setMode('select');const b=board();
 view=b.view?{x:finite(b.view.x),y:finite(b.view.y),z:clamp(finite(b.view.z,1),.18,3)}:{x:0,y:0,z:1};
 render();const needsFit=!b.view||b.view.scene!==7;if(needsFit)fit();
 document.fonts?.ready.then(()=>{if(board()?.id===b.id){invalidateGeometry();renderEdges();if(needsFit)fit();else applyView()}}).catch(()=>{})
}
function rel(clientX,clientY){const r=viewport.getBoundingClientRect();return{x:clientX-r.left,y:clientY-r.top}}
function zoom(z,p){z=clamp(z,.18,3);view.x=p.x-(p.x-view.x)*z/view.z;view.y=p.y-(p.y-view.y)*z/view.z;view.z=z;applyView()}
const center=()=>({x:viewport.clientWidth/2,y:viewport.clientHeight/2});
function highlight(id){selected=id;for(const [key,node] of nodesDOM)node.classList.toggle('selected',key===id)}
function setMode(m){
 mode=m;firstPin=null;traceRoot=null;traceTarget=null;traceResult=null;highlight(null);paintTrace();
 viewport.classList.toggle('pan',m==='pan');viewport.classList.toggle('connecting',m==='connect'||m==='trace');viewport.classList.toggle('drawing',isSketchMode(m));viewport.classList.toggle('erasing',m==='erase');
 for(const [id,v] of [['connectBtn',m==='connect'],['traceBtn',m==='trace'],['drawBtn',isSketchMode(m)],['panBtn',m==='pan']]){$(id).classList.toggle('active',v);$(id).setAttribute('aria-pressed',String(v))}
 renderInkTools();
 $('hint').textContent=m==='connect'?'Tap the first pin, then the second to tie a string.':m==='trace'?'Tap a pin to highlight its threads; tap another to trace a path.':m==='pan'?'Drag anywhere to pan the board.':m==='pen'?'Draw directly on the cork.':m==='arrow'?'Draw an arrow from its tail to its tip.':m==='erase'?'Rub over a sketch to remove it.':'Drag cards to rearrange · String connects two pins';
}
function selectPin(id){
 if(!firstPin){firstPin=id;highlight(id);$('hint').textContent='First pin selected. Tap another pin.';return}
 if(firstPin===id){say('Choose a different pin.');return}
 const existing=board().edges.find(e=>(e.a===firstPin&&e.b===id)||(e.b===firstPin&&e.a===id));
 if(existing){setMode('select');openEdge(existing.id);return}
 const a=firstPin;setMode('select');openEdge(null,a,id)
}
function pinchInit(){
 if(gesture?.kind==='draw')renderSketches(); // two fingers navigate, not draw an accidental mark
 else if(gesture?.moved&&['card','resize','rotate'].includes(gesture.kind))save(true);
 const p=[...pointers.values()];const mid={x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2};gesture={kind:'pinch',distance:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)||1,z:view.z,worldX:(mid.x-view.x)/view.z,worldY:(mid.y-view.y)/view.z}
}
function positionCard(n,c,x,y){
 const p=G.boundedPin(x,y,cardWidth(n),cardHeight(n),cardTilt(n),view,viewport.clientWidth,viewport.clientHeight);
 n.x=p.x;n.y=p.y;if(c){c.style.left=n.x+'px';c.style.top=n.y+'px'}invalidateGeometry();renderEdges();return p;
}
viewport.addEventListener('pointerdown',e=>{
 if(!state||e.button>0||e.target.closest('button,a')||(!isSketchMode(mode)&&e.target.closest('.hit')))return;
 const pos=rel(e.clientX,e.clientY);pointers.set(e.pointerId,pos);viewport.setPointerCapture(e.pointerId);
 if(pointers.size>1){pinchInit();return}
 if(isSketchMode(mode)&&!spaceDown){
  if(mode==='erase'){gesture={kind:'erase',start:pos};eraseAt(pos);e.preventDefault();return}
  if(strokes().length>=750){pointers.delete(e.pointerId);viewport.releasePointerCapture(e.pointerId);say('Sketch limit reached. Erase a mark or create another board.');return}
  const s={id:uid(),kind:mode,color:inkColor,width:2.8,points:[toWorld(pos)]},path=sketchPath(s);sketches.append(path);gesture={kind:'draw',stroke:s,path,start:pos};e.preventDefault();return
 }
 const card=e.target.closest('.card'),id=card?.dataset.id,n=id&&byNode(id);
 const handle=e.target.closest('[data-handle]');
 if(n&&handle&&mode==='select'&&!spaceDown){
  const c=nodesDOM.get(n.id),mid={x:n.x+cardWidth(n)/2,y:n.y+(cardHeight(n))/2},p=toWorld(pos);
  gesture={kind:handle.dataset.handle,id:n.id,start:pos,startScale:metrics(n).scale,startRadius:Math.hypot(p.x-mid.x,p.y-mid.y),startAngle:cardTilt(n),phase:Math.atan2(p.y-mid.y,p.x-mid.x),mid,moved:false};
  if(c)c.style.zIndex='9';e.preventDefault();return
 }
 if(n&&mode!=='pan'&&!spaceDown){const c=nodesDOM.get(n.id);if(c){cards.append(c);c.style.zIndex='9'}}
 gesture={kind:n&&mode!=='pan'&&!spaceDown?'card':'pan',id:n?.id,start:pos,startX:n&&mode!=='pan'&&!spaceDown?n.x:view.x,startY:n&&mode!=='pan'&&!spaceDown?n.y:view.y,moved:false};e.preventDefault()
});
viewport.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId)||!gesture)return;
 const pos=rel(e.clientX,e.clientY);pointers.set(e.pointerId,pos);
 if(gesture.kind==='pinch'&&pointers.size>=2){const p=[...pointers.values()],mid={x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2};view.z=clamp(gesture.z*Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)/gesture.distance,.18,3);view.x=mid.x-gesture.worldX*view.z;view.y=mid.y-gesture.worldY*view.z;applyView();return}
 if(gesture.kind==='draw'){const s=gesture.stroke,p=toWorld(pos),last=s.points.at(-1);if(Math.hypot(p.x-last.x,p.y-last.y)>=1.6/view.z&&s.points.length<1500){s.points.push(p);gesture.path.setAttribute('d',T.strokePath(s.points,s.kind))}return}
 if(gesture.kind==='erase'){eraseAt(pos);return}
 const dx=pos.x-gesture.start.x,dy=pos.y-gesture.start.y;
 if(Math.hypot(dx,dy)<4&&!gesture.moved)return;gesture.moved=true;
 if(gesture.kind==='resize'||gesture.kind==='rotate'){
  const n=byNode(gesture.id),c=nodesDOM.get(gesture.id);if(!n||!c)return;
  if(gesture.kind==='resize'){const p=toWorld(pos);n.scale=T.resizeScale(gesture.startScale,gesture.startRadius,Math.hypot(p.x-gesture.mid.x,p.y-gesture.mid.y));applyPaper(n,c);positionCard(n,c,gesture.mid.x-cardWidth(n)/2,gesture.mid.y-cardHeight(n)/2);return}
  else{const p=toWorld(pos),phase=Math.atan2(p.y-gesture.mid.y,p.x-gesture.mid.x),delta=((phase-gesture.phase+Math.PI*3)%(Math.PI*2)-Math.PI)*180/Math.PI;n.angle=Math.round(clamp(gesture.startAngle+delta,-35,35));c.style.setProperty('--tilt',n.angle+'deg')}
  positionCard(n,c,n.x,n.y);return;
 }
 if(gesture.kind==='card'&&mode==='select'){const n=byNode(gesture.id);if(!n)return;const c=nodesDOM.get(n.id),tx=gesture.startX+dx/view.z,ty=gesture.startY+dy/view.z;const p=positionCard(n,c,tx,ty);if(Math.abs(p.x-tx)>.001){gesture.startX=p.x;gesture.start.x=pos.x}if(Math.abs(p.y-ty)>.001){gesture.startY=p.y;gesture.start.y=pos.y}}
 else if(gesture.kind==='pan'){const tx=gesture.startX+dx,ty=gesture.startY+dy;view.x=tx;view.y=ty;applyView();if(Math.abs(view.x-tx)>.001){gesture.startX=view.x;gesture.start.x=pos.x}if(Math.abs(view.y-ty)>.001){gesture.startY=view.y;gesture.start.y=pos.y}}
});
function endPointer(e){
 if(!pointers.has(e.pointerId))return;
 pointers.delete(e.pointerId);try{viewport.releasePointerCapture(e.pointerId)}catch{}
 if(gesture?.kind==='pinch'){if(pointers.size>=2)pinchInit();else if(pointers.size===1){const pos=[...pointers.values()][0];gesture={kind:'pan',start:pos,startX:view.x,startY:view.y,moved:true}}else{commitView();gesture=null}return}
 if(pointers.size)return;
 if(gesture){
  if(gesture.kind==='draw'){const s=gesture.stroke;if(e.type!=='pointercancel'&&s.points.length>1){strokes().push(s);invalidateGeometry();refreshCounts();save(true)}else renderSketches()}
  else if(gesture.kind==='erase'){save(true)}
  else if(['resize','rotate'].includes(gesture.kind)){const c=nodesDOM.get(gesture.id);if(c)c.style.zIndex='';if(gesture.moved)save(true)}
  else if(gesture.kind==='card'){const grabbed=nodesDOM.get(gesture.id);if(grabbed)grabbed.style.zIndex='';if(gesture.moved){if(mode==='select')save(true)}else if(e.type!=='pointercancel'&&gesture.id){const n=byNode(gesture.id);if(n){if(mode==='connect')selectPin(n.id);else if(mode==='trace')tracePin(n.id);else openEditor(n.type,n.id)}}}
  else commitView()
 }
 gesture=null;
}
viewport.addEventListener('pointerup',endPointer);viewport.addEventListener('pointercancel',endPointer);
viewport.addEventListener('wheel',e=>{e.preventDefault();zoom(view.z*Math.exp(-e.deltaY*.0015),rel(e.clientX,e.clientY));commitView()},{passive:false});
$('zoomIn').onclick=()=>{zoom(view.z*1.18,center());commitView()};$('zoomOut').onclick=()=>{zoom(view.z/1.18,center());commitView()};$('zoomReset').onclick=()=>{zoom(1,center());commitView()};$('fitBtn').onclick=()=>fit();
const fold=$('sidebarToggle'),sidebar=$('sidebarContents');
function setFolded(folded,remember=true){
 $('desk').classList.toggle('folded',folded);document.body.classList.toggle('folded-room',folded);sidebar.hidden=folded;
 fold.setAttribute('aria-expanded',String(!folded));fold.setAttribute('aria-label',folded?'Expand sidebar':'Collapse sidebar');
 if(remember){try{localStorage.setItem('red-ledger-sidebar',folded?'1':'0')}catch{}}
 if(state){fit();commitView()}
}
let folded=false;try{folded=localStorage.getItem('red-ledger-sidebar')==='1'}catch{}setFolded(folded,false);
fold.onclick=()=>setFolded(!$('desk').classList.contains('folded'));

function show(id){const d=$(id);if(!d.open)d.showModal()}
function close(id){const d=$(id);if(d.open)d.close()}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>close(b.dataset.close));
$('connectBtn').onclick=()=>setMode(mode==='connect'?'select':'connect');$('panBtn').onclick=()=>setMode(mode==='pan'?'select':'pan');
$('traceBtn').onclick=()=>setMode(mode==='trace'?'select':'trace');$('drawBtn').onclick=()=>setMode(isSketchMode(mode)?'select':'pen');
document.querySelectorAll('[data-sketch]').forEach(b=>b.onclick=()=>setMode(b.dataset.sketch));
document.querySelectorAll('[data-ink]').forEach(b=>b.onclick=()=>{inkColor=b.dataset.ink;if(mode==='erase')setMode('pen');renderInkTools()});
$('undoSketch').onclick=undoSketch;$('sketchDone').onclick=()=>setMode('select');

document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>openEditor(b.dataset.add,null));
$('helpBtn').onclick=()=>show('helpDialog');$('menuBtn').onclick=()=>show('menuDialog');
function freePosition(){
 const p=center(),cx=(p.x-view.x)/view.z-92,cy=(p.y-view.y)/view.z-60;
 const overlap=(x,y)=>board().nodes.some(n=>x<n.x+cardWidth(n)+18&&x+204>n.x&&y<n.y+cardHeight(n)+20&&y+158>n.y);
 for(let ring=0;ring<12;ring++){for(let dy=-ring;dy<=ring;dy++){for(let dx=-ring;dx<=ring;dx++){if(Math.max(Math.abs(dx),Math.abs(dy))!==ring)continue;const x=cx+dx*216+((dx*13+dy*17)%24),y=cy+dy*178+((dx*19-dy*11)%29);if(!overlap(x,y))return {x,y}}}}
 return{x:cx,y:cy};
}
function keepNewPinInside(n){
 const c=nodesDOM.get(n.id);if(!c)return;
 const p=G.boundedPin(n.x,n.y,cardWidth(n),cardHeight(n),cardTilt(n),view,viewport.clientWidth,viewport.clientHeight);
 n.x=p.x;n.y=p.y;c.style.left=n.x+'px';c.style.top=n.y+'px';invalidateGeometry();renderEdges();save(true)
}
function reveal(n){const p=center();const sx=n.x*view.z+view.x,sy=n.y*view.z+view.y;
 if(sx<14||sy<14||sx+cardWidth(n)*view.z>viewport.clientWidth-14||sy+cardHeight(n)*view.z>viewport.clientHeight-14){view.x=p.x-(n.x+cardWidth(n)/2)*view.z;view.y=p.y-(n.y+cardHeight(n)/2)*view.z;applyView();commitView()}}
function paperPreview(){
 const f=$('editForm'),p=$('paperPreview'),scale=+f.elements.paperScale.value/100,angle=+f.elements.paperAngle.value;
 const n=editId?byNode(editId):null,model={type:editType,id:editSeed,appearanceSeed:n?.appearanceSeed||editSeed,paperStyle:f.elements.paperStyle.value,paperShape:f.elements.paperShape.value,scale};
 const m=metrics(model);
 $('scaleValue').textContent=Math.round(scale*100)+'%';$('angleValue').textContent=angle+'°';
 p.dataset.paper=model.paperStyle;p.dataset.silhouette=m.shape;p.dataset.color=f.elements.color.value;
 p.style.width=m.w+'px';p.style.height=m.h+'px';p.style.transform='translate(-50%,-50%) rotate('+angle+'deg) scale('+scale*.30+')'
}
for(const name of ['paperScale','paperAngle','paperStyle','paperShape','color'])$('editForm').elements[name].addEventListener('input',paperPreview);
function openEditor(type,id){
 if(!state)return;editId=id;editType=type;editSeed=id||uid();const n=id?byNode(id):null,f=$('editForm');f.reset();f.elements.title.value=n?.title||'';f.elements.body.value=n?.body||'';f.elements.tag.value=n?.tag||'';f.elements.url.value=n?.url||'';f.elements.color.value=n?.color||'ivory';f.elements.paperStyle.value=T.PAPERS.includes(n?.paperStyle)?n.paperStyle:'auto';f.elements.paperShape.value=T.SHAPES.includes(n?.paperShape)?n.paperShape:'auto';f.elements.paperScale.value=n?Math.round(metrics(n).scale*100):100;f.elements.paperAngle.value=n?Math.round(cardTilt(n)):0;paperPreview();
 $('editKind').textContent=type.toUpperCase();$('editHeading').textContent=id?'Edit pin':'Pin a '+type;$('urlLabel').hidden=type!=='link';$('attachmentArea').hidden=!['photo','file'].includes(type);f.elements.asset.accept=type==='photo'?'image/*':'*/*';$('assetName').textContent=n?.asset?.name||'Photos are compressed. Files up to 15 MB.';$('deleteCard').hidden=!id;show('editor')
}
async function compressPhoto(file){
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();const ratio=Math.min(1,MAXPHOTO/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.78));if(!blob)throw new Error('Image could not be compressed');return blob
 }finally{URL.revokeObjectURL(url)}
}
$('editForm').addEventListener('submit',async e=>{
 e.preventDefault();if(saving)return;const f=e.currentTarget, title=f.elements.title.value.trim();if(!title)return;
 let n=editId?byNode(editId):null;const oldAsset=n?.asset, file=f.elements.asset.files[0], fileType=editType==='photo'||editType==='file';
 if(fileType&&!file&&!oldAsset&&editType==='photo'){say('Choose a photo.');return}
 if(file&&file.size>MAXFILE){say('File is too large. Maximum is 15 MB.');return}
 let newAsset=oldAsset||null;
 const url=editType==='link'?safeURL(f.elements.url.value):'';
 if(editType==='link'&&!url){say('Enter a valid HTTP or HTTPS link.');return}
 saving=true;
 try{
 if(fileType&&file){const blob=editType==='photo'?await compressPhoto(file):file;const id=uid();await put('assets',id,blob);newAsset={id,name:txt(file.name,255),type:blob.type||'application/octet-stream',size:blob.size}}
 if(!n){const p=freePosition();n=makeNode(editType,title,'',p.x,p.y,'ivory','');n.appearanceSeed=editSeed;board().nodes.push(n)}
 Object.assign(n,{title:txt(title,160),body:txt(f.elements.body.value),tag:txt(f.elements.tag.value,70),color:COLORS.includes(f.elements.color.value)?f.elements.color.value:'ivory',url,asset:newAsset,paperStyle:T.PAPERS.includes(f.elements.paperStyle.value)?f.elements.paperStyle.value:'auto',paperShape:T.SHAPES.includes(f.elements.paperShape.value)?f.elements.paperShape.value:'auto',scale:clamp(+f.elements.paperScale.value/100,.45,2.3),angle:clamp(+f.elements.paperAngle.value,-35,35)});
 delete n.width;save(true);const saved=await saveChain;if(!saved){render();say('Pin is in memory only. Export a backup before leaving.');close('editor');return}
 if(newAsset&&oldAsset&&newAsset.id!==oldAsset.id)await removeAsset(oldAsset.id);
 close('editor');render();if(!editId){reveal(n);keepNewPinInside(n)}else{reveal(n);keepNewPinInside(n)}say('Pinned to wall');
 }catch(err){console.error(err);say('Could not save. Check available device storage or try a smaller image.')}finally{saving=false}
});
$('deleteCard').onclick=async()=>{const n=byNode(editId);if(!n||!confirm('Remove this pin and all its strings?'))return;board().nodes=board().nodes.filter(x=>x.id!==n.id);board().edges=board().edges.filter(x=>x.a!==n.id&&x.b!==n.id);save(true);if(await saveChain){try{await removeAsset(n.asset?.id)}catch{}}close('editor');render()};
function openEdge(id,a,b){const e=id?byEdge(id):null;edgeId=id;pendingEdge=e?{a:e.a,b:e.b}:{a,b};const f=$('edgeForm');f.elements.label.value=e?.label||'';f.elements.style.value=e?.style||'solid';$('edgeBetween').textContent=(byNode(pendingEdge.a)?.title||'Pin')+' ↔ '+(byNode(pendingEdge.b)?.title||'Pin');$('deleteEdge').hidden=!id;show('edgeDialog')}
$('edgeForm').addEventListener('submit',e=>{e.preventDefault();if(!pendingEdge||!byNode(pendingEdge.a)||!byNode(pendingEdge.b))return;const f=e.currentTarget,edge=edgeId?byEdge(edgeId):makeEdge(pendingEdge.a,pendingEdge.b);edge.label=txt(f.elements.label.value,100);edge.style=f.elements.style.value==='dashed'?'dashed':'solid';if(!edgeId)board().edges.push(edge);renderEdges();refreshCounts();save(true);close('edgeDialog');say('String tied')});
$('deleteEdge').onclick=()=>{board().edges=board().edges.filter(e=>e.id!==edgeId);renderEdges();refreshCounts();save(true);close('edgeDialog')};
function boardList(){const list=$('boardList');list.replaceChildren();for(const b of state.boards){const btn=el('button','board-row'+(b.id===state.active?' current':''),b.name);btn.append(el('small','',b.nodes.length+' pins'));btn.onclick=()=>{state.active=b.id;save(true);close('boardDialog');loadBoard()};list.append(btn)}}
$('boardsBtn').onclick=()=>{if(state){boardList();show('boardDialog')}};
$('newBoardForm').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget,b=cleanBoard(f.elements.name.value.trim());state.boards.push(b);state.active=b.id;save(true);f.reset();close('boardDialog');loadBoard();say('Fresh board created')});
$('renameBtn').onclick=()=>{const name=prompt('Board name',board().name);if(name?.trim()){board().name=txt(name.trim(),100);save(true);render();close('menuDialog')}};
async function clearNodes(b){const ids=b.nodes.map(n=>n.asset?.id).filter(Boolean);b.nodes=[];b.edges=[];b.strokes=[];b.view=null;save(true);if(!await saveChain)return;for(const id of ids){try{await removeAsset(id)}catch{}}}
$('emptyBtn').onclick=async()=>{if(!confirm('Clear all pins, strings and sketches on this board? Export a backup first if needed.'))return;await clearNodes(board());close('menuDialog');loadBoard()};
$('deleteBoardBtn').onclick=async()=>{if(!confirm('Delete this entire board and its files? Export a backup first if needed.'))return;const b=board();await clearNodes(b);state.boards=state.boards.filter(x=>x.id!==b.id);if(!state.boards.length)state.boards.push(cleanBoard('Idea Wall'));state.active=state.boards[0].id;save(true);close('menuDialog');loadBoard()};
function download(blob,name){const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
function readDataURL(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob)})}
const MAXBACKUP=100*1024*1024;
function clearImportPreview(){pendingBackup=null;$('importPreview').hidden=true;$('importSummary').textContent=''}
function backupMessage(message){$('backupStatus').textContent=message;say(message)}
function backupDialog(){
 if(!state)return;close('menuDialog');clearImportPreview();$('backupStatus').textContent='';const n=board().nodes.length,m=board().edges.length,k=strokes().length;
 $('backupSummary').textContent=board().name+' · '+n+' pins · '+m+' strings · '+k+' sketches · '+state.boards.length+' total boards';show('backupDialog')
}
$('transferBtn').onclick=backupDialog;
$('backupDialog').addEventListener('close',clearImportPreview);
$('cancelImport').onclick=clearImportPreview;
async function exportBackup(all){
 if(saving||!state)return;saving=true;$('backupStatus').textContent='Preparing backup…';
 try{
  const bs=JSON.parse(JSON.stringify(all?state.boards:[board()])),assets=Object.create(null),seen=new Set();let approx=JSON.stringify(bs).length;
  for(const b of bs)for(const n of b.nodes)if(n.asset&&!seen.has(n.asset.id)){
   const blob=await get('assets',n.asset.id);if(!blob)throw Error('Missing attached file: '+n.asset.name);
   approx+=Math.ceil(blob.size*4/3)+180;if(approx>MAXBACKUP-1024)throw Error('Backup is too large. Export fewer boards or files separately.');
   assets[n.asset.id]=await readDataURL(blob);seen.add(n.asset.id)
  }
  const backup={format:'red-ledger',version:2,active:state.active,boards:bs,assets};T.inspectBackup(backup);
  const blob=new Blob([JSON.stringify(backup)],{type:'application/json'});if(blob.size>MAXBACKUP)throw Error('Backup exceeds 100 MB.');
  const name=all?'Red-Ledger-all-boards':(board().name.replace(/[^a-z0-9-]+/gi,'-').slice(0,60)||'Red-Ledger');
  download(blob,name+'-backup.json');backupMessage(all?'All boards exported. Check your Downloads.':'Board exported. Check your Downloads.');
 }catch(e){backupMessage('Export failed: '+e.message)}finally{saving=false}
}
$('exportBtn').onclick=()=>exportBackup(false);$('exportAllBtn').onclick=()=>exportBackup(true);
$('importBtn').onclick=()=>{if(!saving)$('importFile').click()};
$('importFile').addEventListener('change',async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||saving)return;clearImportPreview();$('backupStatus').textContent='Checking backup…';if(f.size>MAXBACKUP){backupMessage('Backup is over 100 MB. Export a smaller board.');return}
 saving=true;try{
  const data=JSON.parse(await f.text()),checked=T.inspectBackup(data);
  pendingBackup=checked;
  $('importSummary').textContent=checked.boards.length+' board'+(checked.boards.length===1?'':'s')+' · '+checked.pinCount+' pins · '+checked.edgeCount+' strings · '+checked.strokeCount+' sketches · '+checked.assetCount+' attachments. '+checked.boards.map(b=>txt(b.name,60)||'Untitled').slice(0,5).join(', ');
  $('importPreview').hidden=false;$('backupStatus').textContent='Backup passed format checks.';
 }catch(err){backupMessage('Cannot read backup: '+err.message)}finally{saving=false}
});
$('confirmImport').onclick=async()=>{
 if(saving||!pendingBackup)return;saving=true;const checked=pendingBackup;
 try{
  const {imported,staged,active}=T.prepareImport(checked,uid);
  // All validated blobs and the new board state are committed atomically.
  // Existing boards remain untouched if any write fails.
  clearTimeout(saveTimer);saveTimer=null;await saveChain.catch(()=>{});
  const next={...state,boards:[...state.boards,...imported],active:active||imported[0].id};
  status('Importing…');$('backupStatus').textContent='Importing safely…';const tx=db.transaction(['state','assets'],'readwrite');
  for(const a of staged)tx.objectStore('assets').put(a.blob,a.id);
  tx.objectStore('state').put(next,'main');await txComplete(tx);
  state=next;status('Saved locally');close('backupDialog');loadBoard();say(imported.length+' board'+(imported.length===1?'':'s')+' imported as new copies');
 }catch(err){status('Saved locally');backupMessage('Import failed. Original boards unchanged: '+err.message)}finally{saving=false}
};
$('searchBtn').onclick=()=>{if(!state)return;show('searchDialog');$('searchInput').value='';search();$('searchInput').focus()};
function search(){const q=$('searchInput').value.toLowerCase().trim(),r=$('results');r.replaceChildren();const hits=board().nodes.filter(n=>[n.title,n.body,n.tag,n.url].join(' ').toLowerCase().includes(q));if(!hits.length){r.append(el('p','muted','No matching pins.'));return}
 for(const n of hits.slice(0,100)){const btn=el('button','result-row',n.title);btn.append(el('small','',n.type+' · '+n.tag));btn.onclick=()=>{close('searchDialog');view.z=Math.max(view.z,.75);view.x=viewport.clientWidth/2-(n.x+cardWidth(n)/2)*view.z;view.y=viewport.clientHeight/2-(n.y+cardHeight(n)/2)*view.z;applyView();commitView();highlight(n.id)};r.append(btn)}}
$('searchInput').addEventListener('input',search);
document.addEventListener('keydown',e=>{if(!state||document.querySelector('dialog[open]')||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;if(e.code==='Space'){spaceDown=true;e.preventDefault()}if(e.key.toLowerCase()==='n'){e.preventDefault();openEditor('note',null)}if(e.key.toLowerCase()==='c'){e.preventDefault();setMode(mode==='connect'?'select':'connect')}if(e.key.toLowerCase()==='t'){e.preventDefault();setMode(mode==='trace'?'select':'trace')}if(e.key.toLowerCase()==='d'){e.preventDefault();setMode(isSketchMode(mode)?'select':'pen')}if(e.key==='Escape')setMode('select')});
document.addEventListener('keyup',e=>{if(e.code==='Space')spaceDown=false});
window.addEventListener('blur',()=>spaceDown=false);
window.addEventListener('resize',()=>{if(!state||document.querySelector('dialog[open]'))return;invalidateGeometry();applyView()});
window.addEventListener('pagehide',()=>{if(saveTimer)save(true)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&saveTimer)save(true)});
function networkStatus(){$('connection').textContent=navigator.onLine?'● Local':'● Offline';$('connection').style.color=navigator.onLine?'#a9b878':'#ddb35f'}
window.addEventListener('online',networkStatus);window.addEventListener('offline',networkStatus);networkStatus();
async function start(){
 try{db=await openDB();state=await get('state','main');if(!state?.boards?.length){state=starter();save(true)}if(!board())state.active=state.boards[0].id;loadBoard();status('Saved locally');$('offlineStatus').textContent='Data stored on this device';if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
 }catch(err){status('Storage unavailable');$('offlineStatus').textContent='Unable to open local storage';say('Local database unavailable. Try Safari/Chrome without private browsing.');console.error(err);return}
 if('serviceWorker' in navigator){try{await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;$('offlineStatus').textContent='Offline ready · local data';}catch(e){$('offlineStatus').textContent='Local data · offline app cache unavailable';console.error(e)}}else $('offlineStatus').textContent='Local data · browser does not support offline app cache'
}
start();
