import {oliveViewingLane} from './olive-terrace-layout.js';

// The map pin is a walkable spot between the two tree wells, at the end of the trail.
export const ORCHARDS={
  meadow:{fruitId:'plum',spots:[[-5.75,14.40],[-2.70,16.65]],pin:[-4.07,15.22],bench:[-6.56,17.29,.7],
    trail:[[.9,11],[-.39,12.54],[-2.55,13.87],[-4.07,15.22]]},
  coast:{fruitId:'satsuma',spots:[[14.90,1],[17.70,2.90]],pin:[16.28,1.83],bench:[17.37,-.59,-2.24],
    trail:[[11.6,-2.3],[13.64,-1.61],[15.44,-.91],[16.0,.25],[16.28,1.83]]},
  highland:{fruitId:'apple',spots:[[-8.30,-16.20],[-11.35,-18.65]],pin:[-9.79,-17.19],bench:[-7.39,-19.27,-2.38],
    trail:[[3.1,-13.2],[.39,-14.44],[-2.86,-15.19],[-5.31,-15.31],[-7.58,-15.12],[-9.49,-15.73],[-9.79,-17.19]]},
};

export function orchardClearing(region,x,z){
  const [cx,cz]=ORCHARDS[region].pin;
  return ((x-cx)/5.8)**2+((z-cz)/5.45)**2<1;
}
export function orchardTreeClearing(region,x,z){
  if(orchardClearing(region,x,z))return true;
  if(region==='coast')return oliveViewingLane(x,z)<2.25;
  if(region!=='meadow')return false;
  // The standard third-person camera passes behind the second tree as the
  // gardener approaches from the farm. Keep mature trunks out of that lane.
  const dx=x+1.12,dz=z-18.03,vx=4.82,vz=7.61;
  const t=Math.max(0,Math.min(1,(dx*vx+dz*vz)/(vx*vx+vz*vz)));
  return (dx-vx*t)**2+(dz-vz*t)**2<2.75**2;
}
export function orchardFootprint(region,x,z){
  const {spots,bench}=ORCHARDS[region];
  return spots.some(([cx,cz])=>(cx-x)**2+(cz-z)**2<.9**2) || (bench[0]-x)**2+(bench[1]-z)**2<1.29**2;
}
