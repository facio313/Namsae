import * as THREE from 'three';

const span=78,bankHeight=14,columns=384,rows=64;
const bark=new THREE.Color('#55493c');
const moss=new THREE.Color('#69785c');
function texture(data,w,h){
  const result=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.UnsignedByteType);
  result.colorSpace=THREE.LinearSRGBColorSpace;
  result.minFilter=THREE.LinearMipmapLinearFilter;result.magFilter=THREE.LinearFilter;
  result.generateMipmaps=true;result.needsUpdate=true;return result;
}

// At the scale of a moving ripple only the bank profile, its lit side and its
// gaps are resolved. Bake those profiles from the garden's actual tree roots.
// The two banks occupy separate atlas rows and leave the open sky transparent.
function banks(channel,trees,palette){
  const pixels=new Uint8Array(columns*rows*2*4),tones=palette.trees.map(c=>new THREE.Color(c));
  const sorted=trees.slice().sort((a,b)=>Math.abs(b.z-channel.centre(b.x))-Math.abs(a.z-channel.centre(a.x)));
  const levelAt=channel.waterAt??(()=>channel.level);
  function paint(i,j,c,light,alpha=1){
    const n=4*(j*columns+i);pixels[n]=Math.min(255,c.r*light*255);pixels[n+1]=Math.min(255,c.g*light*255);pixels[n+2]=Math.min(255,c.b*light*255);pixels[n+3]=Math.round(alpha*255);
  }
  for(const side of [-1,1]){
    const offset=side<0?0:rows;
    for(let i=0;i<columns;i++){
      const x=(i+.5)/columns*span-span/2,z=channel.centre(x)+side*(channel.width(x)+2.1);
      const top=Math.ceil((channel.height(x,z)-levelAt(x))*rows/bankHeight);
      for(let j=0;j<Math.min(rows,top);j++)paint(i,j+offset,moss,.58+.18*j/Math.max(1,top));
    }
    for(const tree of sorted){
      if(side*(tree.z-channel.centre(tree.x))<0)continue;
      const h=tree.h;if(h<.35)continue;
      const base=channel.height(tree.x,tree.z)-levelAt(tree.x),depth=Math.abs(tree.z-channel.centre(tree.x));
      const rx=h*(tree.pine?.25:.36),cx=(tree.x/span+.5)*columns,seed=tree.x*.76+tree.z*.91;
      const minX=Math.max(0,Math.floor(cx-rx*columns/span-1)),maxX=Math.min(columns-1,Math.ceil(cx+rx*columns/span+1));
      for(let i=minX;i<=maxX;i++)for(let j=Math.max(0,Math.floor(base*rows/bankHeight));j<Math.min(rows,Math.ceil((base+h*1.06)*rows/bankHeight));j++){
        const x=((i+.5-cx)*span/columns)/rx,y=((j+.5)*bankHeight/rows-base)/h;
        const wiggle=Math.sin(seed+x*8+y*11)*.073+Math.cos(seed*1.7+y*22-x*9)*.045;
        const edge=tree.pine?(1-y)*1.49*(.80+.16*Math.cos((y+seed*.13)*34)):Math.sqrt(Math.max(0,1-((y-.70)/.32)**2));
        const crown=y>(tree.pine?.27:.37)&&Math.abs(x)<edge+wiggle;
        if(!crown&&Math.abs(x)>.071)continue;
        const shade=.63+.25*y+.08*Math.sin(x*3+y*6+seed),tone=tones[Math.min(tones.length-1,Math.max(0,Math.floor((.4+.45*y+.16*x)*tones.length)))];
        paint(i,j+offset,crown?tone:bark,shade,Math.max(.72,1-depth*.006));
      }
    }
  }
  return texture(pixels,columns,rows*2);
}

