import {MathUtils} from 'three';

const marker=new WeakMap();
const mod=n=>n-Math.floor(n);
export function cloudDensity(pixels,width,height,x,y,z,time,clouds){
  if(!pixels||y<=.007)return 0;
  const u=mod(Math.atan2(z,x)/(Math.PI*2)+.57+time*.000073)*width-.5;
  // TextureLoader flips the image vertically. The lower edge of the source
  // photo is the horizon in the sky dome's spherical projection.
  const v=MathUtils.clamp((1-Math.asin(MathUtils.clamp(y,0,1))*2/Math.PI)*height-.5,0,height-1);
  const ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy;
  function sample(channel){
    const at=(x,y)=>pixels[(Math.min(height-1,y)*width+(x+width)%width)*4+channel]/255;
    return MathUtils.lerp(MathUtils.lerp(at(ix,iy),at(ix+1,iy),fx),MathUtils.lerp(at(ix,iy+1),at(ix+1,iy+1),fx),fy);
  }
  const measured=MathUtils.clamp(MathUtils.smoothstep(sample(0),.08,.84)*(.76+.24*clouds)+sample(2)*.13,0,1);
  const cover=MathUtils.lerp(measured,.81+.17*sample(1),MathUtils.smoothstep(clouds,.37,.90)*.88);
  return cover*MathUtils.smoothstep(y,.003,.091);
}
export function daylightThroughClouds(texture,dir,time,clouds){
  if(!texture?.image?.width||typeof document==='undefined')return 1;
  let scan=marker.get(texture);
  if(!scan){
    const c=document.createElement('canvas');c.width=256;c.height=64;
    const g=c.getContext('2d',{willReadFrequently:true});if(!g)return 1;
    g.drawImage(texture.image,0,0,c.width,c.height);
    scan={pixels:g.getImageData(0,0,c.width,c.height).data,width:c.width,height:c.height};marker.set(texture,scan);
  }
  const c=cloudDensity(scan.pixels,scan.width,scan.height,dir.x,dir.y,dir.z,time,clouds);
  return 1-c*(.47+.17*clouds);
}
