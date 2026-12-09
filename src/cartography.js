import {gardenText} from './garden-lettering.js';
import {drawRegionalStations} from './regional-map-labels.js';
import {terrainContours} from './terrain-contours.js';
import {PLACES} from './fieldwork.js';
import {POTATO_PLOTS} from './potato-field-layout.js';
import {PADDY_PLOTS,paddyLandLabel} from './rice-paddy-layout.js';
import {POT_YARD} from './pot-yard-layout.js';
import {HABITATS,habitatWater} from './world-habitats.js';
import { BEDS } from './navigation.js';
import { ORCHARDS } from './orchard-models-layout.js';
import { BRIDGE_X, HOME, isOcean, landmarkClearing, pathDistance, riverWidth, riverZ, routesFor, terrainHeight } from './world-terrain.js';

const colors = {
  meadow: { land:'#d6d7ad', grove:'#b4c39a', ink:'#75896c', hill:'#a2a982', water:'#86b2a5', ripple:'#c0d5ba', trail:'#efe2b7', timber:'#907650' },
  coast: { land:'#ddd8b4', grove:'#adc5ab', ink:'#728f81', hill:'#aaa88a', water:'#80b4b7', ripple:'#c5ddd0', trail:'#f4e5bd', timber:'#9b805f' },
  highland: { land:'#cecfad', grove:'#b4be9c', ink:'#778c7b', hill:'#9c9d82', water:'#8caeab', ripple:'#c6d6be', trail:'#eee0bd', timber:'#8b775d' },
};
const landmarkNames={...Object.fromEntries(Object.entries(PLACES).map(([id,place])=>[id,place.name])),orchard:'과수원'};
const bases = new Map();
const atlases = new WeakMap();
const WORLD_HALF = 48;
const WALK_LIMIT = 24;
const ATLAS_SPAN = 51;
const MINI_SPAN = 25;
const PIXELS = 1024;

function surface(reference, width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const c = reference.ownerDocument.createElement('canvas');
  c.width = width; c.height = height;
  return c;
}

function rng(seed) {
  let state = seed;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function path(ctx, points, closed = false) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let n = 1; n < points.length; n++) ctx.lineTo(points[n][0], points[n][1]);
  if (closed) ctx.closePath();
}

function drawWater(ctx, region, p, random) {
  const north = [], south = [], shore = [];
  for (let x = -WORLD_HALF; x <= WORLD_HALF; x += .5) {
    north.push([x,riverZ(x) - riverWidth(x)]);
    south.push([x,riverZ(x) + riverWidth(x)]);
    if (region === 'coast') {
      let lo = -WORLD_HALF, hi = 0;
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) / 2;
        if (isOcean('coast', x, mid)) lo = mid; else hi = mid;
      }
      shore.push([x,(lo + hi) / 2]);
    }
  }
  ctx.fillStyle = p.water; ctx.strokeStyle = p.ink; ctx.lineWidth = .12;
  path(ctx, [...north, ...south.reverse()], true); ctx.fill(); ctx.stroke();
  if (shore.length) {
    path(ctx, [[-WORLD_HALF,-WORLD_HALF],...shore,[WORLD_HALF,-WORLD_HALF]], true);
    ctx.fill(); ctx.stroke();
  }
  const site=HABITATS[region];
  if(site?.pool){
    const pool=site.pool,cx=site.cx+pool.x,cz=site.cz+pool.z,edge=[];
    for(let i=0;i<48;i++){
      const angle=i*Math.PI/24,dx=pool.rx*Math.cos(angle),dz=pool.rz*Math.sin(angle);
      let lo=0,hi=1.40;
      for(let k=0;k<9;k++){
        const t=(lo+hi)/2;
        if(habitatWater(region,cx+dx*t,cz+dz*t))lo=t;else hi=t;
      }
      edge.push([cx+dx*lo,cz+dz*lo]);
    }
    path(ctx,edge,true);ctx.fill();ctx.strokeStyle=p.ink;ctx.stroke();
  }
  ctx.strokeStyle = p.ripple; ctx.lineWidth = .085;
  ctx.beginPath();
  for (let i = 0; i < 440; i++) {
    const x = (random()-.5)*WORLD_HALF*2;
    const z = i < 210 ? riverZ(x) + (random()-.5)*riverWidth(x)*1.5 : -14-random()*34;
    if (i >= 210 && (region !== 'coast' || !isOcean(region,x,z))) continue;
    const w = .10 + random()*.46;
    ctx.moveTo(x-w,z); ctx.quadraticCurveTo(x,z+.10,x+w,z);
  }
  ctx.stroke();
}

