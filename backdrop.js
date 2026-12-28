/* ================= ฉากหลัง (backdrops) =================
   Cuts the people out of the photo inside the browser (MediaPipe Image Segmenter) and paints a drawn
   backdrop, the user's own picture, or a blurred room behind them. Nothing is uploaded.
   The raw photo and its cut-out are kept, so the backdrop can be changed again in the editor.
   Loaded before the main script; helpers such as $, state, rng, toast live there and are used lazily. */
const BG_VER='0.10.14', BG_LIB='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+BG_VER,
  BG_FAST='https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  BG_FINE='https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
const bg={key:'none', mine:null, fast:null, fine:null, loading:null, prev:null, cost:0, seq:0};
const bgCv=(w,h)=>{ const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(w)); c.height=Math.max(1,Math.round(h)); return c; };

/* ---- drawn backdrops: every one is painted with code, at any size ---- */
function bgStudio(base,light,shade){ return (x,W,H)=>{ x.fillStyle=base; x.fillRect(0,0,W,H);
  const g=x.createRadialGradient(W*.5,H*.38,0,W*.5,H*.42,Math.hypot(W,H)*.62); g.addColorStop(0,light); g.addColorStop(.55,base); g.addColorStop(1,shade); x.fillStyle=g; x.fillRect(0,0,W,H); }; }
function bgFolds(dark,mid,light,seed,n){ return (x,W,H)=>{ const R=rng(seed), S=Math.min(W,H); x.fillStyle=mid; x.fillRect(0,0,W,H);
  let px=-S*.05; while(px<W+S*.05){ const w=S*(.075+R()*.075)*(n||1), g=x.createLinearGradient(px,0,px+w,0);
    g.addColorStop(0,dark); g.addColorStop(.22,mid); g.addColorStop(.5+R()*.12,light); g.addColorStop(.8,mid); g.addColorStop(1,dark);
    x.fillStyle=g; x.beginPath(); const sw=S*.012*(R()-.5); x.moveTo(px,0); x.quadraticCurveTo(px+sw*3,H*.5,px+sw,H); x.lineTo(px+w+sw+1.5,H); x.quadraticCurveTo(px+w+sw*3+1.5,H*.5,px+w+1.5,0); x.fill(); px+=w; }
  const v=x.createLinearGradient(0,0,0,H); v.addColorStop(0,'rgba(0,0,0,.2)'); v.addColorStop(.25,'rgba(0,0,0,0)'); v.addColorStop(.8,'rgba(0,0,0,0)'); v.addColorStop(1,'rgba(0,0,0,.16)'); x.fillStyle=v; x.fillRect(0,0,W,H); }; }
function bgGlow(x,cx,cy,r,rgb,a){ const g=x.createRadialGradient(cx,cy,0,cx,cy,r); g.addColorStop(0,`rgba(${rgb},${a})`); g.addColorStop(1,`rgba(${rgb},0)`); x.fillStyle=g; x.fillRect(cx-r,cy-r,r*2,r*2); }
function bgLin(x,H,stops){ const g=x.createLinearGradient(0,0,0,H); stops.forEach(([p,c])=>g.addColorStop(p,c)); return g; }
function bgSpark(x,cx,cy,r){ x.beginPath(); for(let i=0;i<4;i++){ const a=i*Math.PI/2; x[i?'lineTo':'moveTo'](cx+Math.cos(a)*r,cy+Math.sin(a)*r); x.quadraticCurveTo(cx,cy,cx+Math.cos(a+Math.PI/2)*r,cy+Math.sin(a+Math.PI/2)*r); } x.closePath(); x.fill(); }
function bgCloud(x,cx,cy,s,rgb,R,a){ for(let i=0;i<16;i++){ const t=i/15*2-1, r=s*(.2+.24*(1-t*t))*(.8+R()*.4); bgGlow(x,cx+t*s*.95,cy-(1-t*t)*s*.2*R(),r,rgb,a); } }
function bgStars(x,W,H,n,seed,maxY){ const R=rng(seed), S=Math.min(W,H); x.fillStyle='#fff';
  for(let i=0;i<n;i++){ x.globalAlpha=.35+R()*.65; const px=R()*W, py=R()*H*(maxY||1), r=S*(.0012+R()*R()*.0034); x.beginPath(); x.arc(px,py,r,0,7); x.fill(); }
  for(let i=0;i<n/14;i++){ const px=R()*W, py=R()*H*(maxY||1), r=S*(.012+R()*.02); x.globalAlpha=1; bgGlow(x,px,py,r*1.6,'255,255,255',.35); x.fillStyle='#fff'; x.globalAlpha=.95; bgSpark(x,px,py,r); } x.globalAlpha=1; }
