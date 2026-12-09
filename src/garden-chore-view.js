import * as THREE from 'three';

const labels={
  'field-pick':'수확하기','field-sow':'씨앗 심기','sluice-lever':'수문 조절',
  'orchard-water':'뿌리에 물 주기','orchard-prune':'가지치기','orchard-harvest':'열매 따기',
  'orchard-plant':'묘목 심기',tie:'줄기 묶기',pollinate:'꽃가루 나누기',
};

// The player stands outside the trunk. Try both shoulders and sight along the
// working arm. A fruit centre can touch its own spur, so ignore the last 6 cm.
export function createGraftCamera(layer,player,target,root){
  const chest=player.clone();chest.y+=1.12;
  const focus=chest.clone().lerp(target,.53);
  const outward=player.clone().sub(root);outward.y=0;
  if(outward.lengthSq()<.0001)outward.set(0,0,1);
  outward.normalize();
  const eye=new THREE.Vector3(),offset=new THREE.Vector3(),dir=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const best=new THREE.Vector3(),ray=new THREE.Raycaster(),hits=[];
  const wood=layer.getObjectsByProperty('name','orchard-wood').filter(mesh=>mesh.visible);
  const right=target.clone().sub(player);right.set(right.z,0,-right.x).normalize();
  const samples=[target,target.clone().addScaledVector(right,.075),target.clone().addScaledVector(right,-.075),
    chest.clone().lerp(target,.46).addScaledVector(right,.12),chest.clone().lerp(target,.74)];
  const weights=[8,2,2,4,4];
  let lastAspect=0,lastFov=0;
  function obstruction(point){
    const distance=dir.subVectors(point,eye).length();
    ray.set(eye,dir.multiplyScalar(1/distance));ray.near=.02;ray.far=distance-.06;
    hits.length=0;ray.intersectObjects(wood,false,hits);return hits.length>0;
  }
  return camera=>{
    if(camera.aspect!==lastAspect||camera.fov!==lastFov){
      lastAspect=camera.aspect;lastFov=camera.fov;
      const tan=Math.tan(camera.fov*Math.PI/360),span=Math.hypot(player.x-target.x,player.z-target.z);
      const distance=Math.max(1.85,.91/tan,(span+.68)*.61/(tan*camera.aspect));
      let lowest=Infinity;
      for(const elevation of [.11,.28])for(const angle of [70,-70,50,-50,89,-89,30,-30,110,-110]){
        offset.copy(outward).applyAxisAngle(up,angle*Math.PI/180);
        eye.copy(focus).addScaledVector(offset,distance);eye.y+=distance*elevation;
        // Prefer seeing the working hand from its open side when both angles are clear.
        let score=(1-offset.dot(right))*.8+Math.abs(Math.abs(angle)-64)*.014+elevation*.3;
        for(let i=0;i<samples.length&&score<lowest;i++)if(obstruction(samples[i]))score+=weights[i];
        if(score<lowest){lowest=score;best.copy(eye);}
      }
    }
    camera.position.copy(best);camera.lookAt(focus);camera.updateMatrixWorld();return true;
  };
}

// A cropped copy of the frame already rendered. No second WebGL context,
// camera render or readPixels, including on high-DPI phones.
export function createWorkView() {
  const projected=new THREE.Vector3();
  let figure=null, picture=null, context=null, caption=null, owner=null, panelTitle='',ownerChanges=null;
  function open(kind,captionText=labels[kind],detail=false){
    const dialog=document.querySelector('#panel[open]');
    close();
    if(!dialog)return;
    owner=dialog;
    panelTitle=dialog.querySelector('h2')?.textContent??'';
    if(!figure){
      figure=document.createElement('figure');figure.className='garden-work-view';figure.setAttribute('aria-hidden','true');
      picture=document.createElement('canvas');
      caption=document.createElement('figcaption');figure.append(picture,caption);
      context=picture.getContext('2d',{alpha:false});
    }
    if(!context)return;
    // A black empty canvas must never cover a new notebook page while this
    // offscreen action is waiting for its first visible frame.
    figure.style.visibility='hidden';caption.textContent=captionText;dialog.append(figure);
    const heading=dialog.querySelector('h2');
    ownerChanges=new MutationObserver(()=>{
      if(!dialog.open||(heading?.textContent??'')!==panelTitle)close();
    });
    ownerChanges.observe(dialog,{attributes:true,attributeFilter:['open']});
    if(heading)ownerChanges.observe(heading,{subtree:true,childList:true,characterData:true});
    const viewport=document.documentElement.clientWidth,r=dialog.getBoundingClientRect();
    const focus=document.activeElement?.getBoundingClientRect();
    const side=Math.max(r.left,viewport-r.right);
    let w=side>=178?Math.min(detail?344:282,side-24):Math.min(detail?190:174,viewport*(detail ? .45 : .40)),left,top;
    const h=w*.625;
    const density=detail?Math.min(2,Math.max(1.5,window.devicePixelRatio||1)):Math.min(1.5,Math.max(1,window.devicePixelRatio||1));
    const pixelWidth=Math.round(w*density),pixelHeight=Math.round(h*density);
    if(picture.width!==pixelWidth)picture.width=pixelWidth;
    if(picture.height!==pixelHeight)picture.height=pixelHeight;
    context.imageSmoothingQuality=detail?'high':'low';
    if(side>=178){
      left=r.left>=viewport-r.right?r.left-w-12:r.right+12;
      top=Math.max(10,Math.min(innerHeight-h-12,focus?.height>0?focus.top+(focus.height-h)*.5:r.top+36));
    }else{
      // The control that triggered the work stays visible for a second action.
      left=Math.max(9,Math.min(viewport-w-9,r.right-w-9));
      const atBottom=focus&&focus.top+focus.height/2<innerHeight/2;
      top=atBottom?Math.min(innerHeight-h-9,r.bottom-h-8):Math.max(9,r.top+8);
      if(window.matchMedia('(pointer: coarse) and (orientation: landscape) and (max-height: 460px)').matches){
        const close=dialog.querySelector('[data-cmd="close"]')?.getBoundingClientRect();
        if(close&&top<close.bottom+8&&top+h>close.top-8)left=Math.max(9,Math.min(left,close.left-w-8));
      }
    }
    Object.assign(figure.style,{left:left+'px',top:top+'px',width:w+'px',height:h+'px'});
  }
  function paint(source,camera,points){
    if(!figure?.isConnected||!owner?.open||!context||!source.width||!source.height)return;
    if((owner.querySelector('h2')?.textContent??'')!==panelTitle){close();return;}
    const w=source.width,h=source.height,aspect=picture.width/picture.height;
    let x0=w,y0=h,x1=0,y1=0;
    for(const point of points){
      if(!point)continue;
      projected.copy(point).project(camera);
      if(projected.z < -1 || projected.z > 1)continue;
      const x=(projected.x*.5+.5)*w,y=(.5-projected.y*.5)*h;
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    if(x0>x1||y0>y1)return;
    const sh=Math.min(h,w/aspect,Math.max(56,(x1-x0)*1.39/aspect,(y1-y0)*1.23));
    const sw=sh*aspect,sx=Math.max(0,Math.min(w-sw,(x0+x1-sw)*.5)),sy=Math.max(0,Math.min(h-sh,(y0+y1-sh)*.5));
    context.drawImage(source,sx,sy,sw,sh,0,0,picture.width,picture.height);
    figure.style.visibility='visible';
  }
  function close(){ownerChanges?.disconnect();ownerChanges=null;figure?.remove();owner=null;}
  return {open,paint,close};
}