function woods(ctx, region, p, random) {
  // Repeated tree marks denote wooded areas. Keep roads, buildings, shores and the farm clear.
  for (let i = 0; i < 660; i++) {
    const x = (random()-.5)*WORLD_HALF*2, z = (random()-.5)*WORLD_HALF*2;
    if (Math.hypot(x,z) < 12 || isOcean(region,x,z) || Math.abs(z-riverZ(x)) < riverWidth(x)+2.1 ||
        landmarkClearing(region,x,z) || pathDistance(x,z,region) < 2.2 || (x > 2 && x < 15 && z > 5 && z < 16)) continue;
    const h = .5 + random()*.85;
    ctx.fillStyle = p.grove; ctx.strokeStyle = p.ink; ctx.lineWidth = .067;
    ctx.beginPath();
    if (region === 'highland') {
      ctx.moveTo(x,z-h); ctx.lineTo(x-h*.43,z-h*.15); ctx.lineTo(x-h*.23,z-h*.18);
      ctx.lineTo(x-h*.54,z+h*.19); ctx.lineTo(x+h*.54,z+h*.19);
      ctx.lineTo(x+h*.23,z-h*.18); ctx.lineTo(x+h*.43,z-h*.15);
    } else {
      ctx.moveTo(x-h*.48,z);
      ctx.bezierCurveTo(x-h*.76,z-h*.4,x-h*.39,z-h*.85,x-h*.16,z-h*.8);
      ctx.bezierCurveTo(x+h*.05,z-h*1.16,x+h*.51,z-h*.68,x+h*.46,z-h*.40);
      ctx.bezierCurveTo(x+h*.82,z-h*.08,x+h*.46,z+h*.26,x+h*.19,z+h*.14);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x,z-h*.24); ctx.lineTo(x,z+h*.35); ctx.stroke();
  }
}