const BACKDROPS=[
  ['white','สตูขาว',bgStudio('#eeeef0','#ffffff','#d3d4da')],
  ['cream','สตูครีม',bgStudio('#ece0cf','#fbf4e8','#cdbba2')],
  ['pink','สตูชมพู',bgStudio('#f6c9d6','#fde6ec','#e29fb4')],
  ['blue','สตูฟ้า',bgStudio('#b9d6f2','#e0effc','#8db4dc')],
  ['lilac','สตูม่วง',bgStudio('#d3c8f0','#ece6fb','#ab9cd6')],
  ['sage','สตูเขียว',bgStudio('#c3d2bb','#e2ebdb','#98ad8f')],
  ['sun','แดดหน้าต่าง',(x,W,H)=>{ const S=Math.min(W,H); bgStudio('#e9d8c2','#f3e6d4','#c9b093')(x,W,H);
    const pane=bgCv(W,H), p=pane.getContext('2d'); p.save(); p.translate(W*.5,H*.42); p.transform(1,-.16,-.22,1,0,0); p.fillStyle='#fff3d2';
    for(let i=0;i<3;i++) for(let j=0;j<3;j++) p.fillRect((i-1.5)*S*.37,(j-1.5)*S*.33,S*.335,S*.295); p.restore();
    // leaf shadow across the light
    p.globalCompositeOperation='destination-out'; p.fillStyle='rgba(0,0,0,.6)'; p.strokeStyle='rgba(0,0,0,.6)'; p.lineWidth=S*.008;
    [[W*.5+S*.62,H*.02,2.5],[W*.5-S*.66,H*.2,.35]].forEach(([bx,by,a])=>{ const L=S*.62; p.save(); p.translate(bx,by); p.rotate(a); p.beginPath(); p.moveTo(0,0); p.lineTo(L,0); p.stroke();
      for(let i=1;i<9;i++) for(const s of [-1,1]){ p.save(); p.translate(L*i/8.6,0); p.rotate(s*.85); p.beginPath(); p.ellipse(S*.085,0,S*.09,S*.019,0,0,7); p.fill(); p.restore(); } p.restore(); });
    const sm=bgCv(130,130*H/W); sm.getContext('2d').drawImage(pane,0,0,sm.width,sm.height); x.globalAlpha=.8; x.imageSmoothingQuality='high'; x.drawImage(sm,0,0,W,H); x.globalAlpha=1; }],
  ['curPink','ม่านชมพู',bgFolds('#d98aa4','#f0b3c5','#fbd9e3',11)],
  ['curRed','ม่านแดง',bgFolds('#5f0d18','#a01d2c','#cf3e4b',23)],
  ['curNavy','ม่านน้ำเงิน',bgFolds('#121c40','#25356e','#4a5fa6',37)],
  ['curCream','ม่านครีม',bgFolds('#c4b196','#e5d7c1','#f8f0e2',41)],
  ['foil','ฟอยล์เงิน',(x,W,H)=>{ const R=rng(5), S=Math.min(W,H), cs=['#f7f8fd','#c8cddd','#8f96ad','#e3dcf2','#dbe9f6','#b1b7cb','#ffffff','#f2dfe9']; x.fillStyle='#aeb4c8'; x.fillRect(0,0,W,H);
    for(let p=0;p<W;){ const w=S*(.006+R()*.013); let y=-R()*S*.2; while(y<H){ const h=S*(.06+R()*.26); x.fillStyle=cs[Math.floor(R()*cs.length)]; x.globalAlpha=.85; x.fillRect(p,y,w+.6,h); y+=h; } p+=w; }
    x.globalAlpha=1; for(let i=0;i<26;i++){ const px=R()*W, py=R()*H, r=S*(.012+R()*.022); bgGlow(x,px,py,r*2,'255,255,255',.7); x.fillStyle='#fff'; bgSpark(x,px,py,r); } }],
  ['sky','ท้องฟ้า',(x,W,H)=>{ const R=rng(8), S=Math.min(W,H); x.fillStyle=bgLin(x,H,[[0,'#6fb2ec'],[.6,'#b5daf7'],[1,'#e9f5fd']]); x.fillRect(0,0,W,H);
    [[.14,.24,.3],[.84,.16,.34],[.5,.08,.2],[.04,.66,.34],[.95,.6,.36],[.5,.94,.6]].forEach(([a,b,s])=>bgCloud(x,W*a,H*b,S*s,'255,255,255',R,.5)); }],
  ['dream','ฟ้าฝัน',(x,W,H)=>{ const R=rng(19), S=Math.min(W,H); x.fillStyle=bgLin(x,H,[[0,'#8fa6ea'],[.4,'#bfb0ee'],[.72,'#f3bfdc'],[1,'#fde0d8']]); x.fillRect(0,0,W,H);
    bgStars(x,W,H,110,77,.8); [[.1,.8,.4],[.9,.76,.42],[.5,.97,.62],[.86,.32,.22],[.1,.38,.2]].forEach(([a,b,s])=>bgCloud(x,W*a,H*b,S*s,'255,240,250',R,.42)); }],
  ['galaxy','กาแล็กซี',(x,W,H)=>{ const R=rng(31), S=Math.min(W,H), M=Math.max(W,H); x.fillStyle=bgLin(x,H,[[0,'#0c1030'],[.5,'#251a56'],[1,'#10143a']]); x.fillRect(0,0,W,H);
    for(let i=0;i<46;i++){ const t=i/45, px=W*(-.05+1.1*t)+(R()-.5)*S*.2, py=H*(.9-.8*t)+(R()-.5)*S*.3; bgGlow(x,px,py,M*(.09+R()*.12),['214,120,220','110,130,250','250,150,190','90,190,240'][i%4],.17); } bgStars(x,W,H,330,53); }],
  ['sunset','ทะเลเย็น',(x,W,H)=>{ const R=rng(3), S=Math.min(W,H), hz=H*.62; x.fillStyle=bgLin(x,H,[[0,'#6d78c4'],[.25,'#c78fc0'],[.45,'#f7a99a'],[.62,'#ffd9a0']]); x.fillRect(0,0,W,hz+1);
    const sx=W*.76; bgGlow(x,sx,hz-S*.09,S*.55,'255,238,190',.75); x.fillStyle='#fff3d0'; x.beginPath(); x.arc(sx,hz-S*.09,S*.07,0,7); x.fill();
    const g=x.createLinearGradient(0,hz,0,H); g.addColorStop(0,'#e9a7a0'); g.addColorStop(.4,'#9a85bd'); g.addColorStop(1,'#565f9f'); x.fillStyle=g; x.fillRect(0,hz,W,H-hz);
    for(let i=0;i<190;i++){ const t=R(), y=hz+(H-hz)*t*t+1, near=R()<.45, px=near?sx+(R()-.5)*S*(.14+t*.42):R()*W; x.globalAlpha=near?.5:.17; x.fillStyle=near?'#fff0c8':'#ffd9dc'; x.beginPath(); x.ellipse(px,y,S*(.012+t*.05),S*(.0012+t*.0038),0,0,7); x.fill(); } x.globalAlpha=1; }],
  ['city','ไฟเมือง',(x,W,H)=>{ const R=rng(64), S=Math.min(W,H); x.fillStyle=bgLin(x,H,[[0,'#11142e'],[.6,'#2a2148'],[1,'#3a2340']]); x.fillRect(0,0,W,H); const cs=['255,190,110','255,140,120','255,225,170','130,180,255','255,120,180','160,240,220'];
    for(let i=0;i<120;i++){ const px=R()*W, py=H*(.12+R()*.86), r=S*(.014+R()*.05), c=cs[Math.floor(R()*cs.length)], a=.14+R()*.4; const g=x.createRadialGradient(px,py,0,px,py,r); g.addColorStop(0,`rgba(${c},${a*.75})`); g.addColorStop(.84,`rgba(${c},${a})`); g.addColorStop(1,`rgba(${c},0)`); x.fillStyle=g; x.beginPath(); x.arc(px,py,r,0,7); x.fill(); } }],
  ['aura','ออร่า',(x,W,H)=>{ const M=Math.max(W,H); x.fillStyle='#fbe3ee'; x.fillRect(0,0,W,H); [[.12,.15,'150,190,255'],[.9,.2,'255,170,205'],[.85,.88,'255,206,150'],[.1,.9,'190,160,250'],[.5,.45,'255,245,250']].forEach(([a,b,c])=>bgGlow(x,W*a,H*b,M*.55,c,.85)); }],
  ['gingham','ลายตาราง',(x,W,H)=>{ const s=Math.min(W,H)/11; x.fillStyle='#fffafb'; x.fillRect(0,0,W,H); x.fillStyle='rgba(240,150,178,.42)'; for(let i=0;i*s<W;i+=2) x.fillRect(i*s,0,s,H); for(let j=0;j*s<H;j+=2) x.fillRect(0,j*s,W,s); }],
  ['daisy','ดอกเดซี่',(x,W,H)=>{ const R=rng(12), s=Math.min(W,H)/5; x.fillStyle='#a9cdea'; x.fillRect(0,0,W,H);
    for(let j=-1;j*s<H+s;j++) for(let i=-1;i*s<W+s;i++){ const px=(i+(j%2?.5:0))*s+(R()-.5)*s*.2, py=j*s+(R()-.5)*s*.2, r=s*(.2+R()*.07), a0=R()*6; x.fillStyle='#fffdf8'; for(let k=0;k<9;k++){ const a=a0+k*Math.PI*2/9; x.beginPath(); x.ellipse(px+Math.cos(a)*r*.62,py+Math.sin(a)*r*.62,r*.46,r*.2,a,0,7); x.fill(); } x.fillStyle='#f7c84f'; x.beginPath(); x.arc(px,py,r*.3,0,7); x.fill(); } }],
];
const bgCache=new Map();
function bgScene(key,W,H){ const id=key+W+'x'+H; let c=bgCache.get(id); if(c) return c; const B=BACKDROPS.find(b=>b[0]===key); c=bgCv(W,H); if(B) B[2](c.getContext('2d'),W,H);
  bgCache.set(id,c); if(bgCache.size>8) bgCache.delete(bgCache.keys().next().value); return c; }
