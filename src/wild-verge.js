import {oxRowAt} from './ox-plough-layout.js';
import {pressedGrassGLSL} from './grass-pressure.js';
import * as THREE from 'three';
import {landscapeAtlas} from './landscape-atlas.js';
import {TAU,clamp} from './world-geometry.js';

const image = new URL('./art/verge-plants.webp',import.meta.url);
const atlas=landscapeAtlas(image,'flowering verge',2);

// Each spray is two quads wide. Corners shared by neighbouring triangles
// have identical wind, colour and root data, so upload each vertex once.
function indexSprays(geometry,rows){
  const vertexCount=geometry.attributes.position.count,verticesPerSpray=3*(rows+1);
  const sprays=vertexCount/verticesPerSpray,indicesPerSpray=12*rows;
  const fullCount=sprays*indicesPerSpray,lightCount=Math.ceil(sprays/2)*indicesPerSpray;
  const Index=vertexCount>65535?Uint32Array:Uint16Array;
  const indices=new Index(fullCount+lightCount);
  let write=0,light=fullCount;
  for(let spray=0;spray<sprays;spray++){
    const first=write,base=spray*verticesPerSpray;
    for(let row=0;row<rows;row++)for(let col=0;col<2;col++){
      const a=base+row*3+col;
      indices[write++]=a;indices[write++]=a+1;indices[write++]=a+4;
      indices[write++]=a;indices[write++]=a+4;indices[write++]=a+3;
    }
    if(spray%2===0){indices.copyWithin(light,first,write);light+=indicesPerSpray;}
  }
  // Store both draw lists in one buffer. Changing quality only moves the
  // draw range, preserving the triangle order and avoiding GPU re-uploads.
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  geometry.setDrawRange(0,fullCount);
  return on=>geometry.setDrawRange(on?fullCount:0,on?lightCount:fullCount);
}

