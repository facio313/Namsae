import {staticPlantBatch} from './scenery-buffer-ranges.js';
import * as THREE from 'three';
import {randomSource} from './model-form.js';

const TAU=Math.PI*2,V=(x,y,z)=>new THREE.Vector3(x,y,z);
const green='#638047',lightLeaf='#829955',stemGreen='#758659';
const crowns={daisy:'#edebd7',buttercup:'#efd052',campion:'#dca8bb',bell:'#a69bc9',seed:'#b09763'};

function floweringStem(species,close,seed){
  const p=[],colours=[],tissue=[],ix=[],r=randomSource(seed),colour=new THREE.Color();
  function vertex(v,tint,light=1){
    p.push(v.x,v.y,v.z);tissue.push(tint===crowns[species]?1:tint===green||tint===lightLeaf?.39:0);colour.set(tint);colours.push(colour.r*light,colour.g*light,colour.b*light);return p.length/3-1;
  }
  function surface(rows,cols,sample){
    const first=p.length/3;
    for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
      const [v,tint,shade]=sample(y/rows,x/cols);vertex(v,tint,shade);
      const a=first+y*(cols+1)+x;
      if(y&&x)ix.push(a-cols-2,a-1,a-cols-1,a-cols-1,a-1,a);
    }
  }
  function tube(path,start,end,tint,sides=close?6:3){
    const up=V(0,1,0),axis=V(1,0,0);
    const rings=path.map((v,i)=>{
      const tangent=path[Math.min(path.length-1,i+1)].clone().sub(path[Math.max(0,i-1)]).normalize();
      const left=tangent.clone().cross(Math.abs(tangent.y)>.93?axis:up).normalize(),front=left.clone().cross(tangent).normalize();
      return {v,left,front,radius:start+(end-start)*i/(path.length-1)};
    });
    surface(rings.length-1,sides,(t,u)=>{
      const {v,left,front,radius}=rings[Math.round(t*(rings.length-1))],a=TAU*u;
      return [v.clone().addScaledVector(left,radius*Math.cos(a)).addScaledVector(front,radius*Math.sin(a)),tint,.86+.14*t];
    });
  }
  function leaf(base,angle,length,width,tilt){
    const dir=V(Math.cos(angle),0,Math.sin(angle)),side=V(-dir.z,0,dir.x);
    surface(close?6:2,close?2:1,(t,u)=>{
      const c=u*2-1,m=Math.sin(t*Math.PI)**.86;
      const rim=species==='daisy'?1+.12*Math.cos(t*7*Math.PI):1;
      const v=base.clone().addScaledVector(dir,length*t).addScaledVector(side,width*m*c*rim);
      v.y+=length*(tilt*t+.23*Math.sin(t*Math.PI))+.23*width*m*Math.abs(c);
      return [v,c===0?lightLeaf:green,.88+.16*t];
    });
  }
  const bend=r()*.52+.1,body=[V(0,-.022,0),V(.024,.27,-.014),V(.085,.61,.016),V(.115+bend*.02,.83,.041),V(.14+bend*.06,1,.09)];
  const dry=species==='seed',stem=dry?'#9a976c':stemGreen;
  function onStem(height){
    const i=body.findIndex(p=>p.y>=height),lo=body[Math.max(0,i-1)],hi=body[i];
    return lo.clone().lerp(hi,(height-lo.y)/(hi.y-lo.y));
  }
  tube(close?body:[body[0],body[2],body[4]],dry?.009:.0095,.0047,stem);
  const count=close?6:2;
  for(let i=0;i<count;i++){
    const t=(i+.50)/count*.77,base=onStem(t),angle=bend+i*2.39;
    const length=(.105+.13*(1-t))*(.83+.28*r()),span=species==='bell'?.019:.032;
    if(species==='buttercup'&&close&&i%2===0){
      leaf(base,angle,length,span*.64,.32);
      for(const side of [-1,1])leaf(base,angle+side*.58,length*.73,span*.66,.25);
    }else leaf(base,angle,length,span,(dry?-.28:.21)+.13*Math.sin(i));
  }
  if(close&&!dry){
    for(const side of [-1,1])leaf(onStem(.035),bend+side*1.84,.19+.07*r(),.036,.07);
  }
  function kernel(center,width,height,tint,rows=close?3:2,sides=close?12:6){
    surface(rows,sides,(t,u)=>{
      const a=u*TAU,b=t*Math.PI,m=Math.sin(b)*width;
      return [V(center.x+Math.cos(a)*m,center.y-Math.cos(b)*height,center.z+Math.sin(a)*m),tint,.74+.28*t];
    });
  }
  function disk(center,radius,heading){
    const tone=crowns[species],simple=species==='buttercup',cleft=species==='campion';
    const petals=species==='daisy'?(close?17:10):5,tilt=.20+.26*Math.sin(heading);
    for(let j=0;j<petals;j++){
      const a=heading+j*TAU/petals+(r()-.5)*.065,dx=Math.cos(a),dz=Math.sin(a);
      const length=radius*(.89+.19*r()),width=length*(simple?.48:cleft?.37:.122);
      const curl=(simple?.44:.18)+r()*.12,lean=(r()-.5)*.12;
      surface(close?5:2,cleft&&close?4:close?2:1,(t,u)=>{
        const c=2*u-1,notch=cleft?.16*Math.max(0,1-2*Math.abs(c))*t**5:0;
        const along=.14+t*(.82+.065*Math.cos(c*Math.PI*.5))-notch;
        const radial=length*along,spread=width*(.17+.83*Math.sin(t*Math.PI*.80)**.8)*c;
        const x=center.x+dx*radial-dz*spread,z=center.z+dz*radial+dx*spread;
        const cup=length*(curl*t*t-.15*Math.sin(t*Math.PI)+lean*t+Math.abs(c)**1.4*.14*Math.sin(Math.PI*t));
        return [V(x,center.y+cup+tilt*(x-center.x),z),tone,.79+.19*t+.045*Math.cos(c*Math.PI)];
      });
    }
    const circ=radius*(simple?.27:cleft?.17:.265);
    kernel(center.clone().add(V(0,.009,0)),circ,circ*.59,simple?'#caa237':'#c4a247');
    if(close&&species==='daisy')for(let j=0;j<13;j++){
      const a=j*2.39996,rr=circ*Math.sqrt(j/14);
      kernel(V(center.x+rr*Math.cos(a),center.y+.009+circ*.55*Math.sqrt(1-(rr/circ)**2),center.z+rr*Math.sin(a)),.0036,.0024,'#e4c669',2,4);
    }
  }
  function bell(center,angle,size){
    // A fused, nodding corolla opens in five lobes beneath the calyx.
    const dx=Math.cos(angle),dz=Math.sin(angle),tone=crowns.bell;
    surface(close?6:3,close?20:10,(t,u)=>{
      const a=u*TAU,lobe=.5+.5*Math.cos(5*a),rad=size*(.19+.84*Math.sin(t*Math.PI*.50)**1.3);
      return [V(center.x+dx*size*.36*t+rad*Math.cos(a),center.y-size*(1.60*t+.39*lobe*t**5),center.z+dz*size*.36*t+rad*Math.sin(a)),tone,.65+.32*t+.06*lobe];
    });
    kernel(center,size*.32,size*.20,'#778557');
  }
  function head(base,scale,angle){
    if(species==='bell'){bell(base,angle,.063*scale);return;}
    if(dry){
      kernel(base,.037*scale,.042*scale,'#927c52');
      for(let j=0;j<(close?10:5);j++){
        const a=angle+j*2.4,xx=Math.cos(a)*scale,zz=Math.sin(a)*scale;
        tube([base,V(base.x+.042*xx,base.y+.034*scale,base.z+.042*zz),V(base.x+.056*xx,base.y+.059*scale,base.z+.056*zz)],.005*scale,.0006,'#b7a474',3);
      }return;
    }
    kernel(base.clone().add(V(0,-.005*scale,0)),.035*scale,.026*scale,'#6b8050');
    disk(base,(species==='daisy'?.115:species==='buttercup'?.080:.094)*scale,angle);
  }
  head(body.at(-1),1,bend);
  const branches=species==='bell'?2:species==='buttercup'||dry?1:0;
  for(let j=0;j<branches;j++){
    const sign=j?-1:1,base=onStem(.57+j*.12),end=V(.07+sign*(.21-j*.05),.81+j*.10,.15-j*.23);
    tube([base,V(end.x-sign*.04,end.y-.065,end.z-.032),end],.008,.0039,stem,close?5:3);head(end,.69+.07*j,bend+.83+j);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));g.setAttribute('tissue',new THREE.Float32BufferAttribute(tissue,1));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();return g;
}

