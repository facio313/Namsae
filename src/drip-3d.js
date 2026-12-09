import * as THREE from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {SITES} from './homestead.js';
import {BEDS,cellPosition} from './navigation.js';
import {terrainHeight} from './world-terrain.js';

const hose='#4e6255',branch='#536b5c',brass='#b39a62',edge='#ceb781',iron='#677365';
const buriedX=.083,buriedZ=.608,pulseSeconds=2.8;
const origin=point(0,0,0),unit=point(1,1,1);

function tube(f,points,radius,tint,segments=12){
  const curve=new THREE.CatmullRomCurve3(points,false,'centripetal');
  const geo=new THREE.TubeGeometry(curve,segments,radius,7,false);
  f.shape(geo,origin,unit,tint);geo.dispose();
}

function barrelConnector(material,ground){
  const f=new Form();
  // The existing barrel ends in a downward-facing spout at z=.50.
  // The compression nut slips over that mouth, leaving its original tap intact.
  f.stem(point(0,.401,.50),point(0,.441,.50),.042,.043,brass,8);
  f.stem(point(0,.385,.50),point(0,.408,.50),.046,.046,edge,6);
  f.stem(point(0,.345,.50),point(0,.387,.50),.031,.033,brass,9);
  f.stem(point(0,.335,.50),point(0,.349,.50),.032,.033,iron,8);
  f.stem(point(0,.372,.504),point(.054,.372,.504),.018,.016,brass,8);
  tube(f,[point(0,.338,.50),point(.004,.265,.516),point(.009,.174,.547),
    point(.038,ground+.070,.594),point(buriedX,ground+.027,buriedZ),
    point(buriedX,ground-.014,buriedZ)],.022,hose);
  for(let i=0;i<3;i++)f.stem(point(0,.319+i*.012,.50),point(0,.323+i*.012,.50),.023,.023,i%2?iron:edge,8);
  // A small ferrule appears exactly where the unexposed pipe enters the soil.
  f.stem(point(buriedX,ground-.019,buriedZ),point(buriedX,ground+.012,buriedZ),.046,.042,iron,8);
  f.stem(point(buriedX,ground+.010,buriedZ),point(buriedX,ground+.017,buriedZ),.043,.041,brass,8);
  return f.mesh(material,'Drip coupler and buried supply hose');
}

function branchConnector(material,ground){
  const f=new Form(),exitX=-.205;
  // A second takeoff joins the left side of the existing brass barrel fitting.
  f.stem(point(-.100,.371,.50),point(-.017,.371,.50),.019,.021,brass,8);
  f.stem(point(-.104,.371,.50),point(-.083,.371,.50),.026,.026,edge,6);
  tube(f,[point(-.102,.371,.50),point(-.137,.335,.513),point(-.151,.185,.538),
    point(-.178,ground+.060,.580),point(exitX,ground+.020,buriedZ),
    point(exitX,ground-.018,buriedZ)],.020,hose);
  f.stem(point(exitX,ground-.019,buriedZ),point(exitX,ground+.013,buriedZ),.042,.038,iron,8);
  return f.mesh(material,'Branch takeoff and buried supply hose');
}

function valveHandle(material){
  const f=new Form();
  f.stem(point(0,0,0),point(.016,0,0),.012,.011,brass,8);
  f.box(point(.012,.022,0),point(.018,.082,.022),'#748d72',[0,0,.19],true);
  f.rock(point(.004,.061,0),point(.014,.012,.016),'#93a07d',true);
  const lever=f.mesh(material,'Drip valve handle');
  lever.position.set(.054,.372,.504);return lever;
}

