import {drawRegionalStations} from './regional-map-labels.js';
import {terrainContours,terrainWash} from './terrain-contours.js';
import {ISLAND_DOCK,ISLAND_STATIONS,ISLAND_PATHS,ISLAND_PITS,ISLAND_SEA,islandGround} from './island-layout.js';

const left=-28,top=-28,spanX=56,spanZ=60;
let base;
const dockLabel='선창';
function paper(){
  if(base)return base;
  base=document.createElement('canvas');base.width=560;base.height=600;
  const ctx=base.getContext('2d');ctx.setTransform(10,0,0,10,-left*10,-top*10);
  terrainWash(ctx,{left,top,width:spanX,height:spanZ,step:.5,colorAt:(x,z)=>{
    const y=islandGround(x,z);
    return y<ISLAND_SEA-.5?'#8cafad':y<ISLAND_SEA?'#9ebab1':y<ISLAND_SEA+.35?'#adab98':y<.5?'#c1b194':y<1.18?'#b4a488':y<2?'#a5987d':y<3?'#938977':y<4?'#847d70':'#777469';
  }});
  terrainContours(ctx,{left,top,width:spanX,height:spanZ,step:.55,levels:[ISLAND_SEA-.21,ISLAND_SEA+.04,.34,.74,1.22,1.83,2.5,3.26,4.05,4.9],elevation:islandGround,ink:'#6c7365',lineWidth:.082,opacity:.64});
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const path of ISLAND_PATHS){
    ctx.beginPath();for(const [i,[x,z]] of path.entries()){if(i)ctx.lineTo(x,z);else ctx.moveTo(x,z);}
    ctx.strokeStyle='#8a7967';ctx.lineWidth=.66;ctx.stroke();ctx.strokeStyle='#e0c99c';ctx.lineWidth=.42;ctx.stroke();
  }
  for(const p of ISLAND_PITS){
    ctx.beginPath();ctx.arc(p.x,p.z,p.r,0,Math.PI*2);ctx.fillStyle='#84735b';ctx.fill();
    ctx.lineWidth=.47;ctx.strokeStyle='#5b5c53';ctx.beginPath();ctx.arc(p.x,p.z,p.r,.64*Math.PI,2.36*Math.PI);ctx.stroke();
    ctx.fillStyle='#9caa79';ctx.beginPath();ctx.ellipse(p.x,p.z,.49,.78,.23,0,Math.PI*2);ctx.fill();
  }
  const d=ISLAND_DOCK;ctx.fillStyle='#ae906c';ctx.fillRect(d.x-d.width/2,d.z-d.length/2,d.width,d.length);
  return base;
}
function frame(canvas){
  const k=Math.min(canvas.width/spanX,canvas.height/spanZ);
  return {k,px:(canvas.width-k*spanX)*.5-left*k,py:(canvas.height-k*spanZ)*.5-top*k};
}
export function drawIslandMap(canvas,position,small=false){
  if(!canvas)return;
  const ctx=canvas.getContext('2d'),{k,px,py}=frame(canvas),w=canvas.width,h=canvas.height;
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#8cafad';ctx.fillRect(0,0,w,h);
  ctx.drawImage(paper(),px+left*k,py+top*k,k*spanX,k*spanZ);
  const markers=ISLAND_STATIONS.map(s=>({station:s,x:px+k*s.x,y:py+k*s.z,
    label:s.id==='isle-dock'?dockLabel:s.id==='isle-net'?'안개 그물':s.id==='isle-lookout'?'전망대':s.name,
    left:s.id==='isle-pit-0'||s.id==='isle-lookout'}));
  drawRegionalStations(canvas,ctx,markers,small,'#f8efdbf0','#3e4a3e');
  if(position){
    ctx.translate(px+k*position.x,py+k*position.z);ctx.rotate(-position.angle);
    const scale=small?1:w/510;
    ctx.fillStyle='#e4ac54';ctx.strokeStyle='#384c43';ctx.lineWidth=1.8*scale;
    const r=small?6:8*scale;ctx.beginPath();ctx.moveTo(0,r);ctx.lineTo(-r*.75,-r*.62);ctx.lineTo(0,-r*.29);ctx.lineTo(r*.75,-r*.62);ctx.closePath();ctx.fill();ctx.stroke();
  }
  ctx.restore();
}
export function islandMapPoint(canvas,event){
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;
  const {k,px,py}=frame(canvas);
  return {x:((event.clientX-rect.left)*canvas.width/rect.width-px)/k,z:((event.clientY-rect.top)*canvas.height/rect.height-py)/k};
}
