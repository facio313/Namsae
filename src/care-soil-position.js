import {BED_CELL_SPACING} from './navigation.js';

export const BED_GROUND_RADIUS=.60;

// Fixed vegetable plots use garden axes. Store millimetres from the planting
// position so a later crop can return to the same ground, even on a slope.
export function validBedOffset(offset){
  return !!offset&&typeof offset==='object'&&Object.keys(offset).length===2&&Object.hasOwn(offset,'x')&&Object.hasOwn(offset,'z')&&
    Number.isInteger(offset.x)&&Number.isInteger(offset.z)&&Math.hypot(offset.x,offset.z)<=BED_GROUND_RADIUS*1000;
}
export function bedCoreOffset(root,base){
  const offset={x:Math.round((base.x-root.x)*1000)+0,z:Math.round((base.z-root.z)*1000)+0};
  return validBedOffset(offset)?offset:null;
}
// Distance to the edge of the selectable soil, measured along a level ray.
export function bedGroundReach(angle){
  return Math.min(BED_GROUND_RADIUS,BED_CELL_SPACING.x/(2*Math.abs(Math.cos(angle))),BED_CELL_SPACING.z/(2*Math.abs(Math.sin(angle))));
}
// Keep a pick in the selected planting cell, including at a shared row edge.
export function bedGroundOffset(root,point){
  const offset=bedCoreOffset(root,point);
  if(!offset||Math.abs(point.x-root.x)>=BED_CELL_SPACING.x/2||Math.abs(point.z-root.z)>=BED_CELL_SPACING.z/2)return null;
  return offset;
}
export const sameBedOffset=(a,b)=>a?.x===b?.x&&a?.z===b?.z;
export function bedOffsetLabel(offset){
  if(!offset)return '';
  const cm=n=>(Math.abs(n)/10).toLocaleString('ko-KR',{maximumFractionDigits:1})+'cm';
  const axes=[offset.x?(offset.x<0?'서쪽 ':'동쪽 ')+cm(offset.x):'',offset.z?(offset.z<0?'북쪽 ':'남쪽 ')+cm(offset.z):''].filter(Boolean);
  return axes.length?'흙자리 · 포기에서 '+axes.join(' · '):'흙자리 · 포기 중심';
}
