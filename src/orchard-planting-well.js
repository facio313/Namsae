import * as THREE from 'three';
import {Form,point,randomSource} from './model-form.js';
import {scannedMaterial} from './surface-maps.js';

const TAU=Math.PI*2;
const ringSteps=49;

// The soil surface follows the ground under each individual vertex. Windings
// in a spade cut survive at the rim, while the low centre holds irrigation.
function dugEarth(batch,site,ground,random){
  const phase=TAU*random(),stretch=.92+.12*random(),rim=[];
  for(let k=0;k<ringSteps;k++){
    const angle=k*TAU/ringSteps;
    rim.push(.68+.047*Math.sin(3*angle+phase)+.029*Math.cos(7*angle-phase)+.036*(random()-.5));
  }
  function surface(angle,t){
    const k=(angle/TAU%1+1)%1*ringSteps,ix=Math.floor(k);
    const radius=THREE.MathUtils.lerp(rim[ix],rim[(ix+1)%ringSteps],k-ix)*t;
    const x=site.x+radius*stretch*Math.cos(angle),z=site.z+radius*Math.sin(angle);
    const lip=Math.exp(-((t-.68)**2)/.031);
    const height=.025+.055*lip*(.75+.35*Math.sin(3*angle+phase))-.019*t*t+.003*Math.sin(11*x+5*z);
    return point(x,ground(x,z)+height,z);
  }
  const {positions,uv,fringe,slot,index}=batch;
  const add=(angle,t)=>{
    const p=surface(angle,t);positions.push(p.x,p.y,p.z);
    uv.push(p.x*.96+p.z*.19,p.z*.96-p.x*.19);fringe.push(t);slot.push(site.index);
    return positions.length/3-1;
  };
  const centre=add(0,0),rows=[];
  for(const t of [.16,.32,.49,.63,.74,.86,1]){
    const row=[];
    for(let k=0;k<ringSteps;k++)row.push(add(k*TAU/ringSteps,t));
    rows.push(row);
  }
  for(let k=0;k<ringSteps;k++){
    const next=(k+1)%ringSteps;
    index.push(centre,rows[0][next],rows[0][k]);
    for(let i=1;i<rows.length;i++){
      const near=rows[i-1],far=rows[i];
      index.push(near[k],near[next],far[next],near[k],far[next],far[k]);
    }
  }
  return surface;
}

