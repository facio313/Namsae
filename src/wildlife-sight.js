import * as THREE from 'three';

export const SIGHT_RANGE=5.4;
export const AIM_Y=.46;
export const aimRadius=(w,h)=>Math.max(38,Math.min(77,Math.min(w,h)*.115));
const projected=new THREE.Vector3();

export function candidatesFor(observations,camera,player,w,h,region,flowers=[]){
  if(w<=0||h<=0)return [];
  const radius=aimRadius(w,h),found=[];
  for(const o of observations){
    const distance=o.position.distanceTo(player);
    if(distance>SIGHT_RANGE)continue;
    projected.copy(o.position).project(camera);
    if(!Number.isFinite(projected.z)||projected.z < -1||projected.z > 1||Math.abs(projected.x)>1||Math.abs(projected.y)>1)continue;
    const x=(projected.x+1)*.5,y=(1-projected.y)*.5,offset=Math.hypot((x-.5)*w,(y-AIM_Y)*h);
    if(offset>radius)continue;
    let host=null;
    if(o.behavior==='visiting'&&o.flowerPosition){
      const p=o.flowerPosition;
      // Crop growth changes the height slightly from one simulation tick to
      // the next. An empty or replaced location must not be named as a visit.
      const flower=flowers.find(f=>Math.abs(f.x-p.x)<.012&&Math.abs(f.z-p.z)<.012&&Math.abs(f.y-p.y)<.10);
      if(flower?.flowerId)host={flowerId:flower.flowerId};
      else if(flower?.cropId)host={cropId:flower.cropId,varietyId:flower.varietyId};
      if(o.flowerHost&&host&&(o.flowerHost.cropId!==host.cropId||o.flowerHost.varietyId!==host.varietyId||o.flowerHost.flowerId!==host.flowerId))host=null;
    }
    found.push({...o,x,y,regionId:region,host,distance,score:offset/radius+distance*.009});
  }
  return found.sort((a,b)=>a.score-b.score);
}

// Run a colorless depth test against the frame the player actually saw. Day
// insects use their original body and both live wing instance matrices. The
// night query tests the luminous core of the actual point sprite. This also
// respects the holes in a trellis and the transparent greenhouse glazing.
function depthScene(){
  const scene=new THREE.Scene(),empty=new THREE.BufferGeometry(),matrix=new THREE.Matrix4();
  const solid=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const parts=Array.from({length:3},()=>{
    const o=new THREE.Mesh(empty,solid);o.matrixAutoUpdate=false;o.frustumCulled=false;scene.add(o);return o;
  });
  const pointGeo=new THREE.BufferGeometry();pointGeo.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0],3));
  const glow=new THREE.ShaderMaterial({colorWrite:false,depthWrite:false,
    vertexShader:'void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(89./-mv.z,2.,13.);}',
    fragmentShader:'void main(){if(length(gl_PointCoord-.5)>.19)discard;gl_FragColor=vec4(1.);}'});
  const core=new THREE.Points(pointGeo,glow);core.frustumCulled=false;scene.add(core);
  function prepare(o,ecology){
    core.visible=o.speciesId==='firefly';
    for(const part of parts)part.visible=false;
    if(core.visible){core.position.copy(o.position);return true;}
    const target=ecology.observationParts(o.id);
    if(!target||!target.meshes.length)return false;
    target.meshes.forEach((source,i)=>{
      const part=parts[i];if(!part||!source.visible||target.index>=source.count)return;
      source.getMatrixAt(target.index,matrix);part.matrix.multiplyMatrices(source.matrixWorld,matrix);
      part.matrixWorldNeedsUpdate=true;part.visible=true;part.geometry=source.geometry;
      if(solid.side!==source.material.side){solid.side=source.material.side;solid.needsUpdate=true;}
    });
    return parts.some(part=>part.visible);
  }
  function release(){for(const p of parts){p.visible=false;p.geometry=empty;}}
  return {scene,prepare,release,dispose(){release();empty.dispose();pointGeo.dispose();solid.dispose();glow.dispose();}};
}

