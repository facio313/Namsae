import {Color,Vector3} from 'three';
import broadOutlines from './crop-leaf-outlines.json' with {type:'json'};

const pigment=new Color();
const clamp=v=>Math.max(0,Math.min(1,v));
// A rounded posterior lobe on either side of the petiole, an uninterrupted
// wavy margin, and a long drip tip. The petiole meets the underside inside
// the shield, not the notch at its rear.
const half=broadOutlines.taro;
const rim=[...half,...half.slice(1,-1).reverse().map(([x,z])=>[-x,z])];

// A young blade emerges tightly rolled. The open outer seam and the
// returning inner edge share the same surface as it narrows into its tip.
export function taroRoll(form,base,tip,width,angle,tint){
  const direction=tip.clone().sub(base).normalize(),u=new Vector3(Math.cos(angle),0,Math.sin(angle)).projectOnPlane(direction).normalize();
  const v=direction.clone().cross(u),start=form.positions.length/3,uv=[],normal=new Vector3(),p=new Vector3();
  const ink=new Color(tint);
  for(let j=0;j<=5;j++)for(let k=0;k<=8;k++){
    const t=j/5,s=k/8,a=s*2.56*Math.PI+.38*t;
    const sleeve=.18+.82*Math.min(1,t*4.8);
    const rad=width*sleeve*(.91+.20*Math.sin(Math.PI*t)-.85*t*t)*(.36+.67*s);
    normal.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));
    p.copy(base).lerp(tip,t).addScaledVector(normal,rad).addScaledVector(u,width*.33*t*t).addScaledVector(direction,-width*.24*(1-Math.min(t*5,1)));
    normal.addScaledVector(direction,.16*t).normalize();
    form.positions.push(p.x,p.y,p.z);form.normals.push(normal.x,normal.y,normal.z);
    const shade=.75+.28*s;form.colors.push(ink.r*shade,ink.g*shade,ink.b*shade);uv.push(.05+.9*s,t);
    if(j<5&&k<8){const at=start+j*9+k;form.indices.push(at,at+1,at+9,at+1,at+10,at+9);}
  }
  form.surface(start,'parallel',uv);
}

// The lower petiole bears a clasping sheath. Two soft lips peel away from
// the stalk above the soil, enclosing the basal crown of the next leaf.
export function taroSheath(f,foot,knee,angle,size,baseColor,edgeColor){
  const axis=knee.clone().sub(foot).normalize(),u=new Vector3(Math.cos(angle),0,Math.sin(angle)).projectOnPlane(axis).normalize();
  const v=axis.clone().cross(u),p=new Vector3(),n=new Vector3(),start=f.positions.length/3,uv=[];
  const base=new Color(baseColor),edge=new Color(edgeColor);
  for(let j=0;j<4;j++)for(let k=0;k<5;k++){
    const t=[0,.27,.65,1][j],s=(k-2)/2,side=Math.abs(s),along=t*(1-.22*(1-side)**2);
    const a=s*(2.02-.93*t),r=size*(.032-.012*along+.0048*t*t*side);
    n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));
    p.copy(foot).lerp(knee,along*.63).addScaledVector(n,r);
    p.y-=.013*size*(1-t);
    n.addScaledVector(axis,.081).normalize();pigment.copy(base).lerp(edge,.23*side+.51*t*t);
    f.positions.push(p.x,p.y,p.z);f.normals.push(n.x,n.y,n.z);f.colors.push(pigment.r,pigment.g,pigment.b);
    uv.push(.50+.45*s,along);
    if(j<3&&k<4){const q=start+j*5+k;f.indices.push(q,q+1,q+5,q+1,q+6,q+5);}
  }
  f.surface(start,'stalk',uv);
}