// Beyond the distance where individual rays can resolve, retain the outline of
// the flower head and the stem. Each head is still a three-dimensional cup.
function distantStem(species){
  const p=[],colors=[],tissue=[],ix=[],c=new THREE.Color();
  function v(x,y,z,tint,pass=0){p.push(x,y,z);c.set(tint);colors.push(c.r,c.g,c.b);tissue.push(pass);return p.length/3-1;}
  const g=species==='seed'?'#928967':stemGreen,tip=.15,h=1;
  v(-.010,-.015,0,g);v(.010,-.015,0,g);v(tip-.003,h,.075,g);v(tip+.003,h,.075,g);ix.push(0,1,2,1,3,2);
  const a=v(.055,.40,.032,green),b=v(-.044,.49,.019,green),d=v(-.134,.51,.028,lightLeaf);ix.push(a,b,d);
  const base=v(tip,h+.004,.075,species==='daisy'?'#c6a24d':crowns[species],1);
  const sides=species==='daisy'?14:species==='seed'?6:10;
  const size=species==='daisy'?.115:species==='seed'?.038:.075;
  for(let i=0;i<sides;i++){
    const r=size*(i%2?.79:1),angle=i/sides*TAU,open=species==='bell'?-.108:species==='seed'?.04:.015;
    const x=Math.cos(angle)*r,z=Math.sin(angle)*r;
    v(tip+x,h+open+.18*x+.007*(i%2),.075+z,crowns[species],1);
    ix.push(base,base+1+(i+1)%sides,base+1+i);
  }
  const shape=new THREE.BufferGeometry();shape.setIndex(ix);
  shape.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  shape.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));shape.setAttribute('tissue',new THREE.Float32BufferAttribute(tissue,1));
  shape.computeVertexNormals();shape.computeBoundingSphere();return shape;
}

