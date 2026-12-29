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
  return { x: x - Math.cos(angle) * st.backOffset, y: y - Math.sin(angle) * st.backOffset, z: z + (classId === 'heavy' ? 11.2 : 10.6) };
};
function drawScarfChain(c2, pts, classId) {
  if (pts.length < 2) return;
  const st = SCARF_STYLES[classId] || SCARF_STYLES.assault;
  const seg = (x0,y0,x1,y1,w,col) => { c2.strokeStyle=col; c2.lineWidth=w; c2.beginPath(); c2.moveTo(Math.round(x0),Math.round(y0)); c2.lineTo(Math.round(x1),Math.round(y1)); c2.stroke(); };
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
function drawScreenScarf(c2, cx, cy, dirAng, classId, time, scale=1.0) {
  const st=SCARF_STYLES[classId]||SCARF_STYLES.assault, px=-Math.sin(dirAng), py=Math.cos(dirAng), pts=[{x:cx,y:cy}];
  for (let i=1; i<=3; i++) {
    const d=st.segLen*i*scale*0.9, w=Math.sin(time*st.windFreq-i*1.15)*(st.windAmp*(0.45+i*0.28)*scale*0.75);
    pts.push({ x:cx+Math.cos(dirAng)*d+px*w, y:cy+Math.sin(dirAng)*d*0.72+py*w+i*0.65*scale });
  }
  drawScarfChain(c2, pts, classId);
}
function drawVisorGlint(c2, ix, iy, angle, classId, t) {
  if (Math.sin(angle) < -0.15) return;
  const cy = t % 3.2; if (cy > 0.34) return;
  const fx=Math.round(ix+Math.cos(angle)*3.8+(cy/0.34-0.5)*3.0), fy=Math.round(iy-(classId==='heavy'?13.8:13.0)+Math.sin(angle)*1.2);
  c2.fillStyle=classId==='heavy'?'#fff4b8':'#e8ffff'; c2.fillRect(fx,fy,1,1);
  if (cy>0.08 && cy<0.26) c2.fillRect(fx+1,fy-1,1,1);
}
const SPR = {
  lower:{ soldier:[], soldierByClass:{ assault:[], medic:[], heavy:[], recon:[] }, zombie:[], tank:[], boss:[] },
  upper:{
    assault:{default:[],alt:[]}, medic:{default:[],alt:[]}, heavy:{default:[],alt:[]}, recon:{default:[],alt:[]},
    walker:{normal:[],flash:[]}, walker_kevlar:{normal:[],flash:[]}, runner:{normal:[],flash:[]}, runner_kevlar:{normal:[],flash:[]},
    spitter:{normal:[],flash:[]}, tank:{normal:[],flash:[]}, phalanx:{normal:[],flash:[]}, breacher:{normal:[],flash:[]},
    commander:{normal:[],flash:[]}, leaper:{normal:[],flash:[]}, spawner:{normal:[],flash:[]},
    mini_juggernaut:{normal:[],flash:[]}, mini_weaver:{normal:[],flash:[]},
    boss_brute:{normal:[],flash:[]}, boss_queen:{normal:[],flash:[]}, boss_stalker:{normal:[],flash:[]}, boss_overlord:{normal:[],flash:[]}, boss_goliath:{normal:[],flash:[]}, boss_archon:{normal:[],flash:[]}
  },
  mech:{ leg:[], legFlash:[], pelvis:[], pelvisFlash:[], upperClosed:[], upperClosedFlash:[], upperOpen:[], upperOpenFlash:[], gatling:null, gatlingFlash:null, wreck:null },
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
function stackSprite(layers, ang, opts={}) {
  const sz=opts.canvasSize||28, zs=opts.zStart||0, sh=opts.sliceH||0.6, sub=opts.subSteps||2, wf=!!opts.whiteFlash;
  const c=document.createElement('canvas'); c.width=sz; c.height=sz;
  const c2=c.getContext('2d'), img=c2.createImageData(sz,sz), data=img.data;
  const cos=Math.cos(ang), sin=Math.sin(ang), cx=sz*0.5, by=opts.baseY!==undefined?opts.baseY:sz*0.72;
  const cb=new Uint8ClampedArray(sz*sz*4), norm=opts.totalNormSteps||layers.length*sub, ol=opts.outline||[16,19,26,225], noShade=opts.unshadedKeys||null;
  for (let li=0; li<layers.length; li++) {
    const L=layers[li], hw=L.w*0.5, hh=L.h*0.5, rMax=opts.tightBounds?Math.ceil(Math.hypot(L.w,L.h)*0.5)+1:sz;
    const x0=Math.max(0,Math.floor(cx-rMax)), x1=Math.min(sz,Math.ceil(cx+rMax)), rY=opts.tightBounds?Math.ceil(rMax*0.72)+1:sz;
    for (let s=0; s<sub; s++) {
      const si=li*sub+s, zOff=(zs+si)*sh, shade=opts.flatShade?(0.86+((zs+si)/Math.max(1,norm))*0.22):(0.78+((zs+si)/Math.max(1,norm))*0.30);
      const y0=opts.tightBounds?Math.max(0,Math.floor(by-zOff-rY)):0, y1=opts.tightBounds?Math.min(sz,Math.ceil(by-zOff+rY)):sz;
      for (let py=y0; py<y1; py++) {
        const dy=(py-(by-zOff))/0.72;
        for (let px=x0; px<x1; px++) {
          const dx=px-cx, ix=Math.floor(dx*cos+dy*sin+hw), iy=Math.floor(-dx*sin+dy*cos+hh);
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
const drawSoldierLower = (c2,cid,ix,iy,lA,pose,bc=0) => c2.drawImage((SPR.lower.soldierByClass[cid]||SPR.lower.soldierByClass.assault)[angleToIdx(lA)][pose], Math.round(ix-16), Math.round(iy-23+bc));
const drawSoldierUpper = (c2,cid,ix,iy,uA,alt=false,ox=0,oy=0) => { const g=SPR.upper[cid]||SPR.upper.assault; c2.drawImage((alt?g.alt:g.default)[angleToIdx(uA)], Math.round(ix-16+ox), Math.round(iy-23+oy)); };
function buildSoldierCaches() {
  const ol=[15,19,26,255], unsh=new Set(['AV2','AV3','AS1','AS2','MRR','MRH','MG1','MG2','MV1','MV2','HY2','HV1','HV2','RC1','RC2','RG1','RG2']);
  const mkLegs=(cid,pose)=>{
    const lx=pose===1?2:pose===2?-2:0, rx=pose===1?-2:pose===2?2:0, sy=cid==='heavy'?3:2, arr=[];
    for (let z=0; z<5; z++) {
      const v=mkVox(21,21);
      for (const s of [-1,1]) {
        const ox=s<0?lx:rx, oy=s*sy;
        if (cid==='heavy') {
          if (z<=1){v.box(ox-1,oy-1,ox+2,oy+1,'HS0');v.box(ox+1,oy-1,ox+2,oy+1,'HY1');v.set(ox+2,oy,'HY2');}
          else if (z<=3){v.box(ox-1,oy-1,ox+1,oy+1,z===3?'HS3':'HS2');v.box(ox+1,oy-1,ox+1,oy+1,'HY1');}
          else v.box(-1,oy-1,1,oy+1,'HS1');
        } else if (cid==='medic') {
          if (z<=1){v.box(ox-1,oy-1,ox+2,oy,'MW0');v.set(ox+2,oy,'MRR');v.set(ox-1,oy,'SJ0');}
          else if (z<=3){v.box(ox-1,oy-1,ox+1,oy,z===3?'MW3':'MW2');if(z===2)v.set(ox+1,oy,'MRR');}
          else{v.box(-1,oy-1,1,oy,'MW2');v.set(0,s<0?oy-1:oy+1,'MW1');}
        } else if (cid==='recon') {
          if (z<=1){v.box(ox-1,oy,ox+2,oy,'RN0');v.set(ox+2,oy,'RN2');if(z===1)v.set(ox-1,oy,'RC1');}
          else if (z<=3){v.box(ox-1,oy,ox+1,oy,z===3?'RN2':'RN1');if(z===2)v.set(ox+1,oy,'RN3');}
          else{v.box(-1,oy,1,oy,'RN1');v.set(0,s<0?oy-1:oy+1,'RN0');}
        } else {
          if (z<=1){v.box(ox-1,oy-1,ox+2,oy,'AT0');v.box(ox+1,oy-1,ox+2,oy,'AT1');}
          else if (z<=3){v.box(ox-1,oy-1,ox+1,oy,z===3?'AO2':'AO1');if(z===2)v.set(ox+1,oy,'AB1');}
          else{v.box(-1,oy-1,1,oy,'AO1');v.set(0,s<0?oy-1:oy+1,'AT1');}
        }
      }
      if (z===4) { if(cid==='heavy')v.box(-2,-4,2,4,'HS1'); else if(cid==='medic')v.box(-1,-3,1,3,'MW1'); else if(cid==='recon')v.box(-1,-2,1,2,'RN0'); else v.box(-1,-3,1,3,'AO0'); }
      arr.push(v);
    }
    return arr;
  };
  const mkUp=(cid,alt)=>{
    const arr=[], topZ=cid==='heavy'?15:14;
    for (let z=5; z<=topZ; z++) {
      const v=mkVox(21,21);
      if (cid==='assault') {
        if (z<=6){v.box(-2,-3,2,3,'AO1');v.box(2,-2,2,2,'AT1');v.set(2,0,'AB1');v.set(-2,-2,'AT1');v.set(-2,2,'AT1');}
        else if (z<=9){v.box(-2,-3,2,3,z>=8?'AO3':'AO2');v.box(2,-2,3,2,'AO1');v.set(3,-1,'AB0');v.set(3,1,'AB0');v.box(-4,-2,-3,2,z===9?'AO2':'AT1');v.box(1,-5,4,-4,'AO1');v.box(1,4,4,5,'AO1');v.set(4,-4,alt?'AB1':'AT0');v.set(4,4,alt?'AB1':'AT0');if(z>=8){v.box(-2,-6,1,-4,z===9?'AB2':'AB1');v.box(-2,4,1,6,z===9?'AB2':'AB1');v.set(-1,-6,'AB0');v.set(-1,6,'AB0');}}
        else if (z===10){v.ell(0,0,3.3,3.8,'AS1');v.ell(0,0,2.1,2.4,'AS0');v.box(-4,-2,-2,2,'AS2');}
        else if (z<=13){v.ell(0,0,z===13?2.6:3.2,z===13?2.6:3.2,z>=12?'AO3':'AO2');v.box(-3,-2,-2,2,'AO1');if(z===11||z===12){v.box(2,-2,3,2,z===12?'AV3':'AV2');v.set(3,-2,'AV1');v.set(3,2,'AV1');}v.set(0,-3,'AB1');v.set(0,3,'AB1');}
        else{v.ell(0,0,1.8,1.8,'AO3');v.box(-1,0,1,0,'AO2');}
      } else if (cid==='medic') {
        if (z<=6){v.box(-2,-3,2,3,'MW2');v.box(2,-2,2,2,'SJ0');v.set(2,-1,'MW1');v.set(2,1,'MW1');v.box(-5,-2,-3,2,'SJ0');v.box(-5,-1,-4,1,'MG0');}
        else if (z<=9){v.box(-2,-3,2,3,z>=8?'MW3':'MW2');v.box(2,-2,3,2,'MW2');if(z===8){v.set(3,-1,'MRR');v.set(3,0,'MRR');v.set(3,1,'MRR');}if(z===7||z===9)v.set(3,0,'MRR');v.box(-6,-3,-3,3,'MW1');v.box(-6,-2,-4,2,z===9?'MG2':'MG1');v.set(-6,-3,'SJ0');v.set(-6,3,'SJ0');v.set(-5,0,'MG2');v.box(1,-5,4,-4,'MW2');v.box(1,4,4,5,'MW2');v.set(4,-4,'SJ0');v.set(4,4,'SJ0');if(z>=8){v.box(-2,-6,1,-4,'MW3');v.box(-2,4,1,6,'MW3');v.set(0,-6,'MRR');v.set(0,6,'MRR');if(z===9){v.set(-1,-6,'MRR');v.set(1,-6,'MRR');v.set(-1,6,'MRR');v.set(1,6,'MRR');}}}
        else if (z===10){v.ell(0,0,3.2,3.6,'MRR');v.box(-4,-2,-2,2,'MRH');v.box(-6,-2,-4,2,'MG2');}
        else if (z<=13){v.ell(0,0,z===13?2.6:3.2,z===13?2.6:3.2,z>=12?'MW3':'MW2');if(z===11){v.box(2,-2,3,2,'MV1');v.set(3,-1,'MV2');v.set(3,1,'MV2');}if(z===12){v.box(2,-1,3,1,'MW3');v.set(3,0,'MRR');}if(z===13){v.set(2,0,'MRR');v.set(1,0,'MRR');v.set(1,-1,'MRR');v.set(1,1,'MRR');}v.set(0,-3,'MW0');v.set(0,3,'MW0');}
        else{v.ell(0,0,2,2,'MW3');v.set(0,0,'MRR');v.set(1,0,'MRR');v.set(-1,0,'MRR');v.set(0,-1,'MRR');v.set(0,1,'MRR');}
      } else if (cid==='heavy') {
        if (z<=6){v.box(-3,-4,3,4,'HS1');v.box(3,-3,3,3,'HY0');v.set(3,-2,'HY1');v.set(3,0,'HY1');v.set(3,2,'HY1');v.box(-5,-3,-3,3,'HS0');}
        else if (z<=10){v.box(-3,-5,3,5,z>=9?'HS3':'HS2');v.box(3,-3,4,3,z>=9?'HS4':'HS3');if(z===8||z===9){v.set(4,-2,'HY1');v.set(4,2,'HY1');}v.box(-6,-3,-3,3,z>=9?'HS2':'HS1');if(z===8){v.set(-6,-2,'HY2');v.set(-6,2,'HY2');}v.box(0,-6,4,-5,'HS1');v.box(0,5,4,6,'HS1');v.set(4,-5,'HS3');v.set(4,5,'HS3');if(z>=8){v.box(-3,-8,2,-5,z===10?'HY2':'HY1');v.box(-3,5,2,8,z===10?'HY2':'HY1');v.box(-1,-8,0,-5,'HS1');v.box(-1,5,0,8,'HS1');}}
        else if (z===11){v.ell(0,0,3.8,4.6,'HY1');v.box(-5,-4,-2,4,'HY2');v.box(-3,-4,2,4,'HS2');}
        else if (z<=14){v.ell(0,0,z===14?2.8:3.4,z===14?2.8:3.4,z>=13?'HS4':'HS3');v.box(-3,-3,-2,3,'HS2');if(z===12){v.box(2,-2,4,2,'HS0');v.box(3,-2,4,2,'HV1');v.set(4,0,'HV2');}if(z===13)v.box(2,-2,3,2,'HS4');}
        else{v.ell(0,0,2.1,2.1,'HS4');v.box(-1,-1,1,1,'HS3');}
      } else {
        if (z<=6){v.box(-2,-2,2,2,'RN1');v.box(-2,-3,1,-3,'RN0');v.box(-2,3,1,3,'RN0');v.set(2,-1,'RN0');v.set(2,1,'RN0');}
        else if (z<=9){v.box(-2,-3,2,3,z>=8?'RN2':'RN1');v.box(2,-2,3,2,'RN1');v.box(-4,-2,-3,2,'RN0');if(z===8)v.set(-4,0,'RC1');v.box(1,-4,4,-3,'RN1');v.box(1,3,4,4,'RN1');v.set(4,-3,'RN0');v.set(4,3,'RN0');if(z>=8){v.box(-1,-5,1,-4,'RN2');v.box(-1,4,1,5,'RN2');v.set(0,-5,'RC1');v.set(0,5,'RC1');}}
        else if (z===10){v.ell(0,0,3.0,3.3,'RC1');v.box(-4,-2,-2,2,'RC2');}
        else if (z<=13){v.ell(-0.5,0,z===13?2.6:3.3,z===13?2.5:3.1,z>=12?'RH2':'RH1');v.box(-4,-1,-3,1,z===11?'RH1':'RH0');if(z===11||z===12){v.box(2,-2,3,2,'RN0');if(z===12){v.set(3,-2,'RG1');v.set(3,-1,'RG2');v.set(3,1,'RG2');v.set(3,2,'RG1');}}if(z===13)v.box(1,-2,3,2,'RH2');}
        else{v.ell(-0.5,0,1.9,1.7,'RH2');v.set(-2,0,'RH1');}
      }
      arr.push(v);
    }
    return arr;
  };
  const lOpts={outline:ol,unshadedKeys:unsh,canvasSize:32,baseY:23,zStart:0,sliceH:0.52,subSteps:2,tightBounds:true,totalNormSteps:32};
  const uOpts={outline:ol,unshadedKeys:unsh,canvasSize:32,baseY:23,zStart:10,sliceH:0.52,subSteps:2,tightBounds:true,totalNormSteps:32};
  for (const cid of ['assault','medic','heavy','recon']) {
    const l0=mkLegs(cid,0), l1=mkLegs(cid,1), l2=mkLegs(cid,2), u0=mkUp(cid,false), u1=mkUp(cid,true);
    const lOut=[], uOut0=[], uOut1=[];
    for (let i=0; i<C.ANGLE_STEPS; i++) {
      const a=(i/C.ANGLE_STEPS)*Math.PI*2;
      lOut.push([stackSprite(l0,a,lOpts),stackSprite(l1,a,lOpts),stackSprite(l2,a,lOpts)]);
      uOut0.push(stackSprite(u0,a,uOpts)); uOut1.push(stackSprite(u1,a,uOpts));
    }
    SPR.lower.soldierByClass[cid]=lOut; SPR.upper[cid].default=uOut0; SPR.upper[cid].alt=uOut1;
  }
  SPR.lower.soldier = SPR.lower.soldierByClass.assault;
}
function buildMechCaches() {
  const mechOl=[15,19,26,255], mechUnshaded=new Set(['MHY','MVO','MVH','MRW','MRP','MBC','MDK']), legLayers=[];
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
  }
}
function buildCaches() {
  const lM={K:'K',P:'O1',B:'M'};
  const lA=bv([['........','....KK..','....KK..','........','........','.KK.....','.KK.....','........'],['........','...PP...','...PP...','........','........','..PP....','..PP....','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']],lM);
  const lB=bv([['........','.KK.....','.KK.....','........','........','....KK..','....KK..','........'],['........','..PP....','..PP....','........','........','...PP...','...PP...','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']],lM);
  const zlIdle=bv([['........','..KK....','..KK....','........','........','..KK....','..KK....','........'],['........','..PP....','..PP....','........','........','..PB....','..PP....','........'],['........','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..PPP...','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','........']],{K:'ZD',P:'ZD',B:'ZB'});
  const zlA=lA.map(l=>({...l,grid:l.grid.map(r=>r.map(c=>c?'ZD':null))})), zlB=lB.map(l=>({...l,grid:l.grid.map(r=>r.map(c=>c?'ZD':null))}));
  const mkZ=(s1,s2,s3,sh,e,hS=false)=>{const r=hS?'.........LL.':'............',a=hS?'....CCCCZZGL':'....CCCCZZZ.',f=hS?'....CCCCZZVL':'....CCCCZZZZ';return bv([['............','............','....CCCC....','....CCCC....','....CCBC....','....CCBC....','....CCCC....','....CCCC....','............','............'],['............','............','....CCCC....','....CBCC....','....CCCC....','....CCCC....','....CCBC....','....CCCC....','............','............'],['............',r,a,'....CCBC.GL.','....CCCC.VL.','....CCBC.VL.',a,r,'............','............'],['............',r,f,'....CCBC.GL.','....CCCC.GL.','....CCCC.GL.',f,r,'............','............'],['............','............','.....ZZZ....','....ZZZZ....','....ZZZZ....','.....ZZZ....','............','............','............','............'],['............','............','.....Z11....','....Z222E...','....Z222E...','.....Z11....','............','............','............','............'],['............','............','.....Z22....','....Z233....','....Z233....','.....Z22....','............','............','............','............'],['............','............','............','.....Z3.....','.....Z3.....','............','............','............','............','............']],{C:sh,B:'ZB',Z:s2,'1':s1,'2':s2,'3':s3,E:e,G:'G',L:'L',V:'V'});};
  const zV={walker:mkZ('Z1','Z2','Z3','ZC','TE'),walker_kevlar:mkZ('Z1','Z2','H3','H1','TE'),runner:mkZ('ZB','RN','RN','ZB','BG'),runner_kevlar:mkZ('ZB','RN','H3','H2','BG'),spitter:mkZ('Z1','SP','SG','ZC','SG'),phalanx:mkZ('H1','H2','H3','H1','TE',true),breacher:mkZ('BR','BY','BG','BR','BY'),commander:mkZ('P1','P2','P3','P1','P3'),leaper:mkZ('S1','RN','ZB','S2','TE'),spawner:mkZ('Q1','Q2','Q3','Q1','SG')};
  const tL=bv([['..........','..KKK.....','..KKK.....','..........','..........','..........','..KKK.....','..KKK.....','..........','..........'],['..........','..TTT.....','..TTT.....','..........','..........','..........','..TTT.....','..TTT.....','..........','..........'],['..........','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..........','..........'],['..........','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..........','..........']],{K:'T1',T:'T2'});
  const tU=bv([['..............','..............','...TTTTTTTT...','...TBBTTTTT...','...TTTTTTTT...','...TTTBBTTT...','...TTTTTTTT...','...TTTTTTTT...','..............','..............'],['..............','..TTTTTTTTTT..','..T22222222T..','..T22BB2222T..','..T22222222T..','..T2222BB22T..','..T22222222T..','..TTTTTTTTTT..','..............','..............'],['..............','..T2222222222.','..T22222222222','..T2222BB222..','..T222222222..','..T222222222..','..T22222222222','..T2222222222.','..............','..............'],['..............','..T2222222222.','..T223322222BB','..T2233BB222..','..T222222222..','..T222222222..','..T223322222BB','..T2222222222.','..............','..............'],['..............','...T2222222...','...T2333222...','...T2333222...','...T2333222...','...T2333222...','...T2222222...','..............','..............','..............'],['..............','....TTTTTT....','....T22222....','....T2332EE...','....T2332EE...','....T22222....','....TTTTTT....','..............','..............','..............'],['..............','.....T2222....','....T23332....','....T23BB2....','....T23BB2....','....T23332....','.....T2222....','..............','..............','..............'],['..............','..............','.....T333.....','.....T3B3.....','.....T3B3.....','.....T333.....','..............','..............','..............','..............']],{T:'T1','2':'T2','3':'T3',B:'TB',E:'TE'});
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
  for (let i=0; i<C.ANGLE_STEPS; i++) {
    const a=(i/C.ANGLE_STEPS)*Math.PI*2;
    SPR.lower.zombie.push([stackSprite(zlIdle,a,{canvasSize:28,zStart:0,totalNormSteps:24}),stackSprite(zlA,a,{canvasSize:28,zStart:0,totalNormSteps:24}),stackSprite(zlB,a,{canvasSize:28,zStart:0,totalNormSteps:24})]);
    SPR.lower.tank.push([stackSprite(tL,a,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23}),stackSprite(tL,a+0.14,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23}),stackSprite(tL,a-0.14,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23})]);
    SPR.lower.boss.push([stackSprite(bL,a,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}),stackSprite(bL,a+0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}),stackSprite(bL,a-0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27})]);
    for(const [zk,ul] of Object.entries(zV)){SPR.upper[zk].normal.push(stackSprite(ul,a,{canvasSize:28,zStart:8,totalNormSteps:24}));SPR.upper[zk].flash.push(stackSprite(ul,a,{canvasSize:28,zStart:8,totalNormSteps:24,whiteFlash:true}));}
    SPR.upper.tank.normal.push(stackSprite(tU,a,{canvasSize:32,zStart:8,totalNormSteps:26,baseY:23}));SPR.upper.tank.flash.push(stackSprite(tU,a,{canvasSize:32,zStart:8,totalNormSteps:26,baseY:23,whiteFlash:true}));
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
function drawArticulatedMech(c2,cx,cy,vA,mA,wP,mv,rL,rR,fL,fR,sO,sc=1,hF=false,dropOff=0) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(cx),Math.round(cy+dropOff));if(sc!==1)c2.scale(sc,sc);
  const li=angleToIdx(mA),ti=angleToIdx(vA),lfX=Math.cos(mA),lfY=Math.sin(mA),lpX=-lfY,lpY=lfX,ss=Math.sin(wP),amp=mv?5.8:0;
  const liftL=mv?Math.max(0,Math.cos(wP))*3:0,liftR=mv?Math.max(0,-Math.cos(wP))*3:0,bob=mv?Math.abs(ss)*1.4:0;
  const lX=-lpX*9+lfX*(ss*amp),lY=(-lpY*9+lfY*(ss*amp))*C.Y_SQUASH,rX=lpX*9-lfX*(ss*amp),rY=(lpY*9-lfY*(ss*amp))*C.Y_SQUASH;
  const legS=(hF?SPR.mech.legFlash:SPR.mech.leg)[li],pelS=(hF?SPR.mech.pelvisFlash:SPR.mech.pelvis)[li];
  [{sy:lY,d:()=>c2.drawImage(legS,Math.round(lX-18),Math.round(lY-27-liftL))},{sy:0,d:()=>c2.drawImage(pelS,-23,Math.round(-38-bob*0.5))},{sy:rY,d:()=>c2.drawImage(legS,Math.round(rX-18),Math.round(rY-27-liftR))}].sort((a,b)=>a.sy-b.sy).forEach(p=>p.d());
  const upA=sO?(hF?SPR.mech.upperOpenFlash:SPR.mech.upperOpen):(hF?SPR.mech.upperClosedFlash:SPR.mech.upperClosed),gatS=hF?SPR.mech.gatlingFlash:SPR.mech.gatling,tpX=-Math.sin(vA),tpY=Math.cos(vA);
  const dG=(side,rec,ft)=>{const px=Math.round(tpX*17.5*side),py=Math.round(tpY*17.5*side*C.Y_SQUASH-25-bob);c2.save();c2.translate(px,py);c2.rotate(vA);if(Math.cos(vA)<0)c2.scale(1,-1);c2.drawImage(gatS,Math.round(-5-rec),-4);if(ft>0){const mx=Math.round(20-rec);c2.fillStyle='#ff9900';c2.fillRect(mx-2,-3,7,6);c2.fillStyle='#ffe066';c2.fillRect(mx-1,-2,5,4);c2.fillStyle='#fff';c2.fillRect(mx,-1,3,2);}c2.restore();};
  [{sy:-tpY*17.5,d:()=>dG(-1,rL,fL)},{sy:0,d:()=>c2.drawImage(upA[ti],-40,Math.round(-70-bob))},{sy:tpY*17.5,d:()=>dG(1,rR,fR)}].sort((a,b)=>a.sy-b.sy).forEach(p=>p.d());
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
  const ang=Math.PI*0.30; c2.save(); c2.translate(24,38); c2.scale(1.55,1.55);
  c2.fillStyle='rgba(0,0,0,0.45)'; c2.beginPath(); c2.ellipse(0,1,6.5,3,0,0,Math.PI*2); c2.fill();
  drawScreenScarf(c2,-Math.cos(ang)*3,-10.5,ang+Math.PI,cid,0.4,0.85);
  drawSoldierLower(c2,cid,0,0,ang,0,0); drawSoldierUpper(c2,cid,0,0,ang,false,0,0); drawVisorGlint(c2,0,0,ang,cid,0.14); c2.restore();
}
function drawTurntable(cv, classId, time) {
  if(!cv) return; const cid=DS.CLASSES[classId]?classId:'assault', c2=cv.getContext('2d'), w=cv.width, h=cv.height; c2.imageSmoothingEnabled=false; c2.clearRect(0,0,w,h);
  c2.fillStyle='#090e15'; c2.fillRect(0,0,w,h); c2.strokeStyle='rgba(56,210,255,0.09)'; c2.lineWidth=1;
  for(let x=0;x<w;x+=16){c2.beginPath();c2.moveTo(x,0);c2.lineTo(x,h);c2.stroke();} for(let y=0;y<h;y+=16){c2.beginPath();c2.moveTo(0,y);c2.lineTo(w,y);c2.stroke();}
  const ang=time*1.15, idx=angleToIdx(ang), pulse=0.6+Math.sin(time*3.5)*0.2;
  const pad=(px,py,rx,col)=>{c2.strokeStyle=col;c2.lineWidth=1.5;c2.beginPath();c2.ellipse(px,py,rx,rx*0.42,0,0,Math.PI*2);c2.stroke();c2.fillStyle='rgba(0,0,0,0.5)';c2.beginPath();c2.ellipse(px,py,rx*0.78,rx*0.30,0,0,Math.PI*2);c2.fill();};
  pad(44,128,25,`rgba(56,210,255,${pulse})`);
  const sBob=Math.sin(time*4)*0.55, sBack=Math.sin(ang)>=-0.25;
  c2.save(); c2.translate(44,124); c2.scale(2.1,2.1);
  if(sBack)drawScreenScarf(c2,-Math.cos(ang)*3.2,-10.5+sBob,ang+Math.PI,cid,time,0.95);
  drawSoldierLower(c2,cid,0,0,ang,0,0); drawSoldierUpper(c2,cid,0,0,ang,false,0,sBob);
  if(!sBack)drawScreenScarf(c2,-Math.cos(ang)*3.2,-10.5+sBob,ang+Math.PI,cid,time,0.95);
  drawVisorGlint(c2,0,sBob,ang,cid,time); c2.restore();
  const cls=DS.CLASSES[cid]||DS.CLASSES.assault; if(DS.getWeaponSprite)c2.drawImage(DS.getWeaponSprite(cls.primaryKey),26,Math.round(62+Math.sin(time*3)*2),36,18);
  pad(118,128,24,`rgba(242,155,41,${pulse})`);
  c2.save(); c2.translate(118,124); c2.scale(2.2,2.2); c2.drawImage(SPR.turretBase,-12,-17); const mk2=Math.floor(time*0.4)%2===1; c2.drawImage((mk2?SPR.turretMk2Head:SPR.turretHead)[idx],-12,mk2?-18:-17); c2.restore();
  pad(208,134,42,`rgba(241,196,15,${pulse})`);
  const mc=(time*0.55)%4, fir=mc>=1.5&&mc<2.8, so=mc>=2.8, fw=Math.sin(time*24);
  drawArticulatedMech(c2,208,132,ang,ang,time*5.2,true,fir&&fw>0?fw*3.8:0,fir&&fw<0?-fw*3.8:0,fir&&fw>0.65?0.05:0,fir&&fw<-0.65?0.05:0,so,1.42,false,0);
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
  buildMechCaches, buildCaches, drawArticulatedMech, drawPlayerWeapon,
  drawPortrait, drawTurntable, drawMapPreview
});
DS.art = Object.assign(DS.art || {}, { drawPortrait, drawTurntable, drawMapPreview });
})();