import {drawRegionalStations} from './regional-map-labels.js';
import {terrainContours,terrainWash} from './terrain-contours.js';
import {MIST_BEDS,MIST_BRIDGES,MIST_PATHS,MIST_STATIONS,MIST_STREAMS,MIST_THICKETS,mistBasinRadius,mistChannelX,mistChannelWidth,mistEarthHeight} from './mist-layout.js';

const left=-21,top=-21,width=42,height=44;
let base=null;
function paper(){
  if(base)return base;
  base=document.createElement('canvas');base.width=width*10;base.height=height*10;
  const g=base.getContext('2d');g.setTransform(10,0,0,10,-left*10,-top*10);
  terrainWash(g,{left,top,width,height,step:.5,colorAt:(x,z)=>{
    const h=mistEarthHeight(x,z),radius=mistBasinRadius(x,z);
    return radius>1?'#667d6c':radius>.90?'#80977a':h>3.3?'#8da084':h>2?'#a4b595':h>1.2?'#b2c3a2':'#c1cfab';
  }});
  terrainContours(g,{left,top,width,height,step:.48,levels:[.25,.55,.88,1.22,1.62,2.12,2.78,3.6,4.5,5.6],elevation:mistEarthHeight,ink:'#6e8067',lineWidth:.075,opacity:.64});
  g.lineCap='round';g.lineJoin='round';
  MIST_STREAMS.forEach((line,j)=>{
    for(let z=line[0][1];z<line.at(-1)[1];z+=.2){
      const x=mistChannelX(line,z);
      g.fillStyle='#72a4a3';g.beginPath();g.ellipse(x,z,mistChannelWidth(j,z),.46,0,0,Math.PI*2);g.fill();
    }
  });
  for(const [x,z,r] of MIST_THICKETS){
    g.fillStyle='#788f75';g.beginPath();g.ellipse(x,z,r*1.12,r,.55,0,Math.PI*2);g.fill();
  }
  for(const line of MIST_PATHS){
    g.beginPath();line.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.lineWidth=.88;g.strokeStyle='#9f9b79';g.stroke();g.lineWidth=.6;g.strokeStyle='#e6d5ad';g.stroke();
  }
  for(const bridge of MIST_BRIDGES){g.save();g.translate(bridge.x,bridge.z);g.rotate(bridge.angle);g.fillStyle='#a08c6b';g.fillRect(-bridge.length/2,-bridge.width/2,bridge.length,bridge.width);g.restore();}
  for(const b of MIST_BEDS){g.fillStyle='#927f5d';g.fillRect(b.x-b.width/2,b.z-b.depth/2,b.width,b.depth);g.fillStyle='#626f50';g.fillRect(b.x-b.width/2+.19,b.z-b.depth/2+.18,b.width-.38,b.depth-.36);}
  return base;
}
function frame(canvas){
  const k=Math.min(canvas.width/width,canvas.height/height);
  return {k,x:(canvas.width-k*width)/2-left*k,z:(canvas.height-k*height)/2-top*k};
}
export function drawMistMap(canvas,position,mini=false){
  if(!canvas)return;
  const g=canvas.getContext('2d'),f=frame(canvas);
  g.save();g.setTransform(1,0,0,1,0,0);g.fillStyle='#667d6c';g.fillRect(0,0,canvas.width,canvas.height);
  g.drawImage(paper(),f.x+left*f.k,f.z+top*f.k,width*f.k,height*f.k);
  const markers=MIST_STATIONS.map(s=>({station:s,x:f.x+s.x*f.k,y:f.z+s.z*f.k,label:s.name,left:s.x>8}));
  drawRegionalStations(canvas,g,markers,mini,'#f4f2ddf2','#344d40');
  if(position){
    g.translate(f.x+position.x*f.k,f.z+position.z*f.k);g.rotate(-position.angle);
    const scale=mini?1:canvas.width/550,size=mini?6:8*scale;g.beginPath();g.moveTo(0,size);g.lineTo(-size*.75,-size*.62);g.lineTo(0,-size*.29);g.lineTo(size*.75,-size*.62);g.closePath();g.fillStyle='#ecb25d';g.fill();g.lineWidth=1.8*scale;g.strokeStyle='#384c43';g.stroke();
  }
  g.restore();
}
export function mistMapPoint(canvas,e){
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;
  const f=frame(canvas);
  return {x:((e.clientX-rect.left)*canvas.width/rect.width-f.x)/f.k,z:((e.clientY-rect.top)*canvas.height/rect.height-f.z)/f.k};
}
