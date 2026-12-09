import {BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3} from 'three';
import {DAY_SECONDS} from './garden-weather.js';
import {randomSource} from './random-source.js';
import {addMacroReproductiveParts} from './plant-organ-reproduction.js';
import {surfaceMap} from './surface-maps.js';
import {leafTissue, shootTissue} from './plant-organ-tissue.js';
import margins from './art/orchard-leaf-margins.json' with {type:'json'};
import outlines from './crop-leaf-outlines.json' with {type:'json'};

const TAU = 2*Math.PI;
const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));
const vec=()=>new Vector3();
const dicotSeedlings=new Set(['tomato','eggplant','lettuce','carrot','pumpkin','strawberry','clover','basil','lavender','daisy','pink','gentian','buckwheat']);
const ray=(angle,tilt)=>new Vector3(Math.sin(tilt)*Math.cos(angle),Math.cos(tilt),Math.sin(tilt)*Math.sin(angle));

const floatAttribute=(values,stride)=>values instanceof Float32Array?
  new BufferAttribute(values,stride):new Float32BufferAttribute(values,stride);
function geometry(positions,indices,attributes={},normals) {
  const geom=new BufferGeometry();
  geom.setAttribute('position',floatAttribute(positions,3));
  for(const [key,[values,stride]] of Object.entries(attributes))geom.setAttribute(key,floatAttribute(values,stride));
  geom.setIndex(Array.isArray(indices)?indices:new BufferAttribute(indices,1));
  if(normals)geom.setAttribute('normal',new BufferAttribute(normals,3));else geom.computeVertexNormals();
  geom.computeBoundingSphere();return geom;
}

// Intact blades use rectangular grids. Reuse the immutable index array, but
// give each geometry its own attribute so WebGL disposal remains independent.
const bladeGrids=new Map();
function bladeGrid(rows,cols,count){
  const key=[rows,cols,count].join('/');
  let array=bladeGrids.get(key);
  if(array)return array;
  const stride=(rows+1)*(cols+1),Index=stride*count>65535?Uint32Array:Uint16Array;
  array=new Index(rows*cols*6*count);
  let at=0;
  for(let blade=0;blade<count;blade++)for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
    const i=blade*stride+j*(cols+1)+k;
    array[at++]=i;array[at++]=i+1;array[at++]=i+cols+1;
    array[at++]=i+1;array[at++]=i+cols+2;array[at++]=i+cols+1;
  }
  if(bladeGrids.size>=12)bladeGrids.delete(bladeGrids.keys().next().value);
  bladeGrids.set(key,array);return array;
}

// The regular blade grid has three distinct indices per triangle. Accumulate
// its area-weighted normals in the same order and precision as BufferGeometry.
function bladeNormals(positions,indices){
  const normals=new Float32Array(positions.length);
  for(let face=0;face<indices.length;face+=3){
    const a=3*indices[face],b=3*indices[face+1],c=3*indices[face+2];
    const cx=positions[c]-positions[b],cy=positions[c+1]-positions[b+1],cz=positions[c+2]-positions[b+2];
    const ax=positions[a]-positions[b],ay=positions[a+1]-positions[b+1],az=positions[a+2]-positions[b+2];
    const nx=cy*az-cz*ay,ny=cz*ax-cx*az,nz=cx*ay-cy*ax;
    for(let k=face;k<face+3;k++){
      const v=3*indices[k];normals[v]+=nx;normals[v+1]+=ny;normals[v+2]+=nz;
    }
  }
  for(let i=0;i<normals.length;i+=3){
    const x=normals[i],y=normals[i+1],z=normals[i+2],inverse=1/(Math.sqrt(x*x+y*y+z*z)||1);
    normals[i]=x*inverse;normals[i+1]=y*inverse;normals[i+2]=z*inverse;
  }
  return normals;
}

function mesh(group,g,m) {
  const object=new Mesh(g,m);object.castShadow=true;object.receiveShadow=true;group.add(object);return object;
}