function bgCover(x,src,W,H){ const r=Math.max(W/src.width,H/src.height), w=src.width*r, h=src.height*r; x.imageSmoothingQuality='high'; x.drawImage(src,(W-w)/2,(H-h)/2,w,h); }
// blurred room: take the person out first so no halo of them is left behind, then stretch tiny copies back up
function bgBlur(x,src,mask,W,H){ const k=.35, a=bgCv(W*k,H*k), ac=a.getContext('2d'); ac.drawImage(src,0,0,a.width,a.height); ac.globalCompositeOperation='destination-out'; for(let i=0;i<2;i++) ac.drawImage(mask,0,0,a.width,a.height);
  x.fillStyle='#8d8a90'; x.fillRect(0,0,W,H); x.imageSmoothingQuality='high'; let p=a; const lv=[]; for(const n of [120,60,30,12,5]){ const b=bgCv(n,n*H/W); b.getContext('2d').drawImage(p,0,0,b.width,b.height); lv.push(b); p=b; }
  for(const b of [lv[4],lv[3],lv[2],lv[2]]) x.drawImage(b,0,0,W,H); }

/* ---- cutting people out ---- */
function bgLoad(){ if(bg.fast) return Promise.resolve(true); if(bg.loading) return bg.loading;
  bgStatus(true);
  return bg.loading=(async()=>{ try{
      const m=await import(BG_LIB+'/vision_bundle.mjs'), files=await m.FilesetResolver.forVisionTasks(BG_LIB+'/wasm');
      const make=bg.make=(url,dev)=>m.ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetPath:url,delegate:dev||'CPU'},runningMode:'IMAGE',outputConfidenceMasks:true,outputCategoryMask:false});
      bg.fast=await make(BG_FAST);
      bg.fineP=make(BG_FINE).then(s=>{ bg.fine=s; bgMWarm(); }).catch(e=>console.warn('fine cut-out model not loaded, using the fast one',e));
      return true;
    }catch(e){ console.warn('backdrop model failed',e); return false; }
    finally{ bg.loading=null; bgStatus(false); } })(); }
