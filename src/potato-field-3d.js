import * as THREE from 'three';
import {Form,point,makeMaterial,randomSource} from './model-form.js';
import {scannedMaterial} from './surface-maps.js';
import {potatoView} from './potato-field.js';
import {POTATO_PLOTS} from './potato-field-layout.js';

const tau=Math.PI*2;
const stageSizes={sprout:.25,leaves:.69,filling:1,ripe:.78};
function potatoFlower(f,base,heading,scale){
  const center=base.clone();
  center.y+=.017*scale;
  for(let i=0;i<5;i++){
    const angle=heading+tau*i/5;
    f.leaf(base,angle,.053*scale,.021*scale,.012*scale,'#eee4e2',{arch:.17});
  }
  f.oval(center,point(.011,.015,.011).multiplyScalar(scale),'#d5a642');
}

// Opposite leaflet pairs and the larger terminal leaflet grow on a shared
// stalk. A mature plant has small white stars above its green compound leaves.
export function potatoPlant(form,base,stage,seed){
  const random=randomSource(seed),s=stageSizes[stage];
  if(!s)return;
  const wilt=stage==='ripe',scale=s*(.91+random()*.18);
  const palette=wilt?['#998743','#aa9955','#857f40']:['#537442','#66864a','#4a713c'];
  for(let branch=0;branch<(stage==='sprout'?2:4);branch++){
    const a=branch*tau/4+random()*.5,side=point(Math.cos(a),0,Math.sin(a)),h=(.46+random()*.22)*scale;
    const tip=base.clone().addScaledVector(side,(wilt?.32:.21)*scale);tip.y+=h*(wilt?.63:1);
    const knee=base.clone().lerp(tip,.54);knee.y+=.046*scale;
    form.stem(base,knee,.022*scale,.015*scale,wilt?'#8f8752':'#729053');
    form.stem(knee,tip,.015*scale,.006*scale,wilt?'#9e935b':'#829656');
    for(let j=0;j<4;j++){
      const angle=a+(j%2===0?-1:1)*(1.10+.14*j),reach=(.37-.041*j)*scale;
      const joint=base.clone().lerp(tip,.25+.18*j);joint.y+=.028*scale;
      const end=joint.clone().add(point(Math.cos(angle)*reach,(wilt?-.10:.10)*scale,Math.sin(angle)*reach));
      form.stem(joint,end,.008*scale,.0025*scale,wilt?'#9a8b55':'#84935c',5);
      for(let k=0;k<2;k++){
        const origin=joint.clone().lerp(end,.31+.39*k);
        for(const sign of [-1,1]){
          const size=(.122+.025*k)*scale;
          form.leaf(origin,angle+sign*(.93+.16*k),size,size*.29,(wilt?-.035:.014)*scale,palette[(k+j)%3],{arch:.22});
        }
      }
      form.leaf(end,angle,reach*.49,reach*.135,(wilt?-.068:.026)*scale,palette[j%3]);
    }
    if(stage==='filling'&&branch%2===0){
      for(let j=0;j<3;j++){
        const angle=a+tau*j/3,fl=tip.clone().add(point(Math.cos(angle)*.09,.075+random()*.04,Math.sin(angle)*.09));
        form.stem(tip,fl,.004,.0026,'#7c8c4f',5);
        potatoFlower(form,fl,angle,scale);
      }
    }
  }
}

// A freshly dug tuber has shallow eyes and a slightly asymmetric silhouette.
// The same piece appears on the field sign and on the harvested specimen card.
export function potatoTuber(form,base,size,heading,shade='#b99b69'){
  form.rock(base,point(size,size*.68,size*.79),shade,true,[.13,heading,-.12]);
  for(let j=0;j<5;j++){
    const a=heading+j*2.39,y=.25+(j%3)*.19,r=Math.sqrt(1-y*y);
    const at=base.clone().add(point(size*.86*r*Math.cos(a),size*.68*y,size*.71*r*Math.sin(a)));
    form.oval(at,point(.045,.024,.036).multiplyScalar(size),'#806746');
  }
}