function makeAxis(origin,organ) {
  const {angle,inclination,length,bend}=organ;
  const along=ray(angle,inclination),side=new Vector3(-Math.sin(angle),0,Math.cos(angle));
  const vertical=side.clone().cross(along).normalize();
  const arc=organ.kind==='leaf' ? .13 : .041;
  const curl=(organ.rot??0)*.17;
  function pointAt(t) {
    return origin.clone().addScaledVector(along,length*t)
      .addScaledVector(vertical,length*(Math.sin(t*Math.PI)*arc+(bend*.24-curl)*t*t))
      .addScaledVector(side,length*(Math.sin(Math.PI*t)*bend*.11+organ.twist*.09*t*t));
  }
  function tangent(t) {
    return pointAt(t+.0005).sub(pointAt(t-.0005)).normalize();
  }
  function frame(t) {
    const d=tangent(t),across=side.clone().projectOnPlane(d).normalize().applyAxisAngle(d,organ.twist*t);
    return {d,across,normal:across.clone().cross(d).normalize()};
  }
  return {pointAt,tangent,frame};
}

function tube(group,axis,extent,radiusAt,material,angled,world=false) {
  const sides=world?10:32,rows=world?7:24,positions=[],uv=[],fractions=[],indices=[];
  const section=theta=>{
    const t=extent+(angled?Math.cos(theta+.6)*radiusAt(extent)*.32/angled:0);
    const {across,normal}=axis.frame(t);
    return axis.pointAt(t).addScaledVector(across,Math.cos(theta)*radiusAt(t))
      .addScaledVector(normal,Math.sin(theta)*radiusAt(t));
  };
  for(let j=0;j<=rows;j++){
    const q=j/rows,t=extent*q,center=axis.pointAt(t),{across,normal}=axis.frame(t);
    for(let k=0;k<=sides;k++){
      const theta=TAU*k/sides;
      const p=j===rows?section(theta):center.clone().addScaledVector(across,Math.cos(theta)*radiusAt(t))
        .addScaledVector(normal,Math.sin(theta)*radiusAt(t));
      positions.push(p.x,p.y,p.z);uv.push(k/sides,q);fractions.push(t);
      if(k<sides&&j<rows){const i=j*(sides+1)+k;indices.push(i,i+sides+1,i+1,i+1,i+sides+1,i+sides+2);}
    }
  }
  if(!angled){
    const center=axis.pointAt(extent),tip=positions.length/3,lastRing=rows*(sides+1);
    positions.push(center.x,center.y,center.z);uv.push(.5,1);fractions.push(extent);
    for(let k=0;k<sides;k++)indices.push(lastRing+k,lastRing+k+1,tip);
  }
  mesh(group,geometry(positions,indices,{uv:[uv,2],organFraction:[fractions,1]}),material);
  return section;
}

// A bevel exposes the outer skin, uneven cambium, and vessels as distinct
// cross-sectional tissues. The same seed registers the rings and vessel openings.
function cutDisc(group,section,center,organ,woody,time) {
  const sides=64,positions=[],colors=[],uv=[],fractions=[],indices=[],r=randomSource(organ.seed+229);
  const base=new Color(), phase=r()*TAU, vesselCount=woody ? 13 : 9;
  const vessels=Array.from({length:vesselCount},(_,i)=>[TAU*(i+r()*.37)/vesselCount,.52+r()*.16]);
  const dry=clamp((time??0)/3), fresh=woody?'#c4a979':'#ced688', perimeter=woody?'#766144':'#788d48';
  const tan=new Color(fresh).lerp(new Color('#9c7e51'),dry*.8);
  const edge=new Color(perimeter),pith=new Color(woody?'#93764b':'#ebedb5');
  const rings=28;
  for(let j=0;j<=rings;j++)for(let k=0;k<=sides;k++){
    const ratio=j/rings,theta=TAU*k/sides,rad=ratio*(1+.023*Math.sin(theta*3+phase));
    const ridge=woody?Math.pow(.5+.5*Math.cos(rad*45+Math.sin(theta+phase)*.83),5):0;
    let vessel=0;
    for(const [a,v] of vessels) {
      const d=(rad-v)**2+(1-Math.cos(theta-a))*rad*v*2;
      vessel=Math.max(vessel,Math.exp(-d/(woody?.00082:.0018)));
    }
    base.copy(tan).lerp(pith,clamp(1-rad*4.8)).lerp(edge,.17*ridge+.67*vessel);
    base.lerp(edge,clamp((ratio-.91)*12)).multiplyScalar(.97+.06*r());
    const p=center.clone().lerp(section(theta),ratio);
    positions.push(p.x,p.y,p.z);colors.push(base.r,base.g,base.b);fractions.push(organ.retained);
    uv.push(.57+.28*ratio*Math.cos(theta+phase),.55+.28*ratio*Math.sin(theta+phase));
    if(j<rings&&k<sides){const i=j*(sides+1)+k;indices.push(i,i+1,i+sides+1,i+1,i+sides+2,i+sides+1);}
  }
  const material=new MeshStandardMaterial({name:'잘린 단면',vertexColors:true,side:DoubleSide,roughness:.49+.37*dry});
  if(woody){
    material.map=surfaceMap('wood-end','color');
    material.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
        'vec3 woodTone=texture2D(map,vMapUv).rgb;diffuseColor.rgb*=.57+1.57*woodTone;');
    };
  }
  mesh(group,geometry(positions,indices,{color:[colors,3],uv:[uv,2],organFraction:[fractions,1]}),material);
}

