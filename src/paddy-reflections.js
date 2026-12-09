import {PADDY_MUD_TOP} from './rice-paddy-layout.js';
import {riceWaterContact} from './paddy-water-contact.js';
import * as THREE from 'three';

const angles=8,tile=48,height=64,width=tile*angles;
const span=1.12,top=1.36;
const columns=7,rows=4;

// Each little image is a projection of the real hill of rice. The shader
// places it at the same position, yaw and scale as its living counterpart.
function stamp(geometry,head,ripe,youth){
  const positions=geometry.attributes.position,colours=geometry.attributes.color,harvest=geometry.attributes.ripeColor;
  const anchors=geometry.attributes.headAnchor,young=geometry.attributes.youngOffset,index=geometry.index,projected=new Float32Array(positions.count*4);
  const sampleWidth=width*2,sampleHeight=height*2,pixels=new Uint8Array(sampleWidth*sampleHeight*2);
  const depth=new Float32Array(sampleWidth*sampleHeight).fill(-Infinity);
  const p=new THREE.Vector3(),base=new THREE.Vector3(),axis=new THREE.Vector3();
  for(let angle=0;angle<angles;angle++){
    const a=angle*Math.PI*2/angles,dx=Math.cos(a),dz=Math.sin(a);
    for(let i=0;i<positions.count;i++){
      p.fromBufferAttribute(positions,i);
      if(young)p.addScaledVector(base.fromBufferAttribute(young,i),youth);
      if(anchors?.getY(i)>0){
        base.fromBufferAttribute(anchors,i);
        const heading=anchors.getW(i);axis.set(-Math.sin(heading),0,Math.cos(heading));
        p.sub(base).applyAxisAngle(axis,.77*(1-ripe)).multiplyScalar(head).add(base);
      }
      const k=4*i,u=(-dz*p.x+dx*p.z)/span+.5,v=p.y/top;
      projected[k]=2*tile*(angle+u);projected[k+1]=2*height*v;projected[k+2]=-(dx*p.x+dz*p.z);
      const luminance=colours.getX(i)*.25+colours.getY(i)*.58+colours.getZ(i)*.17;
      const gold=harvest?harvest.getX(i)*.25+harvest.getY(i)*.58+harvest.getZ(i)*.17:luminance;
      projected[k+3]=Math.min(255,255*Math.sqrt(luminance+(gold-luminance)*ripe));
    }
    for(let j=0;j<index.count;j+=3){
      const a=4*index.getX(j),b=4*index.getX(j+1),c=4*index.getX(j+2),x=projected[a],y=projected[a+1];
      const bx=projected[b]-x,by=projected[b+1]-y,cx=projected[c]-x,cy=projected[c+1]-y,area=bx*cy-by*cx;
      if(Math.abs(area)<.016)continue;
      const loX=Math.max(angle*2*tile,Math.floor(x+Math.min(0,bx,cx))),hiX=Math.min((angle+1)*2*tile-1,Math.ceil(x+Math.max(0,bx,cx)));
      const loY=Math.max(0,Math.floor(y+Math.min(0,by,cy))),hiY=Math.min(sampleHeight-1,Math.ceil(y+Math.max(0,by,cy)));
      for(let v=loY;v<=hiY;v++)for(let u=loX;u<=hiX;u++){
        const xx=u+.5-x,yy=v+.5-y,s=(xx*cy-yy*cx)/area,t=(bx*yy-by*xx)/area;
        if(s<0||t<0||s+t>1)continue;
        const k=v*sampleWidth+u,z=projected[a+2]+s*(projected[b+2]-projected[a+2])+t*(projected[c+2]-projected[a+2]);
        if(z>depth[k]){depth[k]=z;pixels[2*k]=projected[a+3];pixels[2*k+1]=255;}
      }
    }
  }
  const rgba=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let light=0,coverage=0;
    for(let v=0;v<2;v++)for(let u=0;u<2;u++){
      const j=2*((y*2+v)*sampleWidth+x*2+u);light+=pixels[j];coverage+=pixels[j+1];
    }
    const k=4*(y*width+x);rgba[k]=coverage?light*255/coverage:0;rgba[k+1]=rgba[k];rgba[k+2]=rgba[k];rgba[k+3]=coverage/4;
  }
  return rgba;
}
function stampAtlas(stamps){
  const data=stamps.length===1?stamps[0]:new Uint8Array(width*height*4*stamps.length);
  if(stamps.length>1)stamps.forEach((bytes,i)=>data.set(bytes,i*width*height*4));
  const texture=new THREE.DataTexture(data,width,height*stamps.length,THREE.RGBAFormat);
  texture.name='수면에 비치는 실제 벼포기의 여덟 방향';texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}
