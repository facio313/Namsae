import {ACESFilmicToneMapping, Box3, BufferGeometry, Color, DirectionalLight, FogExp2, HemisphereLight,
  LineSegments, LineBasicMaterial, MathUtils, Mesh, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Raycaster,
  Scene, Vector2, Vector3, WebGLRenderer} from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {makeOrganShears} from './plant-organ-shears.js';
import {createOrganOccluders} from './plant-organ-sight.js';
import {createPlantOrganMesh} from './plant-organ-mesh.js';
import {regionalLight,scannedMaterial} from './surface-maps.js';
import {firstGardenArt} from './garden-art-readiness.js';

const clamp=MathUtils.clamp, TAU=2*Math.PI;
const vec=()=>new Vector3();

function organOf(object) {
  while(object){
    if(object.userData.organ)return object.userData.organ.id;
    if(object.userData.supportId)return object.userData.supportId;
    object=object.parent;
  }
  return null;
}

function contactFraction(hit,group) {
  const g=hit.object.geometry,attr=g.attributes.organFraction,face=hit.face;
  if(attr&&face){
    const bary=hit.barycoord;
    if(bary)return attr.getX(face.a)*bary.x+attr.getX(face.b)*bary.y+attr.getX(face.c)*bary.z;
    return (attr.getX(face.a)+attr.getX(face.b)+attr.getX(face.c))/3;
  }
  const {organ,pointAt}=group.userData;
  let best=organ.retained,min=Infinity;
  for(let i=0;i<=60;i++){
    const t=i/60*organ.retained,dist=pointAt(t).distanceToSquared(hit.point);
    if(dist<min){min=dist;best=t;}
  }
  return best;
}

