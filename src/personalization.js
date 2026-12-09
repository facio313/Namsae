import {Color} from 'three';
import {REGIONS} from './farm.js';

import {INTERFACE_THEMES} from './appearance.js';
export const CAMERA_SPEEDS={slow:.62,normal:1,fast:1.5};
export const CLOCK_SPEEDS={regular:1,relaxed:.5};
export const LAMP_MODES={auto:'해가 지면 켜기',on:'항상 켜기',off:'끄기'};
export const COATS={
  moss:{name:'이끼빛',colors:['#dfdfbe','#eff0d5','#889b75','#687d68','#bb704b']},
  clay:{name:'구운 흙빛',colors:['#d9ad8c','#eed1ac','#b9775b','#865b4d','#698a76']},
  tide:{name:'바다 유약',colors:['#b3cfc9','#d3e5d8','#6b99a1','#587a85','#ba8c58']},
  dusk:{name:'저녁 제비꽃',colors:['#c8bfd1','#e7dbdf','#92829c','#6d627e','#baa26d']}
};
export function tidyName(value){
  return [...String(value??'').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,' ').trim().replace(/\s+/gu,' ')].slice(0,18).join('');
}
export function restoreStyle(prefs){
  const gardenNames={};
  for(const id of Object.keys(REGIONS)){
    const name=prefs.gardenNames?.[id];
    if(typeof name==='string' && tidyName(name))gardenNames[id]=tidyName(name);
  }
  return {gardenNames,coat:Object.hasOwn(COATS,prefs.coat)?prefs.coat:'moss',
    theme:Object.hasOwn(INTERFACE_THEMES,prefs.theme)?prefs.theme:'system',
    lampMode:Object.hasOwn(LAMP_MODES,prefs.lampMode)?prefs.lampMode:'auto',
    quality:['auto','light','high'].includes(prefs.quality)?prefs.quality:'auto',
    cameraSpeed:Object.hasOwn(CAMERA_SPEEDS,prefs.cameraSpeed)?prefs.cameraSpeed:'normal',
    walkCamera:prefs.walkCamera==='shoulder'?'shoulder':'wide',
    clockSpeed:Object.hasOwn(CLOCK_SPEEDS,prefs.clockSpeed)?prefs.clockSpeed:'regular',
    contrast:['system','standard','high'].includes(prefs.contrast)?prefs.contrast:'system',
    volume:Number.isFinite(prefs.volume)?Math.min(1,Math.max(0,prefs.volume)):.65};
}
export function paintGardener(object){
  const source=COATS.moss.colors;
  const groups=Array.from({length:source.length},()=>[]);
  const parts=new Set();
  // Vertex color buffers are private to this gardener. Leaves, face and joints
  // keep their authored pigments as only the enamel and scarf indices change.
  return function paint(id){
    if(!Object.hasOwn(COATS,id))return;
      if(!parts.size){
        const colors=source.map(s=>new Color(s));
        object.traverse(part=>{
          const attr=part.geometry?.attributes.color;
          if(!attr)return;parts.add(attr);
          const byColor=source.map(()=>[]);
          for(let v=0;v<attr.count;v++){
            const match=colors.findIndex(c=>Math.abs(c.r-attr.getX(v))+Math.abs(c.g-attr.getY(v))+Math.abs(c.b-attr.getZ(v))<.00001);
            if(match>=0)byColor[match].push(v);
          }
          byColor.forEach((indices,i)=>{if(indices.length)groups[i].push({attr,indices});});
        });
      }
      COATS[id].colors.forEach((hex,i)=>{
        const color=new Color(hex);
        groups[i].forEach(({attr,indices})=>{for(const v of indices)attr.setXYZ(v,color.r,color.g,color.b);attr.needsUpdate=true;});
      });
  };
}