function leafProfile(species,t,s,seed) {
  if(margins[species]){
    const profile=margins[species].margin,v=t*(profile.length-1),row=Math.floor(v),col=s<0?0:1;
    return profile[row][col]+(profile[Math.min(profile.length-1,row+1)][col]-profile[row][col])*(v-row);
  }
  const smooth=Math.max(.0002,Math.sin(Math.PI*t)),tip=Math.sin(Math.PI*t*.5);
  switch(species){
    case 'rye':case 'corn':case 'rice':return (.22+.78*smooth**.47)*(1-.60*t**2.6)*(1-.96*t**10);
    case 'cactus':return smooth**.45*(.67+.44*tip);
    case 'lettuce':return smooth**.62*(.27+.99*tip);
    case 'monstera':return (.065+.935*smooth**.60)*(1.18-.52*t);
    case 'olive':return smooth**.88*(.92+.12*tip);
    case 'basil':return smooth**.76*(1.06-.22*t);
    case 'rosemary':return (.09+.91*smooth**.42)*(1-.17*t);
    case 'clover':return smooth**.64*(.62+.79*tip);
    case 'cotyledon':return smooth**.65*.64*(1-.13*t);
    case 'carrot':return smooth**.69*(.87+.17*Math.sin(t*7.8));
    case 'tomato':return smooth**.73*(.78+.23*Math.cos(t*TAU*3.3+seed*.6));
    case 'daisy':return smooth**.72*(.66+.30*Math.cos(t*TAU*3.2+seed*.6));
    case 'buckwheat':return (1-t)**.68*(.03+.97*Math.min(1,t*9));
    default:return smooth**.76*(1+.14*Math.cos(t*3.4+seed));
  }
}

function bladeLayout(crop) {
  const blade=(start,end,yaw,lengthScale=1,widthScale=1)=>({start,end,yaw,lengthScale,widthScale});
  if(crop==='clover'||crop==='strawberry')return [
    blade(.27,1,0,1,.65),blade(.29,.77,-.92,1.09,.55),blade(.29,.77,.92,1.09,.55)];
  if(['carrot','tomato','pea'].includes(crop)){
    const divided=crop==='carrot',pairs=divided?7:crop==='pea'?3:4,leaflets=[];
    for(let j=0;j<pairs;j++){
      const t=j/pairs,base=.18+t*.64,span=(.24-.13*t)*(divided?.88:1);
      for(const sign of [-1,1]) {
        if(divided) {
          // Each pinna splits once more on both sides of a carrot leaf's rachis.
          for(let f=0;f<4;f++){
            const fork=f/4;
            leaflets.push({...blade(base+.082*fork,base+.13+span*.33*fork,sign*(.84+fork*.47),
              .83+fork*1.43,.085),offset:sign*fork*span*.29});
          }
        }else leaflets.push(blade(base,base+span,sign*(.98-.18*t),1.47,.42-.16*t));
      }
    }
    return [...leaflets,blade(.78,1,0,1,divided?.14:.32)];
  }
  return [blade(crop==='taro'||crop==='monstera'?.30:crop==='lettuce'?.035:.095,1,0)];
}

function outlinePoint(crop,t,side) {
  const boundary=outlines[crop];
  if(!boundary)return null;
  const q=t*(boundary.length-1),i=Math.floor(q),alpha=q-i;
  const [x,y]=boundary[i],[x2,y2]=boundary[Math.min(i+1,boundary.length-1)];
  // Radial rows run from the insertion to the rim and back toward the tip.
  // At each row the two margins can run behind the petiole, preserving the basal lobes.
  const height=y+(y2-y)*alpha, width=x+(x2-x)*alpha;
  return {width:width*(crop==='grape'?1.66:crop==='squash'?1.02:1.94),height:t+(height-t)*Math.abs(side)**1.5};
}

