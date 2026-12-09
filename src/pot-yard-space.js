import {POT_YARD,YARD_PIN} from './pot-yard-layout.js';
import {terrainHeight} from './world-terrain.js';

export function addPotYardSpace(s,region,seeded){
  const p=POT_YARD,r=seeded(503),y=(x,z)=>terrainHeight(region,x,z);
  const tint={meadow:['#b79671','#a58e65'],coast:['#c4aa85','#b9a17d'],highland:['#9f9984','#aaa18b']}[region];
  // Small flush stones mark the garden, leaving the walking surface continuous.
  for(const side of [-1,1]){
    for(let i=0;i<9;i++){
      const x=p.x+(i-4)*p.width/8,z=p.z+side*p.depth/2;
      s.part('rock',x,y(x,z)+.034,z,.17+r()*.052,.077,.104,tint[i%2],0,r()*.33,.046);
    }
    for(const i of [-2,-1,0,1,2]){
      if(side<0&&Math.abs(i)<2)continue;
      const x=p.x+side*p.width/2,z=p.z+i*p.depth/5;
      s.part('rock',x,y(x,z)+.028,z,.105,.06,.19,tint[Math.abs(i)%2],.06,r()*.22);
    }
  }
  const x=YARD_PIN.x+.11,z=YARD_PIN.z+.92,base=y(x,z);
  s.frame(x,base,z,.21,()=>{
    s.part('box',0,.41,0,.10,.86,.10,'#81684c',0,0,-.036);
    s.part('box',0,.78,0,.84,.45,.085,'#b59b73',0,0,-.022);
    // An inlaid pot silhouette reads from either side of the low board.
    for(const face of [-1,1]){
      const front=.049*face;
      s.part('box',0,.753,front,.253,.15,.012,'#7b6850');
      s.part('box',0,.85,front,.32,.045,.013,'#826a51');
      s.part('leaf',-.058,.92,front,.087,.04,.013,'#778356',0,0,-.48);
    }
  });
  return {x,z};
}