export class VergePlants {
  constructor(texture=atlas(),dry=false,grassOnly=false){
    this.texture=texture;this.dry=dry;this.grassOnly=grassOnly;
    this.pos=[];this.uv=[];this.shade=[];this.normal=[];
  }
  tuft(x,y,z,h,w,yaw,tile,tone,lean=.08,tint=null) {
    const tx=(tile%2)*.5,ty=(1-Math.floor(tile/2))*.5,mirror=Math.sin(x*1.49+z*2.17)>.22;
    // Two fixed, gently folded fronds intersect around the same articulated root.
    // The second spray is shorter and leaned away from the first to soften a cross.
    for(let layer=0;layer<2;layer++){
      const a=yaw+layer*1.87,dx=Math.cos(a),dz=Math.sin(a);
      const tall=h*(layer?.80:1),wide=w*(layer?.81:1);
      for(let v=0;v<=1;v++)for(let col=0;col<=2;col++){
        const u=col/2,side=(u-.5)*2,fold=(1-Math.abs(side))*.19*wide;
        const across=wide*side*(.88+.12*v),bend=wide*lean*v+(layer?-.19:.16)*h*v;
        this.pos.push(x+dx*across-dz*(fold+bend),y+tall*v,z+dz*across+dx*(fold+bend));
        this.uv.push(tx+.006+.488*(mirror?1-u:u),ty+.006+.488*v);
        this.shade.push(tone*(v?1:.66)*(tint?.[0]??1),tone*(v?1.04:.71)*(tint?.[1]??1),tone*(v?.94:.63)*(tint?.[2]??1));
        this.normal.push(dx*side*.20,.95,dz*side*.20);
      }
    }
  }
  finish(group) {
    if(!this.pos.length)return ()=>{};
    const g=new THREE.BufferGeometry();
    for(const [key,a,n] of [['position',this.pos,3],['normal',this.normal,3],['color',this.shade,3],['uv',this.uv,2]]){
      g.setAttribute(key,new THREE.Float32BufferAttribute(a,n));a.length=0;
    }
    if(this.fanRoots){
      g.setAttribute('fanRoot',new THREE.Float32BufferAttribute(this.fanRoots,3));this.fanRoots.length=0;
    }
    g.computeBoundingSphere();
    const mat=new THREE.MeshLambertMaterial({map:this.texture,alphaTest:.33,side:THREE.DoubleSide,vertexColors:true});
    const t={value:0},weather={value:1},season={value:0};
    const finish={weatherSnow:{value:0},weatherWet:{value:0},weatherRain:{value:0},weatherTime:{value:0},weatherSky:{value:new THREE.Color()}};
    mat.userData.weather=finish;
    mat.onBeforeCompile=s=>{
      s.uniforms.tuftTime=t;s.uniforms.tuftWind=weather;s.uniforms.vergeSeason=season;Object.assign(s.uniforms,finish);
      s.vertexShader='varying float tuftHeight;uniform float tuftTime;uniform float tuftWind;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        tuftHeight=fract(2.*uv.y);float w=tuftHeight*tuftHeight*tuftWind;
        transformed.x+=w*(.026*sin(position.x*.85+position.z*.37+tuftTime*1.45)+.011*sin(position.z*.64-tuftTime*1.89));
        transformed.z+=w*.013*sin(position.x*.62+tuftTime*1.03);
      `);
      if(this.pressure){
        Object.assign(s.uniforms,this.pressure.uniforms);
        s.vertexShader='attribute vec3 fanRoot;\n'+pressedGrassGLSL+s.vertexShader.replace('#include <project_vertex>',`
          vec3 stepBend=grassImpression(fanRoot.xy);
          float flex=fanRoot.z*tuftHeight*tuftHeight;
          transformed.xz+=stepBend.xy*flex*.36;transformed.y-=stepBend.z*flex*.46;
          #include <project_vertex>`);
      }
      s.fragmentShader='varying float tuftHeight;uniform float vergeSeason,weatherWet,weatherSnow;\n'+s.fragmentShader
        .replace('#include <map_fragment>',`#include <map_fragment>
          float grass=${this.dry||this.grassOnly?'1.':'step(vMapUv.x,.5)*step(.5,vMapUv.y)'};
          float green=smoothstep(.0,.058,diffuseColor.g-max(diffuseColor.r*.89,diffuseColor.b*.89));
          float lum=dot(diffuseColor.rgb,vec3(.24,.65,.11));
          ${this.dry?`float silk=step(vMapUv.x,.5)*step(.5,vMapUv.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lum*1.29,lum*.83,lum*.40),silk*.78);`:''}
          if(vergeSeason>.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lum*1.27,lum*.99,lum*.61),green*(vergeSeason>1.5?.85:.38));
          diffuseColor.rgb*=1.-.15*weatherWet;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.74,.76),weatherSnow*.70*smoothstep(.08,.77,tuftHeight));
          if(vergeSeason>1.5)diffuseColor.a*=max(grass,max(1.-smoothstep(.32,.68,tuftHeight),green*.87));
        `).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
    };
    mat.customProgramCacheKey=()=>'wild-verge-fronds-v2-'+(this.dry?'sward':this.grassOnly?'turf':'flowers');
    const mesh=new THREE.Mesh(g,mat);mesh.name='verge-sprays';mesh.receiveShadow=true;
    mesh.userData.setSceneryLight=indexSprays(g,this.fanRoots?2:1);
    mesh.userData.setCanopySeason=id=>{season.value=id==='winter'?2:id==='autumn'?1:0;};
    group.add(mesh);
    return(time,c)=>{t.value=time;weather.value=c==='snow'?.56:c==='rain'?1.46:1;};
  }
}

export function addGardenVerge(group,region,r,usable,ground,path,bank) {
  const paint=new VergePlants(),flower=region==='meadow'?1:region==='coast'?2:3;
  let patches=0;
  for(let i=0;i<2100&&patches<164;i++){
    const x=(r()-.5)*44,z=(r()-.5)*40,d=path(x,z),river=bank(x,z);
    if(d<1.15||!usable(x,z))continue;
    const pasture=.5+.26*Math.sin(x*.47+z*.24)+.25*Math.cos(x*.35-z*.75);
    const nearPath=d<3.45,wet=river<3.1;
    if(!nearPath&&!wet&&r()>.28*pasture)continue;
    const open=clamp(pasture*.81+.14),tall=.27+.28*r()+(wet?.12:0);
    const flowering=nearPath&&r()<.27+pasture*.12;
    const count=2+Math.floor(r()*4.6),spread=.20+r()*.49,angle=r()*TAU;
    for(let j=0;j<count;j++){
      const a=angle+j*2.399+r()*.52,rad=Math.sqrt(r())*spread,xx=x+Math.cos(a)*rad,zz=z+Math.sin(a)*rad;
      if(!usable(xx,zz)||path(xx,zz)<.92)continue;
      const tile=flowering&&j%3!==0?flower:0,h=tall*(.67+r()*.58)*(tile===flower&&region==='coast'?.73:1);
      const w=h*(tile===0?.40:tile===1?.43:tile===2?.40:.38)*(.83+.25*r());
      const shade=.85+.19*open+.11*r();
      if(region!=='highland'||oxRowAt(xx,zz,.17)===null)paint.tuft(xx,ground(xx,zz)-.016,zz,h,w,a,tile,shade,region==='coast'?.35:.12);
    }
    patches++;
  }
  return paint.finish(group);
}
