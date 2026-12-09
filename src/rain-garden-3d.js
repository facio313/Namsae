import * as THREE from 'three';
import {Form,point,makeMaterial,randomSource} from './model-form.js';
import {scannedMaterial} from './surface-maps.js';
import {irisFlowerHead,makeBorderPlant} from './model-border-flowers.js';
import {RAIN_GARDEN as site,RAIN_EXTENSION,RAIN_BEDS} from './rain-garden-layout.js';
import {rainGardenView} from './rain-garden.js';

const tau=Math.PI*2;
const daisyRoots=[{x:0,z:0},{x:-.074,z:.047},{x:.068,z:.071},{x:.069,z:-.062},{x:-.079,z:-.051}];
function bankY(x,z,ground){
  const slope=Math.min(1,Math.max(0,(x-site.x+.35)/1.47));
  const ring=Math.hypot((x-site.x)/site.rx,(z-site.z)/site.rz);
  return ground(x,z)+.037+.19*slope+.04*Math.exp(-((ring-.83)**2)/.008);
}
function terraceY(x,z,ground){
  const {x:cx,z:cz,rx,rz}=RAIN_EXTENSION;
  const radius=Math.hypot((x-cx)/rx,(z-cz)/rz);
  return ground(x,z)+.124-.045*Math.min(1,radius*radius);
}
function soilSurface(ground,plot=site,height=bankY){
  const f=new Form(),rings=[];
  for(let j=0;j<=8;j++){
    const radius=j/8;
    const ring=[];
    for(let i=0;i<42;i++){
      const a=tau*i/42,r=radius*(1+.032*Math.sin(3*a)+.022*Math.cos(5*a));
      const x=plot.x+Math.cos(a)*plot.rx*r,z=plot.z+Math.sin(a)*plot.rz*r;
      const y=j===8?ground(x,z)+.012:height(x,z,ground);
      ring.push(point(x,y,z));
    }
    rings.push(ring);
  }
  for(let j=0;j<8;j++)for(let i=0;i<42;i++){
    const k=(i+1)%42,a=rings[j][i],b=rings[j][k],c=rings[j+1][i],d=rings[j+1][k];
    const color=c.x<plot.x?'#897761':'#a6957a';
    if(j)f.triangle(a,b,c,color);
    f.triangle(b,d,c,color);
  }
  const m=f.mesh(scannedMaterial('soil',{relief:.68,vertexColors:true}),plot===site?'두 단으로 고른 빗물정원 흙':'북쪽에 돋운 반그늘 돌단 흙');
  const g=m.geometry,pos=g.attributes.position,uv=new Float32Array(pos.count*2);
  for(let i=0;i<pos.count;i++){uv[2*i]=pos.getX(i)*.94;uv[2*i+1]=pos.getZ(i)*.94;}
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return m;
}

function terraceRim(ground,material){
  const f=new Form(),r=randomSource(4309),p=RAIN_EXTENSION;
  for(let i=0;i<25;i++){
    const a=i*tau/25,x=p.x+.94*p.rx*Math.cos(a),z=p.z+.94*p.rz*Math.sin(a);
    if(z>p.z+.41)continue; // Leave the spillway between the new and old soil open.
    f.rock(point(x,ground(x,z)+.071,z),point(.096+.02*r(),.080+.014*r(),.078),i%2?'#8f9181':'#9c9685',true,[0,a,0]);
  }
  const x=p.x-.59;
  for(const z of [p.z-.37,p.z+.36])f.stem(point(x,ground(x,z),z),point(x+.016,ground(x,z)+.48,z),.029,.019,'#8b7657',6);
  for(let i=0;i<4;i++){
    const h=.18+i*.089;
    f.stem(point(x,ground(x,p.z-.37)+h,p.z-.37),point(x+.016,ground(x,p.z+.36)+h+.014,p.z+.36),.022,.016,'#b69e78',6);
  }
  return f.mesh(material,'반그늘 돌단의 테두리와 성긴 버들발');
}

function gardenFittings(ground,material){
  const f=new Form(),r=randomSource(42431);
  // A low woven screen shades the western shelf as the afternoon sun drops.
  for(const z of [site.z-.57,site.z,site.z+.57]){
    const x=site.x-1.34,y=ground(x,z);
    f.stem(point(x,y,z),point(x+.025,y+.62,z),.032,.022,'#7e6749');
  }
  for(let i=0;i<6;i++){
    let previous;
    for(let j=0;j<7;j++){
      const z=site.z-.60+j*.20,x=site.x-1.34+.031*Math.cos(Math.PI*(j/3+i));
      const next=point(x,ground(x,z)+.11+.068*i,z);
      if(previous)f.stem(previous,next,.021,.017,i%2?'#997951':'#ad9064',5);previous=next;
    }
  }
  for(let i=0;i<34;i++){
    const a=i*tau/34+.041*(r()-.5),x=site.x+site.rx*.94*Math.cos(a),z=site.z+site.rz*.91*Math.sin(a);
    f.rock(point(x,bankY(x,z,ground)+.014,z),point(.080+.048*r(),.039+.025*r(),.063+.023*r()),
      ['#8b8877','#9d9884','#7e8075'][i%3],true,[0,a,0]);
  }
  const mesh=f.mesh(material,'버들 가림막과 빗물 넘침돌');return mesh;
}