export function createWildlifeSight(){
  let active=false,focus=null,probe=null,queryOwner=null,pending=null,request=null,next=0,unavailable=false,lastRegion='';
  const cache=new Map();
  function settle(sample){const old=request;request=null;old?.resolve(sample);}
  function releaseQuery(){
    if(queryOwner)queryOwner.gl.deleteQuery(queryOwner.query);
    queryOwner=null;pending=null;
  }
  function close(){
    active=false;focus=null;unavailable=false;next=0;lastRegion='';settle(null);cache.clear();
    releaseQuery();
    probe?.release();
  }
  function open(){close();active=true;}
  function confirm(){
    if(!active||!focus||request)return Promise.resolve(null);
    return new Promise(resolve=>{request={id:focus.id,resolve,at:performance.now()};next=0;});
  }
  function frame(renderer,camera,player,ecology,flowers,region,allowed){
    if(!active)return;
    if(!allowed||!ecology||(lastRegion&&lastRegion!==region)){close();return;}
    lastRegion=region;
    const now=performance.now(),gl=renderer.getContext(),canvas=renderer.domElement;
    if(queryOwner&&queryOwner.gl!==gl){releaseQuery();cache.clear();focus=null;settle(null);}
    if(typeof gl.createQuery!=='function'||gl.isContextLost()){releaseQuery();unavailable=true;focus=null;settle(null);return;}
    const items=candidatesFor(ecology.getObservations(),camera,player,canvas.clientWidth,canvas.clientHeight,region,flowers);
    if(request&&(now-request.at>850||!items.some(o=>o.id===request.id)))settle(null);
    if(pending&&gl.getQueryParameter(queryOwner.query,gl.QUERY_RESULT_AVAILABLE)){
      const p=pending;pending=null;
      const visible=Boolean(gl.getQueryParameter(queryOwner.query,gl.QUERY_RESULT));
      const current=items.find(o=>o.id===p.sample.id);
      cache.set(p.sample.id,{visible,at:now,eye:p.eye,rotation:p.rotation,position:p.sample.position});
      if(p.forRequest&&p.forRequest===request){
        const same=current&&current.behavior===p.sample.behavior&&current.position.distanceToSquared(p.sample.position)<.35**2&&
          camera.position.distanceToSquared(p.eye)<.50**2&&camera.quaternion.angleTo(p.rotation)<.07;
        settle(visible&&same?current:null);
      }
    }
    // Invalidate the label immediately on a large camera turn, approach or
    // departure. A button press always asks the GPU about a new frame.
    focus=items.find(o=>{
      const c=cache.get(o.id);return c?.visible&&now-c.at<365&&c.eye.distanceToSquared(camera.position)<.50**2&&
        c.rotation.angleTo(camera.quaternion)<.075&&c.position.distanceToSquared(o.position)<.47**2;
    })??null;
    if(pending||(!request&&now<next))return;
    const candidate=request?items.find(o=>o.id===request.id):items.find(o=>!cache.has(o.id)||now-cache.get(o.id).at>=125);
    if(!candidate)return;
    probe??=depthScene();if(!probe.prepare(candidate,ecology)){if(request)settle(null);return;}
    if(!queryOwner){
      const query=gl.createQuery();if(!query){unavailable=true;settle(null);return;}
      queryOwner={gl,query};
    }
    const autoClear=renderer.autoClear,autoReset=renderer.info.autoReset,shadow=renderer.shadowMap.autoUpdate;
    renderer.autoClear=false;renderer.info.autoReset=false;renderer.shadowMap.autoUpdate=false;
    try{
      gl.beginQuery(gl.ANY_SAMPLES_PASSED,queryOwner.query);
      try{renderer.render(probe.scene,camera);}finally{gl.endQuery(gl.ANY_SAMPLES_PASSED);}
      pending={sample:candidate,forRequest:request,eye:camera.position.clone(),rotation:camera.quaternion.clone()};
    }finally{
      renderer.autoClear=autoClear;renderer.info.autoReset=autoReset;renderer.shadowMap.autoUpdate=shadow;
      if(!pending)releaseQuery();
    }
    next=now+95;
  }
  return {open,close,confirm,frame,get active(){return active;},get focus(){return focus;},get unavailable(){return unavailable;},
    dispose(){close();probe?.dispose();probe=null;}};
}
