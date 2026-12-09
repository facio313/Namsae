import * as THREE from 'three';
import {glazingMaterial,paneCoordinates} from './glasshouse-glazing.js';
import {Stonework} from './stonework.js';
import {surfaceMap} from './surface-maps.js';
import {VergePlants} from './wild-verge.js';
import {roomPart} from './cottage-shell.js';
import {randomSource} from './model-form.js';

const oak='#976c4b',grain='#b88a58',heart='#6d503b',iron='#43695c',brass='#b4945a';
export const HALF_X=6.58,HALF_Z=5.55;
const eave=3.56,ridge=5.72;
function quad(m,a,b,c,d,col){m.tri(a,b,c,col);m.tri(a,c,d,col);}
function rod(m,a,b,r,col){m.stem(a,b,r,r,col,8);}
function path(m,points,width,color){
  for(let i=0;i<points.length-1;i++){
    const [x,z]=points[i],[u,v]=points[i+1],len=Math.hypot(u-x,v-z),dx=(v-z)*width/len,dz=(x-u)*width/len;
    quad(m,[x+dx,.017,z+dz],[u+dx,.017,v+dz],[u-dx,.017,v-dz],[x-dx,.017,z-dz],color);
  }
}
export function hallFloor(material){
  const r=randomSource(1903),stone=new Stonework(r),mount=new THREE.Group();
  const pale=['#ece5ce','#e3dcc5','#e6dcc7','#d7d0b9','#ece4ca','#e0d6ba'];
  stone.block(0,-.146,0,13.34,.259,11.31,'#aaa48d',{wear:.45});
  for(let row=0;row<18;row++){
    const z=-5.54+(row+.5)*.616,offset=row%2?.53:0;let x=-6.58;
    while(x<6.565){
      let len=x===-6.58&&offset?.58:.87+r()*.40;
      len=Math.min(len,6.58-x);if(6.58-x-len<.15)len=6.58-x;
      stone.block(x+len/2,-.031,z,len-.010,.070,.607,pale[Math.floor(r()*pale.length)],{wear:.32+r()*.32});
      x+=len;
    }
  }
  const floor=stone.mesh(mount,'Glasshouse flagstones and wind rose',.37,'sandstone');
  const inlay=roomPart(material,'물길과 황동 나침반 상감',m=>{
    for(const x of [-5.99,5.99]){
      m.box(x,.012,0,.097,.012,10.42,iron);
      for(let i=-12;i<=12;i++)m.box(x,.020,i*.39,.065,.007,.018,brass);
    }
    // Brass inlaid routes end at the three plaques, leaving the paths walkable.
    path(m,[[0,4.74],[0,1.40]],.026,brass);
    path(m,[[-.51,.56],[-1.35,.25],[-2.33,.82]],.026,'#859277');
    path(m,[[.44,1.02],[1.13,1.65],[2.33,2.03]],.026,'#a48563');
    path(m,[[.19,.18],[.28,-.83],[.58,-1.84]],.026,'#868692');
    m.stem([0,.011,.81],[0,.025,.81],.68,.68,iron,32);
    m.stem([0,.025,.81],[0,.031,.81],.605,.605,'#b7aa86',32);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,tip=[Math.sin(a)*(i%2?.34:.51),.037,.81+Math.cos(a)*(i%2?.34:.51)];
      const side=[Math.cos(a)*.089,.036,.81-Math.sin(a)*.089];
      m.tri(tip,side,[0,.036,.81],i%2?grain:iron);
      m.tri(tip,[0,.036,.81],[-side[0],.036,1.62-side[2]],i%2?heart:brass);
    }
  });
  inlay.userData.floorSurface=true;floor.add(inlay);floor.removeFromParent();return floor;
}

