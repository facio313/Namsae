import {landscapeAtlas} from './landscape-atlas.js';
import {TAU,seeded} from './world-geometry.js';
import {highlandSward,gatePavingDistance} from './highland-meadow.js';
import {VergePlants} from './wild-verge.js';

const image=new URL('./art/tussocks.webp',import.meta.url);
const atlas=landscapeAtlas(image,'고갯마루의 억새와 바닷가의 갯쑥');

export function steppePlants(){return new VergePlants(atlas(),true);}

export function addHighlandGrass(root,ground,dry,path){
  const plants=steppePlants(),r=seeded(635244);
  for(let n=0;n<1800;n++){
    const x=-2+(r()-.5)*31,z=-20+(r()-.5)*25,sward=highlandSward(x,z);
    if(!dry(x,z)||sward<.09||r()>sward*.85)continue;
    const lane=gatePavingDistance(x,z);
    if(lane<1.14||lane>4.8&&path(x,z)<.68)continue;
    const patch=.54+.25*Math.sin(x*.74+z*.46)+.22*Math.cos(z*.86+.17*x);
    const heath=patch<.35 && lane>2.2,seedhead=patch>.49;
    const nIn=1+(r()<.55),wind=.28+Math.sin(z*.28)*.25;
    for(let j=0;j<nIn;j++){
      const az=TAU*r(),d=r()*.38,xx=x+Math.cos(az)*d,zz=z+Math.sin(az)*d;
      if(gatePavingDistance(xx,zz)<1.01)continue;
      const tile=heath?2:seedhead&&r()<.44?0:1;
      const tall=(tile===0?.45+.41*r():tile===1?.24+.26*r():.17+.14*r())*(lane<1.52?.72:1);
      const half=tall*(tile===2?.73:tile===1?.61:.35)*(.84+.22*r());
      const tint=tile===0?[1.27,1.03,.72]:tile===1?[1.15,1.04,.78]:[.90,1.04,.87];
      plants.tuft(xx,ground(xx,zz)-.017,zz,tall,half,wind+(r()-.5)*1.41,tile,.76+patch*.21+.10*r(),.30,tint);
    }
  }
  // The windiest part of the pass has continuous turf, not isolated lawn tufts.
  // Jittered tussocks taper down to the actual stone edges, leaving the worn flags visible.
  for(let v=-6;v<8.2;v+=.32)for(let u=-5.6;u<5.6;u+=.32){
    const a=.43,xx=-1.5+u*Math.cos(a)+v*Math.sin(a)+(r()-.5)*.27,zz=-18.7-u*Math.sin(a)+v*Math.cos(a)+(r()-.5)*.27;
    const lane=gatePavingDistance(xx,zz);
    if(lane<1.03||!dry(xx,zz))continue;
    const wave=.45+.26*Math.sin(xx*.66+zz*.49)+.18*Math.cos(zz*1.41-xx*.48);
    if(r()>.72+.30*wave)continue;
    const down=lane<1.32?.66:1,tile=r()<.17+wave*.33?0:1;
    const h=down*(tile===0?.48+.42*r():.36+.27*r()),w=h*(tile===0?.34+.10*r():.51+.13*r());
    plants.tuft(xx,ground(xx,zz)-.019,zz,h,w,.18+.39*Math.sin(xx*.52+zz*.59)+(r()-.5)*2.46,tile,.86+.27*r(),.37,
      tile===0?[1.32,1.07,.70]:[1.30,1.08,.74]);
  }
  return plants.finish(root);
}
