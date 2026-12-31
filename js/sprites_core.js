(() => {
'use strict';
const DS = window.DS, C = DS.CONST;
const FONT_3X5 = {
  'A':[2,5,7,5,5],'B':[6,5,6,5,6],'C':[3,4,4,4,3],'D':[6,5,5,5,6],'E':[7,4,6,4,7],'F':[7,4,6,4,4],
  'G':[3,4,5,5,3],'H':[5,5,7,5,5],'I':[7,2,2,2,7],'J':[1,1,1,5,2],'K':[5,5,6,5,5],'L':[4,4,4,4,7],
  'M':[5,7,5,5,5],'N':[6,5,5,5,5],'O':[2,5,5,5,2],'P':[6,5,6,4,4],'Q':[2,5,5,7,3],'R':[6,5,6,5,5],
  'S':[3,4,2,1,6],'T':[7,2,2,2,2],'U':[5,5,5,5,7],'V':[5,5,5,5,2],'W':[5,5,5,7,5],'X':[5,5,2,5,5],
  'Y':[5,5,2,2,2],'Z':[7,1,2,4,7],'0':[7,5,5,5,7],'1':[2,6,2,2,7],'2':[6,1,2,4,7],'3':[6,1,2,1,6],
  '4':[5,5,7,1,1],'5':[7,4,6,1,6],'6':[3,4,7,5,7],'7':[7,1,2,2,2],'8':[7,5,7,5,7],'9':[7,5,7,1,6],
  '-':[0,0,7,0,0],'_':[0,0,0,0,7],'.':[0,0,0,0,2],':':[0,2,0,2,0],'$':[3,6,2,3,6],'@':[2,7,5,4,3],
  '!':[2,2,2,0,2],'+':[0,2,7,2,0],'[':[6,4,4,4,6],']':[3,1,1,1,3],'/':[1,1,2,4,4],' ':[0,0,0,0,0]
};
function drawPixelText(c2, text, cx, y, col='#fff', bg='rgba(8,10,15,0.78)') {
  const str = String(text || '').toUpperCase(); if (!str.length) return;
  const tw = str.length * 4 - 1, sx = Math.round(cx - tw * 0.5), sy = Math.round(y);
  if (bg) { c2.fillStyle = bg; c2.fillRect(sx - 1, sy - 1, tw + 2, 7); }
  c2.fillStyle = col;
  for (let i = 0; i < str.length; i++) {
    const g = FONT_3X5[str[i]] || FONT_3X5[' '], gx = sx + i * 4;
    for (let r = 0; r < 5; r++) {
      const b = g[r];
      if (b & 4) c2.fillRect(gx, sy + r, 1, 1);
      if (b & 2) c2.fillRect(gx + 1, sy + r, 1, 1);
      if (b & 1) c2.fillRect(gx + 2, sy + r, 1, 1);
    }
  }
}
const SCARF_STYLES = {
  assault:{ dark:'#8f4a0c', main:'#f29b29', hi:'#ffd066', segLen:4.2, width:3.0, windAmp:2.6, windFreq:6.5, split:true, backOffset:3.5 },
  medic:  { dark:'#7e171b', main:'#ce343a', hi:'#ff646a', segLen:4.2, width:3.0, windAmp:2.5, windFreq:6.8, split:true, backOffset:3.8 },
  heavy:  { dark:'#8c5e14', main:'#e2aa3e', hi:'#ffd447', segLen:5.2, width:6.0, windAmp:2.1, windFreq:4.6, split:false, backOffset:4.2 },
  recon:  { dark:'#0e5875', main:'#38d2ff', hi:'#a8f2ff', segLen:5.4, width:2.8, windAmp:3.6, windFreq:8.6, split:true, backOffset:3.4 }
};
const getScarfAnchor = (x, y, z, angle, classId) => {
  const st = SCARF_STYLES[classId] || SCARF_STYLES.assault;
  return { x: x - Math.cos(angle) * st.backOffset, y: y - Math.sin(angle) * st.backOffset, z: z + (classId === 'heavy' ? 13.2 : 12.6) };
};
function drawScarfChain(c2, pts, classId, ordered) {
  if (pts.length < 2) return;
  const st = SCARF_STYLES[classId] || SCARF_STYLES.assault;
  const seg = (x0,y0,x1,y1,w,col) => { c2.strokeStyle=col; c2.lineWidth=w; c2.beginPath(); c2.moveTo(Math.round(x0),Math.round(y0)); c2.lineTo(Math.round(x1),Math.round(y1)); c2.stroke(); };
  if (classId==='heavy') { drawWarCloak(c2,pts,st,ordered); return; }
  c2.save(); c2.lineCap='round'; c2.lineJoin='round';
  for (let i=0; i<pts.length-1; i++) seg(pts[i].x,pts[i].y,pts[i+1].x,pts[i+1].y,Math.max(1.5,st.width-(st.split?i*0.45:-i*0.65))+2,'#0f131a');
  let tx=0,ty=0,bx=0,by=0,p2,p3;
  if (st.split && pts.length>=3) {
    p2=pts[pts.length-2]; p3=pts[pts.length-1]; const a=Math.atan2(p3.y-p2.y,p3.x-p2.x);
    tx=p3.x+Math.cos(a+0.45)*3.8; ty=p3.y+Math.sin(a+0.45)*3.2; bx=p3.x+Math.cos(a-0.55)*2.8; by=p3.y+Math.sin(a-0.55)*2.5;
    seg(p2.x,p2.y,tx,ty,3.0,'#0f131a'); seg(p2.x,p2.y,bx,by,2.5,'#0f131a');
  }
  for (let i=0; i<pts.length-1; i++) seg(pts[i].x,pts[i].y+0.6,pts[i+1].x,pts[i+1].y+0.6,Math.max(1.2,st.width-(st.split?i*0.45:-i*0.65)),st.dark);
  for (let i=0; i<pts.length-1; i++) seg(pts[i].x,pts[i].y,pts[i+1].x,pts[i+1].y,Math.max(1.0,st.width-(st.split?i*0.55:-i*0.50)),st.main);
  if (st.split && pts.length>=3) { seg(p2.x,p2.y,tx,ty,1.5,st.main); seg(p2.x,p2.y,bx,by,1.2,st.dark); c2.fillStyle=st.hi; c2.fillRect(Math.round(tx)-1,Math.round(ty)-1,1,1); }
  for (let i=0; i<pts.length-1; i++) seg(pts[i].x,pts[i].y-(st.width>4?1.2:0.7),pts[i+1].x,pts[i+1].y-(st.width>4?1.2:0.7),1.0,st.hi);
  c2.restore();
}
function drawWarCloak(c2, pts, st, ordered) {
  const n=pts.length, a=pts[0], e=pts[n-1], L=[], R=[];
  pts.forEach((p,i)=>{ const q=pts[Math.min(n-1,i+1)], o=pts[Math.max(0,i-1)], d=Math.atan2(q.y-o.y,q.x-o.x), h=4+5*(i/(n-1));
    L.push([p.x-Math.sin(d)*h, p.y+Math.cos(d)*h*0.8]); R.push([p.x+Math.sin(d)*h, p.y-Math.cos(d)*h*0.8]); });
  const path=list=>{ c2.beginPath(); list.forEach(([x,y],i)=>c2[i?'lineTo':'moveTo'](Math.round(x),Math.round(y))); c2.closePath(); };
  c2.save();
  if (!ordered && e.y < a.y-2) { c2.beginPath(); c2.rect(a.x-200,a.y-200,400,400); c2.rect(a.x-7,a.y-7,14,17); c2.clip('evenodd'); }
  path([...L,...R.slice().reverse()]); c2.fillStyle=st.main; c2.strokeStyle='#0f131a'; c2.lineWidth=2; c2.stroke(); c2.fill();
  path([...pts.map(p=>[p.x,p.y]),...R.slice().reverse()]); c2.fillStyle=st.dark; c2.fill();
  c2.lineWidth=1; for (const [list,col] of [[L,st.hi],[pts.map((p,i)=>[(p.x+L[i][0])/2,(p.y+L[i][1])/2]),st.dark]]) {
    c2.beginPath(); list.forEach(([x,y],i)=>c2[i?'lineTo':'moveTo'](Math.round(x),Math.round(y))); c2.strokeStyle=col; c2.stroke(); }
  c2.restore();
}
function drawScreenScarf(c2, cx, cy, dirAng, classId, time, scale=1.0, ordered=false) {
  const st=SCARF_STYLES[classId]||SCARF_STYLES.assault, px=-Math.sin(dirAng), py=Math.cos(dirAng), pts=[{x:cx,y:cy}];
  for (let i=1; i<=3; i++) {
    const d=st.segLen*i*scale*0.9, w=Math.sin(time*st.windFreq-i*1.15)*(st.windAmp*(0.45+i*0.28)*scale*0.75);
    pts.push({ x:cx+Math.cos(dirAng)*d+px*w, y:cy+Math.sin(dirAng)*d*0.72+py*w+i*(classId==='heavy'?2.4:0.65)*scale });
  }
  drawScarfChain(c2, pts, classId, ordered);
}
function drawVisorGlint(c2, ix, iy, angle, classId, t) {
  if (Math.sin(angle) < -0.15) return;
  const cy = t % 3.2; if (cy > 0.34) return;
  const fx=Math.round(ix+Math.cos(angle)*4.4+(cy/0.34-0.5)*3.0), fy=Math.round(iy-(classId==='heavy'?17.5:16.5)+Math.sin(angle)*1.2);
  c2.fillStyle=classId==='heavy'?'#fff4b8':'#e8ffff'; c2.fillRect(fx,fy,1,1);
  if (cy>0.08 && cy<0.26) c2.fillRect(fx+1,fy-1,1,1);
}
const SPR = {
  lower:{ soldier:[], soldierByClass:{ assault:[], medic:[], heavy:[], recon:[] }, zombie:[], heavy:[], spawner:[], tank:[], boss:[] },
  upper:{
    assault:{default:[],alt:[]}, medic:{default:[],alt:[]}, heavy:{default:[],alt:[]}, recon:{default:[],alt:[]},
    walker:{normal:[],flash:[]}, walker_kevlar:{normal:[],flash:[]}, runner:{normal:[],flash:[]}, runner_kevlar:{normal:[],flash:[]},
    spitter:{normal:[],flash:[]}, tank:{normal:[],flash:[]}, phalanx:{normal:[],flash:[]}, breacher:{normal:[],flash:[]},
    commander:{normal:[],flash:[]}, leaper:{normal:[],flash:[]}, spawner:{normal:[],flash:[]},
    mini_juggernaut:{normal:[],flash:[]}, mini_weaver:{normal:[],flash:[]},
    boss_brute:{normal:[],flash:[]}, boss_queen:{normal:[],flash:[]}, boss_stalker:{normal:[],flash:[]}, boss_overlord:{normal:[],flash:[]}, boss_goliath:{normal:[],flash:[]}, boss_archon:{normal:[],flash:[]}
  },
  mech:{ leg:[], legFlash:[], pelvis:[], pelvisFlash:[], upperClosed:[], upperClosedFlash:[], upperOpen:[], upperOpenFlash:[], arm:[], drone:[], gatling:null, gatlingFlash:null, wreck:null },
  arachnid:{ queenBody:[], queenBodyFlash:[], guardianBody:[], guardianBodyFlash:[], guardianAmber:[], spiderBody:[], spiderBodyFlash:[], broodPod:null, broodPodCrack:null, guardianPod:null, guardianPodCrack:null, nestMounds:[], nestMat:null, acidPonds:{} },
  turretBase:null, turretHead:[], turretMk2Head:[], medStation:null, barrel:null, crate:null, goldChest:null, overclock:null, brazier:null, candle:null, coin:null
};
const PAL = {
  K:[24,27,34], G:[66,74,86], L:[115,126,142], S:[220,175,140], W:[232,238,246], M:[195,150,75],
  O1:[58,76,52], O2:[78,102,68], O3:[98,124,84], H1:[48,56,70], H2:[68,80,98], H3:[94,110,134], Y:[226,170,62],
  C1:[112,122,136], C2:[164,174,188], R:[206,52,58], V:[84,198,245], N1:[46,64,78], N2:[66,94,114], N3:[92,132,158],
  Z1:[88,112,86], Z2:[114,142,108], Z3:[138,168,130], ZC:[66,78,96], ZD:[92,68,58], ZB:[152,42,46], RN:[138,86,82], SP:[76,196,88], SG:[134,245,110],
  T1:[76,54,62], T2:[108,74,82], T3:[136,98,104], TB:[186,174,154], TE:[242,68,68],
  B1:[56,26,36], B2:[98,38,52], B3:[148,54,68], BG:[255,160,52], Q1:[42,92,54], Q2:[78,168,76], Q3:[148,248,102],
  S1:[34,28,48], S2:[64,48,88], S3:[116,74,138], P1:[92,42,132], P2:[148,74,210], P3:[204,130,255],
  E:[54,218,118], BR:[198,44,44], BY:[228,176,48], GL:[255,216,75], MK1:[38,54,72], MK2:[64,92,122], MKG:[88,230,255],
  MS0:[43,53,66], MS1:[74,88,104], MS2:[108,126,147], MS3:[149,168,189], MS4:[184,203,224], MDK:[28,40,51], MHY:[241,196,15], MVO:[255,153,0], MVH:[255,224,102],
  DRK:[15,19,26], DSL:[15,23,42], DGO:[245,158,11], DWH:[226,232,240], DCY:[56,189,248], GUNM:[71,85,105], GUNH:[148,163,184],
  MR0:[168,42,36], MR1:[201,56,50], MR2:[232,76,68], MRW:[255,59,48], MRP:[255,159,154], MBC:[56,210,255], MBD:[217,164,56],
  AC0:[24,30,38], AC1:[42,52,64], AC2:[67,81,100], AC3:[104,122,145], QR0:[89,44,24], QR1:[140,74,43], QR2:[181,99,56], QF0:[241,196,15], QF1:[255,230,128], QE0:[31,94,36], QE1:[56,158,52],
  AVG:[38,136,48], AVO:[59,82,65], AVO2:[88,120,92], AVB:[57,255,20], AVH:[184,255,158], AVA:[255,178,36], AFG:[165,178,194], AWB:[143,184,142], AWH:[214,239,208],
  SJ0:[32,38,48], SJ1:[58,68,82],
  AO0:[54,73,48], AO1:[78,102,68], AO2:[98,124,84], AO3:[125,155,107], AB0:[138,99,40], AB1:[195,150,75], AB2:[227,184,104], AT0:[63,49,34], AT1:[92,70,49], AT2:[122,94,66], AV1:[56,168,224], AV2:[84,198,245], AV3:[184,244,255], AS0:[184,99,20], AS1:[242,155,41], AS2:[255,208,102],
  MW0:[108,126,147], MW1:[166,182,200], MW2:[214,224,236], MW3:[232,238,246], MRR:[206,52,58], MRH:[255,90,96], MRD:[142,30,35], MG0:[29,120,61], MG1:[52,199,104], MG2:[140,255,173], MV0:[44,93,120], MV1:[104,184,222], MV2:[184,238,255],
  HS0:[35,42,53], HS1:[48,56,70], HS2:[74,88,108], HS3:[94,110,134], HS4:[142,162,190], HY0:[156,108,24], HY1:[226,170,62], HY2:[255,212,71], HV1:[84,198,245], HV2:[255,224,102],
  RN0:[23,32,40], RN1:[46,64,78], RN2:[66,94,114], RN3:[92,130,158], RH0:[28,37,46], RH1:[45,59,72], RH2:[66,85,102], RC0:[19,109,143], RC1:[56,210,255], RC2:[166,242,255], RG1:[84,198,245], RG2:[214,251,255]
};
const bv = (defs, cm) => defs.map(d => ({ w:d[0].length, h:d.length, grid:d.map(r => [...r].map(c => c==='.'?null:(cm[c]||c))) }));
/* Rim light: tint the pixels just inside each sprite's top edge so bodies read against the dark */
function rimLight(c,rgb,mix){
  if(!rgb)return c;
  const g=c.getContext('2d'),w=c.width,h=c.height,im=g.getImageData(0,0,w,h),d=im.data,src=new Uint8ClampedArray(d);
  const edge=(x,y)=>{if(x<0||y<0)return true;const i=(y*w+x)*4;return src[i+3]<250||(src[i]===15&&src[i+1]===19&&src[i+2]===26);};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(edge(x,y))continue;const i=(y*w+x)*4;
    if(edge(x,y-1)||edge(x-1,y-1))for(let k=0;k<3;k++)d[i+k]=Math.round(src[i+k]*(1-mix)+rgb[k]*mix);
  }
  g.putImageData(im,0,0);return c;
}
const RIM={walker:[150,190,255],walker_kevlar:[150,190,255],runner:[255,150,110],runner_kevlar:[255,150,110],spitter:[130,255,80],breacher:[255,165,40],leaper:[255,90,210],phalanx:[90,225,255],commander:[255,215,70],spawner:[190,120,255],tank:[255,110,80]};
function stackSprite(layers, ang, opts={}) {
  const sz=opts.canvasSize||28, zs=opts.zStart||0, sh=opts.sliceH||0.6, sub=opts.subSteps||2, wf=!!opts.whiteFlash;
  const c=document.createElement('canvas'); c.width=sz; c.height=sz;
  const c2=c.getContext('2d'), img=c2.createImageData(sz,sz), data=img.data;
  const cos=Math.cos(ang), sin=Math.sin(ang), cx=sz*0.5, by=opts.baseY!==undefined?opts.baseY:sz*0.72;
  const cb=new Uint8ClampedArray(sz*sz*4), norm=opts.totalNormSteps||layers.length*sub, ol=opts.outline||[16,19,26,225], noShade=opts.unshadedKeys||null;
  const k=opts.scale||1;
  for (let li=0; li<layers.length; li++) {
    const L=layers[li], hw=L.w*0.5, hh=L.h*0.5, rMax=opts.tightBounds?Math.ceil(Math.hypot(L.w,L.h)*0.5*k)+1:sz;
    const x0=Math.max(0,Math.floor(cx-rMax)), x1=Math.min(sz,Math.ceil(cx+rMax)), rY=opts.tightBounds?Math.ceil(rMax*0.72)+1:sz;
    for (let s=0; s<sub; s++) {
      const si=li*sub+s, zOff=(zs+si)*sh, shade=opts.flatShade?(0.86+((zs+si)/Math.max(1,norm))*0.22):(0.78+((zs+si)/Math.max(1,norm))*0.30);
      const y0=opts.tightBounds?Math.max(0,Math.floor(by-zOff*k-rY)):0, y1=opts.tightBounds?Math.min(sz,Math.ceil(by-zOff*k+rY)):sz;
      for (let py=y0; py<y1; py++) {
        const dy=(py-(by-zOff*k))/0.72/k;
        for (let px=x0; px<x1; px++) {
          const dx=(px-cx)/k, ix=Math.floor(dx*cos+dy*sin+hw), iy=Math.floor(-dx*sin+dy*cos+hh);
          if (ix<0||ix>=L.w||iy<0||iy>=L.h) continue;
          const pk=L.grid[iy][ix]; if (!pk) continue; const rgb=PAL[pk]; if (!rgb) continue;
          const idx=(py*sz+px)*4;
          if (wf) { cb[idx]=255; cb[idx+1]=250; cb[idx+2]=240; cb[idx+3]=255; }
          else if (noShade&&noShade.has(pk)) { cb[idx]=rgb[0]; cb[idx+1]=rgb[1]; cb[idx+2]=rgb[2]; cb[idx+3]=255; }
          else { const b=(dx<0?1.04:0.96)*shade; cb[idx]=Math.min(255,Math.round(rgb[0]*b)); cb[idx+1]=Math.min(255,Math.round(rgb[1]*b)); cb[idx+2]=Math.min(255,Math.round(rgb[2]*b)); cb[idx+3]=255; }
        }
      }
    }
  }
  if (opts.rim && !wf) for (let py=0; py<sz; py++) for (let px=0; px<sz; px++) {
    const idx=(py*sz+px)*4; if (!cb[idx+3]) continue;
    const up=py>0&&cb[idx-sz*4+3], dn=py<sz-1&&cb[idx+sz*4+3], m=!up?1.18:!dn?0.66:1;
    if (m!==1) for (let ch=0;ch<3;ch++) cb[idx+ch]=cb[idx+ch]*m;
  }
  for (let py=0; py<sz; py++) for (let px=0; px<sz; px++) {
    const idx=(py*sz+px)*4;
    if (cb[idx+3]>0) { data[idx]=cb[idx]; data[idx+1]=cb[idx+1]; data[idx+2]=cb[idx+2]; data[idx+3]=255; }
    else if (!wf) {
      const n=(px>0&&cb[(py*sz+px-1)*4+3]>0)||(px<sz-1&&cb[(py*sz+px+1)*4+3]>0)||(py>0&&cb[((py-1)*sz+px)*4+3]>0)||(py<sz-1&&cb[((py+1)*sz+px)*4+3]>0);
      if (n) { data[idx]=ol[0]; data[idx+1]=ol[1]; data[idx+2]=ol[2]; data[idx+3]=ol[3]; }
    }
  }
  c2.putImageData(img,0,0); return c;
}
function mkVox(w, h) {
  const g=Array.from({length:h},()=>new Array(w).fill(null)), cx=(w-1)*0.5, cy=(h-1)*0.5;
  const set=(x,y,c)=>{ const ix=Math.round(cx+x), iy=Math.round(cy+y); if(ix>=0&&ix<w&&iy>=0&&iy<h) g[iy][ix]=c; };
  const box=(x0,y0,x1,y1,c)=>{ for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) set(x,y,c); };
  const ell=(ex,ey,rx,ry,c)=>{ for(let y=Math.floor(ey-ry);y<=Math.ceil(ey+ry);y++) for(let x=Math.floor(ex-rx);x<=Math.ceil(ex+rx);x++) if(((x-ex)*(x-ex))/(rx*rx)+((y-ey)*(y-ey))/(ry*ry)<=1) set(x,y,c); };
  return {w,h,grid:g,set,box,ell};
}
function bakeGrid(rows, pm, ol='#0f131a') {
  const h=rows.length, w=Math.max(...rows.map(r=>r.length)), c=document.createElement('canvas'); c.width=w+2; c.height=h+2;
  const c2=c.getContext('2d'); c2.imageSmoothingEnabled=false;
  const solid=Array.from({length:h},(_,y)=>Uint8Array.from({length:w},(_,x)=>(rows[y][x]&&rows[y][x]!=='.'&&pm[rows[y][x]])?1:0));
  if (ol) { c2.fillStyle=ol; for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(solid[y][x]){ if(!x||!solid[y][x-1])c2.fillRect(x,y+1,1,1); if(x===w-1||!solid[y][x+1])c2.fillRect(x+2,y+1,1,1); if(!y||!solid[y-1][x])c2.fillRect(x+1,y,1,1); if(y===h-1||!solid[y+1][x])c2.fillRect(x+1,y+2,1,1); } }
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(solid[y][x]){ c2.fillStyle=pm[rows[y][x]]; c2.fillRect(x+1,y+1,1,1); }
  return c;
}
const angleToIdx = a => { let r=a%(Math.PI*2); if(r<0)r+=Math.PI*2; return Math.round((r/(Math.PI*2))*C.ANGLE_STEPS)%C.ANGLE_STEPS; };
const worldToScreen = (wx, wy, wz) => [C.VIEW_W*0.5+(wx-DS.fx.cam.x), C.VIEW_H*0.5+(wy-DS.fx.cam.y)*C.Y_SQUASH-(wz-DS.fx.cam.z*0.55)*C.Z_SCALE];
function drawShadow(c2, x, y, z, rx, ry) {
  const [sx, sy] = worldToScreen(x, y, z);
  if (DS.settings.gfxMode === 'phone') { c2.fillStyle='rgba(8,10,14,0.38)'; c2.fillRect(Math.round(sx-rx),Math.round(sy-1),Math.round(rx*2),Math.max(2,Math.round(ry))); return; }
  c2.fillStyle='rgba(8,10,14,0.48)'; c2.beginPath(); c2.ellipse(Math.round(sx),Math.round(sy)+1,rx,ry,0,0,Math.PI*2); c2.fill();
}
const drawSoldierLower = (c2,cid,ix,iy,lA,pose,bc=0) => c2.drawImage((SPR.lower.soldierByClass[cid]||SPR.lower.soldierByClass.assault)[angleToIdx(lA)][pose], Math.round(ix-20), Math.round(iy-28+bc));
const drawSoldierUpper = (c2,cid,ix,iy,uA,alt=false,ox=0,oy=0) => { const g=SPR.upper[cid]||SPR.upper.assault; c2.drawImage((alt?g.alt:g.default)[angleToIdx(uA)], Math.round(ix-20+ox), Math.round(iy-28+oy)); };
function buildSoldierCaches() {
  const ol=[15,19,26,255], unsh=new Set(['AV2','AV3','AS2','MRR','MRH','MG1','MG2','HY2','HV1','HV2','RC1','RC2','RG1','RG2']);
  const KIT={
    assault:{boot:['AT0','AT1','AT2'],leg:['AO0','AO1','AO2'],body:['AO1','AO2','AO3'],trim:['AB0','AB1','AB2'],helm:['AO1','AO2','AO3'],hip:3,wide:4},
    medic:  {boot:['SJ0','SJ1','MW0'],leg:['MW0','MW1','MW2'],body:['MW1','MW2','MW3'],trim:['MW0','MW1','MW3'],helm:['MW1','MW2','MW3'],hip:3,wide:4},
    heavy:  {boot:['HS0','HS1','HS2'],leg:['HS0','HS2','HS3'],body:['HS1','HS2','HS3'],trim:['HY0','HY1','HY2'],helm:['HS2','HS3','HS4'],hip:4,wide:5},
    recon:  {boot:['RN0','RH0','RN2'],leg:['RH0','RN1','RN2'],body:['RN1','RN2','RN3'],trim:['RN0','RH1','RH2'],helm:['RH1','RH2','RN3'],hip:2,wide:3}
  };
  const mkLegs=(cid,pose)=>{
    const k=KIT[cid], step=[0,3,-3][pose], t=cid==='heavy'?2:1, arr=[];
    for (let z=0; z<=5; z++) {
      const v=mkVox(27,27);
      for (const s of [-1,1]) {
        const ox=s<0?step:-step, y=s*k.hip, cx=z>=4?Math.round(ox*0.4):ox;
        if (z<=1) { v.box(ox-2,y-t,ox+2+(z?0:1),y+t,k.boot[z]); v.set(ox+2,y,k.boot[2]); }
        else { v.box(cx-1,y-t,cx+1,y+t,k.leg[z===2?0:z===5?2:1]);
          if (z===3) v.box(cx+2,y-1,cx+2,y+1,cid==='medic'?'MRR':cid==='recon'?'RN3':k.trim[2]); }
      }
      if (z===5) v.box(-2,-k.hip-1,1,k.hip+1,k.leg[0]);
      arr.push(v);
    }
    return arr;
  };
  const mkUp=(cid,alt)=>{
    const k=KIT[cid], w=k.wide, hv=cid==='heavy', arr=[];
    for (let z=6; z<=(hv?17:18); z++) {
      const v=mkVox(27,27);
      if (z===6) {
        v.box(-3,-w,2,w,'SJ0'); v.box(3,-1,3,1,k.trim[2]);
        for (const s of [-1,1]) v.box(0,s*w-1,3,s*w+1,k.boot[1]);
      } else if (z<=10) {
        v.box(-3,-w,2,w,k.body[z===7?0:z===10?2:1]);
        if (z<=9) { v.box(3,1-w,3,w-1,k.body[z===9?1:0]); for (const y of [-2,0,2]) v.set(3,y,z===8?k.trim[1]:k.boot[0]); }
        for (const s of [-1,1]) { v.box(-1,s*(w+1),1,s*(w+1),k.boot[1]); v.box(2,s*(w+1),4,s*(w+1),k.body[0]); v.set(5,s*w,z>=9?'AT2':'AT0'); }
        if (cid==='assault') { v.box(-6,-3,-4,3,z===10?'AT2':'AT1'); v.box(-6,-1,-6,1,z===8?'AB1':'AT0'); }
        if (cid==='medic') { v.box(-7,-3,-4,3,z===10?'MG2':z===7?'MG0':'MG1');
          if (z===10) { v.box(-6,-2,-5,2,'MW3'); v.box(-7,0,-4,0,'MW3'); } else if (z===8) v.box(-7,-2,-7,2,'MW3'); else if (z===9||z===7) v.set(-7,0,'MW3'); }
        if (hv) { v.box(-6,-4,-4,4,z===10?'HS3':'HS0'); if (z===8) for (const y of [-3,3]) v.set(-6,y,'HV2'); }
        if (cid==='recon') { v.box(-5,-3,-4,3,z<=8?'RN0':'RH0'); if (z===9) v.set(-5,0,'RC1'); }
        if (z>=9) for (const s of [-1,1]) {
          const a=s*(w+1), b=s*(w+(hv?5:cid==='recon'?2:3)), lo=Math.min(a,b), hi=Math.max(a,b), top=z===10;
          v.box(top?-2:-3,lo,top?2:3,hi,k.trim[top?1:0]);
          if (top) { v.box(-1,lo,1,hi,k.trim[2]); v.box(-2,b,2,b,k.trim[0]); }
          if (cid==='medic' && s>0) { if (top) { v.box(-1,a+1,1,a+1,'MRR'); v.box(0,a,0,b,'MRR'); } }
          if (hv && z===9) { v.set(3,a+s,'SJ0'); v.set(3,a+s*3,'SJ0'); }
        }
        if (hv && z===10) for (const s of [-1,1]) v.box(-3,s*7-1,1,s*7+1,'HY2');
      } else if (z===11) {
        const c=cid==='assault'?'AS1':cid==='medic'?'MRR':hv?'HY1':'RC0';
        v.ell(0,0,3.6,hv?5:4,c); if (cid==='assault') v.box(-4,-2,-3,2,'AS2');
      } else if (cid==='recon') {
        const t=z-12, r=[3.6,4.3,4.4,4.0,3.1,2.0,1.0][t];
        v.ell(-0.5-(t>3?t-3:0),0,r,r*0.95,t<=1?'RH0':t>=4?'RH2':'RH1');
        if (t>=1&&t<=3) { v.box(1,-3,3,3,'RN0'); if (t===2) for (const s of [-1,1]) { v.box(3,s*2-(s>0?1:0),5,s*2+(s<0?1:0),'RC1'); v.box(5,s*2,6,s*2,'RC2'); } }
        if (t===3) v.box(2,-3,4,3,'RH2');
        if (alt&&t===0) v.box(3,-1,3,1,'RC1');
      } else {
        const t=z-12, r=(hv?[3.8,4.4,4.6,4.5,4.2,3.3]:[3.2,3.9,4.1,4.0,3.4,2.4,1.3])[t]||1.2;
        v.ell(0,0,r,r,k.helm[t<=1?0:t>=4?2:1]);
        if (cid==='assault') { if (t===0) v.box(1,-2,3,2,'S');
          if (t===2||t===3) { v.box(2,-3,4,3,t===3?'AV3':'AV2'); v.set(4,0,'AV1'); }
          if (t===4) v.box(3,-3,4,3,'AB1'); for (const s of [-1,1]) if (t>=1&&t<=2) v.box(-1,s*4,1,s*4,'AB0');
          if (t>=5) v.box(-2,0,2,0,alt?'AB2':'AB1'); }
        if (cid==='medic') { if (t===0) v.box(1,-2,3,2,'S'); if (t===2) v.box(2,-3,4,3,'MV1'); if (t===3) v.box(2,-3,4,3,'MW0');
          if (t===3) for (const s of [-1,1]) { v.box(-1,s*4,1,s*4,'MRR'); }
          if (t===2||t===4) for (const s of [-1,1]) v.set(0,s*(t===4?3:4),'MRR');
          if (t>=4) { v.box(-2,0,2,0,'MRR'); v.box(0,-2,0,2,'MRR'); } }
        if (hv) { if (t>=1&&t<=3) v.box(3,-4,5,4,'HS0'); if (t===2) { v.box(4,-3,5,3,'HV2'); v.box(6,-2,6,2,'HV2'); }
          if (t===4) v.box(2,-4,5,4,'HS4'); if (t>=5) v.box(-3,0,3,0,alt?'HY2':'HY1');
          for (const s of [-1,1]) if (t>=1&&t<=3) v.box(-1,s*5,1,s*5,'HS2'); }
      }
      arr.push(v);
    }
    return arr;
  };
  const base={outline:ol,unshadedKeys:unsh,canvasSize:40,baseY:28,sliceH:0.56,subSteps:2,tightBounds:true,totalNormSteps:40,rim:true};
  const lOpts={...base,zStart:0}, uOpts={...base,zStart:12};
  for (const cid of ['assault','medic','heavy','recon']) {
    const legs=[0,1,2].map(p=>mkLegs(cid,p)), u0=mkUp(cid,false), u1=mkUp(cid,true);
    const lOut=[], a0=[], a1=[];
    for (let i=0; i<C.ANGLE_STEPS; i++) {
      const a=(i/C.ANGLE_STEPS)*Math.PI*2;
      lOut.push(legs.map(l=>stackSprite(l,a,lOpts)));
      a0.push(stackSprite(u0,a,uOpts)); a1.push(stackSprite(u1,a,uOpts));
    }
    SPR.lower.soldierByClass[cid]=lOut; SPR.upper[cid].default=a0; SPR.upper[cid].alt=a1;
  }
  SPR.lower.soldier = SPR.lower.soldierByClass.assault;
}
function zombieLegs(pose, big) {
  const step=[0,3,-3][pose], hip=big?5:2, t=big?2:1, arr=[];
  for (let z=0; z<=5; z++) {
    const v=mkVox(29,29);
    for (const s of [-1,1]) {
      const ox=s<0?step:-step, y=s*hip, cx=z>=3?Math.round(ox*0.4):ox;
      if (z<=1) v.box(ox-t,y-t,ox+t+1,y+t,z?'ZD':'SJ0');
      else { v.box(cx-t,y-t+1,cx+t-1,y+t,big?(z>3?'T2':'T1'):(z>3?'ZC':'H1')); if (z===2&&s>0) v.set(cx+t,y,'TB'); }
    }
    if (z>=4) v.box(-2,-hip,1,hip,big?'T1':'H1');
    arr.push(v);
  }
  return arr;
}
function zombieUpper(type, pose=0) {
  const Z=['Z1','Z2','Z3'], cloth=['H1','ZC','H3'];
  const [sk,cl]={walker:[Z,cloth],walker_kevlar:[Z,['H1','H2','H3']],runner:[['B2','RN','T3'],['B1','ZB','B3']],runner_kevlar:[['B2','RN','T3'],['H1','H2','H3']],
    spitter:[['Q1','Z2','Z3'],['H1','ZC','Q2']],phalanx:[Z,['H1','H2','H3']],breacher:[Z,['B1','BR','B3']],commander:[Z,['P1','P2','P3']],
    leaper:[['B2','RN','T3'],['S1','S2','S3']],spawner:[['Q1','Q2','Q3'],['H1','Q1','Q2']]}[type];
  const w=type.startsWith('runner')||type==='leaper'?4:5, lean=(type.startsWith('runner')||type==='leaper'?2:1)+(pose===2?2:pose===1?-1:0), arr=[];
  for (let z=5; z<=15; z++) {
    const v=mkVox(29,29);
    if (z<=9) {
      const f=z>=8?lean:0;
      v.box(f-2,-w,f+2,w,cl[z===5?0:z===9?2:1]);
      if (z===5) { v.box(-2,-2,2,-1,null); v.set(2,2,sk[0]); }
      if (z===6||z===8) { v.box(f+2,1,f+2,w-1,'TB'); }
      if (z===7) v.box(f+2,1,f+2,w-1,'ZB');
      if (z===9) { v.box(f-1,-w,f+1,1-w,sk[2]); v.set(f,1-w,'TB'); }
    }
    if (z===9) v.box(lean-3,-w-1,lean+1,w+1,cl[2]);
    for (const s of [-1,1]) { const y=s*(w+1);
      if (pose===1) { if (z===8||z===9) v.box(-1,y,2,y+s,cl[1]); if (z>=10&&z<=13) v.box(1,y+s,3,y+s,sk[z>11?2:0]); if (z===14) { v.set(3,y+s,'TB'); v.set(4,y+s,'TB'); } }
      else if (z===8||z===9) { const in_=pose===2?y-s*2:y, far=pose===2?11:8; v.box(0,y,3,y,cl[z===9?1:0]); v.box(4,in_,far,in_,sk[z===9?2:0]); if (z===9) v.box(far,in_-s,far+1,in_,pose===2?'TB':sk[1]); }
    }
    if (z>=10) { const t=z-10, r=[2,3.1,3.5,3.4,2.6,1.4][t]; v.ell(lean+1,0,r,r,sk[t<=1?0:t>=4?2:1]);
      if (t===2) for (const y of [-2,2]) v.box(lean+3,y,lean+4,y,type.startsWith('runner')?'BG':type==='spitter'||type==='spawner'?'SG':'TE');
      if (t===1) { v.box(lean+3,-1,lean+4,1,'B1'); v.set(lean+4,0,'TB'); } }
    if (type.endsWith('kevlar')) { if (z>=6&&z<=9) v.box(z>=8?lean+2:2,1-w,z>=8?lean+3:3,w-1,z===9?'H3':'H2');
      if (z>=12) v.ell(lean+0.5,0,z===15?2:3.6,z===15?2:3.6,z===12?'H1':z>=14?'H3':'H2'); if (z===12) v.box(lean+3,-3,lean+4,3,'AV1'); }
    if (type==='spitter'||type==='spawner') { const big=type==='spawner';
      if (z>=7&&z<=(big?12:11)) for (const [y,x] of big?[[-3,-4],[3,-4],[0,-5]]:[[-2,-3],[2,-4]]) v.ell(x,y,z>=11?1:2,z>=11?1:2,z>=10?'SG':z>=9?'SP':'Q1');
      if (z===10) v.box(lean+4,0,lean+5,0,'SG'); }
    if (type==='phalanx' && z>=4) { if (z<=13) { v.box(9,-6,10,6,z===13||z===5?'H3':'H2'); if (z===11) v.box(10,-4,10,4,'AV2'); if (z===8) v.box(10,-6,10,6,'MHY'); }
      if (z>=13) v.ell(2,0,z===15?2:3.6,z===15?2:3.6,z===13?'H1':'H3'); if (z===12) v.box(4,-3,5,3,'TE'); }
    if (type==='breacher' && z>=6&&z<=11) { v.box(-6,-3,-3,3,z===11?'H1':z===7||z===10?'BY':'BR'); if (z===11) { v.set(-5,-2,'BG'); v.set(-5,2,'BG'); }
      if (z===8) { v.box(3,-3,3,3,'BG'); v.set(3,0,'BY'); } }
    if (type==='commander') { if (z===15) { v.ell(lean+1,0,3,3,'GL'); v.ell(lean+1,0,1.5,1.5,sk[2]); for (const y of [-3,0,3]) v.set(lean+1,y,'BY'); }
      if (z===9) for (const s of [-1,1]) v.box(-1,s*5,1,s*5,'GL'); if (z>=5&&z<=9) v.box(-4,-3,-3,3,z===9?'P3':'P1'); }
    if (type==='leaper' && z>=9&&z<=12) v.box(-3-(z-9),0,-2,0,'TB');
    arr.push(v);
  }
  return [0,1,1,2,3,3,4,5,6,7,8,8,9,10].map(i=>arr[i]);
}
function tankUpper() {
  const arr=[];
  for (let z=6; z<=20; z++) {
    const v=mkVox(29,29);
    if (z<=15) { const hump=z>=11, r=z<=8?4:5.5; v.ell(hump?0:-1,0,r,z<=8?5:z>=15?5:7.5,z<=8?'T1':z>=14?'T3':'T2');
      if (z===8||z===10) v.box(z===10?4:3,1,z===10?5:4,4,'TB');
      if (z>=12) v.ell(-3,0,3.5,4.5,z===15?'T3':'T1');
      if (z===15) for (const y of [-3,0,3]) v.box(-4,y,-3,y,'TB'); }
    if (z>=8&&z<=13) for (const s of [-1,1]) { v.box(0,s*9-1,4,s*9+1,z>=12?'T3':'T2'); v.box(4,s*9-1,8,s*9+1,z>=11?'T2':'T1');
      if (z<=11) v.box(8,s*9-2,11,s*9+2,z===11?'T3':'T1'); }
    if (z>=13) { const r=[2.5,3,3.2,3,2.6,2,1.2,1][z-13]; v.ell(5,0,r,r,z>=18?'T3':'T2'); if (z===16) for (const y of [-2,2]) v.box(7,y,8,y,'TE'); if (z===14) v.box(7,-1,8,1,'TB'); }
    arr.push(v);
  }
  return arr;
}
function buildMechCaches() {
  const mechOl=[15,19,26,255], mechUnshaded=new Set(['MHY','MVO','MVH','MRW','MRP','MBC','MDK','DGO','DWH','DCY','DSL','GUNH']), legLayers=[];
  for (let z=0; z<19; z++) {
    const v=mkVox(16,12);
    if (z<=1){v.box(-4,-3,-1,3,'MS0');v.box(-1,-4,2,4,'MS1');v.box(3,-4,5,-3,z===0?'MS2':'MS1');v.box(3,-1,6,1,z===0?'MS3':'MS2');v.box(3,3,5,4,z===0?'MS2':'MS1');v.set(5,-3,'MS3');v.set(6,0,'MS4');v.set(5,3,'MS3');}
    else if (z<=3){v.box(-3,-3,3,3,'MS1');v.box(3,-2,4,2,'MS2');v.box(4,-1,4,1,'MS3');}
    else if (z<=9){v.box(-3,-3,3,3,'MS1');v.box(1,-3,3,3,'MS2');v.box(3,-2,3,2,z%2===0?'MS3':'MS4');v.box(-4,-2,-4,2,'MDK');v.box(-4,-1,-4,1,'MS0');}
    else if (z<=12){v.box(-3,-3,3,3,'MS1');v.box(3,-3,4,3,'MS2');v.box(4,-2,4,2,'MS4');v.set(-3,-3,'MDK');v.set(-3,3,'MDK');}
    else{v.box(-4,-3,3,3,z>=17?'MS2':'MS1');v.box(1,-3,3,3,'MS2');v.box(3,-2,3,2,'MS3');v.box(-4,-2,-4,2,'MDK');v.box(-2,-3,1,-3,'MS0');v.box(-2,3,1,3,'MS0');}
    legLayers.push(v);
  }
  const pelvisLayers=[];
  for (let z=16; z<23; z++) {
    const v=mkVox(16,26);
    if (z<=19){v.box(-3,-11,3,11,'MDK');v.box(-2,-10,2,10,'MS0');v.box(-2,-12,2,-10,'MS2');v.box(-2,10,2,12,'MS2');v.box(-1,-12,1,-12,'MS3');v.box(-1,12,1,12,'MS3');}
    v.box(-5,-6,5,6,z>=21?'MS2':'MS1');v.box(5,-4,6,4,'MS2');v.box(6,-3,6,3,z>=20?'MS3':'MS2');v.box(-6,-4,-5,4,'MS0');
    pelvisLayers.push(v);
  }
  const mkUpperLayers=siloOpen=>{
    const arr=[];
    for (let z=22; z<=50; z++) {
      const v=mkVox(24,42);
      if (z<=24){v.box(-5,-7,5,7,'MDK');v.box(-4,-6,4,6,'MS0');v.box(4,-5,5,5,'MS1');}
      if (z>=25&&z<=34){const hw=Math.min(11,6+Math.floor((z-25)*0.6));v.box(-7,-hw,7,hw,z>=32?'MS2':'MS1');v.box(6,-hw+1,8,hw-1,z>=31?'MS3':'MS2');v.box(9,-Math.max(3,hw-3),9,Math.max(3,hw-3),'MS4');if(z>=26&&z<=33)v.set(9,0,'MDK');if(z===28||z===29){v.set(9,-4,'MBC');v.set(9,4,'MBC');}}
      if (z>=25&&z<=38){v.box(-10,-7,-6,7,z>=36?'MS2':z>=29?'MS1':'MS0');v.box(-10,-6,-9,6,z>=37?'MS3':'MS0');v.box(-10,-1,-10,1,'MDK');if(z>=36&&z<=38){v.box(-9,-5,-7,-3,'MS3');v.box(-9,3,-7,5,'MS3');}if(z>=27&&z<=33){v.box(-10,-5,-10,-3,z===30?'MVH':'MVO');v.box(-10,3,-10,5,z===30?'MVH':'MVO');}}
      if (z>=29&&z<=40)for(const s of [-1,1]){const y0=s<0?-19:11,y1=s<0?-11:19;v.box(-7,y0,7,y1,z>=38?'MS2':'MS1');if(z>=39)v.box(-6,y0+1,6,y1-1,'MS3');if(z===40)v.box(-4,y0+2,4,y1-2,'MS4');if(z>=30&&z<=38){for(let yy=y0+1;yy<=y1-1;yy++)v.set(7,yy,((z+Math.abs(yy))%4<2)?'MHY':'MDK');const oy=s<0?-19:19;for(let xx=-5;xx<=5;xx++)v.set(xx,oy,((z+xx+10)%4<2)?'MHY':'MDK');}}
      if (z>=35&&z<=41){v.box(-6,-6,3,6,z>=40?'MS2':'MS1');v.box(-5,-5,4,5,'MDK');}
      if (z>=36&&z<=42){v.box(-4,-4,5,4,z>=41?'MS3':'MS2');v.box(5,-3,6,3,'MS1');if(z===42)v.box(-3,-3,4,3,'MS4');if(z>=37&&z<=41)v.box(6,-3,6,3,'MDK');if(z>=37&&z<=39)v.set(6,0,z===38?'MVH':'MVO');if(z===40||z===41){v.box(6,-3,6,3,'MVO');v.box(6,-2,6,2,'MVH');}}
      if (z>=41&&z<=(siloOpen?50:48))for(const s of [-1,1]){const y0=s<0?-16:8,y1=s<0?-8:16;if(z<=47){v.box(-6,y0,5,y1,z>=46?'MR2':z>=43?'MR1':'MR0');v.box(-7,y0+1,-5,y1-1,'MS1');if(z>=42&&z<=46)v.box(5,y0+1,5,y1-1,'MDK');if(z===43||z===45)for(const wy of [y0+2,y0+4,y0+6]){v.set(5,wy,siloOpen?'MVH':'MRW');if(siloOpen)v.set(6,wy,'MRW');}}else{if(siloOpen)v.box(-6,y0,-1,y1,'MR2');else v.box(-5,y0+1,4,y1-1,'MR2');}}
      arr.push(v);
    }
    return arr;
  };
  const upperClosed=mkUpperLayers(false), upperOpen=mkUpperLayers(true);
  const armLayers=[];
  for(let z=0;z<18;z++){
    const v=mkVox(48,16);
    if(z<7){v.box(-8,-4,2,3,z<2?'MDK':'MS0');v.box(-6,-3,1,2,z<3?'MS1':'MS2');}
    if(z>=3&&z<=13){v.box(0,-4,5,3,z<7?'MS1':'MS2');v.box(2,-3,6,2,z<8?'MS2':'MS3');}
    if(z>=4&&z<=10){const m=z<7?'GUNM':'GUNH';v.box(4,-5,19,-3,m);v.box(4,0,19,2,m);v.box(5,-4,18,-4,'GUNH');v.box(5,1,18,1,'GUNH');v.box(18,-5,20,-3,'MDK');v.box(18,0,20,2,'MDK');}
    if(z>=11&&z<=14){v.box(8,-3,12,0,'MDK');v.box(15,-3,17,0,'MDK');}
    if(z>=14){v.box(-3,-4,1,3,'MS3');v.box(1,-3,3,2,'DGO');}
    armLayers.push(v);
  }
  const droneLayers=[];
  for(let z=0;z<11;z++){
    const v=mkVox(24,14);
    if(z<7){v.box(-6,-4,5,4,z<2?'DSL':'DWH');v.box(-4,-3,4,3,z<3?'DWH':'MS3');v.box(-1,-5,1,5,z<2?'DSL':'DGO');}
    if(z>=2&&z<9){v.box(4,-3,9,3,z<5?'DWH':'MS2');v.box(8,-2,11,2,'DRK');}
    if(z>=5){v.box(8,-1,10,1,'DCY');v.box(-2,-6,0,6,'DGO');}
    if(z>=8){v.box(-3,-2,3,2,'DRK');v.box(-2,-1,2,1,'DCY');}
    droneLayers.push(v);
  }
  const gatCv=bakeGrid(['.12232..................','01bb231.223322.23k3k3k3.','01bb22k3344333k3k3k3k3k.','012332k2233222.23k3k3k3.','01bb22k3344333k3k3k3k3k.','01bb231.223322.23k3k3k3.','.12232..................'],{'0':'#2b3542','1':'#4a5868','2':'#6c7e93','3':'#95a8bd','4':'#b8cbe0','k':'#0f131a','b':'#d9a438'});
  const gatFlash=document.createElement('canvas'); gatFlash.width=gatCv.width; gatFlash.height=gatCv.height;
  const gfc=gatFlash.getContext('2d'); gfc.imageSmoothingEnabled=false; gfc.drawImage(gatCv,0,0); gfc.globalCompositeOperation='source-in'; gfc.fillStyle='#fff8eb'; gfc.fillRect(0,0,gatFlash.width,gatFlash.height);
  SPR.mech.wreck=bakeGrid(['.............01122332210..............','............0122kkoeek210.............','.....yyyy..0122kkoeee2210...01rr20....','....ykyk10.01222kkwwk2210..01rwrr20...','...01223210.0112kkkk1110..01rwwr10...','..012332210..0122332210...001rr100...','.012kk22110..01ykykyky0..0kk23k2k2k..','.0122332110.01222kk2210.01kk23k2k2k..','..00112200..0122332210...001221000...','0122210.....011222210...01223210.....','0123210.012210.0000....01233210......','012k10..0123210......012kk210.......','.0110...012210.......0112210........','..00.....0000.........00000.........'],{'0':'#2b3542','1':'#4a5868','2':'#6c7e93','3':'#95a8bd','k':'#1c2833','y':'#f1c40f','o':'#ff9900','e':'#ffe066','r':'#c93832','w':'#ff3b30'});
  SPR.mech.gatling=gatCv; SPR.mech.gatlingFlash=gatFlash;
  const bOpts={outline:mechOl,unshadedKeys:mechUnshaded,sliceH:0.5,subSteps:2,tightBounds:true,flatShade:true,totalNormSteps:100};
  for (let i=0; i<C.ANGLE_STEPS; i++) {
    const a=(i/C.ANGLE_STEPS)*Math.PI*2;
    SPR.mech.leg.push(stackSprite(legLayers,a,{...bOpts,canvasSize:36,zStart:0,baseY:27}));
    SPR.mech.legFlash.push(stackSprite(legLayers,a,{...bOpts,canvasSize:36,zStart:0,baseY:27,whiteFlash:true}));
    SPR.mech.pelvis.push(stackSprite(pelvisLayers,a,{...bOpts,canvasSize:46,zStart:32,baseY:38}));
    SPR.mech.pelvisFlash.push(stackSprite(pelvisLayers,a,{...bOpts,canvasSize:46,zStart:32,baseY:38,whiteFlash:true}));
    SPR.mech.upperClosed.push(stackSprite(upperClosed,a,{...bOpts,canvasSize:80,zStart:44,baseY:70}));
    SPR.mech.upperClosedFlash.push(stackSprite(upperClosed,a,{...bOpts,canvasSize:80,zStart:44,baseY:70,whiteFlash:true}));
    SPR.mech.upperOpen.push(stackSprite(upperOpen,a,{...bOpts,canvasSize:80,zStart:44,baseY:70}));
    SPR.mech.upperOpenFlash.push(stackSprite(upperOpen,a,{...bOpts,canvasSize:80,zStart:44,baseY:70,whiteFlash:true}));
    SPR.mech.arm.push(stackSprite(armLayers,a,{...bOpts,canvasSize:48,zStart:0,baseY:25,totalNormSteps:36}));
    SPR.mech.drone.push(stackSprite(droneLayers,a,{...bOpts,canvasSize:32,zStart:0,baseY:18,totalNormSteps:22}));
  }
}
function buildCaches() {
  const bL=bv([['............','..KKKK......','..KKKK......','............','............','............','............','..KKKK......','..KKKK......','............','............','............'],['............','..BBBB......','..BBBB......','............','............','............','............','..BBBB......','..BBBB......','............','............','............'],['............','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','............','............','............'],['............','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','............','............','............']],{K:'B1',B:'B2'});
  const mkB=(c1,c2,c3,g,e)=>bv([['................','................','...BBBBBBBBBB...','...BGGGBBBBBB...','...BBBBBBBBBB...','...BBBBBBGGGB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','................','................'],['................','..BBBBBBBBBBBB..','..B2222222222B..','..B22GG222222B..','..B2222222222B..','..B222222GG22B..','..B2222222222B..','..B2222222222B..','..B2222222222B..','..BBBBBBBBBBBB..','................','................'],['................','.B2222222222222.','.B22222222222222','.B22222GG222222.','.B222222222222GG','................','................','.B222222222222GG','.B22222GG222222.','.B22222222222222','.B2222222222222.','................'],['................','.B22332222222GG.','.B223322222222GG','.B222222222222..','.B222222222222GG','................','................','.B222222222222GG','.B222222222222..','.B223322222222GG','.B22332222222GG.','................'],['................','..BB22222222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB22222222BB..','................','................','................'],['................','....BBBBBBBB....','....B2222222....','....B2333EEE....','....B2333222....','....B2333222....','....B2333EEE....','....B2222222....','....BBBBBBBB....','................','................','................'],['................','.....B22222.....','....B233332.....','....B23GG32.....','....B233332.....','....B233332.....','....B23GG32.....','....B233332.....','.....B22222.....','................','................','................'],['................','......B333......','.....B3GG3B.....','.....B3333B.....','.....B3333B.....','.....B3333B.....','.....B3GG3B.....','......B333......','................','................','................','................']],{B:c1,'2':c2,'3':c3,G:g,E:e});
  const bV={mini_juggernaut:mkB('T1','T2','T3','TB','TE'),mini_weaver:mkB('Q1','Q2','Q3','SG','SG'),boss_brute:mkB('B1','B2','B3','BG','TE'),boss_queen:mkB('Q1','Q2','Q3','SG','SG'),boss_stalker:mkB('S1','S2','S3','TE','TE'),boss_overlord:mkB('K','B2','Y','Y','TE'),boss_goliath:mkB('H1','H2','H3','V','TE'),boss_archon:mkB('P1','P2','P3','Y','TE')};
  const tb=bv([['K........K','.K......K.','..K....K..','...KKKK...','...KKKK...','..K....K..','.K......K.','K........K'],['..........','..G....G..','..G....G..','...GGGG...','...GGGG...','..G....G..','..G....G..','..........'],['..........','..........','...KKKK...','...KLLK...','...KLLK...','...KKKK...','..........','..........']],{K:'K',G:'G',L:'L'});
  const th=bv([['............','............','...GGGGGG...','...GLLLLGGGG','...GLLLLGGGG','...GGGGGG...','............','............'],['............','............','...KKKKKK...','...KGGGGK...','...KGGEEK...','...KKKKKK...','............','............'],['............','............','....GGGG....','....GLLG....','....GEEG....','....GGGG....','............','............']],{K:'K',G:'G',L:'L',E:'E'});
  const thMk2=bv([['............','..MMMMMMMM..','..MAAMMAAMGG','..MKKMMAAMGG','..MKKMMAAMGG','..MAAMMAAMGG','..MMMMMMMM..','............'],['............','..KKKKKKKK..','..KLLKKLLKGG','..KLGKKGLKGG','..KLGKKGLKGG','..KLLKKLLKGG','..KKKKKKKK..','............'],['............','...KKKKKK...','...KGGGGK...','...KGVVGK...','...KGVVGK...','...KGGGGK...','...KKKKKK...','............']],{K:'K',M:'MK1',A:'MK2',G:'MKG',L:'L',V:'V'});
  const medL=bv([['..KKKKKK..','.KGGGGGGK.','KGGWWWWGGK','KGWWRRWWGK','KGWWRRWWGK','KGGWWWWGGK','.KGGGGGGK.','..KKKKKK..'],['..........','..GGGGGG..','.GWWWWWWG.','.GWWRRWWG.','.GWWRRWWG.','.GWWWWWWG.','..GGGGGG..','..........'],['..........','..........','...EEEE...','...EWWE...','...EWWE...','...EEEE...','..........','..........']],{K:'K',G:'G',W:'W',R:'R',E:'E'});
  const barL=bv([['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..RRRR..','.RYYYYR.','RYYYYYYR','RYYYYYYR','RYYYYYYR','RYYYYYYR','.RYYYYR.','..RRRR..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..GGGG..','.GRRRRG.','GRRRRRRG','GRRRRRRG','GRRRRRRG','GRRRRRRG','.GRRRRG.','..GGGG..']],{K:'K',R:'BR',Y:'BY',G:'G'});
  const crtL=bv([['KKKKKKKKKK','KGGGGGGGGK','KGYYYYYYGK','KGYYYYYYGK','KGYYYYYYGK','KGGGGGGGGK','KKKKKKKKKK'],['KKKKKKKKKK','KGGGGGGGGK','KGYVVVVYGK','KGYVVVVYGK','KGYVVVVYGK','KGGGGGGGGK','KKKKKKKKKK'],['.KKKKKKKK.','.KLLLLLLK.','.KLWWWWLK.','.KLWWWWLK.','.KLWWWWLK.','.KLLLLLLK.','.KKKKKKKK.']],{K:'K',G:'G',Y:'BY',V:'V',L:'L',W:'W'});
  const gcL=bv([['KKKKKKKKKKKK','KGGGGGGGGGGK','KGYGGGGGGYGK','KGGGGLLGGGGK','KGGGGGGGGGGK','KKKKKKKKKKKK'],['KKKKKKKKKKKK','KYYGGGGGGYYK','KGGLLLLLLGGK','KGGWWGGWWGGK','KYYGGGGGGYYK','KKKKKKKKKKKK'],['KGGGGGGGGGGK','KWWYYYYYYWWK','KYYGGWWGGYYK','KYYGGWWGGYYK','KWWYYYYYYWWK','KGGGGGGGGGGK'],['KKKKKKKKKKKK','KWWYYWWYYWWK','KWWWWWWWWWWK','KWWWWWWWWWWK','KWWYYWWYYWWK','KKKKKKKKKKKK']],{K:'K',G:'GL',Y:'BY',L:'M',W:'W'});
  const ocL=bv([['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLLLLLLLLLLGK','KGGGGGGGGGGGGK','KKKKKKKKKKKKKK'],['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLVVVVVVVVLGK','KGLVVWWWWVVLGK','KKKKKKKKKKKKKK'],['.KKKKKKKKKKKK.','.KGGGGGGGGGGK.','.KGVVVVVVVVGK.','.KLLLLLLLLLLK.','.KKKKKKKKKKKK.'],['..KKKKKKKKKK..','..KGGGGGGGGK..','..KGVVVVVVGK..','..KKKKKKKKKK..','..............']],{K:'K',G:'G',L:'L',V:'V',W:'W'});
  const brzL=bv([['..KKKKKK..','.KGGGGGGK.','KGGGGGGGGK','KGGGGGGGGK','.KGGGGGGK.','..KKKKKK..'],['..KKKKKK..','.KGGGGGGK.','KGGKKKKGGK','KGGKKKKGGK','.KGGGGGGK.','..KKKKKK..'],['...KKKK...','..KLLLLK..','.KLKKKKLK.','.KLKKKKLK.','..KLLLLK..','...KKKK...']],{K:'K',G:'G',L:'L'});
  const cndL=bv([['..KKKK..','.KGGGGK.','KGWWWWGK','.KGGGGK.','..KKKK..'],['........','..WWWW..','.WWWWWW.','..WWWW..','........'],['........','...WW...','..WWWW..','...WW...','........']],{K:'K',G:'G',W:'W'});
  const coinL=bv([['.GGGG.','GGGGGG','GGYYGG','GGGGGG','.GGGG.'],['.YYYY.','YYGGYY','YYWWYY','YYGGYY','.YYYY.']],{G:'GL',Y:'BY',W:'W'});
  const zV={}; for (const k of ['walker','walker_kevlar','runner','runner_kevlar','spitter','phalanx','breacher','commander','leaper','spawner']) zV[k]=zombieUpper(k,0);
  const HEAVY14=new Set(['phalanx','commander']);
  const zPose={}; for (const k in zV) zPose[k]=[zombieUpper(k,1),zombieUpper(k,2)];
  const zLegs=[0,1,2].map(p=>zombieLegs(p,false)), tLegs=[0,1,2].map(p=>zombieLegs(p,true)), tU=tankUpper();
  const zGlow=new Set(['TE','SG','BG','BY','GL','MHY','AV2']);
  // Single source of truth baked sizes: regular=1.0x (40x40, 23-24px tall), heavy/tank=1.4x (64x64), spawner=1.5x (64x64)
  const zo=(size,old,z)=>({canvasSize:size,baseY:(old===32?23:old*0.72)+(size-old)*0.72,zStart:z,sliceH:0.56,totalNormSteps:32,outline:[15,19,26,255],unshadedKeys:zGlow,tightBounds:true,rim:true});
  const big14=z=>({...zo(64,28,z),scale:1.4});
  const big15=z=>({...zo(64,28,z),scale:1.5});
  for (let i=0; i<C.ANGLE_STEPS; i++) {
    const a=(i/C.ANGLE_STEPS)*Math.PI*2;
    SPR.lower.zombie.push(zLegs.map(l=>stackSprite(l,a,zo(40,28,0))));
    SPR.lower.heavy.push(zLegs.map(l=>stackSprite(l,a,big14(0))));
    SPR.lower.spawner.push(zLegs.map(l=>stackSprite(l,a,big15(0))));
    SPR.lower.tank.push(tLegs.map(l=>stackSprite(l,a,big14(0))));
    SPR.lower.boss.push([stackSprite(bL,a,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}),stackSprite(bL,a+0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}),stackSprite(bL,a-0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27})]);
    for(const [zk,ul] of Object.entries(zV)){
      const o=zk==='spawner'?big15(12):HEAVY14.has(zk)?big14(12):zo(40,28,12), u=SPR.upper[zk];
      const bake=l=>rimLight(stackSprite(l,a,o),RIM[zk],0.7);
      u.normal.push(bake(ul)); (u.wind||(u.wind=[])).push(bake(zPose[zk][0])); (u.bite||(u.bite=[])).push(bake(zPose[zk][1]));
      u.flash.push(rimLight(stackSprite(ul,a,{...o,whiteFlash:true}),[255,60,40],1));
    }
    const to=big14(12);SPR.upper.tank.normal.push(rimLight(stackSprite(tU,a,to),RIM.tank,0.7));SPR.upper.tank.flash.push(stackSprite(tU,a,{...to,whiteFlash:true}));
    for(const [bk,bl] of Object.entries(bV)){SPR.upper[bk].normal.push(stackSprite(bl,a,{canvasSize:36,zStart:8,totalNormSteps:28,baseY:27}));SPR.upper[bk].flash.push(stackSprite(bl,a,{canvasSize:36,zStart:8,totalNormSteps:28,baseY:27,whiteFlash:true}));}
    SPR.turretHead.push(stackSprite(th,a,{canvasSize:24,zStart:6,totalNormSteps:14,baseY:17}));
    SPR.turretMk2Head.push(stackSprite(thMk2,a,{canvasSize:26,zStart:6,totalNormSteps:16,baseY:18}));
  }
  SPR.turretBase=stackSprite(tb,0,{canvasSize:24,zStart:0,totalNormSteps:14,baseY:17});
  SPR.medStation=stackSprite(medL,0,{canvasSize:24,zStart:0,totalNormSteps:10,baseY:16});
  SPR.barrel=stackSprite(barL,0,{canvasSize:22,zStart:0,totalNormSteps:10,baseY:16});
  SPR.crate=stackSprite(crtL,0,{canvasSize:20,zStart:0,totalNormSteps:8,baseY:14});
  SPR.goldChest=stackSprite(gcL,0,{canvasSize:22,zStart:0,totalNormSteps:10,baseY:16});
  SPR.overclock=stackSprite(ocL,0,{canvasSize:28,zStart:0,totalNormSteps:12,baseY:20});
  SPR.brazier=stackSprite(brzL,0,{canvasSize:20,zStart:0,totalNormSteps:8,baseY:14});
  SPR.candle=stackSprite(cndL,0,{canvasSize:14,zStart:0,totalNormSteps:6,baseY:10});
  SPR.coin=stackSprite(coinL,0,{canvasSize:12,zStart:0,totalNormSteps:4,baseY:8});
  buildSoldierCaches(); buildMechCaches();
  if (DS.gfx && DS.gfx.buildArachnidCaches) DS.gfx.buildArachnidCaches();
}
function drawArticulatedMech(c2,cx,cy,vA,mA,wP,mv,rL,rR,fL,fR,sO,sc=1,hF=false,dropOff=0,armAngleL=vA,armAngleR=vA,barrelPhase=0) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(cx),Math.round(cy+dropOff));if(sc!==1)c2.scale(sc,sc);
  const li=angleToIdx(mA),ti=angleToIdx(vA),lfX=Math.cos(mA),lfY=Math.sin(mA),lpX=-lfY,lpY=lfX,ss=Math.sin(wP),amp=mv?5.8:0;
  const liftL=mv?Math.max(0,Math.cos(wP))*3:0,liftR=mv?Math.max(0,-Math.cos(wP))*3:0,bob=mv?Math.abs(ss)*1.4:0;
  const lX=-lpX*9+lfX*(ss*amp),lY=(-lpY*9+lfY*(ss*amp))*C.Y_SQUASH,rX=lpX*9-lfX*(ss*amp),rY=(lpY*9-lfY*(ss*amp))*C.Y_SQUASH;
  const legS=(hF?SPR.mech.legFlash:SPR.mech.leg)[li],pelS=(hF?SPR.mech.pelvisFlash:SPR.mech.pelvis)[li];
  [{sy:lY,d:()=>c2.drawImage(legS,Math.round(lX-18),Math.round(lY-27-liftL))},{sy:0,d:()=>c2.drawImage(pelS,-23,Math.round(-38-bob*0.5))},{sy:rY,d:()=>c2.drawImage(legS,Math.round(rX-18),Math.round(rY-27-liftR))}].sort((a,b)=>a.sy-b.sy).forEach(p=>p.d());
  const upA=sO?(hF?SPR.mech.upperOpenFlash:SPR.mech.upperOpen):(hF?SPR.mech.upperClosedFlash:SPR.mech.upperClosed),tpX=-Math.sin(vA),tpY=Math.cos(vA);
  const mechZ=22/C.Z_SCALE,dG=(side,rec,ft,armAngle)=>{const fX=Math.cos(vA),fY=Math.sin(vA)*C.Y_SQUASH,sX=-Math.sin(vA),sY=Math.cos(vA)*C.Y_SQUASH,tY=-mechZ-bob,ax=Math.round(sX*14.5*side+fX*(2-rec)),ay=Math.round(tY-1+sY*14.5*side+fY*(2-rec)),arm=SPR.mech.arm[angleToIdx(armAngle)];c2.save();c2.translate(ax,ay);c2.drawImage(arm,-24,-25);if(ft>0){const spin=Math.floor(barrelPhase*32)%2,lane=spin?1:-4,mx=Math.round(Math.cos(armAngle)*20-Math.sin(armAngle)*lane),my=Math.round((Math.sin(armAngle)*20+Math.cos(armAngle)*lane)*C.Y_SQUASH);c2.fillStyle='#f59e0b';c2.fillRect(mx-1,my,3,1);c2.fillStyle='#e2e8f0';c2.fillRect(mx+1,my-1,2,1);}c2.restore();};
  [{sy:-tpY*14.5,d:()=>dG(-1,rL,fL,armAngleL)},{sy:0,d:()=>c2.drawImage(upA[ti],-40,Math.round(-70-bob))},{sy:tpY*14.5,d:()=>dG(1,rR,fR,armAngleR)}].sort((a,b)=>a.sy-b.sy).forEach(p=>p.d());
  c2.restore();
}
function drawDroneCannon(c2,cx,cy,angle,phase=0,flash=0) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(cx),Math.round(cy));
  const pulse=Math.sin(phase*11)>0,spin=Math.floor(phase*18)%2;
  c2.save();c2.globalAlpha=0.22+(pulse?0.18:0);c2.fillStyle='#38bdf8';c2.fillRect(-5,9,10,4);c2.restore();
  c2.drawImage(SPR.mech.drone[angleToIdx(angle)],-16,-18);
  c2.fillStyle='#0f131a';c2.fillRect(-10,-13,20,4);c2.fillStyle='#facc15';c2.fillRect(-9,-12,18,2);
  c2.fillStyle='#0f131a';if(spin)c2.fillRect(-2,-15,4,8);else c2.fillRect(-9,-15,18,4);
  c2.fillStyle=spin?'#e2e8f0':'#38bdf8';if(spin)c2.fillRect(-1,-14,2,6);else c2.fillRect(-7,-14,14,2);
  c2.fillStyle='#38bdf8';c2.fillRect(-2,3,4,3);c2.fillStyle='#e2e8f0';c2.fillRect(-1,4,2,1);
  if(flash>0){const fx=Math.round(Math.cos(angle)*11),fy=Math.round(Math.sin(angle)*11*C.Y_SQUASH);c2.fillStyle='#0f131a';c2.fillRect(fx-3,fy-3,7,6);c2.fillStyle=flash>0.035?'#fff3a6':'#ff9900';c2.fillRect(fx-2,fy-2,5,4);c2.fillStyle='#ffffff';c2.fillRect(fx,fy-1,2,2);}
  c2.restore();
}
function drawPlayerWeapon(c2,cx,cy,ang,wKey,kick=0,rel=false) {
  if(!DS.getWeaponSprite) return; const spr=DS.getWeaponSprite(wKey);
  c2.save();c2.translate(Math.round(cx-Math.cos(ang)*kick),Math.round(cy-Math.sin(ang)*kick*0.75));
  const fL=Math.cos(ang)<0; c2.rotate(ang+(rel?(fL?-0.58:0.58):0)); if(fL)c2.scale(1,-1);
  c2.drawImage(spr,-4,-5,22,11); c2.restore();
}
function drawPortrait(cv, classId) {
  if(!cv) return; const cid=DS.CLASSES[classId]?classId:'assault', c2=cv.getContext('2d'); c2.imageSmoothingEnabled=false; c2.clearRect(0,0,cv.width,cv.height);
  const g=c2.createRadialGradient(24,24,4,24,24,24); g.addColorStop(0,cid==='heavy'?'rgba(226,170,62,0.26)':cid==='recon'?'rgba(56,210,255,0.26)':cid==='medic'?'rgba(52,199,104,0.24)':'rgba(242,155,41,0.26)'); g.addColorStop(1,'rgba(10,14,20,0.95)'); c2.fillStyle=g; c2.fillRect(0,0,48,48);
  const ang=Math.PI*0.30; c2.save(); c2.translate(24,39); c2.scale(1.5,1.5);
  c2.fillStyle='rgba(0,0,0,0.45)'; c2.beginPath(); c2.ellipse(0,1,6.5,3,0,0,Math.PI*2); c2.fill();
  drawScreenScarf(c2,-Math.cos(ang)*3,-12.5,ang+Math.PI,cid,0.4,0.85,true);
  drawSoldierLower(c2,cid,0,0,ang,0,0); drawSoldierUpper(c2,cid,0,0,ang,false,0,0); drawVisorGlint(c2,0,0,ang,cid,0.14); c2.restore();
}
function drawTurntable(cv, classId, time) {
  if(!cv) return; const cid=DS.CLASSES[classId]?classId:'assault', c2=cv.getContext('2d'), w=cv.width, h=cv.height; c2.imageSmoothingEnabled=false; c2.clearRect(0,0,w,h);
  c2.fillStyle='#090e15'; c2.fillRect(0,0,w,h); c2.strokeStyle='rgba(56,210,255,0.09)'; c2.lineWidth=1;
  for(let x=0;x<w;x+=16){c2.beginPath();c2.moveTo(x,0);c2.lineTo(x,h);c2.stroke();} for(let y=0;y<h;y+=16){c2.beginPath();c2.moveTo(0,y);c2.lineTo(w,y);c2.stroke();}
  const ang=time*1.15, idx=angleToIdx(ang), pulse=0.6+Math.sin(time*3.5)*0.2;
  const pad=(px,py,rx,col)=>{c2.strokeStyle=col;c2.lineWidth=1.5;c2.beginPath();c2.ellipse(px,py,rx,rx*0.42,0,0,Math.PI*2);c2.stroke();c2.fillStyle='rgba(0,0,0,0.5)';c2.beginPath();c2.ellipse(px,py,rx*0.78,rx*0.30,0,0,Math.PI*2);c2.fill();};
  pad(44,128,25,'rgba(56,210,255,'+pulse+')');
  const sBob=Math.sin(time*4)*0.55, sBack=Math.sin(ang)>=-0.25;
  c2.save(); c2.translate(44,124); c2.scale(2.1,2.1);
  if(sBack)drawScreenScarf(c2,-Math.cos(ang)*3.2,-12.5+sBob,ang+Math.PI,cid,time,0.95,true);
  drawSoldierLower(c2,cid,0,0,ang,0,0); drawSoldierUpper(c2,cid,0,0,ang,false,0,sBob);
  if(!sBack)drawScreenScarf(c2,-Math.cos(ang)*3.2,-12.5+sBob,ang+Math.PI,cid,time,0.95,true);
  drawVisorGlint(c2,0,sBob,ang,cid,time); c2.restore();
  const cls=DS.CLASSES[cid]||DS.CLASSES.assault; if(DS.getWeaponSprite)c2.drawImage(DS.getWeaponSprite(cls.primaryKey),26,Math.round(62+Math.sin(time*3)*2),36,18);
  pad(118,128,24,'rgba(242,155,41,'+pulse+')');
  c2.save(); c2.translate(118,124); c2.scale(2.2,2.2); c2.drawImage(SPR.turretBase,-12,-17); const mk2=Math.floor(time*0.4)%2===1; c2.drawImage((mk2?SPR.turretMk2Head:SPR.turretHead)[idx],-12,mk2?-18:-17); c2.restore();
  pad(208,134,42,'rgba(241,196,15,'+pulse+')');
  const mc=(time*0.55)%4, fir=mc>=1.5&&mc<2.8, so=mc>=2.8, fw=Math.sin(time*24);
  drawArticulatedMech(c2,208,132,ang,ang,time*5.2,true,fir&&fw>0?fw*3.8:0,fir&&fw<0?-fw*3.8:0,fir&&fw>0.65?0.05:0,fir&&fw<-0.65?0.05:0,so,1.42,false,0,ang,ang,time);
}
function drawMapPreview(cv, mapId) {
  if(!cv) return; const c2=cv.getContext('2d'),w=cv.width,h=cv.height; c2.imageSmoothingEnabled=false;
  const mw=mapId==='city'?1220:800, mh=mapId==='city'?860:540, sx=w/mw, sy=h/mh;
  c2.fillStyle=mapId==='bunker'?'#151922':mapId==='outpost'?'#273922':'#3d424b'; c2.fillRect(0,0,w,h);
  if(mapId==='city'){
    c2.fillStyle='#505660';
    c2.fillRect(0,0,470*sx,330*sy); c2.fillRect(750*sx,0,470*sx,330*sy);
    c2.fillRect(0,530*sy,470*sx,330*sy); c2.fillRect(750*sx,530*sy,470*sx,330*sy);
    c2.fillStyle='#1b1f26';
    c2.fillRect(470*sx,0,280*sx,h); c2.fillRect(0,330*sy,w,200*sy);
    c2.fillStyle='#cfd8e4';
    for(let y=24;y<270;y+=44) c2.fillRect(608*sx,y*sy,2,20*sy);
    for(let y=595;y<840;y+=44) c2.fillRect(608*sx,y*sy,2,20*sy);
    for(let x=24;x<410;x+=48) c2.fillRect(x*sx,428*sy,24*sx,1.5);
    for(let x=815;x<1200;x+=48) c2.fillRect(x*sx,428*sy,24*sx,1.5);
    const np=DS.map.CITY_NE_PLAZA; c2.fillStyle='#474c54'; c2.fillRect(np.x*sx,np.y*sy,np.w*sx,np.h*sy);
    c2.fillStyle='#e2aa3e'; c2.fillRect(840*sx,80*sy,120*sx,36*sy);
    const sw=DS.map.CITY_SW_SQUARE; c2.fillStyle='#3b4048'; c2.fillRect(sw.x*sx,sw.y*sy,sw.w*sx,sw.h*sy);
    c2.fillStyle='#2f3b4d'; c2.fillRect(205*sx,650*sy,62*sx,28*sy); c2.fillRect(494*sx,242*sy,60*sx,28*sy);
    const hb=DS.map.CITY_HOTEL_BLDG; c2.fillStyle='#604230'; c2.fillRect(hb.x*sx,hb.y*sy,hb.w*sx,hb.h*sy);
    c2.fillStyle='#3f291e'; c2.fillRect(235*sx,188*sy,171*sx,90*sy);
    const ab=DS.map.CITY_ARMORY_BLDG; c2.fillStyle='#4a5568'; c2.fillRect(ab.x*sx,ab.y*sy,ab.w*sx,ab.h*sy);
    c2.fillStyle='#2d3542'; c2.fillRect(814*sx,672*sy,161*sx,104*sy);
    c2.lineWidth=2.5;
    for(const st of DS.map.stairs){
      c2.strokeStyle=st.style==='iron'?'#b5c4d6':'#d4a056';
      c2.beginPath(); c2.moveTo(st.x0*sx,st.y0*sy); c2.lineTo(st.x1*sx,st.y1*sy); c2.stroke();
    }
    c2.fillStyle='#ff9838'; for(const d of DS.map.getBlastDoorDefs('city')) c2.fillRect(d.x*sx,d.y*sy,Math.max(2,d.w*sx),Math.max(2,d.h*sy));
    c2.fillStyle='#38d2ff'; for(const e of DS.map.getEmpDefs('city')) c2.fillRect(e.x*sx-2,e.y*sy-2,4,4);
    c2.fillStyle='#ffd447'; c2.fillRect(985*sx-2,635*sy-2,4,4);
  } else if(mapId==='bunker'){c2.fillStyle='#2c3340';c2.fillRect(40*sx,40*sy,720*sx,460*sy);c2.fillStyle='#384152';c2.fillRect(300*sx,175*sy,200*sx,190*sy);}
  else{c2.fillStyle='#5a4e39';c2.fillRect(50*sx,250*sy,700*sx,40*sy);c2.fillRect(380*sx,44*sy,40*sx,452*sy);c2.fillStyle='#575044';c2.fillRect(DS.map.WATCHTOWER.x*sx,DS.map.WATCHTOWER.y*sy,DS.map.WATCHTOWER.w*sx,DS.map.WATCHTOWER.h*sy);}
  const oc=DS.map.getOverclockPos(mapId); c2.fillStyle='rgba(56,210,255,0.48)'; c2.beginPath(); c2.arc(oc.x*sx,oc.y*sy,5,0,Math.PI*2); c2.fill(); c2.fillStyle='#38d2ff'; c2.fillRect(oc.x*sx-1.5,oc.y*sy-1.5,3,3);
}
DS.gfx = Object.assign(DS.gfx || {}, {
  SPR, PAL, bv, stackSprite, mkVox, bakeGrid, angleToIdx, worldToScreen,
  FONT_3X5, drawPixelText, drawShadow,
  SCARF_STYLES, getScarfAnchor, drawScarfChain, drawScreenScarf, drawVisorGlint,
  drawSoldierLower, drawSoldierUpper, buildSoldierCaches,
  buildMechCaches, buildCaches, drawArticulatedMech, drawDroneCannon, drawPlayerWeapon,
  drawPortrait, drawTurntable, drawMapPreview
});
DS.art = Object.assign(DS.art || {}, { drawPortrait, drawTurntable, drawMapPreview });
})();