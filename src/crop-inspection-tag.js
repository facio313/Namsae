import {gardenText,afterGardenFonts} from './garden-lettering.js';
import {CanvasTexture,LinearFilter,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,Vector3} from 'three';
import {CROPS,SOIL_RULES,varietyLabel} from './farm.js';

export const NEAR_BED_DISTANCE=3.15;

export function fieldCultivar(cell){
  const variety=CROPS[cell?.cropId]?.varieties[cell?.varietyId??'standard'];
  if(!variety)return null;
  const dry=cell.moisture<=SOIL_RULES.minGrowingMoisture;
  const state=cell.growth>=1?'수확 가능':dry?'물 필요':'자라는 중';
  return {name:variety.name,type:varietyLabel(variety.id),state};
}

const width=152,height=55;
const nameFont='700 17px '+gardenText,detailFont='500 13px '+gardenText;
// Reserve the actual controls, including the touch stick and the short title
// after arrival. The HUD layout is unchanged for most camera frames.
export function inspectionSpace(canvas,hud){
  const controls=hud.querySelectorAll('.hud-register,.topbar,.mini-map,.touchpad,.hud-field-work button,.field-subject,.pocket-detail,.hotbar,.carried');
  let area,obstacles=[],until=0;
  return (x,y,w,h)=>{
    const now=performance.now();
    if(!area||now>=until||canvas.clientWidth!==area.width||canvas.clientHeight!==area.height){
      area=canvas.getBoundingClientRect();
      const floating=hud.querySelectorAll('.hud-utilities[open] .top-actions,#toast.show');
      obstacles=Array.from([...controls,...floating],el=>el.getBoundingClientRect()).filter(b=>b.width&&b.height);
      until=now+130;
    }
    const centre=area.left+(1+x)*area.width*.5,bottom=area.top+(1-y)*area.height*.5;
    const left=centre-w*.5-4,right=centre+w*.5+4,top=bottom-h-4;
    return left>=area.left&&right<=area.right&&top>=area.top&&bottom<=area.bottom&&
      !obstacles.some(b=>left<b.right&&right>b.left&&top<b.bottom&&bottom>b.top);
  };
}
function paint(canvas,tag){
  const g=canvas.getContext('2d');
  g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,width,height);
  const subtitle=tag.type.replace(' 품종','')+' · '+tag.state;
  g.translate(width/2,0);
  g.font=nameFont;
  const nameWidth=g.measureText(tag.name).width;
  g.font=detailFont;
  const half=Math.min(width/2-2,Math.max(nameWidth,g.measureText(subtitle).width)/2+9);
  const left=-half,right=half;
  g.fillStyle='#f8f6ef';g.strokeStyle='#566455';g.lineWidth=1.3;
  g.beginPath();g.moveTo(left+5,2);g.lineTo(right-5,2);g.quadraticCurveTo(right,2,right,7);
  g.lineTo(right,38);g.quadraticCurveTo(right,43,right-5,43);g.lineTo(4,43);
  g.lineTo(0,48);g.lineTo(-4,43);g.lineTo(left+5,43);g.quadraticCurveTo(left,43,left,38);
  g.lineTo(left,7);g.quadraticCurveTo(left,2,left+5,2);g.closePath();g.fill();g.stroke();
  g.beginPath();g.moveTo(0,48);g.lineTo(0,53);g.stroke();
  g.fillStyle='#273c2c';g.textAlign='center';g.textBaseline='middle';
  g.font=nameFont;g.fillText(tag.name,0,14,2*half-10);
  g.fillStyle=tag.state==='물 필요'?'#7e482d':'#455547';
  g.font=detailFont;g.fillText(subtitle,0,33,2*half-10);
  return half*2;
}

// The tag is painted only when its named variety or care state changes. Its
// mesh participates in the normal depth test, so solid leaves and scenery occlude it.
export function createCropInspectionTag(parent,space=null,changed=()=>{}){
  const anchor=new Vector3(),eye=new Vector3(),leaf=new Vector3();
  let mesh=null,canvas=null,paintedName='',paintedType='',paintedState='',paintedWidth=width;
  let lastShape=null,lastWilt=-1,tipIndex=0,visible=false;
  function setVisible(value){
    if(mesh)mesh.visible=value;
    if(visible!==value){visible=value;changed(value);}
  }
  function hide(){
    setVisible(false);
  }
  function dispose(){
    if(!mesh)return;
    mesh.removeFromParent();mesh.material.map.dispose();mesh.material.dispose();mesh.geometry.dispose();
    mesh=null;canvas=null;lastShape=null;paintedName='';paintedState='';hide();
  }
  function update(tag,plant,gardener,camera,viewHeight,withLesson=false){
    if(!tag||!plant||Math.hypot(plant.position.x-gardener.x,plant.position.z-gardener.z)>NEAR_BED_DISTANCE){hide();return;}
    // The lesson already identifies its plant with the clay garden marker.
    if(withLesson){hide();return;}
    const body=plant.children[0],shape=body.geometry,wilt=body.morphTargetInfluences?.[0]??0;
    if(shape!==lastShape||Math.abs(wilt-lastWilt)>.065){
      let highest=-Infinity;
      for(let i=0;i<shape.attributes.position.count;i++){
        body.getVertexPosition(i,leaf);
        if(leaf.y>highest){highest=leaf.y;tipIndex=i;}
      }
      lastShape=shape;lastWilt=wilt;
    }
    body.getVertexPosition(tipIndex,anchor);body.localToWorld(anchor);anchor.y+=.025;
    showAt(tag,anchor,camera,viewHeight);
  }
  function showAt(tag,at,camera,viewHeight,layer=parent){
    if(!tag||!at){hide();return;}
    const depth=-eye.copy(at).applyMatrix4(camera.matrixWorldInverse).z;
    if(depth<=camera.near||viewHeight<=0){hide();return;}
    if(!mesh){
      canvas=document.createElement('canvas');canvas.width=width*2;canvas.height=height*2;
      const texture=new CanvasTexture(canvas);texture.colorSpace=SRGBColorSpace;texture.minFilter=LinearFilter;texture.generateMipmaps=false;
      const material=new MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false});
      mesh=new Mesh(new PlaneGeometry(1,1).translate(0,.5,0),material);
      mesh.name='밭 관찰 품종표';mesh.raycast=()=>{};
      afterGardenFonts(()=>{
        if(paintedName){
          paintedWidth=paint(canvas,{name:paintedName,type:paintedType,state:paintedState});
          texture.needsUpdate=true;
        }
      },texture);
    }
    if(mesh.parent!==layer)layer.add(mesh);
    if(tag.name!==paintedName||tag.type!==paintedType||tag.state!==paintedState){
      paintedWidth=paint(canvas,tag);mesh.material.map.needsUpdate=true;paintedName=tag.name;paintedType=tag.type;paintedState=tag.state;
    }
    const actual=2*depth/(camera.projectionMatrix.elements[5]*viewHeight),metresPerPixel=Math.min(.020,actual);
    eye.copy(at).project(camera);
    if(space&&!space(eye.x,eye.y,paintedWidth*metresPerPixel/actual,height*metresPerPixel/actual)){hide();return;}
    mesh.scale.set(width*metresPerPixel,height*metresPerPixel,1);
    mesh.position.copy(at);mesh.quaternion.copy(camera.quaternion);setVisible(true);
  }
  return {update,showAt,hide,dispose,get visible(){return !!mesh?.visible;}};
}
