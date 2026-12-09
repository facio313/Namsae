import {MathUtils} from 'three';

const clamp=MathUtils.clamp;

// Identify discontinuous treads from the walkable surface. A smooth bank or
// bridge changes the sole angle; only a vertical lip shortens the step.
export function createStepTerrain(sample,outlines){
  const terrain={tread:0,rise:0,grade:0,pace:Infinity};
  let x0=Infinity,z0=Infinity,fx=0,fz=1;
  function read(x,z,dx,dz){
    const length=Math.hypot(dx,dz);if(length<.001)return terrain;
    const forwardX=dx/length,forwardZ=dz/length;
    if(Math.hypot(x-x0,z-z0)<.055&&forwardX*fx+forwardZ*fz>.985)return terrain;
    x0=x;z0=z;fx=forwardX;fz=forwardZ;
    const at=t=>sample(x+fx*t,z+fz*t);
    terrain.tread=0;terrain.rise=0;terrain.pace=Infinity;
    const middle=at(0),ahead=at(.47),behind=at(-.20);
    terrain.grade=clamp((ahead-behind)/.67,-.84,.84);
    if(Math.max(Math.abs(ahead-middle),Math.abs(middle-behind))<.052)return terrain;
    let previous=at(-.22),lastLip=null,nearest=Infinity;
    for(let i=1;i<=17;i++){
      const distance=-.22+i*.061,h=at(distance),delta=h-previous;previous=h;
      if(Math.abs(delta)<.072)continue;
      const offset=distance-.0305;
      if(Math.abs(offset)<nearest){nearest=Math.abs(offset);terrain.rise=delta;}
      if(lastLip!==null&&Math.sign(lastLip.delta)===Math.sign(delta)){
        const spacing=offset-lastLip.offset;
        if(spacing>.19&&spacing<.49)terrain.tread=spacing;
      }
      lastLip={offset,delta};
    }
    if(terrain.rise){
      terrain.tread=terrain.tread||.29;
      terrain.pace=clamp(terrain.tread*2.94,.67,1.18);
    }
    return terrain;
  }
  function fitSole(x,z,heading,out,which){
    const sx=Math.sin(heading),sz=Math.cos(heading);
    const ring=outlines[which];
    let best=Infinity,offset=0,flatStart=null,flatEnd=null,closestFlat=Infinity;
    function finishTread(){
      if(flatStart===null)return;
      const middle=(flatStart+flatEnd)*.5;
      if(Math.abs(middle)<closestFlat){closestFlat=Math.abs(middle);offset=middle;}
      flatStart=null;
    }
    // Centre the entire sole inside the best continuous strip. A toe at
    // the very edge can still cross a riser as the heel comes down.
    for(let i=-11;i<=11;i++){
      const shift=i*.016,mx=x+sx*shift,mz=z+sz*shift;
      const base=sample(mx,mz),front=sample(mx+sx*.175,mz+sz*.175),rear=sample(mx-sx*.079,mz-sz*.079);
      let high=Math.max(base,front,rear),low=Math.min(base,front,rear);
      if(high-low<.045)for(const [u,v] of ring){
        const contact=sample(mx+(u*sz+v*sx)*1.038,mz+(v*sz-u*sx)*1.038);
        high=Math.max(high,contact);low=Math.min(low,contact);
        if(high-low>=.045)break;
      }
      const step=high-low;
      if(step<.045){
        flatStart??=shift;flatEnd=shift;
      }else{
        finishTread();
        if(closestFlat===Infinity){
          const score=step*1.65+Math.abs(shift);
          if(score<best){best=score;offset=shift;}
        }
      }
    }
    finishTread();
    out.x=x+sx*offset;out.z=z+sz*offset;
  }
  return {read,fitSole,reset(){x0=Infinity;terrain.tread=0;terrain.rise=0;terrain.grade=0;terrain.pace=Infinity;}};
}
