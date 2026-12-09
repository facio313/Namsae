import * as THREE from 'three';
import {point,makeMaterial,randomSource} from './model-form.js';
import {potBody} from './pot-yard-3d.js';
import {OrchardLeafForm,orchardSkin,photographedBlade} from './orchard-leaf-studies.js';
import {OrchardWoodForm,orchardBark} from './orchard-wood-surface.js';
import {shootWood,terminalBud} from './botanical-tree-wood.js';
import {leafBlade} from './botanical-leaves.js';
import {stalk} from './botanical-stalk.js';

const turn=Math.PI*2;
const varieties={
  apple:{bark:['#685746','#79624f','#836950'],twigs:'#917649',surface:'apple-bark',scale:'#9f795a',foliage:['#697f40','#77904a','#819851']},
  plum:{bark:['#534c44','#675848','#735d4b'],twigs:'#917351',surface:'prunus',scale:'#997353',foliage:['#5a7949','#668849','#74924e']},
  satsuma:{bark:['#787658','#817b55','#88845c'],twigs:'#819151',surface:'smooth-bark',scale:'#89975c',foliage:['#416d48','#587f48','#6c9051']}
};
const tint=(a,r)=>a[Math.floor(r()*a.length)];
const along=(x,y,z,a,reach,rise)=>point(x+Math.cos(a)*reach,y+rise,z+Math.sin(a)*reach);