function bgStatus(on){ $('#bgLoad').hidden=!on; $('#bgEdHint').textContent=on?'กำลังเตรียมฉากหลัง รอสักครู่':BG_HINT; }
const BG_HINT='ใช้กับทุกรูปในภาพ เปลี่ยนได้เรื่อยๆ ไม่ต้องถ่ายใหม่';
// mean over a (2r+1) square, running sums
function bgBox(a,w,h,r){ const t=new Float32Array(w*h), o=new Float32Array(w*h);
  for(let y=0;y<h;y++){ const q=y*w; let s=0,n=0; for(let i=0;i<=Math.min(r,w-1);i++){ s+=a[q+i]; n++; }
    for(let i=0;i<w;i++){ t[q+i]=s/n; if(i+r+1<w){ s+=a[q+i+r+1]; n++; } if(i-r>=0){ s-=a[q+i-r]; n--; } } }
  const s=new Float32Array(w); let n=0; for(let y=0;y<=Math.min(r,h-1);y++){ for(let i=0;i<w;i++) s[i]+=t[y*w+i]; n++; }
  for(let y=0;y<h;y++){ const q=y*w; for(let i=0;i<w;i++) o[q+i]=s[i]/n;
    if(y+r+1<h){ const d=(y+r+1)*w; for(let i=0;i<w;i++) s[i]+=t[d+i]; n++; } if(y-r>=0){ const d=(y-r)*w; for(let i=0;i<w;i++) s[i]-=t[d+i]; n--; } }
  return o; }
