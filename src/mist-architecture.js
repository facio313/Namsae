import * as THREE from 'three';
import {forestSoil} from './terrace-soil.js';
import {Form,point,makeMaterial} from './model-form.js';
import {seeded,pick,TAU} from './world-geometry.js';
import {MIST_BEDS,MIST_BRIDGES,mistBridgeHeight,mistEarthHeight,mistWaterY} from './mist-layout.js';

const ash=['#6e6148','#8b7956','#7c7053','#958363','#706954'];
const bamboo=['#a49d60','#8a8f55','#ad9e6b','#929264'];
const slate=['#495955','#50645b','#5e6b5e','#53615a','#647165'];

function bridges(s,top){
  const r=seeded(12582);
  for(const b of MIST_BRIDGES){
    const c=Math.cos(b.angle),sn=Math.sin(b.angle),p=(u,v,h)=>[b.x+c*u-sn*v,h,b.z+sn*u+c*v];
    const n=Math.ceil(b.length/.235);
    for(let i=0;i<n;i++){
      const mid=b.length*((i+.5)/n-.5),du=b.length/(2*n)-.009,w=b.width/2+.014*r();
      const ya=mistBridgeHeight(b,mid-du),yb=mistBridgeHeight(b,mid+du);
      const a=p(mid-du,-w,ya),d=p(mid-du,w,ya),bb=p(mid+du,-w,yb),cc=p(mid+du,w,yb);
      const tint=pick(ash,r);top.tri(a,d,cc,tint);top.tri(a,cc,bb,tint);
      // Dark grain is visible in the narrow joint; its solid backing also takes taps on the seam.
      const gap=mid+b.length/(2*n),edge=mid+du;
      const g0=p(edge,-w,yb-.012),g1=p(edge,w,yb-.012),g2=p(gap+.009,w,mistBridgeHeight(b,gap)-.012),g3=p(gap+.009,-w,mistBridgeHeight(b,gap)-.012);
      top.tri(g0,g1,g2,'#4e5041');top.tri(g0,g2,g3,'#4e5041');
      const pp=p(mid,0,(ya+yb)/2-.065);
      s.part('box',...pp,du*2,.11,w*2,tint,0,-b.angle);
      if(i%3===0)for(const side of [-1,1]){
        const at=p(mid,w*.79*side,(ya+yb)/2+.008);
        s.part('leaf',...at,.022,.012,.019,'#584f42');
      }
    }
    for(const side of [-1,1]){
      const w=side*b.width*.429;
      s.beam(...p(-b.length/2,w,b.y-.19),...p(b.length/2,w,b.y-.19),.108,'#554d3e');
      // Only the upstream side carries a high handline; the other side leaves the stream open.
      if(side===1)continue;
      const nodes=[-.48,-.17,.17,.48].map(k=>{const u=b.length*k,h=mistBridgeHeight(b,u);return {u,h};});
      for(const {u,h} of nodes){
        s.beam(...p(u,w,.10),...p(u,w,h+.73),.065,'#777156');
        s.beam(...p(u,w,h+.56),...p(u,w,h+.63),.072,'#b3a479','round');
      }
      for(let j=1;j<nodes.length;j++){
        const a=nodes[j-1],bb=nodes[j],mid=(a.u+bb.u)/2,h=(a.h+bb.h)/2+.54;
        s.beam(...p(a.u,w,a.h+.62),...p(mid,w,h),.024,'#a99d73');
        s.beam(...p(mid,w,h),...p(bb.u,w,bb.h+.62),.024,'#a99d73');
      }
    }
  }
}
function threshold(s,top){
  const r=seeded(49724);
  for(let i=0;i<7;i++){
    const z=17.2+.465*i,h=.91+.105*i;
    const a=[-1.92,h,z],b=[.92,h,z],c=[.92,h,z+.465],d=[-1.92,h,z+.465];
    const tint=pick(slate,r);top.tri(a,d,c,tint);top.tri(a,c,b,tint);
    s.part('masonry',-.5,h-.108,z+.2325,2.86,.209,.46,tint);
    for(let j=0;j<3;j++)s.part('rock',-1.83+r()*.20,h+.007,z+.09+r()*.27,.065+r()*.12,.024,.04+r()*.05,'#637641');
  }
  // Weathered standing stones and a split-bamboo handrail mark the old spring stair.
  for(const side of [-1,1]){
    const x=-.5+side*1.67;
    for(let i=0;i<6;i++){
      const z=17.46+i*.55,y=.89+.116*i;
      s.part('rock',x+(r()-.5)*.13,y+.06,z,.35+r()*.09,.32+i*.025,.38+r()*.09,pick(slate,r),0,r()*2);
      s.part('rock',x-.04,y+.29+i*.018,z,.29,.088,.35,'#667b42',.03,r()*2);
    }
    const z=19.77;s.beam(x,1.30,z,x+.08*side,2.74,z,.11,'#75714c');
    s.beam(x,1.95,18.1,x+.08*side,2.62,19.9,.085,'#9d965a');
  }
}
function shadeMat(root,b){
  // Each slat and both lines of binding follow the same roll and extend geometry.
  const f=new Form(),length=2.08,width=3.42,n=31,spacing=length/n,r=seeded(5442+Math.round(b.x*10));
  for(let i=0;i<n;i++){
    const z=(i+.5)*spacing,radius=.019+r()*.006,left=-width*.5+r()*.041,right=width*.5-r()*.045;
    f.stem(point(left,0,z),point(right,0,z),radius,radius*.91,bamboo[(i*7)%bamboo.length],7);
    // Nodes line the ends and midsections of a cane, never crossing the gaps.
    for(let x=left+r()*.45;x<right-.02;x+=.47+r()*.19){
      // A node is an open cuff on the solid cane. Its buried back and
      // both covered ends need no separate cap geometry.
      for(let k=0;k<4;k++){
        const lo=-Math.PI*.24+k*Math.PI*.37,hi=lo+Math.PI*.37;
        const rim=(xx,a)=>point(xx,Math.sin(a)*radius*1.11,z+Math.cos(a)*radius*1.11);
        const a=rim(x-.007,lo),c=rim(x+.007,hi);
        f.triangle(a,rim(x-.007,hi),c,'#a09566');f.triangle(a,c,rim(x+.007,lo),'#99875d');
      }
    }
  }
  for(const x of [-1.4,-.49,.49,1.4])for(let i=0;i<n;i++){
    const z=(i+.5)*spacing;
    // Warp twine passes over and under successive canes. Its partner
    // crosses in the gap before the next reed, locking the blind together.
    for(const sign of [-1,1]){
      const y=(i%2===0?1:-1)*sign*.025;
      const a=point(x+sign*.010,0,z-spacing*.5),mid=point(x-sign*.006,y,z),c=point(x+sign*.010,0,z+spacing*.5);
      const edge=point(.006,0,0),tint=sign>0?'#756046':'#9b8563';
      for(const [lo,hi] of [[a,mid],[mid,c]]){
        const l=lo.clone().sub(edge),h=hi.clone().sub(edge),ll=lo.clone().add(edge),hh=hi.clone().add(edge);
        f.triangle(l,h,hh,tint);f.triangle(l,hh,ll,tint);
      }
    }
  }
  const mesh=f.mesh(makeMaterial(),'갈대발 · '+b.name),g=mesh.geometry,position=g.attributes.position;
  const extended=position.clone(),normals=g.attributes.normal.clone();
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i),u=z/length,theta=u*TAU*1.8;
    const radius=.043+u*.12;
    extended.setXYZ(i,x,y-.13*u-.046*Math.sin(Math.PI*u),z);
    position.setXYZ(i,x,(radius+y)*Math.sin(theta)+.073,(radius+y)*Math.cos(theta)-.039);
  }
  position.needsUpdate=true;g.computeVertexNormals();g.morphAttributes.position=[extended];g.morphAttributes.normal=[normals];
  g.computeBoundingBox();g.computeBoundingSphere();mesh.updateMorphTargets();
  mesh.position.set(b.x,b.y+1.78,b.z-1.04);root.add(mesh);return mesh;
}
// The rolled blind is a cylinder at the back beam. As it opens it sags over
// the crop. Keep narrow slices of both actual mesh poses so the raised front
// lip, lower middle and tight roll can guide a walking sightline independently.
function reedSlices(mat){
  const g=mat.geometry,rolled=g.attributes.position,spread=g.morphAttributes.position[0];
  const bands=Array.from({length:12},()=>({rolled:new THREE.Box3(),spread:new THREE.Box3(),box:new THREE.Box3()}));
  const extent=new THREE.Box3().setFromBufferAttribute(spread),v=new THREE.Vector3();
  for(let i=0;i<spread.count;i++){
    const fraction=(spread.getZ(i)-extent.min.z)/(extent.max.z-extent.min.z);
    const band=bands[Math.min(bands.length-1,Math.floor(fraction*bands.length))];
    band.rolled.expandByPoint(v.fromBufferAttribute(rolled,i));band.spread.expandByPoint(v.fromBufferAttribute(spread,i));
  }
  for(const band of bands){band.rolled.translate(mat.position);band.spread.translate(mat.position);band.box.copy(band.rolled);}
  return bands;
}
function reedWalkingHeight(beds,feet,to){
  const dx=to.x-feet.x,dz=to.z-feet.z,head=feet.y+1.51,boots=feet.y+.17;
  const reach=Math.hypot(dx,dz);
  if(reach<.001)return to.y;
  let height=to.y;
  for(const bed of beds){
    const {x,z}=bed.mat.position;
    if(x<Math.min(feet.x,to.x)-2.7||x>Math.max(feet.x,to.x)+2.7||
      z<Math.min(feet.z,to.z)-3.2||z>Math.max(feet.z,to.z)+1.1)continue;
    for(const {box} of bed.bands){
      const edgeX=THREE.MathUtils.clamp(feet.x,box.min.x,box.max.x)-feet.x;
      const edgeZ=THREE.MathUtils.clamp(feet.z,box.min.z,box.max.z)-feet.z;
      const edgeDistance=Math.hypot(edgeX,edgeZ);
      // Fade through a grazing angle as the player turns. Measuring the
      // direction to the near edge keeps the fade gradual at either zoom,
      // even when the camera sees straight across the bed's narrow end.
      const toward=edgeDistance>.001?(dx*edgeX+dz*edgeZ)/(reach*edgeDistance):1;
      const approach=THREE.MathUtils.smoothstep(toward,-.25,.42);
      if(!approach)continue;
      for(let i=1;i<=36;i++){
        const t=i/36,px=feet.x+dx*t,pz=feet.z+dz*t;
        const outside=Math.max(box.min.x-px,px-box.max.x,box.min.z-pz,pz-box.max.z);
        if(outside>=.94)continue;
        const beneath=boots+(to.y-boots)*t,above=head+(to.y-head)*t;
        const gap=Math.max(box.min.y-above,beneath-box.max.y);
        if(gap>=.38)continue;
        const weight=approach*(1-THREE.MathUtils.smoothstep(outside,.29,.94))*(1-THREE.MathUtils.smoothstep(gap,0,.38));
        const under=head+(box.min.y-.28-head)/t;
        height=Math.min(height,to.y-Math.max(0,to.y-under)*weight);
      }
    }
  }
  return height;
}
function terraces(root,s){
  const r=seeded(726102);
  return MIST_BEDS.map((b,id)=>{
    const left=b.x-b.width/2,right=b.x+b.width/2,back=b.z-b.depth/2,front=b.z+b.depth/2;
    const {soil,puddle}=forestSoil(b,id,r);root.add(soil,puddle);
    const stone=(x,z,rx,rz)=>{
      s.part('rock',x,b.y-.12+r()*.015,z,rx,.16+r()*.04,rz,pick(slate,r),.05*r(),r()*.5);
      if(r()<.48)s.part('rock',x-.017,b.y-.001,z,rx*.81,.044,rz*.83,pick(['#76834e','#697849','#798353'],r),0,r()*.5);
    };
    for(const z of [back,front])for(let i=0;i<12;i++)stone(left+(i+.50)*b.width/12,z,.19,.109+.039*r());
    for(const x of [left,right])for(let i=0;i<8;i++)stone(x,back+(i+.50)*b.depth/8,.12,.177);
    // Keep the authored instance spans. The close camera and the gardener's
    // pointer must see the same poles and diagonal braces as the renderer.
    const frameSpans=['round','limb','box'].map(shape=>({shape,start:s.batches.get(shape)?.matrices.length??0}));
    for(const sx of [-1,1]){
      const x=b.x+sx*(b.width*.5-.10);
      s.beam(x,b.y-.14,back+.07,x+.024*sx,b.y+1.93,back+.07,.068,'#7e8154','round');
      s.beam(x,b.y+1.74,back-.13,x,b.y+1.57,front+.015,.056,'#a09663','round');
      s.beam(x,b.y+1.10,back+.065,x,b.y+1.64,b.z+.17,.038,'#8d895a');
      for(const yy of [1.67,1.72,1.77])s.part('round',x,yy+b.y,back+.07,.080,.028,.080,'#705d41');
    }
    s.beam(left-.04,b.y+1.80,back+.07,right+.04,b.y+1.80,back+.07,.068,'#8c8959','round');
    // Incised tally marks on the post can be read independently of colour.
    for(let j=0;j<=id;j++)s.part('box',right-.10,b.y+1.07+j*.09,back+.129,.090,.034,.020,'#e0c99b',0,0,.21);
    for(const span of frameSpans)span.end=s.batches.get(span.shape)?.matrices.length??span.start;
    const mat=shadeMat(root,b);
    return {soil,puddle,mat,frameSpans,bands:reedSlices(mat),extension:0};
  });
}