function* blades(group,axis,organ,crop,world) {
  const edgePositions=[],edgeColors=[],edgeIndex=[];
  const seed=(organ.seed>>>0)%1369/1369,cut=organ.cut,at=organ.retained;
  const folded=crop==='lettuce',monstera=crop==='monstera',parallel=['rice','rye','corn','ginger'].includes(crop);
  const thickness=crop==='cactus'?.072:.0032;
  const rows=world?18:crop==='carrot'?27:80,cols=world?(monstera?24:8):monstera?52:crop==='carrot'?8:26;
  const serration={strawberry:.073,apple:.036,plum:.025,tomato:.066,lettuce:.041,basil:.032,grape:.043,daisy:.06}[crop]??.009;
  const dry=clamp((organ.scarAge??0)/3),edgeInk=new Color();
  const cutSkin=new Color('#7b8842').lerp(new Color('#715235'),dry),cutCore=new Color('#dbe1a0').lerp(new Color('#ad985a'),dry);
  const layouts=bladeLayout(crop),slope=(seed-.5)*.086;
  const atCut=(s,fraction=at)=>fraction+s*slope*Math.min(1,fraction*8,(1-fraction)*8);
  function rowFrame(layout,p,basis) {
    const {start,end,yaw,lengthScale,offset=0}=layout;
    const fraction=start+(end-start)*p,t=clamp(p),span=organ.length*(end-start);
    const path=axis.frame(fraction),angle=yaw*(1+.086*Math.sin(seed*21+2*t));
    const across=yaw?basis.across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(basis.d,-Math.sin(angle)):path.across;
    const center=axis.pointAt(fraction);
    if(yaw||offset)center.addScaledVector(basis.d,span*t*(Math.cos(angle)*lengthScale-1))
      .addScaledVector(basis.across,span*t*Math.sin(angle)*lengthScale+organ.length*offset);
    return {fraction,t,span,path,across,center};
  }
  // Compound leaves repeat the same blade cross-section on every leaflet.
  // Cache its dimensionless shape; insertion, width, length, and cut position
  // still come from that particular leaflet on the shoot.
  const rolled=folded?.23:parallel?.16:crop==='basil'?.29:crop==='rosemary'?-.42:.13;
  const fullPlate=['corn','ginger','rice','rye','tomato','lettuce','pea','eggplant','strawberry'].includes(crop);
  function profileAt(t,s){
    const sq=s*s,wing=Math.abs(s),hand=s<0?-1:1;
    const outline=outlinePoint(crop,t,s),shape=outline?.width??leafProfile(crop,t,s,seed);
    const tooth=.5-.5*Math.cos(t*(folded?15:23)*TAU+seed*8+hand);
    const asym=1+s*(.034*Math.sin(seed*19)+.060*Math.sin(4.4*t+seed*6));
    const wave=shape*(1+serration*tooth*wing**1.6)*asym;
    const bite=(organ.bite??0)*.28*Math.max(0,1-Math.abs(t-(.21+seed*.56))/.078)*
      (hand===(seed>.5?1:-1)?wing**3:0);
    const pillow=.5-.5*Math.cos((t*(folded?6.4:7.1)-wing*(.61+t*.22))*TAU+hand*.22);
    const roll=s*(seed-.5)*.23*t+sq*rolled+.11*pillow*Math.sin(Math.PI*wing);
    const rhythm=t*(folded?32:14)+seed*18+hand+1.85*Math.sin(t*6.5+seed*13)+.32*Math.sin(t*26+seed*39);
    const damage=.26*Math.sin(7*t+seed*26+hand)+.21*Math.sin(15*t+2*hand);
    return {wave,bite,roll,rim:Math.sin(rhythm),damage,outline,
      u:clamp(.5+s*.476*(outline?shape:fullPlate?1:shape)),v:clamp(outline?(outline.height+.31)/1.31:t)};
  }
  const sharedProfiles=layouts.length>1?new Array((rows+1)*(cols+1)):null;
  function surface(layout,row,s,profile){
    const {fraction,t,span,path,across,center}=row,sq=s*s;
    const {wave,bite,roll,rim,damage,outline,u,v}=profile??profileAt(t,s);
    const width=organ.width*.5*layout.widthScale,half=width*wave*(1-bite),point=center.clone();
    if(outline)point.addScaledVector(path.d,(outline.height-t)*span);
    const basalLobe=monstera?-span*.23*sq*Math.sin(Math.PI*Math.min(1,t*3.9))*(1-t):0;
    point.addScaledVector(path.d,basalLobe);
    point.addScaledVector(across,s*half).addScaledVector(path.normal,
      half*roll+half*sq*(folded?.18:.058)*rim-organ.rot*half*damage*sq+(crop==='cactus'?half*.15*(1-sq):0));
    return {p:point,n:path.normal,t:fraction,u,v};
  }
  const fenestrations=[];
  if(monstera&&organ.maturity>.46)for(const hand of [-1,1]){
    const r=randomSource(organ.seed+(hand+2)*3271);
    for(let j=0;j<5;j++){
      const base=.18+j*.124+r()*.026,from=.32+r()*.19,to=.98+r()*.19;
      fenestrations.push({base,hand,center:(from+to)*.5,span:(to-from)*.5,
        slope:.16+r()*.12,opening:(.018+r()*.021)*organ.maturity});
      if((j<3)&&r()>.32)fenestrations.push({base:base-.058,hand,center:.29+r()*.11,span:.075+r()*.04,
        slope:.21,opening:(.009+r()*.011)*organ.maturity});
    }
  }
  function intact(s,t){
    let d=2;
    for(const hole of fenestrations){
      const a=hole.hand*s-hole.center,b=t-hole.base-hole.slope*(hole.hand*s-.48);
      d=Math.min(d,(a/hole.span)**2+(b/hole.opening)**2-1);
    }
    return d;
  }
  const count=layouts.filter(layout=>at>layout.start).length,vertices=(rows+1)*(cols+1)*count;
  const fixed=!fenestrations.length,positions=fixed?new Float32Array(vertices*3):[],uv=fixed?new Float32Array(vertices*2):[];
  const lamina=fixed?new Float32Array(vertices*2):[],fractions=fixed?new Float32Array(vertices):[],indices=fixed?bladeGrid(rows,cols,count):[];
  const holeDistance=[];let vertex=0;
  function triangle(a,b,c){
    const poly=[];
    for(const [i,k] of [[a,b],[b,c],[c,a]]){
      const di=holeDistance[i],dk=holeDistance[k];
      if(di>=0)poly.push(i);
      if((di>=0)===(dk>=0))continue;
      const mix=di/(di-dk),index=positions.length/3;
      for(const [values,n]of [[positions,3],[uv,2],[lamina,2],[fractions,1]]){
        for(let u=0;u<n;u++)values.push(values[i*n+u]+(values[k*n+u]-values[i*n+u])*mix);
      }
      poly.push(index);
    }
    for(let i=1;i+1<poly.length;i++)indices.push(poly[0],poly[i],poly[i+1]);
  }
  for(const layout of layouts){
    if(at<=layout.start)continue;
    const first=fixed?vertex:positions.length/3,ends=[];
    const basis=axis.frame(layout.start);
    for(let j=0;j<=rows;j++){
      // On an intact surface all columns follow the same point on the rachis.
      const row=cut?null:rowFrame(layout,j/rows,basis);
      for(let k=0;k<=cols;k++){
        const s=k/cols*2-1,limit=cut?clamp((atCut(s)-layout.start)/(layout.end-layout.start)):1;
        const q=j/rows*limit,index=j*(cols+1)+k;
        const profile=sharedProfiles&&limit===1?(sharedProfiles[index]??=profileAt(q,s)):null;
        const r=surface(layout,row??rowFrame(layout,q,basis),s,profile),p=r.p;
        if(fixed){
          p.toArray(positions,vertex*3);uv[vertex*2]=r.u;uv[vertex*2+1]=r.v;
          lamina[vertex*2]=s;lamina[vertex*2+1]=q;fractions[vertex++]=r.t;
        }else{
          positions.push(p.x,p.y,p.z);uv.push(r.u,r.v);lamina.push(s,q);fractions.push(r.t);
          holeDistance[positions.length/3-1]=intact(s,q);
        }
        if(j===rows)ends.push({point:p,normal:r.n,severed:limit<.9999,side:s});
      }
    }
    if(!fixed)for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
      const i=first+j*(cols+1)+k;
      triangle(i,i+1,i+cols+1);triangle(i+1,i+cols+2,i+cols+1);
    }
    if(cut){
      const firstEdge=edgePositions.length/3;
      for(let k=0;k<=cols;k++){
        const {point,normal,severed,side}=ends[k];
        const h=organ.width*(thickness+.011*Math.exp(-Math.abs(side)*16));
        for(let j=0;j<4;j++){
          const p=point.clone().addScaledVector(normal,(.35-j*.45)*h)
            .addScaledVector(axis.tangent(at),(j===0?-.34:j===1?.31:j===2?.23:-.3)*h);
          edgeInk.copy(j===0||j===3?cutSkin:cutCore).multiplyScalar(1+.087*Math.cos(side*74+seed));
          edgePositions.push(p.x,p.y,p.z);edgeColors.push(edgeInk.r,edgeInk.g,edgeInk.b);
          if(k<cols&&j<3&&severed&&ends[k+1].severed){const i=firstEdge+k*4+j;edgeIndex.push(i,i+4,i+1,i+1,i+4,i+5);}
        }
      }
    }
    if(world)yield;
  }
  if(indices.length)mesh(group,geometry(positions,indices,{uv:[uv,2],bladeUv:[lamina,2],organFraction:[fractions,1]},fixed?bladeNormals(positions,indices):null),leafTissue(crop,organ));
  if(edgeIndex.length)mesh(group,geometry(edgePositions,edgeIndex,{color:[edgeColors,3]}),
    new MeshStandardMaterial({name:'잘린 잎살과 끊긴 잎맥',vertexColors:true,roughness:.58,side:DoubleSide}));
  return fraction=>layouts.filter(l=>fraction>=l.start&&fraction<=l.end).map(l=>{
    const points=[];
    for(let k=0;k<=cols;k++){
      const side=k/cols*2-1,t=clamp((atCut(side,fraction)-l.start)/(l.end-l.start));
      const sample=surface(l,rowFrame(l,t,axis.frame(l.start)),side);
      points.push(sample.p.addScaledVector(sample.n,organ.width*.0009));
    }
    return points;
  });
}