// how sure we are that each pixel is a person. seg: the fine or fast model
function bgProb(g,seg){ const w=g.width, h=g.height, res=seg.segment(g), ms=res.confidenceMasks, isFine=ms.length>1, cm=isFine?ms[0]:ms[ms.length-1], mw=cm.width, mh=cm.height, p=new Float32Array(cm.getAsFloat32Array()); res.close();
  if(isFine){ for(let i=0;i<p.length;i++) p[i]=1-p[i];
    // the fine model sometimes keeps a stray patch of wall: drop whatever the fast model sees no person near
    const r2=bg.fast.segment(g), m2=r2.confidenceMasks, f=m2[m2.length-1], fw=f.width, fh=f.height, near=bgBox(new Float32Array(f.getAsFloat32Array()),fw,fh,Math.round(fw/24)); r2.close();
    for(let y=0;y<mh;y++) for(let i=0;i<mw;i++) p[y*mw+i]*=Math.min(1,near[Math.floor(y*fh/mh)*fw+Math.floor(i*fw/mw)]/.06); }
  if(mw===w&&mh===h) return p;
  const P=new Float32Array(w*h); // smooth upscale, no staircase edges
  for(let y=0;y<h;y++){ const v=Math.max(0,Math.min(mh-1,(y+.5)*mh/h-.5)), y0=v|0, y1=Math.min(mh-1,y0+1), b=v-y0;
    for(let i=0;i<w;i++){ const u=Math.max(0,Math.min(mw-1,(i+.5)*mw/w-.5)), x0=u|0, x1=Math.min(mw-1,x0+1), a=u-x0;
      P[y*w+i]=(p[y0*mw+x0]*(1-a)+p[y0*mw+x1]*a)*(1-b)+(p[y1*mw+x0]*(1-a)+p[y1*mw+x1]*a)*b; } }
  return P; }
// src canvas -> canvas whose alpha is the people. side = working size; smooth = blend with the previous live frame
function bgMask(src,side,seg,smooth){
  const k=Math.min(1,side/Math.max(src.width,src.height)), g=bgCv(src.width*k,src.height*k), w=g.width, h=g.height, gx=g.getContext('2d',{willReadFrequently:true}); gx.drawImage(src,0,0,w,h);
  const P=bgProb(g,seg||bg.fast);
  if(smooth){ const q=bg.prev; if(q&&q.length===P.length) for(let i=0;i<P.length;i++){ const d=Math.abs(P[i]-q[i]), t=d>.5?.15:.4; P[i]=P[i]*(1-t)+q[i]*t; } bg.prev=P; } // steady edges, but quick to follow real movement
  // guided filter: pull the soft edge onto the real edges in the photo (hair, shoulders)
  const im=gx.getImageData(0,0,w,h), d=im.data, N=w*h, I=new Float32Array(N), II=new Float32Array(N), IP=new Float32Array(N);
  for(let i=0;i<N;i++){ const v=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)/255; I[i]=v; II[i]=v*v; IP[i]=v*P[i]; }
  const r=Math.max(2,Math.round(side/90)), mI=bgBox(I,w,h,r), mP=bgBox(P,w,h,r), mII=bgBox(II,w,h,r), mIP=bgBox(IP,w,h,r), A=new Float32Array(N), B=new Float32Array(N);
  for(let i=0;i<N;i++){ A[i]=(mIP[i]-mI[i]*mP[i])/(mII[i]-mI[i]*mI[i]+.0012); B[i]=mP[i]-A[i]*mI[i]; }
  const mA=bgBox(A,w,h,r), mB=bgBox(B,w,h,r);
  for(let i=0;i<N;i++){ let t=(mA[i]*I[i]+mB[i]-.25)/.6; t=t<0?0:t>1?1:t; d[i*4]=d[i*4+1]=d[i*4+2]=0; d[i*4+3]=t*t*(3-2*t)*255; }
  gx.putImageData(im,0,0); return g; }

/* ---- hair-level cut-out for the final photos (MODNet in a worker) ----
   Its soft edge is used only in a band around the person found above, so a messy room cannot leak in and the body cannot get holes. */
const bgPhone=matchMedia('(pointer:coarse)').matches || /iPhone|iPad|Android/.test(navigator.userAgent);
const bgM={w:null, id:0, wait:new Map(), chain:Promise.resolve(), busy:0, off:false, ep:''};
try{ if(localStorage.getItem('cc-matte')==='busy') bgM.off=true; }catch(e){}   // the tab died while doing this last time: stay with the lighter cut-out on this device
const bgMFlag=on=>{ if(bgPhone&&!bgM.off) try{ on?localStorage.setItem('cc-matte','busy'):localStorage.removeItem('cc-matte'); }catch(e){} };
addEventListener('pagehide',()=>bgMFlag(false));
function bgMWorker(){ if(!bgM.w){ const w=bgM.w=new Worker('matte-worker.js?v=1',{type:'module'}); const end=d=>{ const f=bgM.wait.get(d.id); if(f){ bgM.wait.delete(d.id); f(d); } };
    w.onmessage=e=>end(e.data); w.onerror=e=>{ console.warn('matte worker',e.message); bgM.off=true; for(const id of [...bgM.wait.keys()]) end({id,err:'worker'}); }; } return bgM.w; }