// Far walls and roof bays retain their glass and struts. The camera cuts away
// only the near bays, so the greenhouse stays readable while you orbit inside.
export function hallArchitecture(material){
  const timber=new THREE.Group(),walls=[],roof=[];
  const glassMat=glazingMaterial();
  function part(parent,mat,name,fn){
    const mesh=roomPart(mat,name,fn);if(mat===glassMat){paneCoordinates(mesh.geometry,6);mesh.castShadow=false;mesh.receiveShadow=false;}
    parent.add(mesh);return mesh;
  }
  function wall(side,x,z,yaw,length,gable,door){
    const group=new THREE.Group();group.name='Glass '+side+' wall';group.position.set(x,0,z);group.rotation.y=yaw;
    timber.add(group);walls.push({side,group});
    const count=gable?6:5,span=length/count;
    function height(u){return gable?ridge-(ridge-eave)*Math.abs(u)/HALF_X:eave;}
    part(group,material,side+' timber and glazing bars',m=>{
      for(let i=0;i<=count;i++){
        const u=-length/2+i*span;if(door&&Math.abs(u)<.80)continue;
        m.box(u,height(u)/2,.010,.134,height(u),.146,oak);
        m.box(u,.23,.03,.205,.46,.206,'#968d77');
        m.box(u,1.02,.085,.146,.069,.059,brass);
        if(i>0&&i<count){const r=i%2?.23:-.23;rod(m,[u,eave-.40,.046],[u+r,eave-.05,.047],.032,grain);}
      }
      for(let i=0;i<count;i++){
        const a=-length/2+i*span,b=a+span,u=(a+b)/2;
        const ranges=door&&b>-.86&&a<.86?[[a,Math.min(b,-.86)],[Math.max(a,.86),b]]:[[a,b]];
        for(const [lo,hi] of ranges)if(hi>lo+.02){
          m.box((hi+lo)/2,.20,0,hi-lo,.40,.17,'#928a72');
          m.box((hi+lo)/2,.432,.01,hi-lo,.098,.225,iron);
          m.box((hi+lo)/2,1.69,.03,hi-lo,.054,.081,iron);
          const mid=(hi+lo)/2;m.box(mid,(height(mid)+.48)/2,.038,.035,height(mid)-.48,.056,iron);
        }
        rod(m,[a,height(a),.014],[b,height(b),.014],.083,heart);
        if(gable&&Math.abs(u)<length*.45)rod(m,[a,eave-.035,0],[b,eave-.035,0],.047,iron);
      }
      if(side==='north'||side==='east'){
        const r=randomSource(side==='north'?653:339),base=side==='north'?-length*.34:length*.32;
        let last=[base,.33,.16];
        for(let i=0;i<19;i++){
          const next=[base+Math.sin(i*.44)*.36,i*.158+.45,.16+.07*Math.cos(i*.60)];
          rod(m,last,next,.022,i<5?'#736749':'#737d50');last=next;
          for(let j=0;j<2;j++){
            const sign=j?1:-1,sz=.11+r()*.11,x=next[0]+sign*sz;
            rod(m,next,[x,next[1]-.037,next[2]+.04],.010,'#727f52');
            m.leaf(x,next[1]-.04,next[2]+.04,sign<0?2.85:.32,.11+r()*.12,.047+r()*.027,.06,
              ['#648654','#79925d','#8c9b65'][i%3]);
          }
        }
      }
      if(door){
        for(const s of [-1,1]){m.box(s*.89,1.19,.037,.16,2.38,.22,heart);m.box(s*.89,2.36,.045,.25,.13,.25,grain);}
        m.box(0,2.39,.042,1.94,.14,.23,oak);
        for(const s of [-1,1])rod(m,[s*.84,2.46,.03],[s*.43,2.84,.03],.037,brass);
        m.box(0,2.83,0,.86,.093,.12,iron);
      }
    });
    part(group,glassMat,side+' glass',m=>{
      for(let i=0;i<count;i++){
        const a=-length/2+i*span+.038,b=a+span-.076,c=i%2?'#bbddd0':'#cbddc5';
        const slices=door&&a<.86&&b>-.86?[[a,Math.min(b,-.86),.48],[Math.max(a,-.86),Math.min(b,.86),2.49],[Math.max(a,.86),b,.48]]:[[a,b,.48]];
        for(const [lo,hi,bot] of slices)if(hi>lo+.015)
          quad(m,[lo,bot,-.045],[hi,bot,-.045],[hi,height(hi)-.06,-.045],[lo,height(lo)-.06,-.045],c);
      }
    });
    return group;
  }
  wall('north',0,-HALF_Z,0,HALF_X*2,true,false);wall('south',0,HALF_Z,Math.PI,HALF_X*2,true,true);
  wall('west',-HALF_X,0,Math.PI/2,HALF_Z*2,false,false);wall('east',HALF_X,0,-Math.PI/2,HALF_Z*2,false,false);
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const g=new THREE.Group(),lo=-HALF_Z+i*HALF_Z/2,hi=lo+HALF_Z/2;
    g.name='Glazed roof bay '+side+':'+i;timber.add(g);roof.push({group:g,side,z:(lo+hi)/2});
    const xyz=(f,z)=>[side*HALF_X*f,ridge+(eave-ridge)*f,z];
    part(g,material,'Rafter and ridge',m=>{
      rod(m,xyz(0,lo),xyz(1,lo),.075,oak);if(i===3)rod(m,xyz(0,hi),xyz(1,hi),.075,oak);
      for(const f of [.31,.64,1])rod(m,xyz(f,lo),xyz(f,hi),f===1?.062:.024,f===1?grain:iron);
      if(side===1)rod(m,xyz(0,lo),xyz(0,hi),.075,iron);
      const a=xyz(.92,lo),b=xyz(.62,lo);a[1]-=.40;rod(m,a,b,.034,brass);
      for(const z of [lo+(hi-lo)*.5])rod(m,xyz(0,z),xyz(1,z),.025,iron);
    });
    part(g,glassMat,'Glass roof panes',m=>quad(m,xyz(0,lo),xyz(1,lo),xyz(1,hi),xyz(0,hi),'#cedcc8'));
  }
  return {object:timber,walls,roof,climate:glassMat.userData.climate};
}

