// Sample intact tissue inside the photographic fir, pine and larch studies.
// These narrow blades carry their own outline, curvature and section.
const pigment={
  10:[[.441,.870],[.130,.559],[.615,.489],[.862,.654]],
  11:[[.548,.346],[.572,.777],[.822,.540],[.410,.380]],
  12:[[.268,.868],[.543,.716],[.468,.551],[.753,.798]],
  13:[[.537,.705],[.388,.375],[.250,.825],[.598,.457]],
  14:[[.407,.796],[.644,.561],[.332,.631],[.569,.396]]
};

export function needleSpray({kind,at,forward,right,length,tilt,roll,tile,shade,keep,random,stem,vertex,indices}){
  const larch=kind==='larch',pine=kind==='pine',organ=larch?2:3;
  function blade(seat,axis,side,run,width,curve){
    const u=pigment[tile][Math.floor(random()*4)],light=shade*(.84+.29*random());
    const up=side.clone().cross(axis).normalize();if(up.y<0)up.negate();
    const base=seat.clone(),middle=seat.clone().addScaledVector(axis,run*.53).addScaledVector(up,curve*run);
    const end=seat.clone().addScaledVector(axis,run).addScaledVector(up,curve*run*.49);
    const put=(p,n,t,k)=>vertex(p,n,u[0]+.0006*k,u[1]+.001*t,tile,organ,t*.87,keep,light*(.93+.09*t));
    const left=up.clone().addScaledVector(side,-.48).normalize(),rightFace=up.clone().addScaledVector(side,.48).normalize();
    const baseLeft=put(base.clone().addScaledVector(side,-width*.46),left,0,-1);
    const baseRight=put(base.clone().addScaledVector(side,width*.46),rightFace,0,1);
    const midLeft=put(middle.clone().addScaledVector(side,-width),left,.53,-1);
    const ridge=put(middle.clone().addScaledVector(up,width*(pine?.59:.25)),up,.53,0);
    const midRight=put(middle.clone().addScaledVector(side,width),rightFace,.53,1);
    const tip=put(end,up,.99,0);
    indices.push(baseLeft,baseRight,ridge,baseLeft,ridge,midLeft,ridge,baseRight,midRight,midLeft,ridge,tip,ridge,midRight,tip);
  }
  const long=forward.clone();long.y+=tilt;long.normalize();
  if(larch){
    const bud=at.clone().addScaledVector(long,length*.13);bud.y+=length*.065;
    stem([at,bud],[length*.047,length*.031],4);
    const phase=random()*Math.PI*2,count=13+Math.floor(random()*4);
    for(let j=0;j<count;j++){
      const angle=phase+j*2.39996,spread=j%3===0?.36:.63+.28*random();
      const axis=long.clone().multiplyScalar(.72+Math.cos(angle)*spread)
        .addScaledVector(right,Math.sin(angle)*spread);
      axis.y+=.61+.43*(1-spread)+roll*Math.sin(angle)*.32;axis.normalize();
      const edge=right.clone().addScaledVector(axis,-right.dot(axis)).normalize();
      blade(bud,axis,edge,length*(.70+.29*random()),length*(.011+.003*random()),.045);
    }
    return;
  }
  function comb(base,direction,across,run,lateral){
    const mid=base.clone().addScaledVector(direction,run*.53),end=base.clone().addScaledVector(direction,run);
    mid.y+=run*.035;end.y+=run*.086;
    stem([base,mid,end],[run*(pine?.020:.015),run*.011,run*.0035],4);
    const count=lateral?5:pine?7:10;
    for(let k=0;k<count;k++)for(const handed of [-1,1]){
      const t=.09+.83*(k+(handed>0?.30:0)+.12*random())/count;
      const seat=t<.53?base.clone().lerp(mid,t/.53):mid.clone().lerp(end,(t-.53)/.47);
      const around=pine?(.40+.13*random())*handed+.26*Math.sin(k*2.40):(.90+.21*random())*handed;
      const side=across.clone().multiplyScalar(Math.sin(around));side.y+=(pine?.31:.11)+.19*random()+roll*.29*handed;
      const baseAxis=direction.clone().multiplyScalar(Math.cos(around)).add(side).normalize();
      const pairs=pine?2:1;
      for(let j=0;j<pairs;j++){
        const axis=baseAxis.clone().addScaledVector(across,pine?(j-.50)*(.19+.13*random()):0);
        axis.y+=pine?(j-.5)*.16:.07*Math.sin(k*1.78);axis.normalize();
        const edge=across.clone().addScaledVector(axis,-across.dot(axis)).normalize();
        const leafLength=run*(pine?.48:.245)*(.66+.36*Math.sin(t*Math.PI)+.12*random());
        blade(seat,axis,edge,leafLength,leafLength*(pine?.018:.046),pine?.062:.047);
      }
    }
  }
  comb(at,long,right,length,false);
  if(!pine){
    for(const handed of [-1,1]){
      const start=at.clone().addScaledVector(long,length*(handed<0?.37:.49));start.y+=length*.027;
      const twig=long.clone().multiplyScalar(.41).addScaledVector(right,handed*.64);twig.y+=.11;twig.normalize();
      const across=right.clone().addScaledVector(twig,-right.dot(twig)).normalize();
      comb(start,twig,across,length*.54,true);
    }
  }
}
