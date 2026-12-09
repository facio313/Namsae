import {BufferAttribute,Color} from 'three';
import {OrchardOrganForm} from './orchard-organ-surface.js';
import {gridNormals} from './botanical-leaves.js';
import {detailGrid} from './botanical-detail.js';
import {landscapeAtlas} from './landscape-atlas.js';
import margins from './art/orchard-leaf-margins.json' with {type:'json'};
import {NoColorSpace} from 'three';

const sheet=landscapeAtlas(new URL('./art/orchard-leaf-tissue.webp',import.meta.url),'orchard blade venation and pigment',4);
const ink=new Color(),sides=[-1,-.44,0,.44,1],smallSides=[-1,0,1];
const tissue={plum:'feather',apple:'velvet',satsuma:'wax'};

export class OrchardLeafForm extends OrchardOrganForm{
  constructor(){super();this.plates=[];}
  mesh(material,name){
    const mesh=super.mesh(material,name);
    if(!this.plates.length)return mesh;
    const uv=new Uint16Array(mesh.geometry.attributes.position.count*2);
    for(const {first,tile,coords}of this.plates){
      const x=tile%3*400+8.5,y=Math.floor(tile/3)*400+8.5;
      for(let i=0;i<coords.length;i+=2){
        uv[first*2+i]=Math.round(65535*(x+coords[i]*383)/1200);
        uv[first*2+i+1]=Math.round(65535*(1-(y+coords[i+1]*383)/800));
      }
    }
    mesh.geometry.setAttribute('orchardVeins',new BufferAttribute(uv,2,true));return mesh;
  }
}

export function orchardSkin(material){
  const compile=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
  material.defaultAttributeValues={...material.defaultAttributeValues,orchardVeins:[0,0]};
  material.onBeforeCompile=(s,renderer)=>{
    compile(s,renderer);
    if(typeof s.fragmentShader!=='string'||typeof s.vertexShader!=='string')return;
    const atlas=sheet();atlas.colorSpace=NoColorSpace;s.uniforms.orchardPlates={value:atlas};
    s.vertexShader='attribute vec2 orchardVeins;varying vec2 vOrchardVeins;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvOrchardVeins=orchardVeins;');
    s.fragmentShader='uniform sampler2D orchardPlates;varying vec2 vOrchardVeins;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 orchardStudy=vec3(0.);
        if(vOrchardVeins.x>0.0001)orchardStudy=texture2D(orchardPlates,vOrchardVeins).rgb-.5;
        diffuseColor.rgb*=exp2(orchardStudy.r*2.46)*vec3(1.+orchardStudy.b*.47,1.-orchardStudy.b*.16,1.-orchardStudy.b*.26);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(vOrchardVeins.x>0.0001){
          vec3 along=dFdx(-vViewPosition),across=dFdy(-vViewPosition);
          vec3 a=cross(across,normal),b=cross(normal,along);float det=dot(along,a);
          float height=.00047*orchardStudy.g;
          if(abs(det)>1e-12)normal=normalize(abs(det)*normal-sign(det)*(dFdx(height)*a+dFdy(height)*b));
        }`);
  };
  material.customProgramCacheKey=()=>key+'-orchard-photographs-v1';return material;
}

export function photographedBlade(form,at,angle,length,rise,tint,id,choice,curl){
  const second=id==='apple'?'apple-small':id==='plum'?'plum-small':'satsuma-bitten';
  const profile=margins[choice<(id==='satsuma'?.13:id==='plum'?.25:.39)?second:id];
  const graft=!form.detailPatches,rows=graft?(id==='apple'?10:9):id==='satsuma'?10:13;
  const across=!graft&&length>.169&&choice>.58?sides:smallSides,cols=across.length;
  const first=form.positions.length/3,ca=Math.cos(angle),sa=Math.sin(angle),coords=[],surface=[];
  const hand=Math.sin(angle*3.51+at.y*4.06)<0?-1:1;
  const roll=.44*Math.sin(angle*2.83+at.x*3.27)+.11*Math.cos(at.z*6.17);
  const width=length*profile.half*(id==='apple'?.89:id==='plum'?.94:1.);
  ink.set(tint);
  for(let j=0;j<=rows;j++){
    const t=j/rows,v=t*(profile.margin.length-1),index=Math.floor(v),fraction=v-index;
    const lower=profile.margin[index],upper=profile.margin[Math.min(index+1,profile.margin.length-1)];
    const bladeArch=(id==='satsuma'?.16:id==='apple'?.21:.154)*length*Math.sin(Math.PI*t);
    const tipDrop=length*(id==='plum'?.113:.058)*t*t*t,flute=Math.sin(Math.PI*t);
    for(const side of across){
      const mapped=side*hand,column=mapped<0?0:1;
      const shape=lower[column]*(1-fraction)+upper[column]*fraction;
      const tooth=id==='satsuma'?.010:id==='apple'?.047:.034;
      const lip=1+tooth*(j%2===0?-.44:1)*Math.abs(side)*flute;
      const span=side*shape*width*lip,cup=width*shape*(id==='satsuma'?.25:.18)*Math.abs(side)**1.63;
      const drift=curl*t*t+.035*length*Math.sin(t*4.+choice)*flute;
      const forward=t*length-.024*width*side*side*flute;
      const height=rise*t+bladeArch-tipDrop-cup+roll*span*(.36+.64*t)+.036*width*side*Math.sin(t*12.+choice*7.)*flute;
      form.positions.push(at.x+ca*forward-sa*(span+drift),at.y+height,at.z+sa*forward+ca*(span+drift));
      const tone=1+.046*(1-Math.abs(side))*flute+.023*t;
      form.colors.push(ink.r*tone,ink.g*tone,ink.b*tone);
      coords.push(.5+.5*mapped*shape*.977,t);surface.push(.5+.46*side*shape,t);
    }
  }
  gridNormals(form,first,rows,cols);
  for(let j=0;j<rows;j++)for(let k=0;k<cols-1;k++){
    const i=first+j*cols+k;form.indices.push(i,i+1,i+cols,i+1,i+cols+1,i+cols);
  }
  detailGrid(form,first,rows,cols,false,2);form.surface?.(first,tissue[id],surface);
  form.plates?.push({first,tile:profile.tile,coords});
}
