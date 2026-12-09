import {Form,point} from './model-form.js';

const tau=Math.PI*2;
const cords={meadow:['#97513b','#d2a358'],coast:['#457e78','#cda866'],highland:['#65516c','#caa87c']};

// A folded blade follows the wall plane, with its raised midrib catching the
// raking window light. A few gently creased faces keep the cuttings distinct.
function blade(form,base,tip,width,tint){
  const side=point(-(tip.y-base.y),tip.x-base.x,0).normalize().multiplyScalar(width);
  const mid=base.clone().lerp(tip,.47);mid.z+=width*.42;
  const left=mid.clone().add(side),right=mid.clone().sub(side);
  mid.z+=width*.63;
  form.triangle(base,right,mid,tint);form.triangle(base,mid,left,tint);
  form.triangle(mid,right,tip,tint);form.triangle(left,mid,tip,tint);
}

// Sprig-local coordinates: x across the stalk, y along it, z out from the wall.
function cutting(form,x,y,angle){
  const c=Math.cos(angle),s=Math.sin(angle);
  const p=(u,v,d=0)=>point(x+c*u-s*v,y+s*u+c*v,.076+d);
  const line=(a,b,r,color)=>form.stem(p(...a),p(...b),r,r*.72,color,5);
  const leaf=(a,b,w,color)=>blade(form,p(...a),p(...b),w,color);
  const bead=(u,v,d,w,h,tint)=>form.rock(p(u,v,d),point(w,h,w*.70),tint,false,[0,0,angle]);
  return {line,leaf,bead};
}

function grainSpray(form){
  const {line,leaf}=cutting(form,-.26,-.12,.38);
  for(const [side,length] of [[-.095,.39],[.002,.46],[.09,.36]]){
    line([0,0],[side,length],.010,'#ac8951');
    for(let i=0;i<4;i++){
      const t=.45+i*.115,u=side*t,v=length*t;
      for(const d of [-1,1]){
        const end=[u+d*.045,v+.060,.021];leaf([u,v],end,.017,i%2?'#be924b':'#d0a45f');
        line(end,[end[0]+d*.021,end[1]+.045,.017],.0027,'#d4b878');
      }
    }
  }
}
function seaPink(form){
  const {line,leaf,bead}=cutting(form,-.27,.18,-.74);
  for(const [i,u] of [-.066,-.025,.035,.095].entries()){
    const v=.20+(i%3)*.046;
    line([0,0],[u,v],.006,'#787b55');leaf([u*.70,v*.60],[u-.032,v*.86,.018],.011,'#929569');
    for(let k=0;k<5;k++){
      const a=k*tau/5;bead(u+.023*Math.cos(a),v+.020*Math.sin(a),.018,.022,.024,i%2?'#b97974':'#c68d80');
    }
    bead(u,v,.029,.020,.017,'#bf9b69');
  }
}
function lavender(form){
  const {line,leaf}=cutting(form,.045,.319,-1.44);
  for(const [u,h] of [[-.066,.22],[.012,.30],[.072,.245]]){
    line([0,0],[u,h],.0065,'#777750');
    for(let i=0;i<4;i++){
      const t=.54+i*.11;
      for(const d of [-1,1])leaf([u*t,h*t,.01],[u*t+d*(.030-i*.004),h*t+.037,.022],.014,i%2?'#826b84':'#a38998');
    }
  }
}
function grapes(form){
  const {line,leaf,bead}=cutting(form,.28,.17,-2.94);
  line([-.035,-.025],[.013,.175],.012,'#7c6045');
  for(const d of [-1,1]){
    line([0,0],[d*.096,.052],.007,'#89724b');
    leaf([d*.046,.025],[d*.134,.091,.026],.034,'#9b8956');
  }
  for(let row=0;row<4;row++)for(let j=0;j<4-row;j++){
    const x=(j-(3-row)*.5)*.046+(row%2)*.004,y=.076+row*.040;
    bead(x,y,.020+(j%2)*.010,.029,.035,(row+j)%3?'#765460':'#915f62');
  }
}
function ginger(form){
  const {line,leaf}=cutting(form,.017,-.333,-.99);
  line([0,0],[.006,.325],.010,'#867947');
  for(let i=0;i<5;i++){
    const d=i%2?-1:1,v=.02+i*.047;
    leaf([.003,v],[d*(.092-i*.007),v+.109-i*.006,.028],.024,i%2?'#aa9c68':'#79845b');
  }
}

export const WREATH_NAME='다섯 정원 나눔 화환';

export function makeHarvestWreath(material,regionId){
  const form=new Form(),[cord,thread]=cords[regionId];
  // Three thin willow withes interlace, then five reed bindings hold their shape.
  for(let strand=0;strand<3;strand++){
    const bead=(i)=>{
      const a=tau*i/42,twist=5*a+strand*tau/3,r=.315+Math.sin(twist)*.015;
      return point(Math.cos(a)*r,Math.sin(a)*r*1.045,.033+Math.cos(twist)*.012);
    };
    for(let i=0;i<42;i++)form.stem(bead(i),bead(i+1),.016,.016,['#8b6948','#a78250','#b99b69'][strand],6);
  }
  for(const a of [-2.69,-1.56,-.45,.89,2.07]){
    for(let k=-1;k<=1;k++){
      const t=a+k*.033,x=Math.cos(t),y=Math.sin(t)*1.045;
      form.stem(point(.280*x,.280*y,.044),point(.350*x,.350*y,.055),.006,.006,'#d5b77e',5);
    }
  }
  grainSpray(form);seaPink(form);lavender(form);grapes(form);ginger(form);
  // The loop bears the weight. The dyed linen knot and brass seed charm are
  // the keeper's part of the gift and match the colours of their cottage.
  const line=(a,b,r,tint)=>form.stem(point(...a),point(...b),r,r,tint,6);
  for(const side of [-1,1]){
    line([0,.478,.010],[side*.132,.302,.030],.008,'#856542');
    const x=side*.108,y=-.320;
    line([0,-.321,.077],[x,y+.038,.097],.020,cord);
    line([x,y+.038,.097],[x*1.18,y+.003,.107],.018,cord);
    line([x*1.18,y+.003,.107],[0,-.321,.089],.015,cord);
    const tail=point(side*(side<0?.074:.091),side<0?-.502:-.478,.073);
    blade(form,point(side*.015,-.319,.087),tail,.023,cord);
    line([tail.x,tail.y,tail.z],[tail.x+side*.009,tail.y-.026,tail.z],.005,thread);
  }
  form.rock(point(0,-.321,.10),point(.040,.029,.019),thread);
  line([0,-.342,.085],[0,-.403,.085],.006,thread);
  form.rock(point(0,-.427,.087),point(.025,.036,.010),'#bd9455');
  line([0,.469,-.143],[0,.482,.018],.014,'#886847');
  form.rock(point(0,.482,.019),point(.018,.018,.012),'#886847');
  const mesh=form.mesh(material,WREATH_NAME);
  mesh.position.set(1.355,1.92,.221);mesh.castShadow=false;
  return mesh;
}