function bgMWarm(){ if(!bgM.off&&!bgPhone) bgMWorker().postMessage({warm:true,gpu:true}); }
function bgMStop(){ if(bgM.w&&!bgM.wait.size){ bgM.w.terminate(); bgM.w=null; } }
function bgCutOf(raw){ if(!raw.cut||raw.cutR!==CELL_W/CELL_H){ let c=raw; if(raw.cam){ const q=bgCell({w:raw.width,h:raw.height}); c=bgCv(q.w,q.h); c.getContext('2d').drawImage(raw,-q.x,-q.y); } raw.cut=c; raw.cutR=CELL_W/CELL_H; raw.cutMask=null; raw.matte=null; } return raw.cut; }
function bgMatte(raw){ if(bgM.off) return Promise.resolve(false); const cut=bgCutOf(raw); return raw.matte||(raw.matte=bgM.chain=bgM.chain.then(()=>bgMatteRun(raw,cut)).catch(e=>{ console.warn('matte skipped',e); return false; })); }
async function bgMatteRun(raw,cut){
  const k=512/Math.min(cut.width,cut.height), w=Math.min(1024,Math.round(cut.width*k/32)*32), h=Math.min(1024,Math.round(cut.height*k/32)*32), g=bgCv(w,h), x=g.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(cut,0,0,w,h);
  if(bg.fineP) await bg.fineP;
  const im=x.getImageData(0,0,w,h), id=++bgM.id; bgMFlag(true);
  const r=await new Promise(res=>{ bgM.wait.set(id,res); bgMWorker().postMessage({id,w,h,px:im.data,gpu:!bgPhone}); setTimeout(()=>{ if(bgM.wait.delete(id)){ bgM.off=true; res({err:'timeout'}); } },90000); }); bgMFlag(false);
  if(r.err) throw r.err; if(raw.cut!==cut) return false; bgM.ep=r.ep;
  const P=bgProb(g,bg.gpu||bg.fine||bg.fast), S=Math.min(w,h), inn=bgBox(P,w,h,Math.round(S*.022)), out=bgBox(P,w,h,Math.round(S*.075)), a=r.a, N=w*h, d=im.data; let n=0, ok=0;
  for(let i=0;i<N;i++) if(inn[i]>.97){ n++; if(a[i]>.6) ok++; }
  if(!n || ok/n<.7) return false;                       // the two models disagree: keep the steadier one
  for(let i=0;i<N;i++){ let t=(a[i]-.03)/.93; t=t<0?0:t>1?1:t; t*=Math.min(1,Math.max(0,(out[i]-.015)/.06)); const s=Math.min(1,Math.max(0,(inn[i]-.93)/.06)); if(s>t) t=s; d[i*4]=d[i*4+1]=d[i*4+2]=0; d[i*4+3]=t*255; }
  x.putImageData(im,0,0); raw.cutMask=g; raw.cutQ=4; return true; }
// swap in the finer cut-out photo by photo while the user is already decorating
let bgRefP=null;
function bgRefine(){ if(bg.key==='none'||bgM.off||!state.shots.some(s=>s&&(s.raw||s).cutQ!==4)) return; const arr=state.shots, run=++bgM.busy; $('#bgFineNote').hidden=false;
  bgRefP=(async()=>{ for(let i=0;i<arr.length;i++){ if(!arr[i]) continue; const ok=await bgMatte(arr[i].raw||arr[i]); if(run!==bgM.busy||state.shots!==arr) return;
      if(ok&&arr[i].raw&&arr[i].q!==4){ arr[i]=bgCompose(arr[i]); if(!$('#editor').hidden&&ed.tab!=='_video'){ ed.proc[i]=processShot(arr[i],crop(i),i); render(); } } }
  })().finally(()=>{ if(run===bgM.busy){ $('#bgFineNote').hidden=true; bgRefP=null; if(bgPhone) bgMStop(); } }); }