const BW=144,BH=52;
const gardenBridge={width:8,height:2.8,bottom:-.78,halfThickness:1.24};
const allowed=new Set(['scenery-timber','scenery-masonry','scenery-box','scenery-round','scenery-limb','scenery-rock']);
function bridgeSilhouettes(group,channel){
  const pixels=new Uint8Array(BW*BH*2*4),depth=new Float32Array(BW*BH*2).fill(-Infinity);
  const at=new THREE.Vector3(),matrix=new THREE.Matrix4(),ink=new THREE.Color();
  const cx=channel.bridgeX,cz=channel.centre(cx),frame=channel.bridgeFrame??gardenBridge;
  const arch=group.getObjectByName(channel.trail?'trail-masonry-arch':'이슬골의 석조 홍예교');
  const pts=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  function triangle(a,b,c,colour){
    const cross=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    if(Math.abs(cross)<.028)return;
    const minU=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),maxU=Math.min(BW-1,Math.ceil(Math.max(a.x,b.x,c.x)));
    const minV=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),maxV=Math.min(BH-1,Math.ceil(Math.max(a.y,b.y,c.y)));
    for(let j=minV;j<=maxV;j++)for(let i=minU;i<=maxU;i++){
      const u=i+.5-a.x,v=j+.5-a.y;
      const s=(u*(c.y-a.y)-v*(c.x-a.x))/cross,t=((b.x-a.x)*v-(b.y-a.y)*u)/cross;
      if(s<0||t<0||s+t>1)continue;
      const x=a.z+(b.z-a.z)*s+(c.z-a.z)*t;
      for(const sign of [-1,1]){
        const at=i+(j+(sign<0?0:BH))*BW;if(sign*x<=depth[at])continue;
        depth[at]=sign*x;
        const k=at*4;pixels[k]=Math.min(255,colour.r*255);pixels[k+1]=Math.min(255,colour.g*255);pixels[k+2]=Math.min(255,colour.b*255);pixels[k+3]=255;
      }
    }
  }
  function project(geometry,transform,instanceTint){
    const pos=geometry.attributes.position,index=geometry.index,col=geometry.attributes.color;
    const total=index?index.count:pos.count;
    for(let i=0;i<total;i+=3){
      ink.copy(instanceTint);
      for(let k=0;k<3;k++){
        const p=pts[k],ii=index?index.getX(i+k):i+k;
        p.fromBufferAttribute(pos,ii).applyMatrix4(transform);
        const x=p.x-cx;p.set(((p.z-cz)/frame.width+.5)*BW,(p.y-frame.bottom)/frame.height*BH,x);
        if(col&&k===0)ink.setRGB(col.getX(ii),col.getY(ii),col.getZ(ii));
      }
      triangle(pts[0],pts[1],pts[2],ink);
    }
  }
  group.updateWorldMatrix(true,true);
  const white=new THREE.Color(0xffffff),colour=new THREE.Color();
  if(arch){arch.traverse(o=>{if(o.isMesh)project(o.geometry,o.matrixWorld,white);});}
  if(!arch||channel.trail)group.traverse(o=>{
    if(!o.isInstancedMesh||!allowed.has(o.name))return;
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,matrix);matrix.premultiply(o.matrixWorld);at.setFromMatrixPosition(matrix);
      if(channel.trail){
        if(Math.abs(at.x-cx)>frame.halfThickness+.35||Math.abs(at.z-cz)>frame.width*.53||at.y<frame.bottom-.9||at.y>frame.bottom+frame.height+.18)continue;
      }else if(Math.abs(at.x-cx)>1.65||Math.abs(at.z-cz)>3.84||at.y<-1.35||at.y>1.58)continue;
      o.getColorAt(i,colour);project(o.geometry,matrix,colour);
    }
  });
  return texture(pixels,BW,BH*2);
}
// The trail stream has a slope, falls and a bent mouth. Encode surveyed
// cross-sections from the actual terrain, so both reflections and saved routes
// follow the same banks and water heights in either travel direction.
function trailSections(channel){
  const count=256,data=new Uint8Array(count*4);
  for(let i=0;i<count;i++){
    const x=((i+.5)/count-.5)*span,c=channel.centre(x),w=channel.width(x)+2.1;
    data[i*4]=Math.round((c-w+20)*255/40);
    data[i*4+1]=Math.round((c+w+20)*255/40);
    data[i*4+2]=Math.round((channel.waterAt(x)+5)*255/14);
    data[i*4+3]=255;
  }
  const map=new THREE.DataTexture(data,count,1);
  map.minFilter=map.magFilter=THREE.LinearFilter;map.needsUpdate=true;return map;
}
export function riverReflections(group,channel,trees,palette){
  const bank=banks(channel,trees,palette),bridge=bridgeSilhouettes(group,channel);
  const section=channel.trail?trailSections(channel):null;
  return {bank,bridge,section,dispose(){bank.dispose();bridge.dispose();section?.dispose();}};
}
