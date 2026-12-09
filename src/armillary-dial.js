import * as THREE from 'three';
import {Form,point} from './model-form.js';

const start=-Math.PI*.399,end=Math.PI*1.399;
const sin=Math.sin,cos=Math.cos;
const warm=new THREE.Color('#c79954'),oxide=new THREE.Color('#426d62');
const foundry=new THREE.Color('#765333'),gold=new THREE.Color('#e4bd77');
function onCircle(a,r,cy,z){return point(r*cos(a),cy+r*sin(a),z);}
function arc(form,finish,g,profile,steps,lo=start,hi=end){
  const tint=new THREE.Color(),tangent=new THREE.Vector2();
  for(let k=0;k<profile.length-1;k++){
    const [ra,za,polish]=profile[k],[rb,zb]=profile[k+1];
    tangent.set(zb-za,ra-rb).normalize();
    const first=form.positions.length/3;
    for(let i=0;i<=steps;i++){
      const a=lo+(hi-lo)*i/steps,c=cos(a),s=sin(a);
      const stain=THREE.MathUtils.clamp(.36+.17*sin(a*4.1+1.9)+.24*cos(a*7.7-.5)+.12*sin(a*15.7),0,1);
      const corrosion=(1-polish)*stain;
      tint.copy(foundry).lerp(warm,polish*.85+.07).lerp(oxide,corrosion*.68);
      for(const [r,z] of [[ra,za],[rb,zb]]){
        form.positions.push(c*(g.radius+r),g.center+s*(g.radius+r),g.depth+z);
        form.normals.push(c*tangent.x,s*tangent.x,tangent.y);
        form.colors.push(tint.r,tint.g,tint.b);finish.push(polish,corrosion);
      }
      if(i<steps){const n=first+2*i;form.indices.push(n,n+2,n+1,n+1,n+2,n+3);}
    }
  }
}
function finishSince(form,finish,polish,stain){
  for(let i=finish.length/2;i<form.positions.length/3;i++)finish.push(polish,stain);
}
function graduates(form,finish,g){
  // The graduations sit below the raised rims. Each engraved cut has a dark
  // floor and a narrow bevel that picks up light on its opposite shoulder.
  const face=g.depth+.053,marks=72;
  for(let i=1;i<marks;i++){
    const a=start+(end-start)*i/marks,major=i%6===0,mid=i%3===0;
    const width=(major?.0064:.0044)/g.radius,outer=g.radius+.036,inner=outer-(major?.065:mid?.043:.026);
    const shape=(aa,rr,z)=>onCircle(aa,rr,g.center,z);
    form.triangle(shape(a-width,outer,face),shape(a+width,outer,face),shape(a+width,inner,face),'#5c4d36');
    form.triangle(shape(a-width,outer,face),shape(a+width,inner,face),shape(a-width,inner,face),'#5c4d36');
    form.triangle(shape(a+width,inner,face),shape(a+width,outer,face),shape(a+width*1.85,outer,face+.0008),'#ccac73');
    if(major){
      const p=shape(a,g.radius-.046,face+.002);
      form.oval(p,point(.013,.013,.004),'#a77c42');
    }
  }
  finishSince(form,finish,.24,.17);
}
function fastenings(form,finish,g){
  for(let i=0;i<9;i++){
    const a=start+.080+(end-start-.160)*i/8,c=cos(a),s=sin(a);
    const at=(r,z)=>onCircle(a,g.radius+r,g.center,g.depth+z);
    // Paired lugs bridge the outer shaped band to the separate sighting ring.
    form.box(at(-.125,-.001),point(.104,.059,.072),'#927449',[0,0,a],true);
    const mid=at(-.131,.038),front=at(-.131,.055);
    form.stem(mid,front,.025,.024,'#ae8d52',8);
    form.box(front,point(.029,.005,.004),'#60513d',[0,0,a+.37]);
    if(i%2===0){
      const tip=at(.074,-.081);
      form.stem(tip,point(tip.x+c*.05,tip.y+s*.05,tip.z-.048),.022,.018,'#6f775d',8);
    }
  }
  // The two cast shoes sit directly under the ends of both bands. Their
  // vertical dowels disappear into the stepped footings.
  for(const piece of [start,end]){
    const shoe=onCircle(piece,g.radius-.034,g.center,g.depth);
    form.box(point(shoe.x,.081,shoe.z),point(.285,.160,.262),'#777455',[0,0,0],true);
    form.box(point(shoe.x,.157,shoe.z),point(.23,.036,.237),'#b0925b',[0,0,0],true);
    for(const side of [-1,1]){
      const xx=shoe.x+side*.095;
      form.stem(point(xx,.141,shoe.z+.073),point(xx,.180,shoe.z+.073),.022,.022,'#917742',6);
    }
  }
  for(const side of [-1,1]){
    const a=point(side*1.35,1.69,-.43),b=point(side*1.545,1.72,g.depth-.046);
    form.stem(a,b,.031,.037,'#79795a',10);
    form.stem(b.clone().lerp(a,.032),b.clone().lerp(a,.094),.048,.049,'#a28758',10);
  }
  finishSince(form,finish,.48,.18);
}
export function bronzeRing(g){
  const form=new Form(),finish=[];
  // Radial position, depth and degree of polish for each face in section.
  // The moulding encloses a recessed graduated face between two bright lips.
  arc(form,finish,g,[[.066,-.056,.59],[.084,-.039,.72],[.084,.034,.77],[.072,.059,.9],[.055,.064,.99],
    [.047,.052,.65],[-.05,.052,.56],[-.059,.064,.94],[-.074,.060,.83],[-.081,.041,.42],
    [-.082,-.042,.30],[-.063,-.057,.42],[.066,-.056,.59]],128);
  arc(form,finish,g,[[-.151,-.031,.50],[-.139,-.019,.64],[-.140,.018,.86],[-.150,.032,.95],
    [-.167,.032,.88],[-.178,.020,.71],[-.179,-.018,.32],[-.166,-.031,.46],[-.151,-.031,.50]],112);
  graduates(form,finish,g);fastenings(form,finish,g);
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.44,metalness:.74,emissive:gold,emissiveIntensity:0});
  const incident={value:1};mat.userData.incident=incident;
  mat.onBeforeCompile=s=>{
    s.uniforms.incident=incident;
    s.vertexShader='attribute vec2 alloyFinish;varying vec2 metalState,brassArc;varying vec3 castPoint;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        castPoint=position;metalState=alloyFinish;brassArc=normalize(vec2(position.x,position.y-${g.center.toFixed(3)}));`);
    s.fragmentShader='uniform float incident;varying vec2 metalState,brassArc;varying vec3 castPoint;\n'+s.fragmentShader
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float lip=metalState.x,patina=metalState.y;
        float line=(length(vec2(castPoint.x,castPoint.y-${g.center.toFixed(3)}))+.23*castPoint.z)*1300.;
        float brushed=sin(line)*clamp(1.-fwidth(line)*.31,0.,1.);
        roughnessFactor=clamp(.67-.43*lip+patina*.17+brushed*.023,.20,.88);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor=clamp(.65+.29*lip-patina*.68,.20,.95);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float lit=.22+.78*smoothstep(-.68,.9,dot(brassArc,vec2(incident*.85,.48)));
        totalEmissiveRadiance*=lit*(.039+.85*smoothstep(.66,.99,lip))*(1.-patina*.68);`);
  };
  mat.customProgramCacheKey=()=>'cast-and-machined-bronze';
  const mesh=form.mesh(mat,'Weathered brass garden hoop');mesh.geometry.setAttribute('alloyFinish',new THREE.Float32BufferAttribute(finish,2));return mesh;
}