export function hillsideHeight(x,z){
  const d=Math.max(0,Math.max(Math.abs(x)-7,Math.abs(z)-6));
  return -.25+Math.min(1,d/8)*(.44+.44*Math.sin(x*.22+z*.07)+.39*Math.cos(z*.18-x*.05));
}
export function hallLandscape(){
  const hills=new THREE.Group(),rand=randomSource(2306),green=new THREE.MeshStandardMaterial({
    map:surfaceMap('moor'),roughness:.99,transparent:true,depthWrite:false
  });
  const geo=new THREE.PlaneGeometry(40,40,64,64);geo.rotateX(-Math.PI*.5);
  const pos=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    pos.setY(i,hillsideHeight(x,z));uv.setXY(i,x*.38,z*.38);
  }
  geo.computeVertexNormals();
  green.onBeforeCompile=s=>{
    s.vertexShader='varying float alpineDistance;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nalpineDistance=length(position.xz);');
    s.fragmentShader='varying float alpineDistance;\n'+s.fragmentShader.replace('#include <alphamap_fragment>','#include <alphamap_fragment>\ndiffuseColor.a*=1.-smoothstep(12.,18.7,alpineDistance);');
  };
  const land=new THREE.Mesh(geo,green);land.name='Alpine meadow outside the conservatory';land.renderOrder=-5;land.receiveShadow=true;hills.add(land);
  const grass=new VergePlants();
  for(let i=0;i<640;i++){
    const a=rand()*Math.PI*2,r=6.6+rand()*9,x=Math.cos(a)*r,z=Math.sin(a)*r;
    if(Math.abs(x)<7.02&&Math.abs(z)<5.92)continue;
    const patch=.5+.49*Math.sin(x*.67+z*.26)*Math.cos(x*.24-z*.61);
    if(patch<.22)continue;
    const h=.22+.32*rand()+.18*patch;
    grass.tuft(x,hillsideHeight(x,z)-.016,z,h,h*(.40+.24*rand()),a+rand()*2.9,i%4,.63+rand()*.39,.13,[1.03,.98,.71]);
  }
  const move=grass.finish(hills);
  return {object:hills,green,move};
}
