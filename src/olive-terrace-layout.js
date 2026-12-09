import {distanceToPaths} from './path-distance.js';

// The working edge faces the coastal orchard. Its path skirts both citrus wells.
export const OLIVE_PLOT={id:'oliveTerrace',name:'해풍 올리브밭',x:19.85,z:5.60,pin:{x:18.35,z:6.12}};
export const OLIVE_PATH=[[16.28,1.83],[16.04,3.6],[16.85,4.97],[18.35,6.12]];
export const inOlivePlot=(x,z,margin=0)=>Math.hypot(x-OLIVE_PLOT.x,z-OLIVE_PLOT.z)<1.20+margin;

// Keep existing orchard wells clear of the viewing lane behind the field sign.
export const oliveViewingLane=distanceToPaths([[[18.35,6.12],[14.25,9.95]]]);
