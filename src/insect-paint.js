import {surfaceMap} from './surface-maps.js';

const side=128,size=side*2;
export const scaledWingMap=type=>surfaceMap(type+'-scales');
export function scaleCoordinates(lobe,ventral,u,v){
  return [(lobe*side+2.5+u*(side-5))/size,(ventral*side+2.5+v*(side-5))/size];
}