function irrigationBed(material){
  const f=new Form(),outlets=[];
  const zLine=x=>.014*Math.sin(x*3.1)-.004;
  const mainY=.381;
  // The inlet is below the glasshouse sill. All six lines and emitters stay
  // on the soil side of the boards, away from both the number sign and flowers.
  f.stem(point(-2.139,.235,-.05),point(-2.119,.235,-.05),.046,.045,brass,8);
  f.stem(point(-2.147,.235,-.05),point(-2.137,.235,-.05),.026,.030,iron,8);
  tube(f,[point(-1.939,.322,-.05),point(-1.938,.365,-.04),point(-1.893,mainY,-.026),
    point(-1.75,mainY,zLine(-1.75)),point(-1.63,mainY,zLine(-1.63))],.021,hose,10);
  for(const x of [-1.85,-1.80])f.stem(point(x,mainY,-.019),point(x+.022,mainY,-.017),.026,.026,brass,8);
  const spine=[];
  for(let i=0;i<14;i++){
    const x=-1.66+i*3.34/13;spine.push(point(x,mainY+.003*Math.cos(x*4),zLine(x)));
  }
  tube(f,spine,.0145,hose,30);
  f.stem(point(1.662,mainY,zLine(1.67)),point(1.693,mainY,zLine(1.67)),.019,.018,iron,8);
  for(let c=0;c<6;c++){
    const cell=cellPosition(0,c),row=c<3?-1:1;
    const rootX=cell.x-BEDS[0][0],x=rootX+(row>0?.245:-.238),z=cell.z-BEDS[0][1]-row*.19;
    const at=zLine(x),start=point(x,mainY,at);
    f.stem(point(x-.028,mainY,at),point(x+.028,mainY,at),.019,.019,'#75836e',8);
    tube(f,[start,point(x+.018,.380,row*.105),point(x-.021,.376,row*.222),point(x,.378,z)],.009,branch,10);
    // A short curved stake brings the outlet above the soil. It points down
    // and toward its own cell, leaving a visible drop below the brass nozzle.
    f.stem(point(x,.354,z),point(x,.444,z),.008,.008,iron,6);
    tube(f,[point(x,.381,z),point(x,.440,z),point(x,.465,z+row*.015),
      point(x,.464,z+row*.044),point(x,.443,z+row*.054)],.0095,branch,9);
    f.stem(point(x,.440,z+row*.054),point(x,.455,z+row*.053),.012,.012,brass,8);
    outlets.push(point(x,.436,z+row*.054));
  }
  return {mesh:f.mesh(material,'Six soil drippers'),outlets};
}

