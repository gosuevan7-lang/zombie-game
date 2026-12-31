(() => {
'use strict';
const DS = window.DS, C = DS.CONST, G = DS.gfx;
const { SPR, stackSprite, mkVox, angleToIdx, worldToScreen } = G;
function buildArachnidCaches() {
  const arOl=[15,19,26,255], arUn=new Set(['AVB','AVH','AVA','AVG','AWH','QF0','QF1','QE1']);
  const qEggs=[{x:-7,y:0,z:12,r:4.2},{x:-3,y:-4,z:11,r:3.6},{x:-3,y:4,z:11,r:3.6},{x:-11,y:-3,z:10,r:3.5},{x:-11,y:3,z:10,r:3.5},{x:-7,y:-6,z:8,r:3.2},{x:-7,y:6,z:8,r:3.2},{x:-13,y:0,z:8,r:3.2},{x:-1,y:0,z:10,r:3}];
  const qLayers=[];
  for (let z=0; z<19; z++) {
    const v=mkVox(34,26);
    if (z>=1&&z<=15){const dz=(z-7.5)/7.5,f=Math.sqrt(Math.max(0.08,1-dz*dz));v.ell(-7,0,8.8*f,8.4*f,z>=10?'QE1':'QE0');}
    for (const eg of qEggs){const dz=(z-eg.z)/eg.r;if(Math.abs(dz)<=1){const rf=Math.sqrt(Math.max(0.05,1-dz*dz))*eg.r;v.ell(eg.x,eg.y,rf,rf,dz>0.55?'AVH':dz>0.05?'AVB':dz>-0.4?'QE1':'QE0');if(dz>0.72)v.set(eg.x,eg.y,'AVH');}}
    if (z>=2&&z<=12){const dz=(z-6.5)/5.5,f=Math.sqrt(Math.max(0.15,1-dz*dz));v.ell(6,0,5.4*f,5.2*f,z>=10?'QR2':z>=6?'QR1':'QR0');if(z>=6&&z<=11){v.ell(3,-3,2.5,2.4,z>=9?'QR2':'QR1');v.ell(3,3,2.5,2.4,z>=9?'QR2':'QR1');}if(z===10||z===11){v.set(5,-2,'AC0');v.set(5,2,'AC0');v.set(3,-3,'AC0');v.set(3,3,'AC0');v.set(8,0,'AC0');}if(z>=4&&z<=9){v.box(10,-3,12,3,'AC0');if(z===7||z===8){v.set(12,-2,'AVB');v.set(12,0,'QF0');v.set(12,2,'AVB');v.set(11,-3,'QR2');v.set(11,3,'QR2');}}}
    if (z>=1&&z<=5){v.box(11,-4,14,-2,z===1?'QF1':'QF0');v.box(11,2,14,4,z===1?'QF1':'QF0');v.set(15,-2,'QF1');v.set(15,2,'QF1');}
    qLayers.push(v);
  }
  const mkG=amb=>{
    const arr=[];
    for (let z=0; z<14; z++) {
      const v=mkVox(24,20);
      if (z>=1&&z<=11){const f=z>=9?0.72:z<=2?0.78:1;v.ell(-1,0,8.2*f,7.2*f,z>=9?'AC2':z>=4?'AC1':'AC0');if(z>=7)v.ell(0,0,6.2*f,5.2*f,'AC3');if(z>=5&&z<=9){v.box(1,-8,3,-7,'AC2');v.box(1,7,3,8,'AC2');}}
      if (z>=7&&z<=13){const c=amb?'AVA':'AVH';v.ell(-3,-2,2.5,2.2,z>=11?c:'AVB');v.ell(-3,2,2.5,2.2,z>=11?c:'AVB');v.ell(-6,0,2.4,2.4,z>=11?c:'AVG');}
      if (z>=4&&z<=8){v.box(5,-4,7,4,'AC2');if(z===6||z===7){v.set(7,-2,'AVB');v.set(7,0,'AVH');v.set(7,2,'AVB');}}
      if (z>=1&&z<=6)for(const s of [-1,1]){v.box(5,s<0?-7:4,8,s<0?-4:7,z>=5?'AC3':'AC1');v.box(8,s<0?-6:3,10,s<0?-3:6,'AC2');v.set(11,s<0?-4:4,'AFG');v.set(11,s<0?-3:3,'AVB');}
      arr.push(v);
    }
    return arr;
  };
  const sLayers=[];
  for (let z=0; z<6; z++){const v=mkVox(10,8);if(z>=1&&z<=5){v.ell(-2,0,2.6,2.4,z>=4?'AVH':z>=2?'AVB':'AVG');v.box(1,-2,3,2,z>=4?'AC2':'AC1');if(z===3||z===4){v.set(4,-1,'AVB');v.set(4,1,'AVB');}}sLayers.push(v);}
  const gN=mkG(false), gA=mkG(true);
  const qO={outline:arOl,unshadedKeys:arUn,sliceH:0.55,subSteps:2,tightBounds:true,flatShade:true,totalNormSteps:38};
  const gO={outline:arOl,unshadedKeys:arUn,sliceH:0.55,subSteps:2,tightBounds:true,flatShade:true,totalNormSteps:28};
  const sO={outline:arOl,unshadedKeys:arUn,sliceH:0.55,subSteps:2,tightBounds:true,flatShade:true,totalNormSteps:12};
  for (let i=0; i<C.ANGLE_STEPS; i++) {
    const a=(i/C.ANGLE_STEPS)*Math.PI*2;
    SPR.arachnid.queenBody.push(stackSprite(qLayers,a,{...qO,canvasSize:76,zStart:2,baseY:52}));
    SPR.arachnid.queenBodyFlash.push(stackSprite(qLayers,a,{...qO,canvasSize:76,zStart:2,baseY:52,whiteFlash:true}));
    SPR.arachnid.guardianBody.push(stackSprite(gN,a,{...gO,canvasSize:48,zStart:2,baseY:34}));
    SPR.arachnid.guardianBodyFlash.push(stackSprite(gN,a,{...gO,canvasSize:48,zStart:2,baseY:34,whiteFlash:true}));
    SPR.arachnid.guardianAmber.push(stackSprite(gA,a,{...gO,canvasSize:48,zStart:2,baseY:34}));
    SPR.arachnid.spiderBody.push(stackSprite(sLayers,a,{...sO,canvasSize:22,zStart:1,baseY:15}));
    SPR.arachnid.spiderBodyFlash.push(stackSprite(sLayers,a,{...sO,canvasSize:22,zStart:1,baseY:15,whiteFlash:true}));
  }
  const mkPod=(cr,big)=>{
    const eggs=big?[{x:-3,y:-2,z:6,r:3.5},{x:3,y:-2,z:6,r:3.4},{x:0,y:3,z:6,r:3.5},{x:0,y:-1,z:9,r:3.8}]:[{x:-2,y:-2,z:4,r:2.4},{x:2,y:-1,z:4,r:2.2},{x:0,y:2,z:4,r:2.3},{x:-1,y:0,z:6,r:2.2}];
    const arr=[], top=big?15:9;
    for (let z=0; z<top; z++) {
      const v=mkVox(big?22:14,big?20:14);
      if (z<=(big?3:2)){v.ell(0,0,big?8.2:5.2,big?7.6:5,'AWB');if(big)for(const a of [0,1,2,3.1,4.2,5.2])v.set(Math.round(Math.cos(a)*9),Math.round(Math.sin(a)*8),'AWH');else{v.set(-6,0,'AWH');v.set(6,0,'AWH');v.set(0,-6,'AWH');v.set(0,6,'AWH');}v.ell(0,0,big?6.6:4,big?6:3.8,'AVO');}
      for(const e of eggs){const dz=(z-e.z)/e.r;if(Math.abs(dz)<=1){const rf=Math.sqrt(Math.max(0.05,1-dz*dz))*e.r;v.ell(e.x,e.y,rf,rf,cr?(dz>0.2?'AVH':'AVB'):(big?(dz>0.4?'AVA':dz>0?'AVB':'QE1'):(dz>0.35?'AVB':'QE1')));}}
      if(big?(z===5||z===8):(z===3||z===5)){if(big){v.set(-5,0,'AWH');v.set(5,0,'AWH');v.set(0,5,'AWB');}else{v.set(-3,1,'AWH');v.set(3,-1,'AWH');v.set(0,-3,'AWB');}}
      arr.push(v);
    }
    return stackSprite(arr,big?0.3:0.4,{outline:arOl,unshadedKeys:arUn,sliceH:0.65,subSteps:2,tightBounds:true,flatShade:true,canvasSize:big?46:28,zStart:0,baseY:big?33:20,totalNormSteps:big?30:18});
  };
  SPR.arachnid.broodPod=mkPod(false,false); SPR.arachnid.broodPodCrack=mkPod(true,false);
  SPR.arachnid.guardianPod=mkPod(false,true); SPR.arachnid.guardianPodCrack=mkPod(true,true);
  const mkM=vr=>{
    const arr=[];
    for(let z=0;z<11;z++){const v=mkVox(18,16);if(z<=2){v.ell(0,0,7.2,6.2,'AWB');v.ell(0,0,6,5.2,'AVO');v.set(-7,0,'AWH');v.set(7,0,'AWH');v.set(0,-6,'AWH');v.set(0,6,'AWH');}else if(z<=8){const f=1-(z-2)*0.12;v.ell(0,0,6*f,5.2*f,z>=6?'AVO2':'AVO');if(vr===0){v.ell(-2,-1,2.2*f,2*f,z>=6?'AVB':'AVO2');v.ell(2,1,2.2*f,2*f,z>=7?'AVH':'AVB');}else{v.ell(0,0,2.8*f,2.6*f,z>=7?'AVH':'AVB');v.ell(-3,2,1.8*f,1.8*f,'AVO2');}if(z===4||z===6){v.set(-Math.round(5*f),0,'AWH');v.set(Math.round(5*f),0,'AWH');}}else v.ell(0,0,2.2,2,'AWH');arr.push(v);}
    return stackSprite(arr,0.25+vr*1.1,{outline:arOl,unshadedKeys:arUn,sliceH:0.62,subSteps:2,tightBounds:true,flatShade:true,canvasSize:38,zStart:0,baseY:27,totalNormSteps:22});
  };
  SPR.arachnid.nestMounds=[mkM(0),mkM(1)];
  const nw=256,nh=202,ncx=128,ncy=101,nc=document.createElement('canvas'); nc.width=nw; nc.height=nh;
  const n2=nc.getContext('2d'); n2.imageSmoothingEnabled=false;
  const pE=(cx,cy,rx,ry,col,step=2)=>{n2.fillStyle=col;for(let yy=-ry;yy<=ry;yy+=step){const sp=Math.floor(rx*Math.sqrt(Math.max(0,1-(yy*yy)/(ry*ry)))/step)*step;if(sp>0)n2.fillRect(Math.round(cx-sp),Math.round(cy+yy),sp*2,step);}};
  const pL=(x0,y0,x1,y1,col,sz=1)=>{n2.fillStyle=col;const st=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/1.5));for(let i=0;i<=st;i++){const t=i/st;n2.fillRect(Math.round(x0+(x1-x0)*t),Math.round(y0+(y1-y0)*t),sz,sz);}};
  pE(ncx,ncy,122,95,'rgba(15,19,26,0.65)',2);pE(ncx,ncy,114,88,'#28382e',2);pE(ncx,ncy,88,68,'#344c3a',2);
  for(let s=0;s<24;s++){const a0=(s/24)*Math.PI*2,a1=((s+1)/24)*Math.PI*2,r0=56+((s*13)%14),r1=56+(((s+1)*13)%14);pL(ncx+Math.cos(a0)*32,ncy+Math.sin(a0)*25,ncx+Math.cos(a0)*r0,ncy+Math.sin(a0)*r0*C.Y_SQUASH,'#8fa88c',2);pL(ncx+Math.cos(a0)*r0,ncy+Math.sin(a0)*r0*C.Y_SQUASH,ncx+Math.cos(a1)*r1,ncy+Math.sin(a1)*r1*C.Y_SQUASH,'#c8dcc4',2);}
  pE(ncx,ncy,48,37,'#1f5e24',2);pE(ncx,ncy,36,28,'#389e34',2);pE(ncx,ncy,24,18,'#39ff14',2);pE(ncx,ncy,12,9,'#b8ff9e',2);
  for(let k=0;k<10;k++){const a=k*0.63;pL(ncx+Math.cos(a)*6,ncy+Math.sin(a)*5,ncx+Math.cos(a+0.5)*40,ncy+Math.sin(a+0.5)*31,'#d8ecd4',1);}
  SPR.arachnid.nestMat=nc;
  const bakeAP=rad=>{
    const rw=rad*2+6,rh=Math.round(rad*C.Y_SQUASH)*2+6,c=document.createElement('canvas');c.width=rw;c.height=rh;
    const p2=c.getContext('2d');p2.imageSmoothingEnabled=false;const cx=Math.floor(rw*0.5),cy=Math.floor(rh*0.5),gr=Array.from({length:rh},()=>new Uint8Array(rw));
    const bl=[{ox:0,oy:0,rx:rad*0.92,ry:rad*C.Y_SQUASH*0.92},{ox:rad*0.34,oy:-rad*0.14,rx:rad*0.56,ry:rad*C.Y_SQUASH*0.52},{ox:-rad*0.32,oy:rad*0.16,rx:rad*0.54,ry:rad*C.Y_SQUASH*0.52},{ox:-rad*0.12,oy:-rad*0.24,rx:rad*0.48,ry:rad*C.Y_SQUASH*0.48}];
    for(let y=1;y<rh-1;y++)for(let x=1;x<rw-1;x++){let best=9;for(const b of bl){const d=((x-cx-b.ox)**2)/(b.rx*b.rx)+((y-cy-b.oy)**2)/(b.ry*b.ry);if(d<best)best=d;}if(best<=1)gr[y][x]=best<0.36?3:best<0.72?2:1;}
    p2.fillStyle='#0f131a';for(let y=1;y<rh-1;y++)for(let x=1;x<rw-1;x++)if(gr[y][x]===0&&(gr[y-1][x]||gr[y+1][x]||gr[y][x-1]||gr[y][x+1]))p2.fillRect(x,y,1,1);
    const cols=['','#1d5e18','#2c9624','#39ff14'];for(let y=1;y<rh-1;y++)for(let x=1;x<rw-1;x++)if(gr[y][x]>0){p2.fillStyle=cols[gr[y][x]];p2.fillRect(x,y,1,1);}
    p2.fillStyle='#b8ff9e';p2.fillRect(cx-Math.round(rad*0.32),cy-Math.round(rad*0.14),Math.max(3,Math.round(rad*0.25)),1);p2.fillRect(cx+Math.round(rad*0.12),cy+Math.round(rad*0.12),Math.max(2,Math.round(rad*0.18)),1);
    return c;
  };
  SPR.arachnid.acidPonds[44]=bakeAP(44); SPR.arachnid.acidPonds[26]=bakeAP(26); SPR.arachnid.acidPonds[22]=bakeAP(22);
}
function drawArachnidLegs(c2,ix,iy,angle,sp,reach,hS,kH,sW,uC,lC,kC,hF,back) {
  const fX=Math.cos(angle),fY=Math.sin(angle),pX=-fY,pY=fX,legs=[];
  for(const side of [-1,1]) for(let li=0;li<3;li++){
    const alt=((li+(side>0?1:0))%2===0)?1:-1,sw=Math.sin(sp)*alt,lf=Math.max(0,Math.cos(sp)*alt)*(kH*0.45),fan=(1-li)*0.48+sw*0.22,la=angle+side*(Math.PI*0.5)-fan*side;
    const hx=ix+(fX*(1-li)*hS*0.45+pX*side*hS*0.42),hy=iy-kH*0.35+(fY*(1-li)*hS*0.45+pY*side*hS*0.42)*C.Y_SQUASH;
    const kx=hx+Math.cos(la)*(reach*0.52),ky=hy+Math.sin(la)*(reach*0.52)*C.Y_SQUASH-kH*0.65-lf*0.4,fx=hx+Math.cos(la)*reach,fy=hy+Math.sin(la)*reach*C.Y_SQUASH-lf;
    if(((hy+fy)*0.5<iy-1)!==back) continue; legs.push({sy:fy,hx,hy,kx,ky,fx,fy});
  }
  legs.sort((a,b)=>a.sy-b.sy); c2.lineCap='round'; c2.lineJoin='round';
  for(const lg of legs){
    c2.strokeStyle='#0f131a';c2.lineWidth=sW+2;c2.beginPath();c2.moveTo(Math.round(lg.hx),Math.round(lg.hy));c2.lineTo(Math.round(lg.kx),Math.round(lg.ky));c2.lineTo(Math.round(lg.fx),Math.round(lg.fy));c2.stroke();
    c2.strokeStyle=hF?'#fff8eb':uC;c2.lineWidth=sW;c2.beginPath();c2.moveTo(Math.round(lg.hx),Math.round(lg.hy));c2.lineTo(Math.round(lg.kx),Math.round(lg.ky));c2.stroke();
    c2.strokeStyle=hF?'#fff8eb':lC;c2.lineWidth=Math.max(1,sW-0.5);c2.beginPath();c2.moveTo(Math.round(lg.kx),Math.round(lg.ky));c2.lineTo(Math.round(lg.fx),Math.round(lg.fy));c2.stroke();
    if(!hF){c2.fillStyle='#0f131a';c2.fillRect(Math.round(lg.kx)-1,Math.round(lg.ky)-3,2,2);c2.fillStyle=kC;c2.fillRect(Math.round(lg.kx)-1,Math.round(lg.ky)-1,2,2);}
  }
}
function drawSpitterQueen(c2,ix,iy,angle,sp,t,state,sf,hF,p2,sc=1.35) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(ix),Math.round(iy));if(sc!==1)c2.scale(sc,sc);
  const bob=-Math.abs(Math.sin(sp))*1.4+(state==='queen_acid_windup'?-sf*2.5:0);
  drawArachnidLegs(c2,0,0,angle,sp,25,11,10,3,'#202838','#a82a24','#4b5d7a',hF,true);
  c2.drawImage((hF?SPR.arachnid.queenBodyFlash:SPR.arachnid.queenBody)[angleToIdx(angle)],-38,Math.round(-52+bob));
  drawArachnidLegs(c2,0,0,angle,sp,25,11,10,3,'#29344a','#d93d43','#5c7296',hF,false);
  const fx=Math.round(Math.cos(angle)*16),fy=Math.round(Math.sin(angle)*12*C.Y_SQUASH-8+bob),drip=Math.floor((t*14)%6);
  c2.fillStyle='#39ff14';c2.fillRect(fx,fy+drip,2,2);
  if(p2&&Math.floor(t*8)%2===0){c2.strokeStyle='rgba(57,255,20,0.45)';c2.lineWidth=1;c2.beginPath();c2.ellipse(0,1,22,10,0,0,Math.PI*2);c2.stroke();}
  c2.restore();
}
function drawBroodGuardian(c2,ix,iy,angle,sp,sc,t,state,sf,hF,gen=0) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(ix),Math.round(iy));if(sc!==1)c2.scale(sc,sc);
  const bob=-Math.abs(Math.sin(sp))*1.1+(state==='guardian_slam_windup'?-sf*4.5:0);
  drawArachnidLegs(c2,0,0,angle,sp,17,8,7,2.5,'#1d242e','#28313d','#526275',hF,true);
  c2.drawImage((hF?SPR.arachnid.guardianBodyFlash:(gen>0?SPR.arachnid.guardianAmber:SPR.arachnid.guardianBody))[angleToIdx(angle)],-24,Math.round(-34+bob));
  drawArachnidLegs(c2,0,0,angle,sp,17,8,7,2.5,'#2b3442','#384454','#6c7e93',hF,false);
  c2.restore();
}
function drawSpiderling(c2,ix,iy,angle,sp,mv,hF) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(ix),Math.round(iy));
  const bob=mv?-Math.abs(Math.sin(sp)):0;
  drawArachnidLegs(c2,0,0,angle,sp,7.5,4,3.5,1,'#228b22','#2eb82e','#39ff14',hF,true);
  c2.drawImage((hF?SPR.arachnid.spiderBodyFlash:SPR.arachnid.spiderBody)[angleToIdx(angle)],-11,Math.round(-15+bob));
  drawArachnidLegs(c2,0,0,angle,sp,7.5,4,3.5,1,'#2eb82e','#39ff14','#b8ff9e',hF,false);
  c2.restore();
}
function drawCustomBossParts(c2,zT,ix,iy,ang,sc,t,state,sf,hF,sil=false) {
  if(zT==='boss_queen'){drawSpitterQueen(c2,ix,iy,ang,t*5.2,t,state,sf,hF||sil,false,sc<1.5?sc*0.78:1.35);return;}
  const sin=Math.sin(ang),cos=Math.cos(ang),pX=-sin,pY=cos;
  const dB=(hz=0,cr=1)=>{const idx=angleToIdx(ang),pose=Math.sin(t*(zT==='boss_stalker'?8:4.2))>=0?1:2,dw=Math.round(36*sc),dh=Math.round(36*sc*cr),dx=Math.round(ix-18*sc),dy=Math.round(iy-27*sc*cr-hz),uo=SPR.upper[zT]||SPR.upper.boss_brute;if(zT!=='boss_archon')c2.drawImage(SPR.lower.boss[idx][pose],dx,dy,dw,dh);c2.drawImage(((hF||sil)?uo.flash:uo.normal)[idx],dx,dy,dw,dh);};
  if(zT==='boss_brute'){dB(0,1);const aA=ang+0.55+(state==='brute_charge_windup'||state==='brute_slam_windup'?-1:Math.sin(t*4.5)*0.22),sx=ix+pX*7*sc,sy=iy-9*sc,ex=sx+Math.cos(aA)*10*sc,ey=sy+Math.sin(aA)*7*sc;c2.strokeStyle=hF?'#fff':'#a84452';c2.lineWidth=Math.max(2,Math.round(1.5*sc));c2.beginPath();c2.moveTo(Math.round(sx),Math.round(sy));c2.lineTo(Math.round(ex),Math.round(ey));c2.stroke();c2.fillStyle=hF?'#fff':'#d9ccb2';c2.fillRect(Math.round(ex-4),Math.round(ey-4),8,8);c2.strokeStyle='#0d1017';c2.lineWidth=1;c2.strokeRect(Math.round(ex-4),Math.round(ey-4),8,8);}
  else if(zT==='boss_stalker'){dB(0,0.84);for(const s of [-1,1]){const bx=Math.round(ix+pX*s*7*sc),by=Math.round(iy-8*sc);c2.strokeStyle=hF?'#fff':'#d866ff';c2.lineWidth=2;c2.beginPath();c2.moveTo(bx,by);c2.lineTo(Math.round(bx+cos*11*sc+pX*s*2*sc),Math.round(by+sin*8*sc));c2.stroke();}}
  else if(zT==='boss_overlord'){dB(0,1.06);const sl=state==='overlord_slam_windup'?-sf*12:0;for(const s of [-1,1]){const gx=Math.round(ix+pX*s*9*sc+cos*3*sc),gy=Math.round(iy-11*sc+sl+pY*s*3);c2.fillStyle=hF?'#fff':'#2a222a';c2.fillRect(gx-4,gy-4,8,8);c2.fillStyle=hF?'#fff':'#e2aa3e';c2.fillRect(gx-3,gy-3,6,3);}}
  else if(zT==='boss_goliath'){dB(0,1.05);const sX=ix+cos*9*sc,sY=iy-10*sc+sin*6*sc;c2.save();c2.strokeStyle=hF?'#fff':'#38d2ff';c2.lineWidth=3;c2.beginPath();c2.arc(Math.round(sX),Math.round(sY),Math.round(6.05*sc),ang-0.78,ang+0.78);c2.stroke();c2.strokeStyle='rgba(122,247,255,0.45)';c2.lineWidth=6;c2.beginPath();c2.arc(Math.round(sX),Math.round(sY),Math.round(5.5*sc),ang-0.72,ang+0.72);c2.stroke();c2.restore();}
  else if(zT==='boss_archon'){const hz=10+Math.sin(t*2.8)*6;dB(hz,1);for(let k=0;k<3;k++){const oa=t*2.8+(k*Math.PI*2)/3,ox=Math.round(ix+Math.cos(oa)*20),oy=Math.round(iy-hz-16+Math.sin(oa)*7);c2.fillStyle=hF?'#fff':'#d96bff';c2.fillRect(ox-3,oy-3,6,6);c2.fillStyle='#fff';c2.fillRect(ox-1,oy-1,2,2);}}
  else dB(0,1);
}
function drawPixelRing(c2,cx,cy,r,col,segs=28){c2.fillStyle=col;for(let i=0;i<segs;i++){const a=(i/segs)*Math.PI*2;c2.fillRect(Math.round(cx+Math.cos(a)*r)-1,Math.round(cy+Math.sin(a)*r*C.Y_SQUASH)-1,2,2);}}
function drawBroodTerritoryMat(c2,n,time) {
  const [cx,cy]=worldToScreen(n.x,n.y,n.floor*C.FLOOR_HEIGHT),grow=Math.min(1,(n.age||1)/0.65),dw=Math.round(256*grow),dh=Math.round(202*grow);
  if(SPR.arachnid.nestMat&&dw>4&&dh>4){c2.save();c2.imageSmoothingEnabled=false;c2.drawImage(SPR.arachnid.nestMat,Math.round(cx-dw*0.5),Math.round(cy-dh*0.5),dw,dh);c2.restore();}
  for(let b=0;b<5;b++){const ba=time*1.8+b*1.25,bd=(8+(b%3)*10)*grow,bx=Math.round(cx+Math.cos(ba)*bd),by=Math.round(cy+Math.sin(ba)*bd*C.Y_SQUASH),pop=Math.floor((time*4+b*1.3)%4);c2.fillStyle=pop===0?'#b8ff9e':'#39ff14';c2.fillRect(bx,by-pop,2,2);}
}
function drawBossTelegraph(c2,z) {
  const [ix,iy]=worldToScreen(z.x,z.y,z.z+2),maxT=Math.max(0.1,z.maxStateTimer||0.9),fr=Math.max(0,Math.min(1,1-(z.stateTimer||0)/maxT));
  if(z.state==='queen_acid_windup'){for(const tg of z.acidTargets||[]){const[tx,ty]=worldToScreen(tg.x,tg.y,z.floor*C.FLOOR_HEIGHT+2),r=tg.r||44;drawPixelRing(c2,tx,ty,r,'#39ff14',28);drawPixelRing(c2,tx,ty,Math.max(4,r*fr),'#b8ff9e',20);}}
  else if(z.state==='guardian_slam_windup'){drawPixelRing(c2,ix,iy,62,'#ff3b30',32);drawPixelRing(c2,ix,iy,Math.max(5,62*fr),'#39ff14',24);c2.fillStyle='rgba(57,255,20,0.20)';c2.fillRect(Math.round(ix-30*fr),Math.round(iy-22*fr),Math.round(60*fr),Math.round(44*fr));}
  else if(z.state==='guardian_charge_windup'){const len=165,dx=z.lungeDirX,dy=z.lungeDirY,px=-dy;for(let d=10;d<=len;d+=6){const[sx,sy]=worldToScreen(z.x+dx*d,z.y+dy*d,z.z+2),[lx,ly]=worldToScreen(z.x+dx*d-px*14,z.y+dy*d-dx*14,z.z+2),[rx,ry]=worldToScreen(z.x+dx*d+px*14,z.y+dy*d+dx*14,z.z+2);c2.fillStyle='#ff3b30';c2.fillRect(Math.round(lx),Math.round(ly),2,2);c2.fillRect(Math.round(rx),Math.round(ry),2,2);if(d<=len*fr){c2.fillStyle='#39ff14';c2.fillRect(Math.round(sx)-2,Math.round(sy)-1,4,3);}}}
  else if(z.state==='brute_charge_windup'||z.state==='stalker_dash_windup'||z.state==='leap_windup'){const len=z.state==='leap_windup'?76:135,[tx,ty]=worldToScreen(z.x+z.lungeDirX*len,z.y+z.lungeDirY*len,z.z+2);c2.save();c2.strokeStyle='rgba(255,55,55,0.45)';c2.lineWidth=z.state==='brute_charge_windup'?18:11;c2.beginPath();c2.moveTo(ix,iy);c2.lineTo(tx,ty);c2.stroke();c2.strokeStyle='#ff3838';c2.lineWidth=2;c2.setLineDash([4,3]);c2.beginPath();c2.moveTo(ix,iy);c2.lineTo(ix+(tx-ix)*fr,iy+(ty-iy)*fr);c2.stroke();if(z.state==='brute_charge_windup'){c2.setLineDash([]);c2.fillStyle='rgba(255,55,55,'+(0.18+fr*0.25)+')';c2.beginPath();c2.ellipse(tx,ty,32*fr,32*fr*C.Y_SQUASH,0,0,Math.PI*2);c2.fill();}c2.restore();}
  else if(z.state==='queen_spit_windup'||z.state==='goliath_barrage_windup'){const isQ=z.state==='queen_spit_windup',sp=isQ?0.36:0.30;c2.save();c2.fillStyle=isQ?'rgba(112,232,102,'+(0.16+fr*0.22)+')':'rgba(56,210,255,'+(0.16+fr*0.22)+')';c2.strokeStyle=isQ?'#84ff66':'#38d2ff';c2.lineWidth=1;c2.beginPath();c2.moveTo(ix,iy);c2.arc(ix,iy,145,z.angle-sp,z.angle+sp);c2.closePath();c2.fill();c2.stroke();c2.restore();}
  else if(z.state==='brute_slam_windup'||z.state==='overlord_slam_windup'){const slamR=z.state==='brute_slam_windup'?80:88;c2.save();c2.strokeStyle='#ff3838';c2.lineWidth=2;c2.beginPath();c2.ellipse(ix,iy,slamR,slamR*C.Y_SQUASH,0,0,Math.PI*2);c2.stroke();c2.fillStyle='rgba(255,56,56,'+(0.18+fr*0.25)+')';c2.beginPath();c2.ellipse(ix,iy,slamR*fr,slamR*fr*C.Y_SQUASH,0,0,Math.PI*2);c2.fill();c2.restore();}
  else if(z.state==='archon_laser_windup'){const[tx,ty]=worldToScreen(z.x+z.lungeDirX*260,z.y+z.lungeDirY*260,z.z+4);c2.save();c2.strokeStyle='rgba(217,107,255,'+(0.32+fr*0.55)+')';c2.lineWidth=3+fr*9;c2.beginPath();c2.moveTo(ix,iy);c2.lineTo(tx,ty);c2.stroke();c2.restore();}
}
function drawZombieShowcase(cv,zType,time) {
  if(!cv||cv.style.display==='none') return;
  const c2=cv.getContext('2d'),w=cv.width,h=cv.height;
  c2.imageSmoothingEnabled=false; c2.clearRect(0,0,w,h);
  const isB=zType.startsWith('boss_')||zType.startsWith('mini_');
  const isT=zType==='tank', isH=zType==='phalanx'||zType==='commander'||zType==='spawner';
  const isFire=zType==='fire_elite', isCryo=zType==='cryo_elite';
  c2.fillStyle='rgba(0,0,0,0.48)'; c2.beginPath(); c2.ellipse(w*0.5,h*0.82,16,7,0,0,Math.PI*2); c2.fill();
  if(zType==='boss_queen') drawSpitterQueen(c2,w*0.5,h*0.78,time*1.1,time*5.2,time,'chase',0,false,false,1.05);
  else if(isB) drawCustomBossParts(c2,zType,w*0.5,h*0.80,time*1.1,zType.startsWith('mini_')?1.05:0.92,time,'chase',0,false);
  else {
    if(isFire||isCryo) drawPixelRing(c2,w*0.5,h*0.80,14,isFire?'#ff7b29':'#7dd3fc',18);
    const idx=angleToIdx(time*1.1),pose=Math.sin(time*4.5)>=0?1:2;
    const la=isT?SPR.lower.tank:isH?SPR.lower.heavy:SPR.lower.zombie;
    const uKey=(isFire||isCryo)?'walker':zType;
    const lImg=la[idx][pose], uImg=(SPR.upper[uKey]||SPR.upper.walker).normal[idx];
    const rs=lImg.width, fit=rs===64?0.90:1.45, dw=Math.round(rs*fit), dh=dw;
    const dx=Math.round(w*0.5-dw*0.5), dy=Math.round(h*0.80-dw*0.72+Math.sin(time*4.5)*0.6);
    c2.drawImage(lImg,dx,dy,dw,dh);
    c2.drawImage(uImg,dx,dy,dw,dh);
    if(isFire||isCryo){
      c2.save(); c2.globalAlpha=0.45; c2.globalCompositeOperation='source-atop';
      c2.fillStyle=isFire?'#ff6a1e':'#7dd3fc';
      c2.fillRect(0,0,w,h);
      c2.restore();
    }
  }
}
Object.assign(DS.gfx, {
  buildArachnidCaches, drawArachnidLegs, drawSpitterQueen, drawBroodGuardian, drawSpiderling,
  drawCustomBossParts, drawBossTelegraph, drawBroodTerritoryMat, drawPixelRing, drawZombieShowcase
});
DS.art = Object.assign(DS.art || {}, { drawZombieShowcase });
})();