function irisPlant(stage){
  const f=new Form(),random=randomSource(4304),dormant=stage==='dormant';
  const size=dormant?.31:stage==='sprout'?.38:stage==='leaf'?.70:1;
  for(let fan=0;fan<(stage==='sprout'?2:5);fan++){
    const a=tau*fan/5,base=point(.13*Math.cos(a),0,.10*Math.sin(a)),facing=a+.22;
    for(let i=-2;i<=2;i++){
      const reach=(.07+.074*Math.abs(i))*size,height=(.69-.091*Math.abs(i)+.032*random())*size;
      const angle=facing+(i<0?Math.PI:0)+.08*random();
      f.leaf(base,angle,reach,.019*size,height,dormant?'#9c8e62':i%2?'#668251':'#557a50',{arch:.21,curl:.018*(i%2),narrow:true});
    }
    if(!['bloom','bud'].includes(stage)||fan%2)continue;
    const head=base.clone().add(point(.05*Math.cos(a),.77+.06*random(),.05*Math.sin(a)));
    f.stem(base,head,.016,.008,'#739159',6);
    if(stage==='bud'){
      f.oval(head,point(.026,.073,.023),'#8a6999',[.28,.4,.11]);continue;
    }
    irisFlowerHead(f,head,a);
  }
  return f;
}

export function createRainGarden(group,ground){
  const root=new THREE.Group(),material=makeMaterial(),prepared=new THREE.Group();
  root.name=site.name;prepared.name='조성한 빗물정원';root.add(prepared);group.add(root);
  const sign=new Form(),x=site.pin.x-.47,z=site.pin.z+.45,y=ground(x,z);
  sign.stem(point(x,y,z),point(x,y+.60,z),.039,.033,'#836649',6);
  sign.box(point(x,y+.55,z),point(.40,.235,.033),'#846746',[0,.17,0],true);
  for(let i=0;i<3;i++){
    const dx=x-.105+.10*i,yy=y+.58+.025*(i%2);
    sign.stem(point(dx,yy,z+.035),point(dx-.018,yy-.043,z+.035),.009,.008,'#abcdcf',6);
    sign.oval(point(dx-.019,yy-.051,z+.035),point(.013,.018,.009),'#b4d5d5');
  }
  root.add(sign.mesh(material,'빗방울 무늬 현장 표지'));
  let pool=null;
  function shelf(b,height){
    const host=new THREE.Group();host.name=b.name;
    host.position.set(b.x,height(b.x,b.z,ground)+.012,b.z);prepared.add(host);
    return {host,mesh:null,stage:'',species:''};
  }
  const rows=RAIN_BEDS.slice(0,2).map(b=>shelf(b,bankY));
  let extension=null;
  return (state,farm)=>{
    prepared.visible=state.owned;
    if(!state.owned)return;
    if(!pool){
      const waterMaterial=new THREE.MeshStandardMaterial({color:'#789a92',roughness:.31,metalness:.10,transparent:true,depthWrite:false,vertexColors:true});
      const waterShape=new THREE.CircleGeometry(1,40),v=waterShape.attributes.position,tones=[];
      for(let i=0;i<v.count;i++){
        const a=Math.atan2(v.getY(i),v.getX(i)),r=1+.12*Math.sin(3*a)+.07*Math.cos(5*a);
        v.setXY(i,v.getX(i)*r,v.getY(i)*r);
        tones.push(1,1,1,i===0?.78:.17);
      }
      waterShape.setAttribute('color',new THREE.Float32BufferAttribute(tones,4));
      pool=new THREE.Mesh(waterShape,waterMaterial);
      pool.name='물받이에 고인 빗물';pool.rotation.x=-Math.PI/2;
      const basin=RAIN_BEDS[0];pool.position.set(basin.x,bankY(basin.x,basin.z,ground)+.023,basin.z);
      prepared.add(soilSurface(ground),gardenFittings(ground,material),pool);
    }
    const beds=rainGardenView(state,farm).beds;
    if(beds.length===3&&!extension){
      extension=new THREE.Group();extension.name='확장한 북쪽 화단';
      extension.add(soilSurface(ground,RAIN_EXTENSION,terraceY),terraceRim(ground,material));prepared.add(extension);
      rows.push(shelf(RAIN_BEDS[2],terraceY));
    }
    if(extension){extension.visible=beds.length===3;rows[2].host.visible=extension.visible;}
    const wet=Math.max(0,(beds[0].moisture-80)/20);
    pool.visible=wet>0;pool.scale.set(.51*wet,.40*wet,1);
    for(const [i,b] of beds.entries()){
      const row=rows[i],id=b.plant?.species??'';
      if(row.stage!==b.stage||row.species!==id){
        if(row.mesh){row.mesh.removeFromParent();row.mesh.geometry.dispose();row.mesh=null;}
        if(id==='iris')row.mesh=irisPlant(b.stage).mesh(material,'꽃창포 · '+b.stage);
        if(id==='daisy'){
          const roots=b.stage==='sprout'?daisyRoots.slice(0,1):daisyRoots;
          row.mesh=makeBorderPlant('daisy',b.stage==='clump'?'leaf':b.stage,0,material,roots).mesh;
          row.mesh.rotation.y=.65;row.mesh.scale.setScalar(1.52);row.mesh.name='구절초 · '+b.stage;
        }
        if(row.mesh)row.host.add(row.mesh);
        row.species=id;row.stage=b.stage;
      }
      row.host.scale.setScalar(b.stage==='dormant'?1:.78+.22*b.percent/100);
    }
  };
}