function dropletLayer(outlets){
  const profile=[[0,-.92],[.58,-.75],[.92,-.40],[1,-.04],[.83,.35],[.51,.68],[.17,1.03],[0,1.20]];
  const shape=new THREE.LatheGeometry(profile.map(([radius,y])=>new THREE.Vector2(radius,y)),10);
  const material=new THREE.MeshStandardMaterial({color:'#a1d6e3',roughness:.18,metalness:.10,
    emissive:'#416e78',emissiveIntensity:.24,transparent:true,opacity:.78,depthWrite:false});
  const mesh=new THREE.InstancedMesh(shape,material,outlets.length);
  mesh.name='Water at the six drippers';mesh.visible=false;mesh.count=0;
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pose=new THREE.Object3D();
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let pulse=null,clockStart=0,wetOutlets=0;
  const now=()=>globalThis.performance.now()*.001;

  function off(){
    mesh.visible=false;mesh.count=0;pulse=null;
  }
  function draw(){
    const t=now()-clockStart;
    if(t>=pulseSeconds){mesh.visible=false;mesh.count=0;return;}
    const length=.77;
    mesh.count=0;
    for(let i=0;i<outlets.length;i++){
      if(!(wetOutlets&(1<<i)))continue;
      const age=t-(i%3)*.074-Math.floor(i/3)*.058;
      if(age<0)continue;
      const u=(age%length)/length;
      if(u>.87&& !reduced?.matches)continue;
      const part=u/.87,drop=outlets[i],quiet=reduced?.matches;
      const size=quiet?.0085:.0072+.0028*Math.sin(part*Math.PI);
      pose.position.set(drop.x,drop.y-(quiet?.011:.010+.059*part*part),drop.z);
      pose.scale.set(size,quiet?size:size*(1.20+.72*part),size);
      pose.updateMatrix();mesh.setMatrixAt(mesh.count++,pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  mesh.onBeforeRender=draw;
  return {
    mesh,
    sync(stamp,elapsed,enabled,cells){
      wetOutlets=0;
      if(Array.isArray(cells))for(const c of cells)if(Number.isInteger(c)&&c>=0&&c<outlets.length)wetOutlets|=1<<c;
      if(!wetOutlets||!enabled||!Number.isFinite(stamp)||!Number.isFinite(elapsed)||elapsed<stamp||elapsed-stamp>=pulseSeconds){off();return;}
      if(pulse!==stamp){pulse=stamp;clockStart=now()-(elapsed-stamp);}
      mesh.visible=true;draw();
    },
    off,
    dispose(){mesh.onBeforeRender=()=>{};mesh.dispose();shape.dispose();material.dispose();}
  };
}

// The two metal fittings through the side board stay fixed. The flexible hose,
// stakes and nozzles follow the soil profile of the selected raised bed.
function settleHardware(mesh,outlets){
  const geometry=mesh.geometry,position=geometry.attributes.position,rest=position.array.slice();
  const mouths=outlets.map(p=>p.y);
  return (index,soilHeight)=>{
    const [cx,cz]=BEDS[index];
    function shift(x,z){
      if(x<=-2.055)return 0;
      return soilHeight(index,cx+x,cz+z)-.366;
    }
    for(let i=0;i<position.count;i++){
      const j=i*3;position.setY(i,rest[j+1]+shift(rest[j],rest[j+2]));
    }
    position.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();
    for(let i=0;i<outlets.length;i++)outlets[i].y=mouths[i]+shift(outlets[i].x,outlets[i].z);
  };
}

function createOutlet(gardenLayer,soilHeight,isBranch){
  let rig=null,disposed=false;
  function remove(){
    if(!rig)return;
    rig.root.removeFromParent();rig.sourceMesh?.geometry.dispose();rig.lever.geometry.dispose();
    rig.bedMesh.geometry.dispose();rig.drops.dispose();rig.material.dispose();rig=null;
  }
  function make(){
    const material=makeMaterial(),root=new THREE.Group(),barrel=new THREE.Group(),bed=new THREE.Group();
    root.name=isBranch?'Barrel drip branch':'Barrel drip irrigation';
    barrel.name=isBranch?'Branch supply end':'Supply end';bed.name=isBranch?'Branch bed end':'Bed end';
    const lever=valveHandle(material),{mesh:bedMesh,outlets}=irrigationBed(material),drops=dropletLayer(outlets);
    if(isBranch){lever.position.x=-.066;lever.rotation.y=Math.PI;lever.name='Branch valve handle';}
    barrel.add(lever);bed.add(bedMesh,drops.mesh);root.add(barrel,bed);gardenLayer.add(root);
    return {root,barrel,bed,material,lever,bedMesh,drops,settle:settleHardware(bedMesh,outlets),sourceMesh:null,site:null,index:null,home:null,stamp:null,ignorePulse:null};
  }
  return {
    sync(config,siteId,homeRegion,elapsed,regionId){
      if(disposed)return;
      const site=SITES.find(s=>s.id===siteId),fixture=site&&homeRegion?.[site.id],index=config?.bed;
      if(config?.owned!==true||fixture?.fixture!=='barrel'||!Number.isInteger(index)||!BEDS[index]){remove();return;}
      rig??=make();
      const turn=Number.isInteger(fixture.turn)?(fixture.turn%4+4)%4:0;
      const sourceChanged=rig.site!==site.id||rig.turn!==turn||rig.region!==regionId;
      const rerouted=rig.home!==null&&(rig.home!==homeRegion||rig.site!==site.id||rig.index!==index);
      if(rerouted){
        rig.drops.off();
        rig.ignorePulse=rig.home===homeRegion&&rig.stamp===config.lastPulse?config.lastPulse:null;
      }
      if(sourceChanged){
        const yaw=turn*Math.PI/2,ground=terrainHeight(regionId,site.x,site.z);
        const offsetX=isBranch?-.205:buriedX;
        const exitX=site.x+offsetX*Math.cos(yaw)+buriedZ*Math.sin(yaw);
        const exitZ=site.z-offsetX*Math.sin(yaw)+buriedZ*Math.cos(yaw);
        const connector=isBranch?branchConnector:barrelConnector;
        const newSource=connector(rig.material,terrainHeight(regionId,exitX,exitZ)-ground);
        if(rig.sourceMesh){rig.sourceMesh.removeFromParent();rig.sourceMesh.geometry.dispose();}
        rig.sourceMesh=newSource;rig.barrel.add(newSource);
        rig.barrel.position.set(site.x,ground,site.z);rig.barrel.rotation.y=yaw;
      }
      if(soilHeight&&rig.index!==index)rig.settle(index,soilHeight);
      rig.bed.position.set(BEDS[index][0],0,BEDS[index][1]);
      rig.lever.rotation.x=config.enabled?0:Math.PI*.5;
      rig.drops.sync(config.lastPulse,elapsed,config.enabled && config.lastPulse!==rig.ignorePulse,config.lastCells);
      rig.home=homeRegion;rig.site=site.id;rig.index=index;rig.turn=turn;rig.region=regionId;rig.stamp=config.lastPulse;
    },
    dispose(){if(disposed)return;disposed=true;remove();}
  };
}

export function createDripLine(gardenLayer,soilHeight){
  const main=createOutlet(gardenLayer,soilHeight,false),branch=createOutlet(gardenLayer,soilHeight,true);
  return {
    sync(network,homeRegion,elapsed,regionId='meadow'){
      main.sync(network,network?.siteId,homeRegion,elapsed,regionId);
      const outlet=network?.owned&&network.branch?.bed!==network.bed?network.branch:null;
      branch.sync(outlet,network?.siteId,homeRegion,elapsed,regionId);
    },
    dispose(){main.dispose();branch.dispose();}
  };
}