function signAndStakes(group,site,ground,material){
  const f=new Form();
  for(const side of [-1,1])for(const edge of [-1,1]){
    const x=site.x+side*(site.width/2+.035),z=site.z+edge*(site.depth/2+.035);
    const y=ground(x,z),height=.28+(side<0&&edge>0?.56:0);
    f.stem(point(x,y-.08,z),point(x,y+height,z),.04,.038,'#8f7757',6);
    if(height>.5){
      f.box(point(x,y+.70,z),point(.46,.24,.055),'#b49c70',[0,-.45,0],true);
      potatoTuber(f,point(x-.028,y+.69,z+.035),.087,.48,'#8d754f');
    }
  }
  group.add(f.mesh(material,site.name+' 경계 말뚝'));
}
function ridgeGeometry(site,ground,hilled){
  const pos=[],uv=[],indices=[],rows=12,cols=34;
  function height(x,z){
    const nx=(x-site.x)/(site.width/2),nz=(z-site.z)/(site.depth/2);
    const taper=Math.max(0,Math.min(1,(1-Math.abs(nx))*7,(1-Math.abs(nz))*5));
    const ridge=Math.exp(-4.8*nz*nz)*(.90+.10*Math.cos(nx*10));
    return ground(x,z)+.005+taper*(.045+(hilled?.26:.10)*ridge+.014*(1+Math.sin(18*x+3*z)*Math.cos(11*z)));
  }
  for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
    const x=site.x+site.width*(col/cols-.5),z=site.z+site.depth*(row/rows-.5);
    pos.push(x,height(x,z),z);uv.push(x*1.6,z*1.6);
    if(col<cols&&row<rows){
      const start=row*(cols+1)+col,next=start+cols+1;
      indices.push(start,next,start+1,start+1,next,next+1);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return {geometry,height};
}
function vergeGrass(group,site,ground,material){
  const f=new Form(),random=randomSource(487);
  for(let i=0;i<76;i++){
    const x=site.x+(random()-.5)*site.width,z=site.z+(random()-.5)*site.depth,base=point(x,ground(x,z),z);
    for(let j=0;j<3;j++)f.leaf(base,random()*tau,.06+random()*.09,.012,.13+random()*.15,j===0?'#8e985b':'#818e51',{narrow:true});
  }
  const mesh=f.mesh(material,site.name+' 매입 전 풀밭');group.add(mesh);return mesh;
}

export function createPotatoField(parent,ground){
  const group=new THREE.Group();group.name='씨감자밭';parent.add(group);
  const material=makeMaterial();
  const plots=POTATO_PLOTS.map((site,index)=>{
    signAndStakes(group,site,ground,material);
    const grass=index===1?vergeGrass(group,site,ground,material):null;
    const soil=scannedMaterial('soil',{relief:.8});
    const ridges=[false,true].map(hilled=>{
      const {geometry,height}=ridgeGeometry(site,ground,hilled),mesh=new THREE.Mesh(geometry,soil);
      mesh.name=site.name+(hilled?' 북돋운 흙':' 고른 흙');mesh.receiveShadow=true;mesh.visible=false;group.add(mesh);
      return {mesh,height};
    });
    let foliage=null,previous='';
    return function sync(view){
      const key=view.stage+'/'+view.hilled;
      soil.color.setScalar(.94-.0037*view.moisture);
      if(key===previous)return;
      previous=key;
      if(grass)grass.visible=!view.owned;
      for(const [j,ridge] of ridges.entries())ridge.mesh.visible=view.owned&&Number(view.hilled)===j;
      if(foliage){foliage.removeFromParent();foliage.geometry.dispose();foliage=null;}
      if(!stageSizes[view.stage])return;
      const f=new Form(),height=ridges[Number(view.hilled)].height;
      for(let j=0;j<3;j++){
        const x=site.x+(j-1)*1.02,z=site.z+Math.sin(j+index)*.063;
        potatoPlant(f,point(x,height(x,z)-.009,z),view.stage,333+index*31+j);
      }
      foliage=f.mesh(material,site.name+' 감자 포기');group.add(foliage);
    };
  });
  return state=>{for(const [i,sync] of plots.entries())sync(potatoView(state,i));};
}
