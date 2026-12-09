import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three';
import {needleSpray} from './woodland-needles.js';
import {seeded} from './world-geometry.js';

// One metre of a terminal branch, in a frame whose local Z follows the shoot.
// Each leaf has its own attachment, inclination, folded midrib and cupped margins.
const point=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const tau=Math.PI*2;
const up=point(0,1,0);
const plants={
  birch:{tiles:[0,0],length:.154,width:.36,shoots:6,nodes:5},
  oak:{tiles:[2,3],length:.188,width:.34,shoots:5,nodes:5},
  willow:{tiles:[4,5],length:.191,width:.066,shoots:5,nodes:6},
  laurel:{tiles:[6,7],length:.199,width:.235,shoots:5,nodes:5},
  shrub:{tiles:[8,9],length:.181,width:.228,shoots:5,nodes:5},
  fir:{tiles:[10,11],length:.208,width:.42,shoots:7,nodes:3},
  pine:{tiles:[12,13],length:.203,width:.299,shoots:6,nodes:3},
  larch:{tiles:[14,14],length:.102,width:.48,shoots:7,nodes:4}
};

export const shootKinds=Object.keys(plants);

export function woodlandShoot(kind,variant=0,medium=false,individualNeedles=false){
  const p=plants[kind],random=seeded(31903+shootKinds.indexOf(kind)*911+variant*6761);
  const needle=['fir','pine','larch'].includes(kind),arch=kind==='willow'?-.12:needle?.012:.055;
  const positions=[],normals=[],colors=[],uv=[],organs=[],indices=[],layerRanges=[[],[],[]];
  let firstIndex=0;
  function finishLayer(layer){layerRanges[layer].push([firstIndex,indices.length-firstIndex]);firstIndex=indices.length;}
  function vertex(at,normal,u,v,tile,organ,bending,hold,brightness=1){
    const i=positions.length/3;
    positions.push(at.x,at.y,at.z);normals.push(normal.x,normal.y,normal.z);
    colors.push(brightness*.988,brightness,brightness*.971);
    uv.push((tile%4+.011+.978*u)/4,(3-Math.floor(tile/4)+.011+.978*v)/4);
    organs.push(organ,bending,hold);return i;
  }
  function stem(nodes,radii,sides=4){
    const start=positions.length/3,dir=point(),cross=point(),second=point();
    if(medium){
      for(let row=0;row<nodes.length;row++){
        dir.subVectors(nodes[Math.min(row+1,nodes.length-1)],nodes[Math.max(0,row-1)]).normalize();
        cross.crossVectors(up,dir).normalize().multiplyScalar(radii[row]);
        for(const side of [-1,1])vertex(nodes[row].clone().addScaledVector(cross,side),up,.5,.5,15,0,0,1);
        if(row){const a=start+2*(row-1);indices.push(a,a+2,a+1,a+1,a+2,a+3);}
      }
      return;
    }
    for(let row=0;row<nodes.length;row++){
      dir.subVectors(nodes[Math.min(row+1,nodes.length-1)],nodes[Math.max(0,row-1)]).normalize();
      cross.crossVectors(Math.abs(dir.y)>.91?point(1,0,0):up,dir).normalize();second.crossVectors(dir,cross).normalize();
      for(let j=0;j<sides;j++){
        const a=tau*j/sides,normal=cross.clone().multiplyScalar(Math.cos(a)).addScaledVector(second,Math.sin(a));
        vertex(nodes[row].clone().addScaledVector(normal,radii[row]),normal,.5,.5,15,0,0,1);
        if(row>0){const prev=start+(row-1)*sides+j,next=start+(row-1)*sides+(j+1)%sides;indices.push(prev,next,prev+sides,next,next+sides,prev+sides);}
      }
    }
  }
  function leaf(at,heading,length,tilt,roll,tile,needlelet=false){
    const forward=point(Math.cos(heading),0,Math.sin(heading)),right=point(-forward.z,0,forward.x);
    const petiole=at.clone().addScaledVector(forward,length*(needlelet?.014:kind==='oak'?.062:.105));
    petiole.y+=length*(.038+.13*tilt);
    if(!needlelet&&!medium)stem([at,petiole],[length*.012,length*.008],3);
    const width=p.width*length*(.89+.23*random()),camber=(needlelet?.045:.12)*length;
    const curl=(random()-.5)*length*(needlelet?.065:.21),phase=random()*tau;
    const shade=.81+random()*.32,keep=random(),longFold=(kind==='larch'?.46:.13)+(needlelet?.09:.21)*random();
    if(needlelet&&individualNeedles){
      const detail=seeded(Math.round((at.x+3.)*14777+(at.z+2.)*37811+(heading+5.)*3271));
      needleSpray({kind,at,forward,right,length,tilt,roll,tile,shade,keep,random:detail,stem,vertex,indices});return;
    }
    const first=positions.length/3;
    const ts=medium?[0,.5,1]:[0,.38,.73,1];
    for(let j=0;j<ts.length;j++){
      const t=ts[j],sine=Math.sin(Math.PI*t),middle=(medium?at:petiole).clone().addScaledVector(forward,length*t);
      middle.addScaledVector(right,curl*t*t);
      middle.y+=length*tilt*t+camber*sine-(kind==='willow'?.19:needlelet?.006:.056)*length*t*t;
      // A bent surface has a local normal on each side. The tint and shadow
      // change continuously while looking around an individual leaf.
      const tangent=forward.clone().multiplyScalar(length).addScaledVector(right,2*curl*t);
      tangent.y=length*tilt+camber*Math.PI*Math.cos(Math.PI*t)-2*(kind==='willow'?.19:needlelet?.006:.056)*length*t;
      const sides=medium?(j===1?[0]:[-1,1]):[-1,0,1];
      for(const k of sides){
        const fold=longFold*(.39+.61*sine),bank=roll+Math.sin(phase+t*2.4)*.12;
        const pos=middle.clone().addScaledVector(right,width*k);
        pos.y+=width*(bank*k-Math.abs(k)*fold);
        if(k)pos.addScaledVector(forward,-width*.087*t*t);
        const across=right.clone();across.y=bank-k*fold;
        const normal=across.cross(tangent).normalize();if(normal.y<0)normal.negate();
        vertex(pos,normal,(k+1)/2,t,tile,needlelet?(kind==='larch'?2:3):kind==='laurel'?4:1,t*t,keep,shade*(.95+.055*t+.024*(1-Math.abs(k))*sine));
        if(!medium&&k<1&&j<ts.length-1){const a=first+j*3+k+1;indices.push(a,a+1,a+3,a+1,a+4,a+3);}
      }
    }
    if(medium)indices.push(first,first+1,first+2,first+1,first+4,first+2,first+4,first+3,first+2,first+3,first,first+2);
  }
  function node(chain,t){
    const scaled=Math.max(0,Math.min(chain.length-1,t*(chain.length-1))),i=Math.min(chain.length-2,Math.floor(scaled));
    return chain[i].clone().lerp(chain[i+1],scaled-i);
  }
  const hand=variant%2===0?1:-1,bow=(random()-.5)*.16;
  const leader=[point(),point(bow*.18,arch*.30,.27),point(bow+.015*hand,arch*.46,.54),point(bow*.55+.039*hand,arch*.8,.79),point(bow*.40+.081*hand,arch,1.0)];
  stem(leader,[.0108,.0085,.0061,.0041,.0016],5);finishLayer(1);
  if(kind==='willow'){
    // The soft current-year wand carries individual, alternate blades almost
    // to its tip. Its few side shoots do not form a flat, repeating frond.
    const laterals=variant===1?3:2;
    for(let i=0;i<laterals;i++){
      const side=(i%2?1:-1)*hand,t=.18+i*.21+.035*random(),start=node(leader,t);
      const run=.27+.18*random(),wing=side*(.14+.145*random());
      const middle=start.clone().add(point(wing*.55,-.019,run*.47));
      const end=start.clone().add(point(wing,-.075-.066*random(),run));
      const cane=[start,middle,end];stem(cane,[.0047,.0030,.00075],4);
      const heading=Math.atan2(run,wing);
      for(let j=0;j<7;j++){
        const phase=(j%2?1:-1)*(.67+.43*random()),along=.12+j*.126;
        leaf(node(cane,along),heading+phase,.119+.048*random(),-.32-.32*random(),side*(.19+.43*random()),p.tiles[j%2]);
      }
      finishLayer(side<0?0:2);
    }
    for(let j=0;j<16;j++){
      const along=.10+j*.058,side=(j%2?1:-1)*hand;
      const heading=Math.PI*.5+side*(.66+.44*random());
      leaf(node(leader,along),heading,.132+.055*random()-.021*along,-.27-.37*random(),
        side*(.22+.54*random()),p.tiles[j%2]);
    }
    finishLayer(1);
  }else{
  const sideCount=p.shoots;
  for(let i=0;i<sideCount;i++){
    const side=(i%2?-1:1)*hand,t=.12+.66*(i+.32*random())/sideCount,base=node(leader,t);
    const lateral=side*(.22+.17*Math.sin(Math.PI*t))*(.87+.21*random());
    const reach=(.15+.095*random())*(needle?.86:1);
    const y=(random()-.42)*.11+(kind==='willow'?-.09:0);
    const branch=[base,base.clone().add(point(lateral*.40,y*.25+.025,reach*.29)),
      base.clone().add(point(lateral*.81,y*.65+.023,reach*.57)),
      base.clone().add(point(lateral,y,reach))];
    stem(branch,[.0067,.0049,.0033,.0013],4);
    const direction=Math.atan2(reach,lateral);
    const count=p.nodes+(random()>.65?1:0);
    for(let j=0;j<count;j++){
      // Alternate leaves are offset along the axis; opposite-looking pairs do
      // not share the same insertion point or lie flat on one plane.
      const along=.14+(j+.40*random())*.77/count,seat=node(branch,along);
      const sideAngle=(j%2?1:-1)*(.53+.58*random()),heading=direction+sideAngle;
      const tilt=(needle?.06:kind==='willow'?-.40:-.10)+.42*(random()-.42)+.18*(1-along);
      const size=p.length*(.71+.39*random())*(.80+.2*Math.sin(Math.PI*along));
      leaf(seat,heading,size,tilt,(j%2?-1:1)*(.15+.68*random()),p.tiles[random()<.46?0:1],needle);
    }
    leaf(branch.at(-1),direction+(random()-.5)*.42,p.length*(.65+.19*random()),kind==='willow'?-.41:.16,.18*side,p.tiles[i%2],needle);
    finishLayer(side<0?0:2);
  }
  const count=needle?5:6;
  for(let i=0;i<count;i++){
    const t=.28+i*.13,heading=Math.PI*.5+(i%2?1:-1)*(.55+.32*random()),at=node(leader,t);
    leaf(at,heading,p.length*(.72+.18*random()),kind==='willow'?-.29:.14+(random()-.5)*.33,
      (i%2?1:-1)*(.26+.33*random()),p.tiles[i%2],needle);
  }
  finishLayer(1);
  }
  const geometry=new BufferGeometry();geometry.userData.layerRanges=layerRanges;
  for(const [name,values,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['uv',uv,2],['shootOrgan',organs,3]])geometry.setAttribute(name,new Float32BufferAttribute(values,size));
  geometry.setIndex(indices);geometry.computeBoundingSphere();return geometry;
}