function weir(root,s){
  const x=5.93,z=4.80,y=mistEarthHeight(x,z),base=mistWaterY(z),r=seeded(642);
  // A little stone-lined side outlet empties onto the main brook to the east.
  for(const side of [-1,1]){
    for(let i=0;i<6;i++)s.part('rock',x+.11+i*.29,base+.055,z+side*.38,.225,.19,.20,pick(slate,r),0,r()*2);
    s.beam(x,y-.40,z+side*.47,x,y+.90,z+side*.47,.085,'#695941','round');
  }
  s.beam(x,y+.79,z-.58,x,y+.79,z+.58,.083,'#8a7f59','round');
  for(let i=0;i<3;i++)s.part('box',x-.09,y+.27+i*.15,z-.52,.019,.021,.105,'#c8b582');
  const f=new Form();
  for(let i=0;i<4;i++)f.box(point(0,.065+i*.136,0),point(.121,.129,.86),ash[i]);
  f.box(point(.083,.264,0),point(.055,.54,.084),'#544d3e');
  f.stem(point(0,.50,0),point(0,1.12,0),.028,.023,'#95835c',7);
  f.stem(point(0,1.14,-.20),point(0,1.14,.20),.039,.035,'#bb9661',7);
  const gate=f.mesh(makeMaterial(),'돌물꼬의 미닫이 수문');gate.position.set(x,base-.17,z);root.add(gate);
  return {gate,base:base-.17,raised:.0};
}
function shelter(s){
  const x=-9.82,z=-12.67,y=mistEarthHeight(x,z);
  s.frame(x,y,z,1.997,()=>{
    for(const xx of [-.60,.60]){
      s.part('masonry',xx,.19,0,.31,.48,.44,'#5b6558');s.beam(xx,.02,-.30,xx,2.04,-.30,.085,'#766f4c');
    }
    for(let k=0;k<4;k++)s.part('box',0,.54,(k-1.5)*.14,1.79,.107,.128,ash[k]);
    for(const side of [-1,1]){
      const left=-1.06,right=1.06;
      s.beam(left,2.21,-.20,right,2.21,-.20,.084,'#7f774f');
      s.beam(left,2.21,-.20,left,1.86,-.20+side*.87,.074,'#8e8258');
      s.beam(right,2.21,-.20,right,1.86,-.20+side*.87,.074,'#8e8258');
      for(let j=0;j<5;j++)for(let i=0;i<8;i++){
        const t=(j+.45)/5;
        s.part('shingle',(i-3.48)*.285+(j%2-.5)*.038,2.22-.37*t,-.20+t*.94*side,.30,.061,.232,
          ['#546f62','#657c68','#4b695f','#6c8066'][(i*5+j)%4],.36*side,0);
      }
    }
    s.beam(-1.19,2.27,-.20,1.19,2.27,-.20,.066,'#829078','round');
  });
}
export function createMistStructures(root,scenery,pickFaces){
  bridges(scenery,pickFaces);threshold(scenery,pickFaces);shelter(scenery);
  const beds=terraces(root,scenery),gate=weir(root,scenery);
  let first=true;
  function update(dt,state,reduced){
    if(!state)return;
    const step=first||reduced?1:1-Math.exp(-Math.min(.18,Math.max(0,dt))*8);
    for(let i=0;i<beds.length;i++){
      const plot=state.plots?.[i],b=beds[i];if(!plot)continue;
      const amount=plot.shade?1:0,wet=THREE.MathUtils.clamp(plot.moisture??.65,0,1),soak=THREE.MathUtils.clamp(plot.waterlogging??0,0,1);
      const previous=b.extension;
      b.extension+=(amount-b.extension)*step;b.mat.morphTargetInfluences[0]=b.extension;
      if(b.extension!==previous)for(const {rolled,spread,box} of b.bands){
        box.min.lerpVectors(rolled.min,spread.min,b.extension);box.max.lerpVectors(rolled.max,spread.max,b.extension);
      }
      b.soil.material.color.setRGB(1-.32*wet,1-.30*wet,1-.23*wet);
      b.soil.material.userData.hydration.value=wet;
      // Previously waterlogged roots recover slowly after a drain opens.
      // The standing film, however, needs actual near-saturated soil.
      const standing=THREE.MathUtils.smoothstep(wet,.80,.985)*(.36+.64*soak);
      b.puddle.visible=standing>.06;b.puddle.position.y=b.soil.position.y-.048+.059*standing;
      b.puddle.material.opacity=Math.min(.64,standing*.83);
    }
    const target=state.drain==='soft-drain'?.52:0;
    gate.raised+=(target-gate.raised)*step;gate.gate.position.y=gate.base+gate.raised;first=false;
  }
  const rainRay=new THREE.Raycaster(),hits=[],down=new THREE.Vector3(0,-1,0);
  function rainSurface(x,z,out){
    for(const [i,bed] of MIST_BEDS.entries()){
      if(Math.abs(x-bed.x)>bed.width*.5+.12||Math.abs(z-bed.z)>bed.depth*.5+.26)continue;
      const {mat,puddle,soil}=beds[i];rainRay.ray.origin.set(x,bed.y+2.35,z);rainRay.ray.direction.copy(down);
      rainRay.far=2.82;hits.length=0;
      // Real gaps admit drops even under a fully extended reed mat. The
      // highest wet-basin intersection also distinguishes soil from water.
      for(const object of [mat,soil,puddle])if(object.visible){
        object.updateWorldMatrix(true,false);object.raycast(rainRay,hits);
      }
      let first=null;
      for(const hit of hits)if(!first||hit.distance<first.distance)first=hit;
      if(first&&first.point.y>=out.y){out.y=first.point.y;out.water=first.object===puddle;}
      return;
    }
  }
  function shadeFrame(i){
    const bed=beds[i];if(!bed)return [];
    if(!bed.frameParts){
      bed.frameParts=[];
      for(const {shape,start,end} of bed.frameSpans){
        const mesh=root.getObjectByName('scenery-'+shape);
        for(let j=start;j<end;j++){
          const instance=new THREE.Matrix4();mesh.getMatrixAt(j,instance);
          bed.frameParts.push({mesh,instance});
        }
      }
    }
    return bed.frameParts;
  }
  return {update,rainSurface,shadeFrame,walkingHeight:(feet,to)=>reedWalkingHeight(beds,feet,to),soilMesh:i=>beds[i]?.soil,shadeMesh:i=>beds[i]?.mat};
}