// Flattened stem segments of Opuntia have two waxy cheeks. Each areole
// and its spines stays attached to one cheek as that particular pad is trimmed.
function cactusPad(group,axis,organ,model,world) {
  const rng=randomSource(organ.seed), phase=rng(),width=Math.max(organ.width,organ.length*.44)*.5;
  const thickness=width*(.23+.09*phase),stub=.045;
  const reach=organ.cut?Math.max(stub,organ.retained):1;
  const points=[],uv=[],coords=[],fractions=[],indices=[];
  const rows=world?22:54,sides=world?18:46;
  function section(t,theta){
    const shape=.055+.945*Math.max(0,Math.sin(Math.PI*t))**.55*(.79+.31*t);
    const {across,normal}=axis.frame(t);
    const x=Math.cos(theta),y=Math.sin(theta);
    return axis.pointAt(t).addScaledVector(across,x*width*shape).addScaledVector(normal,y*thickness*shape);
  }
  for(let j=0;j<=rows;j++)for(let k=0;k<=sides;k++){
    const t=j/rows*reach,theta=k/sides*TAU,s=Math.cos(theta),p=section(t,theta);
    points.push(p.x,p.y,p.z);uv.push(.5+.48*s,t);coords.push(s,t);fractions.push(t);
    if(j<rows&&k<sides){const i=j*(sides+1)+k;indices.push(i,i+sides+1,i+1,i+1,i+sides+1,i+sides+2);}
  }
  mesh(group,geometry(points,indices,{uv:[uv,2],bladeUv:[coords,2],organFraction:[fractions,1]}),leafTissue('cactus',organ));
  const prickle=[],colors=[],spines=[],atFraction=[],ochre=new Color('#9a8051'),wool=new Color('#d7bf82');
  function tri(a,b,c,t,pigment){
    const i=prickle.length/3;
    for(const p of [a,b,c]){
      prickle.push(p.x,p.y,p.z);colors.push(pigment.r,pigment.g,pigment.b);atFraction.push(t);
    }
    spines.push(i,i+1,i+2);
  }
  for(const face of [-1,1])for(let j=0;j<8;j++)for(let k=0;k<(j%2?4:3);k++){
    const y=.13+j*.104+rng()*.026,x=-.71+k*(j%2?.46:.66)+.045*rng();
    if(y>=reach)continue;
    const theta=face*Math.acos(x),p=section(y,theta),{across,normal,d}=axis.frame(y);
    const out=normal.multiplyScalar(face).addScaledVector(across,x*.29).normalize();
    const radius=width*(.018+.008*rng()),c=p.clone().addScaledVector(out,radius*.45);
    const low=p.clone().addScaledVector(d,-radius),high=p.clone().addScaledVector(d,radius);
    const left=p.clone().addScaledVector(across,-radius*.77),right=p.clone().addScaledVector(across,radius*.77);
    tri(low,left,c,y,ochre);tri(left,high,c,y,wool);tri(high,right,c,y,wool);tri(right,low,c,y,ochre);
    for(let spike=0;spike<3;spike++){
      const angle=rng()*TAU,len=radius*(2.3+3.2*rng());
      const tip=c.clone().addScaledVector(out,len*.70).addScaledVector(d,len*Math.cos(angle))
        .addScaledVector(across,len*Math.sin(angle));
      tri(c.clone().addScaledVector(across,radius*.14),c.clone().addScaledVector(d,-radius*.15),tip,y,wool);
    }
  }
  if(spines.length)mesh(group,geometry(prickle,spines,{color:[colors,3],organFraction:[atFraction,1]}),
    new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.89}));
  const cutSection=theta=>section(reach,theta);
  if(organ.cut)cutDisc(group,cutSection,axis.pointAt(reach),organ,false,(model.elapsed-organ.cut.time)/DAY_SECONDS);
  const sectionAt=t=>[Array.from({length:31},(_,i)=>section(t,i*Math.PI/30))];
  Object.assign(group.userData,{organ,pointAt:axis.pointAt,frame:axis.frame,radiusAt:t=>width*(.04+.96*Math.sin(Math.PI*t)**.55),
    endPoint:axis.pointAt(reach),section:cutSection,sectionAt,stub});
  return group;
}