export function nurseryStock({local,timers}){
  const wood=new OrchardWoodForm(),leaflets={apple:new OrchardLeafForm(),plum:new OrchardLeafForm(),satsuma:new OrchardLeafForm()};
  const groups=[[],[]],bodies=[potBody(0,18),potBody(1,24)],r=randomSource(709771);
  const aim=new THREE.Object3D(),clay=new THREE.Color(),wet={value:0},snow={value:0};
  let count=0;
  function pot(x,y,z,id,radius,height){
    aim.rotation.y=r()*turn;aim.position.set(x,y+.003,z);
    aim.scale.set(radius/.37,height/.49,radius/.37);aim.updateMatrix();
    groups[id].push([aim.matrix.clone(),clay.setRGB(.85+.17*r(),.83+.17*r(),.79+.16*r()).clone()]);
    return y+.003+bodies[id].soil*aim.scale.y;
  }
  function blade(id,node,angle,length,rise,young=false){
    const f=leaflets[id],sp=varieties[id],pct=r(),t=young?'#9caf64':tint(sp.foliage,r);
    photographedBlade(f,node,angle,length,rise,t,id,pct,length*(r()-.5)*.22);
  }
  function tree(x,y,z,h,id){
    const species=varieties[id],phase=r()*turn,whip=r()<.39,lean=h*(.068+.093*r());
    const axis=t=>along(x,y,z,phase,lean*(t*t+.22*Math.sin(4.4*t)),t*h);
    const nodes=[0,.08,.26,.47,.69,.86,1].map(axis);
    stalk(wood,nodes,[.017,.014,.011,.009,.006,.004,.0019].map(v=>v*(.59+.65*h)),
      nodes.map((_,i)=>i<3?species.bark[1]:i<5?species.bark[2]:species.twigs),{sides:7,pattern:species.surface,groove:.064,capEnd:true});
    for(let i=0;i<(whip?6:8);i++){
      const t=(whip?.23:.18)+(whip?.71:.72)*i/(whip?5:7),p=axis(t);
      const a=phase+2.39996*i+(r()-.5)*.23;
      const reach=h*(whip?.075+.06*r():.14+.13*r())*(1.-.55*t);
      const rise=h*(.067+.099*r()),bend=along(p.x,p.y,p.z,a,reach*.42,rise*.24),tip=along(p.x,p.y,p.z,a+.11,reach,rise);
      shootWood(wood,p,bend,tip,species,(.004+.004*h)*(1.-.35*t));
      const leaves=whip?3:4+Math.floor(r()*3);
      for(let j=0;j<leaves;j++){
        const f=.14+j*.78/(leaves-1),origin=bend.clone().lerp(tip,f);
        const b=a+(j%2?-1:1)*(.66+.63*r());
        const joint=along(origin.x,origin.y,origin.z,b,.011+.015*r(),.004+.007*r());
        wood.stem(origin,joint,.0014,.00075,species.twigs,4);
        blade(id,joint,b,(.057+.055*r())*(.82+.27*h)*(j===leaves-1?.78:1),-.024+.047*r(),j===leaves-1&&t>.7);
      }
      terminalBud(wood,tip,tip.clone().sub(bend),species,.41+.19*r());
    }
    terminalBud(wood,nodes.at(-1),nodes.at(-1).clone().sub(nodes.at(-2)),species,.67);
    if(!whip){for(let j=0;j<4;j++){const p=axis(.90+j*.027);blade(id,p,phase+j*2.4,.046+.021*r(),.014+.022*r(),true);}}
  }
  function seedling(x,y,z,h,id){
    const f=leaflets[id],a=r()*turn;
    const tip=along(x,y,z,a,h*(.070+.13*r()),h),base=point(x,y-.001,z),neck=base.clone().lerp(tip,.45);
    wood.stem(base,neck,.0026,.0018,'#ad9b64',5);wood.stem(neck,tip,.0018,.0011,'#90a05f',5);
    if(h<.12||r()<.27)for(const hand of [-1,1]){
      const b=a+(hand>0?0:Math.PI),len=.025+r()*.014;
      leafBlade(f,'cotyledon',neck,b,len,len*.41,.009+r()*.008,'#a7ae68',{arch:.105,curl:.003});
    }
    const n=h<.10?2:h<.14?3:5;
    for(let i=0;i<n;i++){
      const b=a+.91+i*2.40,at=base.clone().lerp(tip,.49+.47*i/(n-1)),next=along(at.x,at.y,at.z,b,.004+.006*r(),.0035);
      wood.stem(at,next,.00095,.0006,'#9fa361',4);
      blade(id,next,b,(.031+.024*r())*(1.-.43*i/(n-1)),.01+.015*r(),i>=n-2);
    }
  }
  function plant(x,y,z,size,id,small=false,empty=false){
    const potId=small?0:count++%2,radius=small?.073+.015*r():.132+.038*r(),height=radius*(small?1.32:1.57);
    const seat=pot(x,y,z,potId,radius,height);
    if(empty)return;
    const dx=(r()-.5)*.16*radius,dz=(r()-.5)*.14*radius;
    if(small)seedling(x+dx,seat,z+dz,size,id);else tree(x+dx,seat,z+dz,size,id);
  }
  function finish(){
    for(const [id,items] of groups.entries()){
      const {mesh,wetness}=bodies[id],batch=new THREE.InstancedMesh(mesh.geometry,mesh.material,items.length);
      items.forEach(([pose,tone],i)=>{batch.setMatrixAt(i,pose);batch.setColorAt(i,tone);});
      batch.name='모종원 구운 토분 '+id;batch.castShadow=batch.receiveShadow=true;batch.computeBoundingSphere();local.add(batch);
      timers.push((_,c)=>{wetness.value=.24+.65*(c?.wetness??0);});
    }
    const treeMesh=wood.mesh(orchardBark(makeMaterial()),'모종원 가지와 겨울눈');treeMesh.castShadow=treeMesh.receiveShadow=true;local.add(treeMesh);
    for(const [id,form] of Object.entries(leaflets)){
      const mat=orchardSkin(makeMaterial()),autumn={value:0},compile=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey();
      mat.onBeforeCompile=(s,renderer)=>{
        compile(s,renderer);Object.assign(s.uniforms,{stockAutumn:autumn,stockWet:wet,stockSnow:snow});
        s.fragmentShader='uniform float stockAutumn,stockWet,stockSnow;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          float value=dot(diffuseColor.rgb,vec3(.25,.61,.14));
          diffuseColor.rgb=mix(diffuseColor.rgb,value*vec3(1.91,.95,.26),stockAutumn);
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.10*stockWet),vec3(.65,.71,.70),stockSnow*.49);
          roughnessFactor-=stockWet*.19;`);
      };
      mat.customProgramCacheKey=()=>key+'-nursery-stock';
      const leaves=form.mesh(mat,'모종원 '+id+' 잎');leaves.castShadow=leaves.receiveShadow=true;local.add(leaves);
      leaves.userData.setSeason=season=>{leaves.visible=id==='satsuma'||season!=='winter';autumn.value=season==='autumn'?(id==='satsuma'?.08:.78):0;};
    }
    timers.push((_,c)=>{wet.value=c?.wetness??0;snow.value=c?.snowCover??0;});
  }
  return {plant,finish};
}