function cartographicSigns(ctx, points, p, region, ownsAnnex, paddyLand) {
  const x = BRIDGE_X, z = riverZ(x);
  ctx.fillStyle = p.timber; ctx.fillRect(x-1.12,z-3.1,2.24,6.2);
  ctx.fillStyle = '#e2c99b';
  for (let i=0; i<11; i++) ctx.fillRect(x-.91,z-3.05+i*.56,1.82,.48);
  const [hx,hz] = HOME;
  ctx.fillStyle = '#7a785c'; ctx.strokeStyle = '#f0dfb3'; ctx.lineWidth = .15;
  path(ctx, [[hx-2.2,hz-1.85],[hx+2.2,hz-1.85],[hx+2.2,hz+1.85],[hx-2.2,hz+1.85]], true);ctx.fill();
  ctx.fillStyle = '#9ca288';
  path(ctx, [[hx-2.2,hz-1.85],[hx+2.2,hz-1.85],[hx+1.38,hz],[hx-1.38,hz]], true);ctx.fill();
  path(ctx, [[hx-2.2,hz+1.85],[hx-1.38,hz],[hx+1.38,hz],[hx+2.2,hz+1.85]]);ctx.stroke();
  for (const [bx,bz] of BEDS) {
    ctx.fillStyle = '#9a7954'; ctx.fillRect(bx-2.15,bz-1.10,4.3,2.2);
    ctx.strokeStyle = '#e1cb98'; ctx.lineWidth = .13; ctx.strokeRect(bx-2.06,bz-1.01,4.12,2.02);
    ctx.strokeStyle = '#c4b280'; ctx.lineWidth = .12;
    for (let row=0; row<3; row++) { path(ctx,[[bx-1.71,bz-.52+row*.52],[bx+1.71,bz-.52+row*.52]]);ctx.stroke(); }
  }
  for (const [x,z] of ORCHARDS[region].spots) {
    ctx.fillStyle='#879669';ctx.strokeStyle='#687959';ctx.lineWidth=.11;
    ctx.beginPath();ctx.ellipse(x,z,.50,.39,-.44,0,2*Math.PI);ctx.fill();ctx.stroke();
  }
  const yard=POT_YARD;
  ctx.save();ctx.fillStyle='#d4c49e';ctx.strokeStyle='#98886a';ctx.lineWidth=.12;ctx.setLineDash([.29,.27]);
  ctx.fillRect(yard.x-yard.width/2,yard.z-yard.depth/2,yard.width,yard.depth);
  ctx.strokeRect(yard.x-yard.width/2,yard.z-yard.depth/2,yard.width,yard.depth);ctx.restore();
  if(region==='meadow')for(const plot of POTATO_PLOTS){
    const x=plot.x-plot.width/2,z=plot.z-plot.depth/2;
    const cultivated=plot===POTATO_PLOTS[0]||ownsAnnex;
    ctx.fillStyle=cultivated?'#b49a74':'#aab68a';ctx.fillRect(x,z,plot.width,plot.depth);
    ctx.strokeStyle='#8e775a';ctx.lineWidth=.15;
    if(cultivated){path(ctx,[[x+.20,plot.z],[x+plot.width-.20,plot.z]]);ctx.stroke();}
    else{ctx.save();ctx.setLineDash([.32,.26]);ctx.strokeRect(x,z,plot.width,plot.depth);ctx.restore();}
  }
  if(region==='meadow')for(const paddy of PADDY_PLOTS){
    const x=paddy.x-paddy.width/2,z=paddy.z-paddy.depth/2;
    if(paddy.id==='riceAnnex'&&paddyLand!=='ready'){
      ctx.save();ctx.fillStyle=paddyLand==='owned'?'#b8ab86':'#a9b78b';ctx.fillRect(x,z,paddy.width,paddy.depth);
      ctx.strokeStyle='#827e60';ctx.lineWidth=.15;ctx.setLineDash([.38,.25]);ctx.strokeRect(x,z,paddy.width,paddy.depth);ctx.restore();continue;
    }
    ctx.fillStyle='#95b1a0';ctx.fillRect(x,z,paddy.width,paddy.depth);
    ctx.strokeStyle='#938666';ctx.lineWidth=.25;ctx.strokeRect(x,z,paddy.width,paddy.depth);
    ctx.strokeStyle='#6f8c71';ctx.lineWidth=.12;
    for(const row of [.26,.5,.74]){path(ctx,[[x+.28,z+row*paddy.depth],[x+paddy.width-.28,z+row*paddy.depth]]);ctx.stroke();}
  }
  for (const at of points) {
    if (at.id === 'cottage' || at.id === 'bridge') continue;
    ctx.save();ctx.translate(at.x,at.z);
    ctx.fillStyle='#f3dfac';ctx.strokeStyle='#746f51';ctx.lineWidth=.14;
    ctx.beginPath();ctx.arc(0,0,1.08,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle = '#8f8051';
    if(at.id==='gardenGate'){
      for(const x of [-.56,.56]){path(ctx,[[x,.51],[x,-.49]]);ctx.stroke();}
      path(ctx,[[-.68,-.40],[0,-.59],[.68,-.40]]);ctx.stroke();
      path(ctx,[[-.46,-.13],[.46,-.13],[.46,.23],[-.46,.23]],true);ctx.fill();
    }else if(at.id==='potYard'){
      path(ctx,[[-.49,-.20],[.49,-.20],[.34,.50],[-.34,.50]],true);ctx.fill();
      path(ctx,[[-.56,-.31],[.56,-.31]]);ctx.lineWidth=.12;ctx.stroke();
      ctx.beginPath();ctx.ellipse(-.15,-.57,.28,.13,.48,0,Math.PI*2);ctx.fill();
    }else if(at.id==='rainGarden'){
      ctx.fillStyle='#6c9795';path(ctx,[[0,-.61],[-.34,-.03],[-.30,.36],[0,.53],[.30,.36],[.34,-.03]],true);ctx.fill();
    }else if(at.id==='oxField'){
      ctx.strokeStyle='#866643';ctx.lineWidth=.14;
      for(const n of [-.30,0,.30]){path(ctx,[[-.54,n+.22],[.54,n-.22]]);ctx.stroke();}
    }else if(at.id==='oliveTerrace'){
      ctx.strokeStyle='#718165';path(ctx,[[-.53,.47],[-.03,-.04],[.51,-.52]]);ctx.stroke();
      for(const [x,z] of [[-.19,.09],[.16,-.16]]){
        ctx.fillStyle='#64586b';ctx.beginPath();ctx.ellipse(x+.12,z+.20,.17,.25,-.26,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#7e926e';ctx.beginPath();ctx.ellipse(x-.10,z-.20,.29,.11,.74,0,Math.PI*2);ctx.fill();
      }
    }else if(Number.isInteger(at.potatoIndex)){
      ctx.beginPath();ctx.ellipse(-.08,.10,.54,.35,-.36,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#e7cc94';ctx.fillRect(-.25,.06,.12,.09);ctx.fillRect(.11,-.03,.1,.08);
    }else if(Number.isInteger(at.paddyIndex)){
      path(ctx,[[-.51,.55],[-.07,-.10],[.41,-.58]]);ctx.stroke();
      for(let i=0;i<3;i++){
        const x=-.21+i*.20,z=.04-i*.22;ctx.beginPath();ctx.ellipse(x,z-.13,.12,.21,.44,0,Math.PI*2);ctx.fill();
        ctx.beginPath();ctx.ellipse(x+.15,z+.08,.20,.10,-.47,0,Math.PI*2);ctx.fill();
      }
    }else if(at.id==='orchard'){
      ctx.beginPath();ctx.arc(-.19,.12,.36,0,Math.PI*2);ctx.arc(.17,.13,.36,0,Math.PI*2);ctx.fill();
      path(ctx,[[0,-.13],[.08,-.45]]);ctx.stroke();
      ctx.beginPath();ctx.ellipse(.28,-.46,.26,.12,-.26,0,Math.PI*2);ctx.fill();
    }else if(at.id==='springNursery'){
      path(ctx,[[-.52,.15],[.50,.15],[.36,.60],[-.37,.60]],true);ctx.fill();
      path(ctx,[[0,.12],[0,-.37]]);ctx.stroke();
      ctx.beginPath();ctx.ellipse(-.21,-.32,.29,.14,.45,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.ellipse(.21,-.48,.31,.16,-.50,0,Math.PI*2);ctx.fill();
    }else if(at.id==='tidePool'){
      for(let i=0;i<2;i++){
        const z=-.09+i*.32;ctx.beginPath();ctx.moveTo(-.68,z);ctx.bezierCurveTo(-.29,z-.41,.05,z+.30,.64,z-.08);ctx.stroke();
      }
      ctx.beginPath();ctx.arc(-.11,-.34,.16,0,Math.PI*2);ctx.fill();
    }else if(at.id==='alpineTerrace'){
      path(ctx,[[.02,.64],[.02,-.50]]);ctx.stroke();
      path(ctx,[[-.30,-.20],[.41,-.20],[.63,-.39],[.63,-.03],[.40,-.19]],true);ctx.fill();
      path(ctx,[[.08,-.45],[-.44,-.34],[-.38,-.58]],true);ctx.fill();
      path(ctx,[[-.38,.64],[.38,.64]]);ctx.stroke();
    }else if(at.id === 'apiary'){
      for(let row=0;row<3;row++){const w=1.12-row*.18;ctx.fillRect(-w/2,.24-row*.32,w,.24);}
      path(ctx,[[-.36,-.44],[0,-.65],[.36,-.44]],true);ctx.fill();
    }else if(at.id === 'tideLanding'){
      path(ctx,[[-.68,.15],[.67,.15],[.35,.48],[-.40,.48]],true);ctx.fill();
      path(ctx,[[.04,-.70],[.52,-.02],[.04,-.02]],true);ctx.fill();
      path(ctx,[[0,-.65],[0,.1]]);ctx.stroke();
    }else{
      ctx.beginPath();ctx.arc(0,-.17,.53,Math.PI,0);ctx.lineTo(.53,.55);ctx.lineTo(.28,.55);ctx.lineTo(.28,-.17);
      ctx.arc(0,-.17,.28,0,Math.PI,true);ctx.lineTo(-.28,.55);ctx.lineTo(-.53,.55);ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
}

function makeBase(canvas, region, landmarks, p, ownsAnnex, paddyLand) {
  const map = surface(canvas,PIXELS,PIXELS), ctx = map.getContext('2d');
  const random = rng(region === 'coast' ? 139 : region === 'highland' ? 223 : 311);
  const scale = PIXELS / (WORLD_HALF*2);
  ctx.setTransform(scale,0,0,scale,PIXELS/2,PIXELS/2);
  ctx.fillStyle = p.land;ctx.fillRect(-WORLD_HALF,-WORLD_HALF,WORLD_HALF*2,WORLD_HALF*2);
  terrainContours(ctx,{left:-WORLD_HALF,top:-WORLD_HALF,width:WORLD_HALF*2,height:WORLD_HALF*2,
    step:1.5,levels:[.16,.38,.65,.95,1.3,1.7,2.15],elevation:(x,z)=>terrainHeight(region,x,z),ink:p.hill});
  woods(ctx,region,p,random);
  ctx.lineJoin='round';ctx.lineCap='round';
  for (const route of routesFor(region)) {
    path(ctx,route);
    ctx.strokeStyle = p.hill; ctx.lineWidth=1.52;ctx.stroke();
    ctx.strokeStyle = p.trail;ctx.lineWidth=1.27;ctx.stroke();
  }
  drawWater(ctx,region,p,random);
  cartographicSigns(ctx,landmarks,p,region,ownsAnnex,paddyLand);
  ctx.strokeStyle = p.ink;ctx.lineWidth=.1;ctx.setLineDash([.4,.5]);
  ctx.strokeRect(-WALK_LIMIT,-WALK_LIMIT,WALK_LIMIT*2,WALK_LIMIT*2);
  return map;
}

function baseFor(canvas, region, landmarks, ownsAnnex, paddyLand) {
  let cached = bases.get(region);
  if (cached?.landmarks === landmarks && cached.ownsAnnex === ownsAnnex && cached.paddyLand === paddyLand) return cached.map;
  const signature = landmarks.map(({id,x,z}) => [id,x,z].join(',')).join('/');
  if (!cached || cached.signature !== signature || cached.ownsAnnex !== ownsAnnex || cached.paddyLand !== paddyLand) {
    cached = { signature, ownsAnnex, paddyLand, map:makeBase(canvas,region,landmarks,colors[region],ownsAnnex,paddyLand) };
    bases.set(region,cached);
  }
  cached.landmarks = landmarks;
  return cached.map;
}

function frame(canvas, mini, player) {
  const k = Math.min(canvas.width,canvas.height)/(mini ? MINI_SPAN : ATLAS_SPAN);
  const x = mini ? player?.x ?? 0 : 0, z = mini ? player?.z ?? 0 : 0;
  return { k, left:canvas.width/2-x*k, top:canvas.height/2-z*k };
}
function paintBase(ctx, base, view, width, height, p) {
  ctx.fillStyle=p.land;ctx.fillRect(0,0,width,height);
  ctx.drawImage(base,view.left-WORLD_HALF*view.k,view.top-WORLD_HALF*view.k,WORLD_HALF*2*view.k,WORLD_HALF*2*view.k);
}
function annotate(canvas,ctx,view){
  const {width:w,height:h}=canvas;
  const unit=Math.min(w,h)/540,pixelRatio=w/(canvas.clientWidth||w);
  // Screen north is world -Z. The scale bar measures five world metres.
  ctx.save();const compass=Math.max(unit,pixelRatio*.82);
  ctx.translate(w-31*compass,30*compass);ctx.scale(compass,compass);
  ctx.font='600 16px '+gardenText;ctx.textAlign='center';ctx.fillStyle='#4f6654';
  ctx.fillText('N',0,-10);
  path(ctx,[[0,3],[-5,19],[0,15]],true);ctx.fill();
  ctx.fillStyle='#e8dfb9';path(ctx,[[0,3],[5,19],[0,15]],true);ctx.fill();
  ctx.strokeStyle='#677a64';ctx.lineWidth=1;path(ctx,[[0,3],[5,19],[0,15],[-5,19]],true);ctx.stroke();
  ctx.restore();
  const x=18*unit, y=h-15*unit, length=5*view.k;
  ctx.strokeStyle='#62725c';ctx.lineWidth=1.8*unit;
  path(ctx,[[x,y-5*unit],[x,y],[x+length,y],[x+length,y-5*unit]]);ctx.stroke();
  ctx.fillStyle='#4b5a49';ctx.font='500 '+Math.max(12*pixelRatio,12*unit)+'px '+gardenText;ctx.textAlign='center';ctx.fillText('5 m',x+length/2,y-9*unit);
}

const compactLabels={cottage:'오두막',bridge:'건널목',gardenGate:'텃밭 문패',potYard:'화분 마당',rainGarden:'빗물정원',oxField:'공동 경작지',oliveTerrace:'올리브밭',potatoHome:'감자 첫이랑',potatoAnnex:'감자 곁이랑',riceLower:'아랫논',riceUpper:'윗논',
  apiary:'양봉장',springNursery:'모종원',tidePool:'조간대 텃밭',tideLanding:'선착장',alpineTerrace:'관측밭',stoneGate:'바람의 돌문'};
const bedStop={id:'beds',x:0,z:5.6};
function markDestinations(canvas,ctx,view,points,paddyLand){
  const compact=canvas.clientWidth&&canvas.clientWidth<460;
  const markers=[...points.filter(p=>landmarkNames[p.id]),bedStop].map(station=>({
    station,x:view.left+station.x*view.k,y:view.top+station.z*view.k,
    label:station.id==='riceAnnex'?paddyLandLabel(paddyLand):compact&&compactLabels[station.id]||landmarkNames[station.id]||'나의 텃밭',
    above:station.id==='riceAnnex',
    left:station.id==='cottage'||station.id==='apiary'||station.id==='alpineTerrace'||station.id==='riceAnnex'||station.id==='orchard'&&station.x<0
  }));
  drawRegionalStations(canvas,ctx,markers,false,'#f7f1ddeb','#3b503e');
}

function playerMark(ctx, view, player, radius) {
  if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return;
  ctx.save();ctx.translate(view.left+player.x*view.k,view.top+player.z*view.k);
  ctx.fillStyle='#fdf1cf';ctx.strokeStyle='#6c775c';ctx.lineWidth=radius*.12;
  ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.fill();ctx.stroke();
  ctx.rotate(Math.PI-(Number.isFinite(player.angle)?player.angle:0));
  ctx.fillStyle='#426958';
  path(ctx,[[0,-radius*.78],[-radius*.52,radius*.59],[0,radius*.30],[radius*.52,radius*.59]],true);ctx.fill();ctx.restore();
}

const noLandmarks = [];
export function drawMap(canvas, regionId, landmarks, playerPosition, options = {}) {
  if (!canvas?.width || !canvas.height || !Object.hasOwn(colors,regionId)) return;
  const ctx=canvas.getContext('2d'), points=Array.isArray(landmarks)?landmarks:noLandmarks;
  const mini=Boolean(options.mini), w=canvas.width, h=canvas.height;
  const view=frame(canvas,mini,playerPosition), base=baseFor(canvas,regionId,points,regionId==='meadow'&&!!options.ownsPotatoAnnex,regionId==='meadow'?options.paddyLand:undefined);
  ctx.save();ctx.setTransform(1,0,0,1,0,0);
  if (mini) {
    paintBase(ctx,base,view,w,h,colors[regionId]);
  } else {
    let cache=atlases.get(canvas);
    if(!cache || cache.base!==base || cache.w!==w || cache.h!==h) {
      const paper=surface(canvas,w,h), pen=paper.getContext('2d');
      paintBase(pen,base,view,w,h,colors[regionId]);
      cache={paper,base,w,h};atlases.set(canvas,cache);
    }
    ctx.drawImage(cache.paper,0,0);
    annotate(canvas,ctx,view);
    markDestinations(canvas,ctx,view,points,options.paddyLand);
  }
  if(options.keeper?.visible){
    const keeper=options.keeper,x=view.left+keeper.x*view.k,y=view.top+keeper.z*view.k;
    const size=Math.min(w,h)*(mini?.023:.013);
    ctx.save();ctx.translate(x,y);ctx.fillStyle='#a86842';ctx.strokeStyle='#fff5d1';ctx.lineWidth=Math.max(1,size*.18);
    ctx.beginPath();ctx.roundRect(-size,-size,size*2,size*1.62,size*.42);ctx.fill();ctx.stroke();
    ctx.fillStyle='#fff5d1';ctx.fillRect(-size*.5,-size*.45,size*.23,size*.35);ctx.fillRect(size*.27,-size*.45,size*.23,size*.35);ctx.restore();
  }
  playerMark(ctx,view,playerPosition,Math.min(w,h)*(mini?.065:.017));
  ctx.restore();
}

/** Convert an atlas pointer's viewport coordinates to its ground position. North is negative Z. */
export function mapPoint(canvas, clientX, clientY, regionId) {
  if (!canvas?.width || !canvas.height || !Object.hasOwn(colors,regionId) || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  const rect=canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  // getBoundingClientRect includes the atlas's CSS border; the bitmap fills its content box.
  const width=canvas.clientWidth || rect.width, height=canvas.clientHeight || rect.height;
  const left=rect.left+(canvas.clientLeft || 0), top=rect.top+(canvas.clientTop || 0);
  if(clientX<left || clientX>left+width || clientY<top || clientY>top+height) return null;
  const view=frame(canvas,false);
  const x=((clientX-left)*canvas.width/width-view.left)/view.k;
  const z=((clientY-top)*canvas.height/height-view.top)/view.k;
  return Math.abs(x)<=WALK_LIMIT && Math.abs(z)<=WALK_LIMIT ? {x,z} : null;
}