function growingTip(group,axis,organ,radius,woody) {
  const positions=[],uv=[],fractions=[],indices=[],r=randomSource(organ.seed+37);
  const size=radius*(woody?1.06:.96),origin=axis.pointAt(.965),{d,across,normal}=axis.frame(.965);
  const height=Math.min(organ.length*.086,size*(woody?3.1:4.3));
  for(let scale=0;scale<3;scale++){
    const spin=scale*TAU/3+r()*.38,first=positions.length/3;
    const side=across.clone().multiplyScalar(Math.cos(spin)).addScaledVector(normal,Math.sin(spin));
    const out=side.clone().cross(d).normalize();
    for(let row=0;row<=8;row++)for(let col=0;col<=6;col++){
      const t=row/8,s=col/3-1,belly=Math.sin(Math.PI*t)**.72;
      const p=origin.clone().addScaledVector(d,t*height).addScaledVector(side,size*(s*.72*belly+t*t*.13))
        .addScaledVector(out,size*((1-.38*s*s)*belly*.67+.32*(1-t)));
      positions.push(p.x,p.y,p.z);uv.push((s+1)*.5,t);fractions.push(.965+.035*t);
      if(row<8&&col<6){const i=first+row*7+col;indices.push(i,i+1,i+7,i+1,i+8,i+7);}
    }
  }
  const bud=new MeshStandardMaterial({name:'포개진 끝눈 비늘',color:woody?0x796a44:0x8ca85b,roughness:.65,side:DoubleSide});
  mesh(group,geometry(positions,indices,{uv:[uv,2],organFraction:[fractions,1]}),bud);
}