const bgWaitFine=async()=>{ if(bgRefP){ toast('กำลังเก็บขอบให้เนียน รอแป๊บเดียว'); await bgRefP; } };
// computers with a good graphics chip can run the fine model live too: check once that it is quick and agrees with the CPU
async function bgTryGpu(){ if(bgPhone||bg.gpuTried||!bg.fine) return; bg.gpuTried=true;
  try{ const src=bgLiveRaw.width>8?bgLiveRaw:null; if(!src){ bg.gpuTried=false; return; } const s=await bg.make(BG_FINE,'GPU'), g=bgCv(256,256*src.height/src.width); g.getContext('2d').drawImage(src,0,0,g.width,g.height);
    const run=q=>{ const r=q.segment(g), a=new Float32Array(r.confidenceMasks[0].getAsFloat32Array()); r.close(); return a; }, a=run(bg.fine); let b; const ts=[]; for(let i=0;i<5;i++){ const t=performance.now(); b=run(s); ts.push(performance.now()-t); await sleep(0); }
    let e=0; for(let i=0;i<a.length;i++) e+=Math.abs(a[i]-b[i]); e/=a.length; ts.sort((p,q)=>p-q); bg.gpuInfo=[Math.round(ts[2]),+e.toFixed(3)]; if(ts[2]<60&&e<.05) bg.gpu=s; else s.close();
  }catch(e){ console.warn('fine live cut-out unavailable',e); } }
const bgCell=s=>{ const R=CELL_W/CELL_H; let w=s.w, h=w/R; if(h>s.h){ h=s.h; w=h*R; } return {w,h,x:(s.w-w)/2,y:(s.h-h)/2}; };
function bgPaint(cut,mask,key,flip){ const W=cut.width, H=cut.height, out=bgCv(W,H), x=out.getContext('2d');
  if(key==='blur') bgBlur(x,cut,mask,W,H);
  else { if(flip){ x.translate(W,0); x.scale(-1,1); } if(key==='mine'&&bg.mine) bgCover(x,bg.mine,W,H); else x.drawImage(bgScene(key,W,H),0,0); x.setTransform(1,0,0,1,0,0); }
  // see-through edges still carry the colour of the real room: under them put the person's own colours, spread outwards
  const sw=Math.min(192,W), sh=sw*H/W, so=bgCv(sw,sh), sx=so.getContext('2d'); sx.drawImage(cut,0,0,so.width,so.height); sx.globalCompositeOperation='destination-in'; for(let i=0;i<4;i++) sx.drawImage(mask,0,0,so.width,so.height);
  const f=bgCv(W,H), fx=f.getContext('2d'), lv=[so]; fx.imageSmoothingQuality='high'; for(const n of [96,48,24,12]){ const b=bgCv(n,n*H/W); b.getContext('2d').drawImage(lv[0],0,0,b.width,b.height); lv.unshift(b); } for(const b of lv) fx.drawImage(b,0,0,W,H);
  const c=bgCv(W,H), cx=c.getContext('2d'); cx.imageSmoothingQuality='high'; cx.drawImage(cut,0,0); cx.globalCompositeOperation='destination-in'; cx.drawImage(mask,0,0,W,H); fx.drawImage(c,0,0);
  fx.globalCompositeOperation='destination-in'; fx.drawImage(mask,0,0,W,H); x.drawImage(f,0,0); return out; }
// clip=true is the quick cut-out (while shooting, and for video frames); the editor redoes shots with the fine one
// a shot or a live-clip frame with the chosen backdrop; the untouched picture stays in .raw
function bgCompose(shot,clip){ const raw=shot.raw||shot; if(bg.key==='none'||!bg.fast) return raw;
  try{ bgCutOf(raw);
    const q=clip?1:bg.fine?3:2; if(!raw.cutMask||raw.cutQ<q){ raw.cutMask=bgMask(raw.cut,clip?320:640,clip?bg.gpu||bg.fast:bg.fine||bg.fast,false); raw.cutQ=q; }
    const o=bgPaint(raw.cut,raw.cutMask,bg.key); o.raw=raw; o.bgSeq=bg.seq; o.q=raw.cutQ; return o;
  }catch(e){ console.warn('backdrop failed',e); return raw; } }
async function bgApplyAll(){ if(bg.key!=='none' && !bg.fast){ if(!(await bgLoad())){ bgFail(); return; } }
  const arr=state.shots, seq=bg.seq, need=bg.fine?3:2;
  for(let i=0;i<arr.length;i++){ const s=arr[i]; if(!s||(bg.key!=='none'&&s.bgSeq===seq&&s.q>=need)) continue;
    if(bg.key!=='none'&&!((s.raw||s).cutQ>=need)){ $('#bgEdHint').textContent='กำลังตัดพื้นหลัง รอสักครู่'; await sleep(0); if(bg.seq!==seq) return; } arr[i]=bgCompose(s); }
  $('#bgEdHint').textContent=BG_HINT; bgRefine(); }
function bgFail(){ bg.key='none'; bg.seq++; bgMark(); toast('โหลดตัวใส่ฉากหลังไม่สำเร็จ เช็กอินเทอร์เน็ตแล้วลองเลือกใหม่อีกครั้ง'); }

