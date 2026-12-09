import {afterGardenFonts,gardenText} from './garden-lettering.js';
import {REGIONS} from './farm.js';
import {drawRegionalStations,regionalStationAt} from './regional-map-labels.js';
import {terrainContours,terrainWash} from './terrain-contours.js';
import {trailWaterways} from './trail-world-paths.js';
import {trailBetween,trailProgress} from './trails.js';

const sheet={left:-55,top:-38,width:110,height:76};
const paperColors=['#f1e9d2','#e9e6ce','#dde1c5','#d1d8ba','#bccbad','#a7b99b','#94a88e'];
const contours={
  estuary:[.25,.65,1.05,1.5,1.95,2.55],
  pass:[.8,2.4,4,5.6,7.2,8.8],
  headland:[.7,2.05,3.4,4.75,6.1,7.45],
};
const bridgeNames={pier:'나무다리',arch:'아치형 돌다리',rope:'밧줄다리'};
const papers=new Map();

function drawGround(spec,world){
  const paper=document.createElement('canvas'),pixels=6;
  paper.width=sheet.width*pixels;paper.height=sheet.height*pixels;
  const ctx=paper.getContext('2d'),levels=contours[spec.id],water=trailWaterways(spec);
  ctx.setTransform(pixels,0,0,pixels,-sheet.left*pixels,-sheet.top*pixels);
  const reading={water:false,y:0};
  function level(x,z){
    world.rainSurface(x,z,reading);
    return reading.water?levels[0]-1:reading.y;
  }
  if(world?.rainSurface){
    terrainWash(ctx,{...sheet,step:.46,colorAt(x,z){
      const y=level(x,z);
      if(reading.water){
        return water.coastal&&water.seaDistance(x,z)>-.96?'#a5c7c3':'#b2cfca';
      }
      let band=0;
      while(band<levels.length&&y>=levels[band])band++;
      return paperColors[band];
    }});
    terrainContours(ctx,{...sheet,step:.7,levels,elevation:level,ink:'#768268',lineWidth:.13,opacity:.60});
  }else{
    ctx.fillStyle=paperColors[0];ctx.fillRect(sheet.left,sheet.top,sheet.width,sheet.height);
  }
  // Use the same centre line, boards and bank-to-bank length as the 3D crossing.
  ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
  for(const [i,[x,z]] of spec.route.entries()){if(i)ctx.lineTo(x,z);else ctx.moveTo(x,z);}
  ctx.strokeStyle='#938269';ctx.lineWidth=1.26;ctx.stroke();
  ctx.strokeStyle='#f9f1d8';ctx.lineWidth=.82;ctx.stroke();
  const {x,half,width,style}=spec.bridge;
  ctx.fillStyle=style==='arch'?'#a3a895':'#ba9a71';ctx.fillRect(x-width/2,-half,width,half*2);
  ctx.lineWidth=.23;ctx.strokeStyle=style==='arch'?'#676f64':'#806b51';
  ctx.strokeRect(x-width/2,-half,width,half*2);
  ctx.beginPath();
  for(let z=-half+.72;z<half;z+=style==='arch'?1.1:.72){ctx.moveTo(x-width/2,z);ctx.lineTo(x+width/2,z);}
  ctx.lineWidth=.11;ctx.stroke();
  return paper;
}

function drawHeading(ctx,x,y,angle,r){
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI-angle);ctx.beginPath();
  ctx.moveTo(0,-r);ctx.lineTo(r*.69,r*.78);ctx.lineTo(0,r*.48);ctx.lineTo(-r*.69,r*.78);ctx.closePath();
  ctx.fillStyle='#a24f2e';ctx.fill();ctx.strokeStyle='#fff7e7';ctx.lineWidth=r*.20;ctx.stroke();ctx.restore();
}

function drawMini(canvas,trip,position){
  const ctx=canvas.getContext('2d'),{width:w,height:h}=canvas,points=trip.points;
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
  const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs),margin=Math.min(w,h)*.19;
  const k=Math.min((w-2*margin)/Math.max(15,x1-x0),(h-2*margin)/Math.max(15,z1-z0));
  const px=x=>w/2+(x-(x0+x1)/2)*k,py=z=>h/2+(z-(z0+z1)/2)*k;
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#e9e4cb';ctx.fillRect(0,0,w,h);
  ctx.beginPath();
  for(const [i,p] of points.entries()){if(i)ctx.lineTo(px(p.x),py(p.z));else ctx.moveTo(px(p.x),py(p.z));}
  ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='#c2b58c';ctx.lineWidth=11;ctx.stroke();
  ctx.strokeStyle='#f9f5db';ctx.lineWidth=5;ctx.stroke();
  const middle=trip.world?.landmarks[1]??trailBetween(trip.from,trip.to).middle;
  for(const [p,r,color] of [[points[0],6,'#5b6b4a'],[points.at(-1),6,'#5b6b4a'],[middle,4.5,'#aa8047']]){
    ctx.beginPath();ctx.arc(px(p.x),py(p.z),r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
    ctx.strokeStyle='#fcf5df';ctx.lineWidth=2;ctx.stroke();
  }
  drawHeading(ctx,px(position.x),py(position.z),position.angle,10);
}

function itinerary(trip){
  const spec=trailBetween(trip.from,trip.to);
  return [
    {name:REGIONS[trip.from].name,role:'출발',command:'trail-backtrack',point:trip.points[0]},
    {name:spec.middle.name,role:'표본함',command:'trail-sample-walk',point:spec.middle},
    {name:REGIONS[trip.to].name,role:'도착',command:'trail-follow',point:trip.points.at(-1)},
  ];
}