export function paddyReflections(plot){
  const sites=Array.from({length:columns*rows},()=>new THREE.Vector4()),heights=new Float32Array(sites.length);
  const contact=riceWaterContact(),appearance=sites.map(()=>new THREE.Vector3());
  const uniforms={riceContact:{value:contact.texture},riceStamp:{value:null},riceFoot:{value:sites},riceLook:{value:appearance},riceGrowth:{value:0},riceBands:{value:1},
    spacing:{value:new THREE.Vector2((plot.width-.70)/columns,(plot.depth-.52)/rows)},aboveMud:{value:0},riceWaterline:{value:0}};
  let old=null,oldPhase='',oldAge=-1,oldTransforms=-1,stamps=new Map();
  const transform=new THREE.Matrix4();
  function sync(crop,row,surfaceY){
    uniforms.aboveMud.value=surfaceY-(plot.bedY+PADDY_MUD_TOP);
    uniforms.riceWaterline.value=crop?surfaceY-crop.parent.position.y:0;uniforms.riceGrowth.value=crop?.scale.y??0;
    if(crop&&(crop!==old||crop.transformVersion!==oldTransforms)){
      for(let i=0;i<crop.count;i++){
        crop.getMatrixAt(i,transform);const m=transform.elements;
        sites[i].set(m[12],m[14],Math.atan2(-m[2],m[0]),Math.hypot(m[0],m[2]));heights[i]=m[5];
      }
      oldTransforms=crop.transformVersion;
    }
    contact.sync(crop,uniforms.riceWaterline.value,heights);
    if(crop===old&&oldAge===crop?.ageVersion)return;
    old=crop;oldAge=crop?.ageVersion;
    if(!crop){stamps.clear();uniforms.riceStamp.value?.dispose();uniforms.riceStamp.value=null;oldPhase='';return;}
    const ages=sites.map((_,i)=>crop.traitsAt(i)),ordered=ages.map((t,i)=>i).sort((a,b)=>ages[a].age-ages[b].age);
    const ends=[ordered[0],ordered.at(-1)],phases=[];
    for(const i of ends){
      const g=crop.geometryAt(i),s=ages[i],head=Math.round(s.head*2)/2,gold=Math.round(s.gold*2)/2,young=Math.round(s.young*6)/6;
      const key=[g.id,head,gold,young].join('/');
      if(!phases.some(p=>p.key===key))phases.push({key,g,head,gold,young,age:s.age});
    }
    for(let i=0;i<ages.length;i++){
      const s=ages[i],g=crop.geometryAt(i);
      const band=phases.length>1&&(phases[0].g!==g||phases[1].g===g&&Math.abs(s.age-phases[1].age)<Math.abs(s.age-phases[0].age))?1:0;
      appearance[i].set(heights[i],s.gold,band);
    }
    const phase=phases.map(p=>p.key).join('|');
    if(phase===oldPhase)return;
    const next=new Map(phases.map(p=>[p.key,stamps.get(p.key)??stamp(p.g,p.head,p.gold,p.young)]));
    stamps=next;oldPhase=phase;uniforms.riceStamp.value?.dispose();
    uniforms.riceStamp.value=stampAtlas([...stamps.values()]);uniforms.riceBands.value=stamps.size;
  }
  return {uniforms,sync,dispose(){contact.dispose();uniforms.riceStamp.value?.dispose();uniforms.riceStamp.value=null;stamps.clear();old=null;}};
}
export const reflectedRice=`
  uniform sampler2D riceStamp;uniform vec4 riceFoot[28];uniform vec3 riceLook[28];
  uniform float riceGrowth,riceBands,aboveMud,riceWaterline;uniform vec2 spacing;
  vec4 reflectedHill(vec2 at,vec3 ray,float t,float rain){
    float horizontal=length(ray.xz);
    if(riceGrowth<=0.||horizontal<.10||ray.y<.003)return vec4(0.);
    vec2 d=ray.xz/horizontal,right=vec2(-d.y,d.x);
    bool alongX=abs(d.x)/spacing.x>abs(d.y)/spacing.y;
    vec2 middle=vec2(3.,1.5);
    float axis=alongX?d.x:d.y,stepLength=alongX?spacing.x:spacing.y,origin=alongX?at.x:at.y;
    float mid=alongX?middle.x:middle.y;
    float lane=floor(origin/stepLength+mid+.5);
    float firstHeight=ray.y/horizontal;
    vec4 image=vec4(0.);
    for(int n=0;n<4;n++){
      float row=lane+sign(axis)*float(n);
      float dist=((row-mid)*stepLength-origin)/axis;
      vec2 guess=at+d*dist;
      ivec2 cell=ivec2(floor(guess/spacing+middle+.5));
      if(alongX)cell.x=int(row);else cell.y=int(row);
      if(cell.x<0||cell.x>=7||cell.y<0||cell.y>=4)continue;
      int i=cell.y*7+cell.x;vec4 foot=riceFoot[i];vec2 toFoot=foot.xy-at;
      float longitudinal=dot(toFoot,d);
      if(longitudinal<-.028)continue;
      float h=(riceWaterline+max(0.,longitudinal)*firstHeight)/(1.36*riceLook[i].x*riceGrowth);
      if(h<=0.||h>=1.)continue;
      float off=-dot(toFoot,right);
      off+=sin(t*1.57+foot.x*.92+foot.y*.74)*h*h*.012*(1.+rain);
      float u=.5+off/(1.12*foot.w);
      if(u<.01||u>.99)continue;
      float angle=mod(atan(d.y,d.x)+foot.z+6.2831853,6.2831853);
      float face=mod(floor(angle*1.2732395+.5),8.);
      vec4 plant=texture2D(riceStamp,vec2((face+u)/8.,(riceLook[i].z+h)/riceBands),.38);
      vec3 tint=mix(vec3(.082,.134,.056),vec3(.29,.248,.093),riceLook[i].y);
      vec3 rgb=tint*(.51+plant.r*1.13);
      float a=plant.a*(1.-image.a);
      image.rgb+=rgb*a;image.a+=a;
    }
    return image;
  }
`;