export function taroShield(form,insertion,angle,length,ink,veinTint,stress,early,age,opening=1){
  const start=form.positions.length/3,uv=[],ca=Math.cos(angle),sa=Math.sin(angle);
  const unfurl=clamp((age-.49)/.51),width=(early?.91:1)*(1-.218*unfurl*unfurl)*(.075+.925*opening);
  const spread=.14+.86*opening;
  const phase=age*1.91+angle*.53;
  const dry=stress==='dry',logged=stress==='logged';
  const hang=(dry?.57:logged?.47:.40)+.16*(.62-age)-.55*unfurl*unfurl;
  const cup=dry?.23:.13,roll=.18*Math.sin(phase);
  const baseColor=new Color(ink),veinColor=new Color(veinTint),eyeColor=new Color(early?'#9a686d':'#aac185');
  function height(x,z){
    const t=Math.max(0,z),w=Math.abs(x),radius=Math.hypot(x,z);
    const rib=.043*Math.sin(Math.PI*t)*Math.exp(-w*w*49);
    const rearRib=.025*Math.exp(-(((z+.70*w-.15*w*w)/.037)**2))*Math.min(1,w*7);
    const flank=(z-.38*w-.28*w*w)*5.9,oblique=Math.exp(-(((flank-Math.round(flank))/.12)**2));
    const secondaries=.012*oblique*Math.min(1,w*14)*Math.min(1,t*9);
    const dimple=-.021*Math.exp(-((radius/.095)**2));
    const shoulder=.30*Math.max(0,-z)+.070*(Math.sin((z+.31)*Math.PI)-Math.sin(.31*Math.PI));
    const waves=.055*w*w*Math.sin(z*17+4*x+phase),crossfall=(-cup+.30*unfurl)*w**1.2+roll*x;
    return (1-opening)*(.84*t+.37*w)+shoulder+rib+rearRib+secondaries+dimple+crossfall+waves-hang*t**1.38-.043*t**5;
  }
  function add(x,z){
    const cross=x*width,forward=(z-.046*x*x)*spread;
    const v=height(x,z),delta=.002,dyX=(height(x+delta,z)-height(x-delta,z))/(2*delta*width);
    const dyZ=(height(x,z+delta)-height(x,z-delta))/(2*delta*spread);
    // Local cross-section and midrib tangents, projected into the actual leaf.
    const nx=-ca*dyZ+sa*dyX,nz=-sa*dyZ-ca*dyX,n=Math.hypot(nx,1,nz);
    form.positions.push(insertion.x+length*(ca*forward-sa*cross),insertion.y+length*v,insertion.z+length*(sa*forward+ca*cross));
    form.normals.push(nx/n,1/n,nz/n);
    const w=Math.abs(x),front=Math.exp(-((w/(.013+.018*Math.max(0,1-z)))**2))*(z>0?1-.66*z:.21);
    const back=Math.exp(-(((z+.70*w-.15*w*w)/.023)**2))*Math.min(1,w*12)*(1-.79*w);
    const flank=(z-.38*w-.28*w*w)*5.9;
    const lateral=z>0?Math.exp(-(((flank-Math.round(flank))/.080)**2))*Math.min(1,w*12):0;
    pigment.copy(baseColor).lerp(veinColor,.36*front+.31*back+.081*lateral);
    pigment.lerp(eyeColor,.28*Math.exp(-((Math.hypot(x,z)/.046)**2)));
    const shade=1.045-.073*Math.min(1,w*1.9)+.025*Math.sin(phase+z*4.6);
    form.colors.push(pigment.r*shade,pigment.g*shade,pigment.b*shade);uv.push(clamp(.5+x*.92),clamp((z+.55)/1.56));
  }
  // The margin needs more samples than the tissue beside the petiole. Each
  // successive ring follows the same contour, with extra faces only where
  // the widening arc would otherwise become a visible straight chord.
  const n=rim.length;add(0,0);
  let previous=[];
  for(const [radius,step] of [[.13,6],[.34,4],[.59,2],[.82,1],[1,1]]){
    const ring=[];
    for(let i=0;i<n;i+=step){
      const [x,z]=rim[i];ring.push({at:i,vertex:form.positions.length/3});add(x*radius,z*radius);
    }
    if(!previous.length){
      for(let i=0;i<ring.length;i++)form.indices.push(start,ring[i].vertex,ring[(i+1)%ring.length].vertex);
    }else{
      let a=0,b=0;
      while(a<previous.length||b<ring.length){
        const av=previous[a%previous.length].vertex,bv=ring[b%ring.length].vertex;
        const pa=a>=previous.length?Infinity:previous[a+1]?.at??n;
        const pb=b>=ring.length?Infinity:ring[b+1]?.at??n;
        if(pb<=pa){b++;form.indices.push(av,bv,ring[b%ring.length].vertex);}
        if(pa<=pb){a++;form.indices.push(av,ring[b%ring.length].vertex,previous[a%previous.length].vertex);}
      }
    }
    previous=ring;
  }
  form.surface?.(start,'peltate',uv);form.studySurface?.(start,'taro',uv,angle);
}
