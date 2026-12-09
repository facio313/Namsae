import {Stonework} from './stonework.js';
import {terrainHeight} from './world-terrain.js';
import {HOME,COTTAGE_YAW,door,stairStart as start,tread,stairWidth as width,stairDimensions} from './cottage-approach.js';

export {COTTAGE_YAW} from './cottage-approach.js';
const cs=Math.cos(COTTAGE_YAW),sn=Math.sin(COTTAGE_YAW);
const shades=['#d3cbb4','#e4dcc8','#cbc7b4','#ded3b9','#c1bda8'];

export function cottageGround(region,x,z){
  return terrainHeight(region,HOME[0]+x*cs+z*sn,HOME[1]-x*sn+z*cs);
}
export function cottageStairSurface(region){
  const {landing,count,rise}=stairDimensions(region);
  return (x,z)=>{
    const dx=x-HOME[0],dz=z-HOME[1];
    if(Math.abs(dx)>5||Math.abs(dz)>5)return null;
    const xx=cs*dx-sn*dz-door,zz=sn*dx+cs*dz-start;
    const i=Math.floor(zz/tread);
    if(Math.abs(xx)>width*.5+.035||i<0||i>=count)return null;
    return landing-i*rise;
  };
}

export function cottageMasonry(parent,region,random){
  const {floor,landing,count,rise}=stairDimensions(region),stone=new Stonework(random);
  const shade=()=>shades[Math.floor(random()*shades.length)];
  // A bonded rubble plinth supports the sill. Exposed side faces continue
  // down through the measured sloping ground, including under the outer nosing.
  for(const side of [-1,1]){
    for(const alongX of [true,false]){
      const span=alongX?4.87:3.47,rows=2;
      for(let row=0;row<rows;row++){
        let pos=-span/2;
        while(pos<span/2-.005){
          let size=Math.min(span/2-pos,.40+random()*.34);
          if(span/2-pos-size<.18)size=span/2-pos;
          const mid=pos+size/2,x=alongX?mid:side*2.421,z=alongX?side*1.783:mid;
          const yTop=.235+row*.205,base=row===0?Math.min(-.18,cottageGround(region,x,z)-floor-.12):.234;
          stone.block(x,(yTop+base)/2,z,alongX?size-.009:.14,yTop-base-.006,alongX?.14:size-.009,shade(),{wear:.61});
          pos+=size;
        }
      }
    }
  }
  for(let i=0;i<count;i++){
    const z=start+(i+.5)*tread,top=landing-i*rise-floor;
    const bottom=Math.min(...[-1,1].flatMap(sx=>[-1,1].map(sz=>cottageGround(region,door+sx*width/2,z+sz*tread/2)-floor)))-.13;
    const split=width*(i%2?.59:.41);
    for(const [offset,w] of [[0,split],[split,width-split]]){
      const x=door-width/2+offset+w/2,under=top-.082;
      if(under>bottom)stone.block(x,(under+bottom)/2,z,w-.005,under-bottom,tread+.015,'#b5af99',{wear:.22});
      stone.block(x,top-.047,z+.012,w-.008,.094,tread+.030,shade(),{wear:.74});
    }
  }
  return stone.mesh(parent,'자연석 기단과 현관 돌계단',.54);
}