function shootHairs(group,axis,organ,radiusAt,span) {
  const r=randomSource(organ.seed+89),n=Math.max(12,Math.round(220*span));
  const positions=[],fractions=[],indices=[],pigment=[];
  const tip=new Color('#cfcc92'),root=new Color('#9baf66');
  for(let i=0;i<n;i++){
    const t=(.02+r()*.96)*span,a=r()*TAU,{across,normal,d}=axis.frame(t);
    const radial=across.multiplyScalar(Math.cos(a)).addScaledVector(normal,Math.sin(a));
    const radius=radiusAt(t),length=radius*(.090+.32*r());
    const origin=axis.pointAt(t).addScaledVector(radial,radius*.997);
    const end=origin.clone().addScaledVector(radial,length).addScaledVector(d,length*.58);
    const side=d.clone().cross(radial).multiplyScalar(length*.061);
    const first=positions.length/3;
    for(const [p,col] of [[origin.clone().sub(side),root],[origin.clone().add(side),root],[end,tip]]){
      positions.push(p.x,p.y,p.z);pigment.push(col.r,col.g,col.b);fractions.push(t);
    }
    indices.push(first,first+1,first+2);
  }
  mesh(group,geometry(positions,indices,{organFraction:[fractions,1],color:[pigment,3]}),
    new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.91,name:'줄기 솜털'}));
}

