import * as THREE from 'three';

// Intersect the rock itself with mean sea level. Opposing sides of a peninsula
// and the outside and inside of a real sea arch each get their own waterline.
export function volcanicSurfLine(root,rock,level){
  const p=rock.attributes.position,lines=[],points=new Map();
  function node(x,z){
    const key=Math.round(x*1000)+','+Math.round(z*1000);
    if(!points.has(key))points.set(key,{x,z,nx:0,nz:0});
    return points.get(key);
  }
  for(let i=0;i<p.count;i+=3){
    const a=p.getY(i),b=p.getY(i+1),c=p.getY(i+2);
    if(Math.min(a,b,c)>=level||Math.max(a,b,c)<=level)continue;
    const cuts=[];
    for(let j=0;j<3;j++){
      const ia=i+j,ib=i+(j+1)%3,ya=p.getY(ia),yb=p.getY(ib);
      if((ya<level)===(yb<level))continue;
      const t=(level-ya)/(yb-ya);
      cuts.push(node(p.getX(ia)+(p.getX(ib)-p.getX(ia))*t,p.getZ(ia)+(p.getZ(ib)-p.getZ(ia))*t));
    }
    if(cuts.length!==2||cuts[0]===cuts[1])continue;
    const [A,B]=cuts,dx=B.x-A.x,dz=B.z-A.z,len=Math.hypot(dx,dz);
    if(len<.004)continue;
    let nx=dz/len,nz=-dx/len;
    const underwater=a<level?i:b<level?i+1:i+2;
    if(nx*(p.getX(underwater)-A.x)+nz*(p.getZ(underwater)-A.z)<0){nx=-nx;nz=-nz;}
    for(const pt of cuts){pt.nx+=nx;pt.nz+=nz;}
    lines.push([A,B]);
  }
  const position=[],edge=[],index=[];
  for(const pt of points.values()){
    const l=Math.hypot(pt.nx,pt.nz)||1,nx=pt.nx/l,nz=pt.nz/l;
    const jag=.51+.27*Math.sin(pt.x*.75+pt.z*.49)+.15*Math.cos(pt.x*1.38-pt.z*.74);
    pt.index=position.length/3;
    for(const [offset,v] of [[-.11,0],[.035+jag*.12,.37],[.15+jag*.38,1]]){
      position.push(pt.x+nx*offset,level+.032,pt.z+nz*offset);edge.push(v);
    }
  }
  for(const [A,B] of lines)for(let j=0;j<2;j++){
    const a=A.index+j,b=B.index+j;
    index.push(a,b,a+1,b,b+1,a+1);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('washEdge',new THREE.Float32BufferAttribute(edge,1));g.setIndex(index);g.computeBoundingSphere();
  const time={value:0},light={value:1},storm={value:0};
  const material=new THREE.MeshBasicMaterial({color:'#c5cfc9',transparent:true,depthWrite:false,side:THREE.DoubleSide});
  material.forceSinglePass=true;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{swellTime:time,seaDay:light,squall:storm});
    shader.vertexShader='attribute float washEdge;varying float edge;varying vec2 reef;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n edge=washEdge;reef=position.xz;');
    shader.fragmentShader='uniform float swellTime,seaDay,squall;varying float edge;varying vec2 reef;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float comb=.54+.22*sin(reef.x*1.60+reef.y*.92-swellTime*.88)+.18*cos(reef.y*2.20-reef.x*.73+swellTime*.65);
        float rake=.50+.50*cos(reef.y*3.62-reef.x*1.72-edge*2.7-swellTime*.61);
        float run=.27+.20*sin(swellTime*.87+reef.x*.41+reef.y*.25);
        float rim=(1.-smoothstep(.03,.38,abs(edge-run)))*(.29+.51*rake);
        diffuseColor.a=smoothstep(.17-.13*squall,.79,comb)*(rim+.16*(1.-smoothstep(.11,.92,edge)))*.71;
        diffuseColor.rgb*=.19+.81*seaDay;
      `);
  };
  const mesh=new THREE.Mesh(g,material);mesh.name='먼 화산 해안의 파도 거품';mesh.renderOrder=1;root.add(mesh);
  return (t,weather,day)=>{time.value=t;storm.value=weather==='rain'?1:0;light.value=day;};
}