export function meadowBlooms(parent,region){
  const planting=[],group=new THREE.Group(),batches=new Map();
  const frustum=new THREE.Frustum(),clip=new THREE.Matrix4(),bounds=new THREE.Sphere();
  const previousDirection=new THREE.Vector3(),direction=new THREE.Vector3();
  const pose=new THREE.Object3D(),sway={value:0},wind={value:.038};
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.84});
  const shadow=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  for(const m of [material,shadow]){
    m.onBeforeCompile=shader=>{
      shader.uniforms.bloomTime=sway;shader.uniforms.bloomWind=wind;
      if(m===material){
        shader.vertexShader='attribute float tissue;varying float petalTissue;\n'+shader.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\npetalTissue=tissue;');
        shader.fragmentShader='varying float petalTissue;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            float throughPetal=smoothstep(.04,.88,-dot(normal,directionalLights[0].direction));
            reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*petalTissue*(.032+.11*throughPetal);
          #endif`);
      }
      shader.vertexShader='uniform float bloomTime,bloomWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec2 root=instanceMatrix[3].xz;
        float wave=sin(bloomTime*1.42+root.x*.76+root.y*.45)+.29*sin(bloomTime*2.21+root.y*1.33);
        float bend=position.y*position.y*bloomWind*wave;
        transformed.x+=bend*dot(normalize(instanceMatrix[0].xz),vec2(.96,.28));
        transformed.z+=bend*dot(normalize(instanceMatrix[2].xz),vec2(.96,.28));`);
    };
    m.customProgramCacheKey=()=>'open-flowering-stems';
  }
  group.name='길가의 들꽃';parent.add(group);
  let light=false,season='spring',lastX=Infinity,lastZ=Infinity,lastY=Infinity,force=true;
  const lens=new THREE.Matrix4();
  group.userData.setSceneryLight=on=>{light=on;force=true;};
  group.userData.setSeason=next=>{season=next;force=true;};
  function add(x,y,z,height,heading,species,variant=0){
    pose.position.set(x,y-.003,z);pose.rotation.set((variant-.5)*.13,heading,.11*Math.sin(heading*2.7),'YXZ');
    pose.scale.set(height,height*(.95+.10*variant),height);pose.updateMatrix();
    planting.push({x,y,z,height,species,matrix:pose.matrix.clone(),variant});
  }
  function batch(species,level){
    const key=species+' '+level;
    let b=batches.get(key);
    if(!b){
      const n=species==='seed'?planting.length:planting.reduce((sum,p)=>sum+Number(p.species===species),0);
      const shape=level===2?distantStem(species):floweringStem(species,level===0,517+species.length*13);
      const mesh=new THREE.InstancedMesh(shape,material,n);
      mesh.count=0;mesh.visible=false;mesh.receiveShadow=true;mesh.castShadow=level===0&&!light;mesh.customDepthMaterial=shadow;
      mesh.name='길꽃 '+key;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;
      group.add(mesh);b=staticPlantBatch(mesh);batches.set(key,b);
    }
    return b;
  }
  function frame(camera){
    if(!camera||!planting.length)return;
    const {x,y,z}=camera.position;camera.getWorldDirection(direction);
    if(!force&&(x-lastX)**2+(z-lastZ)**2+(y-lastY)**2<.32**2&&direction.dot(previousDirection)>.9991
      &&lens.equals(camera.projectionMatrix))return;
    force=false;lastX=x;lastZ=z;lastY=y;lens.copy(camera.projectionMatrix);previousDirection.copy(direction);
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const b of batches.values())b.begin();
    const limit=(light?21:32)**2;
    const winter=season==='winter',autumn=season==='autumn';
    for(let i=0;i<planting.length;i++){
      const p=planting[i],d=(x-p.x)**2+(z-p.z)**2+(y-p.y-p.height*.5)**2;
      if(d>limit||light&&d>81&&i%3===1||winter&&i%4!==0)continue;
      bounds.center.set(p.x,p.y+p.height*.5,p.z);
      bounds.radius=.48+p.height*.85+d*.004;
      if(!frustum.intersectsSphere(bounds))continue;
      const dry=winter||autumn&&(p.species==='bell'||p.variant>.16)||season==='summer'&&p.species==='campion'&&p.variant>.75;
      const near=p.height*(light?5.2:9.3),mid=p.height*(light?15:24);
      const level=d<near*near?0:d<mid*mid?1:2,b=batch(dry?'seed':p.species,level);
      b.add(p.matrix);b.mesh.castShadow=level===0&&!light;
    }
    for(const b of batches.values())b.finish();
  }
  function climate(time,weather){
    sway.value=time;wind.value=weather==='rain'?.074:region==='coast'?.055:.033;
  }
  return {add,frame,climate,dispose(){shadow.dispose();if(!batches.size)material.dispose();}};
}