function* buildOrgan(group,organ,model,parent,world) {
  if(organ.cut)organ={...organ,scarAge:Math.max(0,(model.elapsed-organ.cut.time)/DAY_SECONDS)};
  const axis=makeAxis(parent?.userData.pointAt(organ.attach)??vec(),organ);
  group.name=organ.id;
  if(model.cropId==='cactus')return cactusPad(group,axis,organ,model,world);
  const woody=model.habit==='tree'||model.cropId==='grape';
  const branch=organ.kind==='branch';
  const seedLeaf=!branch&&dicotSeedlings.has(model.cropId)&&['l1','l2'].includes(organ.id);
  const crop=seedLeaf?'cotyledon':model.cropId==='pumpkin'?'squash':model.cropId;
  const r=branch?organ.width*.5:Math.max(organ.width*.017,organ.length*.0056);
  const radiusAt=t=>{
    if(!branch)return r*Math.max(.023,Math.max(0,1-t)**1.32);
    const terminal=clamp((t-.85)/.15);
    return r*(1-.67*t)*(1-.995*terminal*terminal*(3-2*terminal));
  };
  const stub=clamp(Math.max(r*.85/organ.length,.024),.024,.14);
  const cut=organ.cut,reach=cut?Math.max(stub,organ.retained):1;
  const stalk=shootTissue(woody&&branch,organ);
  const compound=['tomato','pea','carrot','clover','strawberry'].includes(crop);
  const petioleEnd=bladeLayout(crop)[0].start;
  const span=branch||compound?reach:Math.min(reach,Math.max(stub,petioleEnd+.009));
  const section=tube(group,axis,span,radiusAt,stalk,cut?organ.length:0,world);
  if(!cut&&branch&&(woody||model.habit==='herb'))growingTip(group,axis,organ,r,woody);
  if(!world&&branch&&['eggplant','tomato'].includes(model.cropId))shootHairs(group,axis,organ,radiusAt,span);
  if(cut&&(branch||reach<=span+.00001))cutDisc(group,section,axis.pointAt(span),organ,woody&&branch,(model.elapsed-cut.time)/DAY_SECONDS);
  const sectionAt=!branch&&organ.retained>0?yield* blades(group,axis,organ,crop,world):null;
  Object.assign(group.userData,{organ,pointAt:axis.pointAt,frame:axis.frame,radiusAt,
    endPoint:axis.pointAt(reach),section,sectionAt,stub});
  return group;
}

// The field advances this generator within its frame budget. Closing it also
// frees any partly assembled organ before it has been attached to the scene.
export function* buildPlantOrganMesh(model,{world=false}={}) {
  const tree=new Group(),groupById=new Map();
  tree.name='개체별 잎과 가지';
  tree.userData.organMeshes=groupById;
  function resources(){
    const mats=new Set(),geoms=new Set();
    tree.traverse(o=>{if(o.isMesh){geoms.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);}});
    return {mats,geoms};
  }
  let owned,disposed=false;
  tree.userData.dispose=(retireMaterials)=>{
    if(disposed)return;
    disposed=true;
    const {mats,geoms}=owned??resources();
    for(const g of geoms)g.dispose();
    if(retireMaterials)retireMaterials(mats);else for(const m of mats)m.dispose();
    tree.removeFromParent();owned=null;
  };
  let complete=false;
  try{
    for(const organ of model.organs){
      const part=new Group();tree.add(part);
      yield* buildOrgan(part,organ,model,groupById.get(organ.parentId),world);
      groupById.set(organ.id,part);
      if(world)yield;
    }
    addMacroReproductiveParts(tree,model,{close:!world});
    // The care lens can temporarily replace a bud or fruit material. Dispose
    // the originals this plant created, even if selection still covers them.
    owned=resources();
    complete=true;
    return tree;
  }finally{if(!complete)tree.userData.dispose();}
}

export function createPlantOrganMesh(model,options){
  const build=buildPlantOrganMesh(model,options);
  let part=build.next();
  while(!part.done)part=build.next();
  return part.value;
}