export function createOrganViewport(canvas,{onSelect,onZoom}={}) {
  const renderer = new WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=PCFShadowMap;
  renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=.91;
  const scene=new Scene(),camera=new PerspectiveCamera(34,1,.001,80),caster=new Raycaster(),uv=new Vector2();
  scene.background=new Color(0x444b35);scene.fog=new FogExp2(0x555e45,.12);
  scene.add(new HemisphereLight(0xf2f7dc,0x948063,.87));
  const sun=new DirectionalLight(0xffecc6,2.15),rim=new DirectionalLight(0xd4e9fc,.94);
  sun.position.set(-2.1,3.4,1.8);rim.position.set(1.9,1.5,-2.3);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-1.75,right:1.75,top:1.75,bottom:-1.75,near:.2,far:10});
  sun.shadow.normalBias=.00032;sun.shadow.bias=-.000065;scene.add(sun,rim);
  const soilMat=scannedMaterial('exposed-earth',{relief:.62,roughness:.97,color:0xb7a991});
  const soilGeometry=new PlaneGeometry(30,30);
  const soilUv=soilGeometry.attributes.uv;
  for(let i=0;i<soilUv.count;i++)soilUv.setXY(i,soilUv.getX(i)*29.3+.343,soilUv.getY(i)*29.3+.194);
  const soil=new Mesh(soilGeometry,soilMat);soil.rotation.x=-Math.PI/2;soil.position.y=-.011;soil.receiveShadow=true;scene.add(soil);
  const composer=new EffectComposer(renderer),basePass=new RenderPass(scene,camera);
  const lens=new BokehPass(scene,camera,{focus:1,aperture:.022,maxblur:.014}),outputPass=new OutputPass();
  composer.addPass(basePass);composer.addPass(lens);composer.addPass(outputPass);
  let tree=null,model=null,selected=null,aimed=null,disposed=false,scheduled=0,line=null;
  const shears=makeOrganShears();scene.add(shears.tool);
  let snipping=0;
  let whole=1,distance=1,yaw=.75,pitch=.39,width=1,height=1,glLost=false;
  const target=vec(), bounds=new Box3(),size=vec();
  const pointers=new Map();
  let gesture=null,pinch=0;

  let hideOccluders;
  function clearSight(){
    if(!tree)return;
    for(const item of tree.children)item.visible=true;
    if(!aimed)return;
    const part=tree.userData.organMeshes.get(aimed);
    if(!part)return;
    const {organ,pointAt,frame,radiusAt,stub,sectionAt}=part.userData;
    const span=organ.retained||stub, at=organ.cut?span:span*.54;
    const samples=[target,pointAt(at*.93)];
    if(organ.kind==='leaf'&&sectionAt&&span>.14){
      for(const t of (organ.cut?[span*.68,span*.99]:[span*.31,span*.52,span*.79])){
        for(const line of sectionAt(t))for(const u of [.12,.5,.88])
          samples.push(line[Math.round((line.length-1)*u)]);
      }
    }else{
      const {across}=frame(at);
      samples.push(pointAt(at).addScaledVector(across,radiusAt(at)*.64),pointAt(at*.72));
    }
    hideOccluders??=createOrganOccluders(tree,organOf);
    const eye=camera.position;
    for(const sample of samples){
      const direction=sample.clone().sub(eye),length=direction.length();
      caster.set(eye,direction.normalize());caster.near=camera.near;caster.far=length-Math.max(.00002,length*.0003);
      hideOccluders(caster,aimed);
    }
    caster.far=Infinity;
  }
  function draw(){
    scheduled=0;if(disposed||glLost||!tree)return;
    const dir=new Vector3(Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw));
    camera.position.copy(target).addScaledVector(dir,distance);
    camera.near=Math.max(.00007,distance*.0008);camera.far=Math.max(30,distance+16);
    camera.updateProjectionMatrix();camera.lookAt(target);camera.updateMatrixWorld();clearSight();
    // Keep the focal plane on the selected tissue; background soil, crowns and fruit
    // retain their spatial context and soften with their actual distance from that plane.
    lens.uniforms.focus.value=distance;lens.uniforms.aperture.value=(aimed?.041:.023)/Math.max(distance,.022);
    lens.uniforms.aspect.value=camera.aspect;
    if(snipping){
      const phase=Math.min(1,(performance.now()-snipping)/240);
      shears.closure(1-Math.sin(Math.min(1,phase*1.4)*Math.PI*.5));
      if(phase===1){snipping=0;shears.tool.visible=false;}else invalidate();
    }
    composer.render();
  }
  function invalidate(){if(!disposed&&!scheduled)scheduled=requestAnimationFrame(draw);}
  function resize(){
    const rect=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
    if(width===w&&height===h)return;
    width=w;height=h;camera.aspect=w/h;renderer.setSize(w,h,false);composer.setSize(w,h);
    if(tree&&!aimed)focus(null);else invalidate();
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  regionalLight('meadow').then(texture=>{
    if(disposed)return;
    scene.environment=texture;scene.environmentIntensity=.47;scene.background=texture;
    scene.backgroundBlurriness=.55;scene.backgroundIntensity=.44;scene.backgroundRotation.y=1.71;invalidate();
  },()=>{if(!disposed)invalidate();});
  const ready=()=>invalidate();
  window.addEventListener('garden-surface-ready',ready);

  function clearLine(){
    if(!snipping)shears.tool.visible=false;
    if(!line)return;
    line.removeFromParent();line.geometry.dispose();line.material.dispose();line=null;
  }
  function set(next,id){
    if(disposed||!next)return;
    if(id!==selected)clearLine();
    selected=id;
    if(model===next)return;
    const first=!tree||model.seed!==next.seed;
    const oldPart=aimed&&tree?.userData.organMeshes.get(aimed);
    const oldAnchor=oldPart?anchor(oldPart):null;
    clearLine();tree?.userData.dispose();
    hideOccluders=null;model=next;tree=createPlantOrganMesh(model);scene.add(tree);tree.updateMatrixWorld(true);
    bounds.setFromObject(tree);bounds.getSize(size);
    if(first){yaw=.75;pitch=.40;focus(null);}
    else if(aimed&&!tree.userData.organMeshes.has(aimed))focus(null);
    else if(oldAnchor)target.add(anchor(tree.userData.organMeshes.get(aimed)).sub(oldAnchor));
    firstGardenArt().then(invalidate);invalidate();
  }
  function aimAlong(direction){
    direction.normalize();pitch=clamp(Math.asin(clamp(direction.y,-1,1)),-1.45,1.52);
    yaw=Math.atan2(direction.x,direction.z);
  }
  function fitRadius(diameter,fill){
    return Math.max(.001,diameter/(2*Math.tan(MathUtils.degToRad(camera.fov)/2)*Math.min(1,camera.aspect)*fill));
  }
  function anchor(part){
    const {organ,stub,pointAt}=part.userData;
    return pointAt(organ.cut?Math.max(stub,organ.retained):.54);
  }
  function focus(id){
    if(!tree)return;
    const part=tree.userData.organMeshes.get(id);
    aimed=part?id:null;
    if(!part){
      bounds.getCenter(target);
      whole=fitRadius(Math.max(size.y,Math.hypot(size.x,size.z)*.79),.79);
      distance=whole;yaw=.75;pitch=.40;
    }else{
      const {organ,pointAt,frame,radiusAt,stub}=part.userData;
      const fraction=organ.cut?Math.max(stub,organ.retained):.54;
      target.copy(pointAt(fraction));
      const {normal,d,across}=frame(fraction);
      let direction,span;
      if(organ.cut){
        const leafBody=organ.kind==='leaf'&&organ.retained>.13;
        direction=d.clone().multiplyScalar(leafBody?.59:.93).addScaledVector(normal,leafBody?1:.36).addScaledVector(across,.11);
        span=leafBody ? Math.max(organ.width*1.35,organ.length*.32) : Math.max(radiusAt(fraction)*5.1,organ.length*.045);
      }else if(organ.kind==='leaf'){
        direction=normal.clone().addScaledVector(d,.29).addScaledVector(across,.22);
        span=Math.max(organ.length*.94,organ.width*1.2);
      }else{
        direction=across.clone().addScaledVector(normal,.46).addScaledVector(d,.23);
        if(direction.y<.16)direction.y=.16;
        span=Math.max(organ.length,organ.width*4.5);
      }
      aimAlong(direction);distance=fitRadius(span,.83);
    }
    onZoom?.(whole/distance);invalidate();
  }
  function zoomBy(factor){
    if(!Number.isFinite(factor)||factor<=0||!tree)return;
    distance=clamp(distance/factor,Math.min(.0045,whole/140),Math.max(whole*1.7,1.6));
    onZoom?.(whole/distance);invalidate();
  }
  function orbit(dx,dy){yaw+=dx;pitch=clamp(pitch+dy,-1.4,1.52);invalidate();}
  function previewCut(id,fraction){
    clearLine();
    const part=tree?.userData.organMeshes.get(id);
    if(!part||!Number.isFinite(fraction)){invalidate();return;}
    const {organ,frame,pointAt,radiusAt,sectionAt}=part.userData;
    const t=clamp(fraction,0,organ.retained),points=[],{across,normal}=frame(t),p=pointAt(t);
    const leaf=organ.kind==='leaf'&&t>.105;
    if(leaf&&sectionAt){
      const lines=sectionAt(t);
      // A compound leaf may have several blades crossing this transverse plane.
      for(const samples of lines)for(let i=0;i<samples.length-1;i++)points.push(samples[i],samples[i+1]);
    }
    if(!points.length){
      const r=radiusAt(t)*1.16;
      for(let k=0;k<48;k++)for(const theta of [TAU*k/48,TAU*(k+1)/48])
        points.push(p.clone().addScaledVector(across,Math.cos(theta)*r).addScaledVector(normal,Math.sin(theta)*r));
    }
    const contact=points[0],towards=(points.length>2?points[Math.floor(points.length*.47)]:p).clone().sub(contact);
    if(towards.lengthSq()<1e-12)towards.copy(across);
    const toolScale=clamp(organ.width*.31,distance*.032,distance*.084);
    snipping=0;shears.place(contact,towards,normal,toolScale);
    const g=new BufferGeometry().setFromPoints(points),m=new LineBasicMaterial({color:0xffd287,depthTest:false,toneMapped:false});
    line=new LineSegments(g,m);line.renderOrder=5;scene.add(line);invalidate();
  }
  function choose(x,y){
    if(!tree)return;
    const rect=canvas.getBoundingClientRect();
    uv.set((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height);
    caster.setFromCamera(uv,camera);
    const first=caster.intersectObject(tree,true).find(hit=>{
      for(let o=hit.object;o;o=o.parent)if(!o.visible)return false;
      return true;
    });
    if(!first)return;
    const id=organOf(first.object),part=tree.userData.organMeshes.get(id);
    if(part)onSelect?.(id,{fraction:clamp(contactFraction(first,part),0,part.userData.organ.retained),point:first.point.clone()});
  }
  const point=e=>new Vector2(e.clientX,e.clientY);
  const separation=()=>{const [a,b]=pointers.values();return b?a.distanceTo(b):0;};
  function down(e) {
    if(e.button!==0&&e.pointerType==='mouse')return;
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,point(e));
    if(pointers.size===1)gesture={start:point(e),moved:false};
    else{gesture.moved=true;pinch=separation();}
  }
  function move(e) {
    const last=pointers.get(e.pointerId);if(!last)return;
    const next=point(e);pointers.set(e.pointerId,next);
    if(pointers.size>1){const value=separation();if(pinch>0)zoomBy(value/pinch);pinch=value;return;}
    if(next.distanceTo(gesture.start)>4)gesture.moved=true;
    if(gesture.moved)orbit((last.x-next.x)*.008,(next.y-last.y)*.007);
  }
  function up(e){
    if(!pointers.has(e.pointerId))return;
    if(e.type==='pointerup'&&pointers.size===1&&!gesture.moved)choose(e.clientX,e.clientY);
    pointers.delete(e.pointerId);if(!pointers.size)gesture=null;
  }
  function wheel(e){e.preventDefault();zoomBy(Math.exp(-clamp(e.deltaY,-150,150)*.0037));}
  function lost(e){e.preventDefault();glLost=true;}
  function restored(){glLost=false;invalidate();}
  const events={pointerdown:down,pointermove:move,pointerup:up,pointercancel:up,lostpointercapture:up,
    webglcontextlost:lost,webglcontextrestored:restored,wheel};
  for(const [name,fn]of Object.entries(events))canvas.addEventListener(name,fn,{passive:false});
  function snip(){
    if(!shears.tool.visible||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    snipping=performance.now();invalidate();
  }
  return {set,focus,zoomBy,orbit,previewCut,snip,dispose(){
    disposed=true;cancelAnimationFrame(scheduled);observer.disconnect();window.removeEventListener('garden-surface-ready',ready);
    for(const [name,fn]of Object.entries(events))canvas.removeEventListener(name,fn);
    clearLine();shears.dispose();tree?.userData.dispose();soilGeometry.dispose();soilMat.dispose();sun.shadow.dispose();
    lens.dispose();outputPass.dispose();basePass.dispose();composer.dispose();renderer.dispose();renderer.forceContextLoss();
  }};
}
