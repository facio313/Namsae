import * as THREE from 'three';
import {outdoorSuns} from './garden-air.js';
import {terrainHeight} from './world-terrain.js';

// The elevated winter garden overlooks the same highland the player walked
// through. A face per frame keeps a change of weather from drawing the valley
// six times in a single frame. A complete panorama replaces the previous one.
export const HALL_OUTLOOK_YAW=.43;

export function conservatoryOutlook(scene,fallback){
  const targets=[0,1].map(()=>new THREE.WebGLCubeRenderTarget(384,{
    minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false,depthBuffer:true
  }));
  for(const t of targets){t.texture.colorSpace=THREE.LinearSRGBColorSpace;t.texture.name='구름재의 실제 유리온실 전망';}
  const rig=new THREE.CubeCamera(.60,185,targets[0]),point=new THREE.Vector3();
  const x=-1.20,z=-13.30;rig.position.set(x,terrainHeight('highland',x,z)+3.38,z);rig.rotation.y=HALL_OUTLOOK_YAW;
  let displayed=-1,face=0,done='',pending='',owner=null,capturedShadow=null;
  return {
    render(renderer,garden,conditions,prepare,light){
      const clock=(conditions.hour??12)*60+(conditions.minute??0),width=light?256:640;
      const key=[conditions.day,conditions.seasonId,conditions.weatherId,Math.floor(clock/36),width].join('/');
      if(renderer!==owner){owner=renderer;done='';pending='';displayed=-1;fallback.visible=true;scene.background=new THREE.Color('#a4b8b0');}
      if(key===done)return;
      if(pending!==key){pending=key;face=0;}
      const i=displayed===0?1:0,target=targets[i];target.setSize(width,width);
      if(rig.coordinateSystem!==renderer.coordinateSystem){
        rig.coordinateSystem=renderer.coordinateSystem;rig.updateCoordinateSystem();
      }
      const cam=rig.children[face];
      // All six faces share this eye and instant. Lighting, wind, precipitation
      // and the sun's depth image stay aligned across the panorama's seams.
      if(face===0){
        rig.updateMatrixWorld(true);cam.getWorldPosition(point);prepare(cam,point);
      }
      const shadow=outdoorSuns.get(garden)?.shadow,auto=shadow?.autoUpdate;
      if(face>0&&shadow?.map&&shadow.map===capturedShadow)shadow.autoUpdate=false;
      const before=renderer.getRenderTarget(),beforeFace=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
      try{renderer.setRenderTarget(target,face);renderer.render(garden,cam);}
      finally{if(shadow)shadow.autoUpdate=auto;renderer.setRenderTarget(before,beforeFace,level);}
      capturedShadow=shadow?.map;
      if(++face===6){displayed=i;scene.background=target.texture;fallback.visible=false;done=key;}
    },
    dispose(){for(const t of targets)t.dispose();}
  };
}