function soilMaterial(moisture){
  const m=scannedMaterial('soil',{relief:.76});
  const scanned=m.onBeforeCompile;
  m.transparent=true;m.depthWrite=false;
  m.onBeforeCompile=(s,renderer)=>{
    scanned(s,renderer);s.uniforms.wellMoisture=moisture;
    s.vertexShader='attribute float wellRadius;attribute float wellSlot;uniform vec2 wellMoisture;varying vec2 orchardEarth;\n'
      +s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\norchardEarth=vec2(wellRadius,mix(wellMoisture.x,wellMoisture.y,wellSlot));');
    s.fragmentShader='varying vec2 orchardEarth;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        float soilGrain=dot(sampledDiffuseColor.rgb,vec3(.26,.58,.16));
        float bank=orchardEarth.x+(soilGrain-.16)*.39;
        diffuseColor.a*=1.-smoothstep(.69,1.01,bank);
        float damp=orchardEarth.y*(1.-smoothstep(.44,.91,bank))*(.93-.22*soilGrain);
        diffuseColor.rgb*=vec3(.96,.90,.80)*(1.-.39*damp);`)
      .replace('#include <metalnessmap_fragment>','roughnessFactor=mix(roughnessFactor,.48,damp*damp*.78);\n#include <metalnessmap_fragment>');
  };
  m.customProgramCacheKey=()=>'orchard-irrigation-earth-v1';return m;
}

function splitPeg(wood,cut,at,phase,height,random){
  const width=.022+random()*.008,leanX=(random()-.5)*.09,leanZ=(random()-.5)*.08;
  const outline=[[-.83,-.83],[.57,-.82],[1.04,-.12],[.77,.70],[.06,1.03],[-.86,.61]];
  const rows=[];
  for(const t of [0,.36,.81,1]){
    const ring=[];
    for(const [k,[x,z]]of outline.entries()){
      const bend=Math.sin(2.7*t)*.008;
      const dx=width*x*(1-.12*t),dz=width*z*(1-.12*t);
      const y=at.y+t*height+(t===1?width*(.42*x-.63*z+Math.sin(k*1.2+phase)*.12):0);
      ring.push(point(at.x+leanX*t+bend+dx*Math.cos(phase)-dz*Math.sin(phase),y,
        at.z+leanZ*t+dx*Math.sin(phase)+dz*Math.cos(phase)));
    }
    rows.push(ring);
  }
  const face=(f,a,b,c,tint,coords)=>{f.triangle(a,b,c,tint);f.uv.push(...coords);};
  for(let j=1;j<rows.length;j++)for(let k=0;k<outline.length;k++){
    const n=(k+1)%outline.length,a=rows[j-1][k],b=rows[j-1][n],c=rows[j][n],d=rows[j][k];
    const s=k*.058+phase*.12,t=s+.058,lo=(a.y-at.y)*.83,hi=(d.y-at.y)*.83;
    const tint=k===0?'#c5ba9b':k===4?'#928978':'#a19a86';
    face(wood,a,d,b,tint,[s,lo,s,hi,t,lo]);face(wood,b,d,c,tint,[t,lo,s,hi,t,hi]);
  }
  const top=rows[3],centre=top.reduce((a,p)=>a.add(p),point(0,0,0)).multiplyScalar(1/top.length);
  for(let k=0;k<top.length;k++){
    const next=(k+1)%top.length,a=outline[k],b=outline[next];
    face(cut,centre,top[next],top[k],'#ac9a7c',[.54,.39,.54+b[0]*.11,.39+b[1]*.11,.54+a[0]*.11,.39+a[1]*.11]);
  }
}

export function plantingWells(spots,ground){
  const soil={positions:[],uv:[],fringe:[],slot:[],index:[]};
  const wood=new Form(),cut=new Form();wood.uv=[];cut.uv=[];
  for(const site of spots){
    const random=randomSource(83+site.index*37),surface=dugEarth(soil,site,ground,random);
    for(const side of [-1,1]){
      const angle=site.index*.84+side*(1.48+random()*.27),base=surface(angle,.80+.06*random());
      base.y-=.064;
      splitPeg(wood,cut,base,angle+.56*random(),.245+.095*random(),random);
    }
    // Narrow frayed lengths of mulch rest at different heights on the lip.
    for(let k=0;k<19;k++){
      const angle=random()*TAU,radius=.27+.61*random(),p=surface(angle,radius);
      const dir=random()*TAU,len=.018+.06*random(),wide=.003+.005*random();
      const along=point(Math.cos(dir),0,Math.sin(dir)),across=point(-along.z,0,along.x);
      const a=p.clone().addScaledVector(along,-len*.52),b=p.clone().addScaledVector(along,len*.49);
      const ridge=p.clone().addScaledVector(across,wide*.15),left=p.clone().addScaledVector(across,wide),right=p.clone().addScaledVector(across,-wide);
      a.y+=.003;b.y+=.002;ridge.y+=.008;left.y+=.002;right.y+=.002;
      const tint=k%3?'#6e6250':'#957c60',n=random()*.8;
      for(const [v1,v2,v3]of [[a,left,ridge],[left,b,ridge],[a,ridge,right],[ridge,b,right]]){
        wood.triangle(v1,v2,v3,tint);wood.uv.push(n,.29,n+.016,.32,n+.013,.37);
      }
    }
  }
  const groundGeometry=new THREE.BufferGeometry();
  groundGeometry.setAttribute('position',new THREE.Float32BufferAttribute(soil.positions,3));
  groundGeometry.setAttribute('uv',new THREE.Float32BufferAttribute(soil.uv,2));
  groundGeometry.setAttribute('wellRadius',new THREE.Float32BufferAttribute(soil.fringe,1));
  groundGeometry.setAttribute('wellSlot',new THREE.Float32BufferAttribute(soil.slot,1));
  groundGeometry.setIndex(soil.index);groundGeometry.computeVertexNormals();groundGeometry.computeBoundingSphere();
  const moisture={value:new THREE.Vector2()},earth=soilMaterial(moisture);
  const group=new THREE.Group(),groundMesh=new THREE.Mesh(groundGeometry,earth);
  groundMesh.name='orchard-planting-wells';groundMesh.receiveShadow=true;groundMesh.renderOrder=1;group.add(groundMesh);
  const materials=[earth];
  for(const [form,scan,name]of [[wood,'wood','과수원 쪼갠 말뚝과 나무껍질'],[cut,'wood-end','말뚝을 쪼개 드러난 단면']]){
    const mat=scannedMaterial(scan,{vertexColors:true,relief:.58}),mesh=form.mesh(mat,name);
    mesh.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(form.uv,2));group.add(mesh);materials.push(mat);
  }
  return {group,sync(states){moisture.value.set(states?.[0]?.moisture??.12,states?.[1]?.moisture??.12);},
    dispose(){for(const m of materials)m.dispose();}};
}
