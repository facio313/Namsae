import {gardenText} from './garden-lettering.js';
// The same labels that are printed on the map can be tapped to visit their station.
const targets=new WeakMap();

// Draw in physical pixels while CSS owns the map's page size and aspect ratio.
export function fitRegionalMap(canvas){
  if(!canvas?.clientWidth||!canvas.clientHeight)return;
  const {clientWidth,clientHeight}=canvas;
  const scale=Math.min(2,Math.max(1,canvas.ownerDocument?.defaultView?.devicePixelRatio||1));
  const w=Math.round(clientWidth*scale),h=Math.round(clientHeight*scale);
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
}

export function drawRegionalStations(canvas,ctx,points,small,paper,ink){
  const displayWidth=small?canvas.width:canvas.clientWidth||canvas.width;
  const ratio=canvas.width/displayWidth,font=Math.min(15,Math.max(13,displayWidth/35))*ratio;
  const r=small?3.2:3.4*ratio,labels=[];
  ctx.save();
  ctx.font='600 '+font+'px '+gardenText;
  ctx.textBaseline='middle';ctx.textAlign='left';
  for(const mark of points){
    const {x,y,label}=mark;
    ctx.fillStyle='#f9f4dd';ctx.strokeStyle=ink;ctx.lineWidth=small?1.5:1.2*ratio;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
    if(small)continue;
    const width=ctx.measureText(label).width+6*ratio,height=font+5*ratio,gap=r+3*ratio;
    const right={x:x+gap,y:y-height/2},left={x:x-gap-width,y:y-height/2};
    const sides=mark.left?[left,right]:[right,left];
    const vertical=[{x:x-width/2,y:y-gap-height},{x:x-width/2,y:y+gap}];
    const candidates=mark.above?[
      ...vertical,{x:x+gap,y:vertical[0].y},{x:x+gap,y:vertical[1].y},...sides
    ]:[...sides,...vertical];
    const room=box=>box.x>=ratio&&box.y>=ratio&&box.x+width<=canvas.width-ratio&&box.y+height<=canvas.height-ratio&&
      !labels.some(other=>box.x<other.x+other.width+ratio&&box.x+width+ratio>other.x&&box.y<other.y+other.height+ratio&&box.y+height+ratio>other.y);
    const box=candidates.find(room)??sides[0];
    const bx=Math.max(1,Math.min(canvas.width-width-1,box.x)),by=Math.max(1,Math.min(canvas.height-height-1,box.y));
    ctx.fillStyle=paper;ctx.fillRect(bx,by,width,height);
    ctx.fillStyle=ink;ctx.fillText(label,bx+3*ratio,by+height/2);
    labels.push({station:mark.station,x:bx,y:by,width,height,anchorX:x,anchorY:y});
  }
  ctx.restore();
  if(!small)targets.set(canvas,labels);
}

export function regionalStationAt(canvas,event){
  const labels=targets.get(canvas);
  if(!labels?.length)return null;
  const rect=canvas.getBoundingClientRect();
  const width=canvas.clientWidth||rect.width,height=canvas.clientHeight||rect.height;
  if(!width||!height)return null;
  const x=(event.clientX-rect.left-(canvas.clientLeft||0))*canvas.width/width;
  const y=(event.clientY-rect.top-(canvas.clientTop||0))*canvas.height/height;
  const named=labels.find(b=>x>=b.x&&x<=b.x+b.width&&y>=b.y&&y<=b.y+b.height);
  if(named)return named.station;
  // A small touch margin belongs to the closest dot, leaving the adjoining paths tappable.
  const reach=13*canvas.width/width;
  let nearest=null,best=reach;
  for(const b of labels){
    const d=Math.hypot(x-b.anchorX,y-b.anchorY);
    if(d<best){best=d;nearest=b.station;}
  }
  return nearest;
}