/* ---- live preview in the booth: exactly the area that lands in the photo ---- */
const bgLiveOn=()=>bg.key!=='none' && !!bg.fast;
const bgLiveRaw=bgCv(1,1);
function bgLiveFrame(){ const q=bgCell({w:video.videoWidth,h:video.videoHeight}), L=state.filter==='normal'?800:480, k=L/Math.max(q.w,q.h), W=Math.round(q.w*k), H=Math.round(q.h*k);
  if(bgLiveRaw.width!==W||bgLiveRaw.height!==H){ bgLiveRaw.width=W; bgLiveRaw.height=H; bg.prev=null; }
  bgLiveRaw.getContext('2d').drawImage(video,q.x,q.y,q.w,q.h,0,0,W,H);
  if(bg.fine&&!bg.gpuTried&&!state.busy) bgTryGpu();
  return bgPaint(bgLiveRaw,bgMask(bgLiveRaw,320,bg.gpu||bg.fast,true),bg.key,state.mirror); }   // the preview is flipped by CSS, so the backdrop is flipped back

/* ---- picking a backdrop (same tiles in the booth and in the editor) ---- */
function bgMark(){ document.querySelectorAll('.bgt').forEach(b=>{ const on=b.dataset.k===bg.key; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); }); }
async function bgPick(key){ if(state.busy) return; if(key==='mine' && (!bg.mine||bg.key==='mine')){ $('#bgFile').click(); return; }
  bg.key=key; const seq=++bg.seq; bg.prev=null; bgMark();
  if(key!=='none' && !bg.fast){ const ok=await bgLoad(); if(seq!==bg.seq) return; if(!ok){ bgFail(); return; } }
  const inEd=!$('#editor').hidden; if(!state.shots.length) return;
  if(inEd) await sleep(20); if(seq!==bg.seq) return;
  await bgApplyAll(); if(inEd){ processShots(); renderFilterThumbs(); } else renderLive(); }
async function bgOwn(file){ if(!file) return; const url=URL.createObjectURL(file), img=await new Promise(r=>{ const i=new Image(); i.onload=()=>r(i); i.onerror=()=>r(null); i.src=url; });
  if(!img){ URL.revokeObjectURL(url); toast('อ่านรูปไม่ได้ ลองไฟล์อื่นนะ'); return; }
  const k=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)); bg.mine=bgCv(img.naturalWidth*k,img.naturalHeight*k); bg.mine.getContext('2d').drawImage(img,0,0,bg.mine.width,bg.mine.height); URL.revokeObjectURL(url);
  document.querySelectorAll('.bgt[data-k="mine"]').forEach(b=>{ const c=b.querySelector('canvas'); bgCover(c.getContext('2d'),bg.mine,c.width,c.height); b.querySelector('span').textContent='รูปของฉัน'; });
  bg.key=''; bgPick('mine'); }
function bgTile(key,name){ const b=document.createElement('button'); b.type='button'; b.className='bft bgt'; b.dataset.k=key; b.innerHTML=`<canvas width="136" height="102"></canvas><span>${name}</span>`;
  const c=b.querySelector('canvas'), x=c.getContext('2d'), W=136, H=102;
  if(key==='none'||key==='mine'){ x.fillStyle='#ece9f0'; x.fillRect(0,0,W,H); x.strokeStyle='#8a8494'; x.lineWidth=4; x.lineCap='round'; x.beginPath(); if(key==='none'){ x.arc(68,51,20,0,7); x.moveTo(54,65); x.lineTo(82,37); } else { x.moveTo(68,33); x.lineTo(68,69); x.moveTo(50,51); x.lineTo(86,51); } x.stroke(); }
  else if(key==='blur'){ bgStudio('#cfc4bb','#e8dfd6','#a79c95')(x,W,H); bgGlow(x,30,34,30,'150,175,150',.9); bgGlow(x,104,30,34,'245,215,160',.95); bgGlow(x,84,84,34,'150,130,140',.7); }
  else x.drawImage(bgScene(key,W,H),0,0);
  b.onclick=()=>bgPick(key); return b; }
function buildBackdropUI(){
  for(const box of [$('#bgBooth'),$('#bgEd')]){ box.append(bgTile('none','ไม่ใส่'),bgTile('mine','ใส่รูปเอง'),bgTile('blur','เบลอหลัง'),...BACKDROPS.map(b=>bgTile(b[0],b[1]))); }
  bgMark(); $('#bgEdHint').textContent=BG_HINT; addScrollNav($('#bgBooth'));
  $('#bgFile').onchange=e=>{ bgOwn(e.target.files[0]); e.target.value=''; };
  const show=k=>{ $('#bfRow').hidden=k!=='filter'; $('#bgRow').hidden=k!=='bg'; dispatchEvent(new Event('resize')); };
  seg($('#stripSeg'),[['filter','ฟิลเตอร์'],['bg','ฉากหลัง']],'filter',show); show('filter'); }
