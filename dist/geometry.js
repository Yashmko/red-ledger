/* Camera and paper bounds, in world coordinates; no DOM or framework dependency. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RedLedgerGeometry = api;
})(globalThis, function () {
  'use strict';
  const clamp = (n, a, b) => Math.min(Math.max(n, a), b);
  const ZMIN = .18, ZMAX = 3;
  function rotatedOffsets(w, h, angle) {
    const t = angle * Math.PI / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
    const bw = c * w + s * h, bh = s * w + c * h;
    return {left:(w-bw)/2, right:(w+bw)/2, top:(h-bh)/2, bottom:(h+bh)/2};
  }
  function bounds(nodes) {
    if (!nodes.length) return null;
    const box = {left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
    for (const n of nodes) {
      const r = rotatedOffsets(n.w,n.h,n.angle||0);
      box.left=Math.min(box.left,n.x+r.left);box.right=Math.max(box.right,n.x+r.right);
      box.top=Math.min(box.top,n.y+r.top);box.bottom=Math.max(box.bottom,n.y+r.bottom);
    }
    return box;
  }
  function padding(w,h) {return clamp(Math.min(w,h)*.039,8,24)}
  function safeInsets(w,h){const p=padding(w,h);return {left:p,right:p,top:p+h*.055,bottom:p+h*.026}}
  function axis(value,lo,hi,size,before,after,z) {
    // When all papers fit, they all remain visible. When magnified, the
    // camera may scroll across the content, never onto an empty off-board plane.
    const a=before-lo*z,b=size-after-hi*z;
    return clamp(value,Math.min(a,b),Math.max(a,b));
  }
  function boundView(view,box,w,h) {
    const z=clamp(Number.isFinite(view.z)?view.z:1,ZMIN,ZMAX);
    let x=Number.isFinite(view.x)?view.x:0,y=Number.isFinite(view.y)?view.y:0;
    if(box&&w>0&&h>0){const p=safeInsets(w,h);x=axis(x,box.left,box.right,w,p.left,p.right,z);y=axis(y,box.top,box.bottom,h,p.top,p.bottom,z)}
    return {x,y,z};
  }
  function fitView(box,w,h) {
    if(!box)return {x:w/2-92,y:h/2-60,z:1};
    const p=safeInsets(w,h),width=Math.max(1,box.right-box.left),height=Math.max(1,box.bottom-box.top);
    const z=clamp(Math.min(Math.max(1,w-p.left-p.right)/width,Math.max(1,h-p.top-p.bottom)/height),ZMIN,1.2);
    return boundView({x:(w+p.left-p.right)/2-(box.left+box.right)*z/2,y:(h+p.top-p.bottom)/2-(box.top+box.bottom)*z/2,z},box,w,h);
  }
  function boundedPin(x,y,w,h,angle,view,vw,vh) {
    const z=view.z,p=safeInsets(vw,vh),r=rotatedOffsets(w,h,angle);
    function pinAxis(value,lo,hi,extent,shift,center,before,after) {
      const a=(before-shift)/z-lo,b=(extent-after-shift)/z-hi;
      if(a<=b)return clamp(value,a,b); // entire rotated card stays inside the cork.
      // Zoomed-in cards larger than the panel can move, but cannot leave it entirely.
      return clamp(value,(before-shift)/z-center,(extent-after-shift)/z-center);
    }
    return {x:pinAxis(x,r.left,r.right,vw,view.x,w/2,p.left,p.right),y:pinAxis(y,r.top,r.bottom,vh,view.y,h/2,p.top,p.bottom)};
  }
  return {rotatedOffsets,bounds,padding,safeInsets,boundView,fitView,boundedPin};
});
