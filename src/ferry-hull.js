import * as THREE from 'three';
import {Form,makeMaterial,point,randomSource} from './model-form.js';
import {TimberForm,paintedTimber} from './marine-timber.js';
import {surfaceMap} from './surface-maps.js';

const tau=Math.PI*2;
const wood=['#794e38','#996b48','#a27950','#5e8a83','#70948a'];
const inner=['#987655','#a6825d','#a2805b','#a98c69','#99815e'];
function rib(t,v,side,inside=false){
  const waist=Math.pow(Math.max(0,Math.sin(t*Math.PI)),.74)*.664+.013;
  const chine=[.076,.54,.78,.924,.982,1],sheer=[-.224,-.126,.016,.149,.242,.307];
  const yy=sheer[v]+Math.pow(Math.abs(t*2-1),2.40)*(.18+(1-t)*.112);
  return point(side*(Math.max(.003,waist*chine[v]-(inside?.021:0))), yy,(t-.5)*3.69);
}
function panel(form,a,b,c,d,tint,grain){
  form.triangle(a,b,c,tint,null,grain);form.triangle(a,c,d,tint,null,grain);
}
function clothMaterial(){
  const m=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.95,
    map:surfaceMap('linen'),normalMap:surfaceMap('linen','surface')});m.normalScale.setScalar(.34);
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
    vec3 canvas=texture2D(map,vMapUv).rgb;diffuseColor.rgb*=.58+1.15*dot(canvas,vec3(.24,.62,.14));
    #endif`);};m.customProgramCacheKey=()=>'woven-lug-sail';return m;
}
function sailRig(sailing,woodwork,rope,cloth){
  const mast=point(-.1,2.09,-.69),foot=point(-.027,-.07,-.72);
  woodwork.stem(foot,mast,.046,.024,'#a28762',12);
  woodwork.stem(point(-.04,.33,-.72),point(-.042,.38,-.72),.055,.056,'#635444',12);
  const throat=point(-.115,1.86,-.90),peak=point(.074,2.08,.52),tack=point(-.059,.70,-.67),clew=point(.223,.77,.53);
  const grain=p=>[p.z*.87+p.x*.05,p.y*.87];
  if(sailing){
    const drape=(a,b)=>{
      const v=tack.clone().lerp(clew,a).lerp(throat.clone().lerp(peak,a),b);
      v.x+=.237*Math.sin(Math.PI*a)*Math.sin(Math.PI*b*.94)+.016*Math.cos(a*27.6)*Math.sin(b*Math.PI);
      return v;
    };
    const normal=(a,b)=>drape(a+.001,b).sub(drape(a-.001,b)).cross(drape(a,b+.001).sub(drape(a,b-.001))).normalize();
    for(let i=0;i<12;i++)for(let j=0;j<8;j++){
      const l=i/12,r=(i+1)/12,lo=j/8,hi=(j+1)/8;
      const a=drape(l,lo),b=drape(r,lo),c=drape(r,hi),d=drape(l,hi);
      const col=['#d3b991','#d4b88e','#dcc49e','#cda981'][Math.floor(i/3)];
      cloth.triangle(a,b,c,col,[normal(l,lo),normal(r,lo),normal(r,hi)],grain);
      cloth.triangle(a,c,d,col,[normal(l,lo),normal(r,hi),normal(l,hi)],grain);
    }
    for(const u of [.25,.5,.75]){
      for(let k=0;k<8;k++)rope.stem(drape(u,k/8),drape(u,(k+1)/8),.0025,.0025,'#b39372',4);
    }
    for(const v of [0,1])for(let i=0;i<12;i++)rope.stem(drape(i/12,v),drape((i+1)/12,v),.006,.006,'#9f8464',5);
    woodwork.stem(throat,peak,.026,.016,'#93714e',9);
    rope.stem(clew,point(.50,.34,1.08),.009,.009,'#ac9878',6);
  }else{
    woodwork.stem(point(-.19,1.80,-.85),point(-.09,.43,-.31),.019,.028,'#906f49',8);
    function furled(t,a){
      const radius=.037+.046*Math.sin(t*Math.PI)+.013*Math.cos(t*23);
      return point(-.13+radius*Math.cos(a)*(1+.13*Math.cos(a*3)),1.78-1.31*t+.019*Math.sin(a),-.83+.52*t+radius*.71*Math.sin(a));
    }
    for(let k=0;k<13;k++)for(let j=0;j<10;j++){
      const l=k/13,h=(k+1)/13,a=j/10*tau,b=(j+1)/10*tau;
      panel(cloth,furled(l,a),furled(l,b),furled(h,b),furled(h,a),j%4===0?'#bc9f77':'#d4b790',grain);
    }
    for(const t of [.16,.46,.75])for(let j=0;j<10;j++)rope.stem(furled(t,j*tau/10),furled(t+.012,(j+1)*tau/10),.009,.009,'#89775c',5);
  }
  rope.stem(mast,point(0,.57,-1.81),.010,.010,'#96866c',6);
  rope.stem(mast,point(.42,.39,1.16),.008,.008,'#a6967b',6);
}
export function createFerryHull(sailing=false){
  const group=new THREE.Group(),hull=new TimberForm(),cloth=new TimberForm(),fittings=new Form(),rope=new Form();
  const rnd=randomSource(186);group.name=sailing?'해협을 건너는 나룻배':'밧줄에 매인 나룻배';
  for(const side of [-1,1]){
    for(let j=0;j<5;j++)for(let k=0;k<22;k++){
      const t=k/22,u=(k+1)/22;
      const a=rib(t,j,side),b=rib(u,j,side),c=rib(u,j+1,side),d=rib(t,j+1,side);
      // Each lap projects over the plank below, catching a narrow line of light.
      if(j){a.x+=.010*side;b.x+=.010*side;a.y-=.008;b.y-=.008;}
      const off=j*.225+side*.14,grain=p=>[p.z*.67+off,p.y*.86+off*.6];
      panel(hull,a,b,c,d,wood[j],grain);
      panel(hull,rib(t,j,side,true),rib(t,j+1,side,true),rib(u,j+1,side,true),rib(u,j,side,true),inner[j],grain);
      if(j)panel(hull,a,rib(t,j,side),rib(u,j,side),b,'#68513e',grain);
      if(j===4){
        const lo=d.clone(),hi=c.clone();lo.y+=.022;hi.y+=.022;
        hull.stem(lo,hi,.028,.028,'#c2a579',8);
      }
    }
    for(let k=2;k<21;k+=2){
      for(let v=0;v<5;v++){
        const p=rib(k/22,v,side,true),q=rib(k/22,v+1,side,true);p.x-=side*.019;q.x-=side*.019;
        hull.stem(p,q,.021,.02,'#78654c',6);
        if(v===3||v===1){
          const rivet=rib(k/22,v+1,side);rivet.x+=side*.002;rivet.y-=.022;
          fittings.oval(rivet,point(.005,.009,.010),'#a09372');
        }
      }
    }
  }
  for(let k=0;k<22;k++){
    const a=rib(k/22,0,-1),b=rib((k+1)/22,0,-1),c=rib((k+1)/22,0,1),d=rib(k/22,0,1);
    panel(hull,a,b,c,d,'#67523f');
  }
  for(let k=2;k<=14;k++){
    const p=rib(k/16,2,1,true),y=p.y+.070;
    hull.box(point(0,y,p.z),point(p.x*1.92,.042,.216),'#aa8d66',[0,(rnd()-.5)*.012,0]);
  }
  for(const u of [.26,.53,.76]){
    const p=rib(u,4,1,true);
    hull.box(point(0,p.y+.011,p.z),point(p.x*1.92,.068,.235),'#b59a71',null,true);
    for(const side of [-1,1]){
      const a=point(side*p.x*.81,p.y+.046,p.z+.055);
      fittings.oval(a,point(.013,.004,.013),'#777069');
    }
  }
  for(const u of [0,1])hull.stem(rib(u,0,1),rib(u,5,1).add(point(0,.084,0)),.052,.044,'#816148',10);
  // Two oarlocks, an ash oar and a coil of painter line rest inside the hull.
  for(const s of [-1,1]){
    const p=rib(.58,5,s);for(const k of [-1,1])fittings.stem(p.clone().add(point(0,.023,k*.019)),p.clone().add(point(0,.079,k*.031)),.010,.010,'#797668',7);
  }
  hull.stem(point(-.44,.34,-1.1),point(.34,.57,.97),.022,.027,'#b4966c',10);
  hull.oval(point(.397,.579,1.14),point(.082,.023,.272),'#b59a73',[0,.36,0]);
  let previous;
  for(let k=0;k<=77;k++){
    const t=k/77,r=.077+.070*t,a=t*4.6*tau;
    const p=point(-.18+Math.cos(a)*r,.125+.014*t,-.97+Math.sin(a)*r*.82);
    if(previous)rope.stem(previous,p,.010,.010,'#ae9a76',5);previous=p;
  }
  sailRig(sailing,hull,rope,cloth);
  const metal=makeMaterial();metal.roughness=.49;metal.metalness=.52;
  group.add(hull.mesh(paintedTimber(),'물때 선과 겹친 외판'),cloth.mesh(clothMaterial(),'무명 러그세일'),
    fittings.mesh(metal,'동못과 놋쇠 노걸이'),rope.mesh(makeMaterial(),'돛줄과 감아 둔 계류줄'));
  return group;
}