function drawFull(canvas,paper,stops,position){
  const displayWidth=canvas.clientWidth,displayHeight=canvas.clientHeight;
  if(!displayWidth||!displayHeight)return;
  const dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(displayWidth*dpr);canvas.height=Math.round(displayHeight*dpr);
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const k=Math.min(w/38,h/sheet.height),px=x=>w/2+k*x,py=z=>h/2+k*z;
  ctx.fillStyle='#f1ead8';ctx.fillRect(0,0,w,h);
  ctx.drawImage(paper,px(sheet.left),py(sheet.top),sheet.width*k,sheet.height*k);
  const markers=stops.map(({point,name,role,command})=>({
    station:command,x:px(point.x),y:py(point.z),label:role==='표본함'?name+' 표본함':role+' · '+name,
    left:role==='표본함',
  }));
  drawRegionalStations(canvas,ctx,markers,false,'#faf6e9ed','#334539');
  drawHeading(ctx,px(position.x),py(position.z),position.angle,8.8*dpr);

  const x=10*dpr,y=h-12*dpr;
  ctx.save();ctx.strokeStyle='#334539';ctx.lineWidth=1.3*dpr;
  ctx.font='500 '+12*dpr+'px '+gardenText;ctx.textBaseline='bottom';ctx.fillStyle='#334539';
  ctx.fillText('10 m',x,y-3*dpr);ctx.beginPath();ctx.moveTo(x,y-3*dpr);ctx.lineTo(x,y);ctx.lineTo(x+10*k,y);ctx.lineTo(x+10*k,y-3*dpr);ctx.stroke();ctx.restore();
}

export function drawTrailAtlas(canvas,trip,position,mini=false){
  if(mini){drawMini(canvas,trip,position);return;}
  const spec=trailBetween(trip.from,trip.to),stops=itinerary(trip);
  if(!papers.has(spec.id)&&trip.world?.rainSurface)papers.set(spec.id,drawGround(spec,trip.world));
  const paper=papers.get(spec.id)??drawGround(spec,trip.world),paint=()=>drawFull(canvas,paper,stops,position);
  paint();
  const dialog=canvas.closest('dialog');
  afterGardenFonts(()=>{if(canvas.isConnected&&dialog?.open)paint();});
  const release=()=>{observer.disconnect();dialog?.removeEventListener('close',release);};
  const observer=new ResizeObserver(()=>{
    if(canvas.isConnected)paint();else release();
  });
  observer.observe(canvas);
  dialog?.addEventListener('close',release,{once:true});
  canvas.addEventListener('click',event=>{
    const command=regionalStationAt(canvas,event);
    if(command)canvas.closest('.trail-atlas').querySelector('[data-cmd="'+command+'"]').click();
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse')canvas.style.cursor=regionalStationAt(canvas,event)?'pointer':'';
  });
}

export function trailAtlasContent(trip,position){
  const spec=trailBetween(trip.from,trip.to),current=trailProgress(trip.points,position),stops=itinerary(trip);
  const bridgeAt=trailProgress(trip.points,spec.middle).progress;
  const distances=[current.progress,Math.abs(current.progress-bridgeAt),current.remaining];
  const nearby=stops.find(stop=>Math.hypot(stop.point.x-position.x,stop.point.z-position.z)<(stop.role==='표본함'?1.9:2.15));
  const location=nearby?nearby.name+' 곁':current.progress<bridgeAt?stops[0].name+'과 '+spec.middle.name+' 사이':spec.middle.name+'와 '+stops[2].name+' 사이';
  const direction=trip.points.at(-1).z<trip.points[0].z?'북쪽':'남쪽';
  const buttons=stops.map(({name,role,command},i)=>`<button type="button" class="trail-stop" data-cmd="${command}" aria-label="${name} ${role==='표본함'?'표본함':'표지'}까지 걷기"><span class="trail-role">${role}</span><strong>${name}</strong><span class="trail-stop-distance">${Math.ceil(distances[i])} m</span><i data-lucide="chevron-right" aria-hidden="true"></i></button>`).join('');
  return `<section class="trail-atlas"><header class="trail-title"><h3>${spec.name}</h3><button type="button" class="trail-photos" data-cmd="open-photos"><i data-lucide="camera" aria-hidden="true"></i>사진일지</button></header>
    <figure class="trail-figure"><div class="trail-chart"><canvas id="trip-map" role="img" aria-label="${spec.name}. 북쪽이 위. 현재 ${location}. ${direction} 출구는 ${stops[2].name}."></canvas><span class="trail-north" aria-hidden="true">↑ 북</span></div><figcaption><span class="trail-legend-player"></span>현재 위치<span class="trail-legend-crossing"></span>${bridgeNames[spec.bridge.style]}<span class="trail-map-hint">이름을 눌러 걷기</span></figcaption></figure>
    <div class="trail-itinerary"><div class="trail-reading"><span>도착까지</span><strong>${Math.ceil(current.remaining)}<small> m</small></strong><span>전체 ${Math.ceil(current.total)} m · ${direction} 출구</span></div>
    <p class="trail-current">${location}</p><div class="trail-stops" role="group" aria-label="걸어서 갈 지점">${buttons}</div></div></section>`;
}
