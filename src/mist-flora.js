import * as THREE from 'three';
import {ForestFronds,forestFrondCrown,forestLeafMotion} from './forest-fronds.js';
import {WoodlandSprigs} from './woodland-sprigs.js';
import {shootFrame} from './woodland-shoot-cloud.js';
import {distantLeaves,shootCell} from './woodland-distant.js';
import {Triangles,TAU,seeded,pick} from './world-geometry.js';
import {MIST_THICKETS,MIST_FERNS,MIST_STONES,MIST_BEDS,MIST_STATIONS,mistEarthHeight,mistBasinRadius,mistBankDistance,mistPathDistance} from './mist-layout.js';

const culms=['#777e4b','#87915b','#879054','#9a995e','#7d8950','#7e8c5a'];
function leaf(t,x,y,z,a,length,width,dy,color,tip){
  const dx=Math.cos(a),dz=Math.sin(a),middle=[x+dx*length*.47,y+dy*.53+width*.21,z+dz*length*.47];
  const base=[x,y,z],end=[x+dx*length,y+dy,z+dz*length],wide=[-dz*width,-width*.29,dx*width];
  t.tri(base,[middle[0]+wide[0],middle[1]+wide[1],middle[2]+wide[2]],end,color,color,tip);
  t.tri(base,end,[middle[0]-wide[0],middle[1]+wide[1]*.7,middle[2]-wide[2]],color,tip,color);
}
function shoot(t,x,y,z,x2,y2,z2,w,color){
  const len=Math.hypot(x2-x,z2-z)||1,dx=-(z2-z)/len*w,dz=(x2-x)/len*w;
  t.tri([x+dx,y,z+dz],[x-dx,y,z-dz],[x2-dx*.56,y2,z2-dz*.56],color);
  t.tri([x+dx,y,z+dz],[x2-dx*.56,y2,z2-dz*.56],[x2+dx*.56,y2,z2+dz*.56],color);
}
function instancedLeaves(root,template,instances,wind,name){
  if(!instances.length){template.geometry.dispose();template.material.dispose();return;}
  const mesh=new THREE.InstancedMesh(template.geometry,template.material,instances.length);
  mesh.name='outer-canopy-leaves';mesh.userData.botanicalName=name;
  const canopy=name==='큰 나무고사리 우산';mesh.castShadow=canopy;mesh.receiveShadow=true;
  mesh.userData.setSceneryLight=light=>{template.userData.setSceneryLight(light);mesh.castShadow=canopy&&!light;};
  const o=new THREE.Object3D(),tint=new THREE.Color();
  instances.forEach(([x,y,z,a,s,hue],i)=>{
    o.position.set(x,y,z);o.rotation.set(0,a,0);o.scale.setScalar(s);o.updateMatrix();
    mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,tint.setRGB(hue*.97,hue,hue*.955));
  });
  const depth=forestLeafMotion(mesh.material,wind,true);
  mesh.customDepthMaterial=depth;
  mesh.computeBoundingSphere();root.add(mesh);
}

function floorCover(fronds,stems){
  const r=seeded(875401);
  let drawn=0;
  for(let i=0;i<1500&&drawn<174;i++){
    const x=(r()-.5)*35,z=(r()-.5)*37,d=mistBankDistance(x,z),path=mistPathDistance(x,z);
    if(d<.22||path<.72||mistBasinRadius(x,z)>.96||MIST_BEDS.some(b=>Math.abs(b.x-x)<2.0&&Math.abs(b.z-z)<1.37))continue;
    if(d>2.2&&path>2.2&&r()<.76)continue;
    const y=mistEarthHeight(x,z)+.01,a=r()*TAU;drawn++;
    for(let j=0;j<3;j++){
      const reach=.20+.17*r(),lift=.10+.11*r();
      fronds.add([x,y,z],a+j*2.399,reach,lift,.09+.12*r(),reach*(.40+.10*r()),.042*r(),drawn%3?3:0,.73+.24*r(),2);
    }
    if(d<1.35&&drawn%5===0){
      const yy=y+.24;shoot(stems,x,y,z,x+.034,yy,z+.027,.008,'#6d8752');
      for(let j=0;j<5;j++)leaf(stems,x+.034,yy,z+.027,j*TAU/5,.058,.024,.017,'#c8c997','#edddb3');
    }
    if(path<1.7)leaf(stems,x+.14,y+.012,z-.07,a,.12+r()*.12,.035,-.006,'#8a7750','#9b8d64');
  }
}
function stands(root,r,gallery){
  const stems=new Triangles(),leaves=new ForestFronds();
  const all=[...MIST_THICKETS];
  for(const [x,z] of [[-18,1],[-18,-9],[-15,-17],[-10,-20],[7.7,-17],[16,-12],[18,-3],[17,3],[-15,13],[13,14],[14,18],[-15,18]]){
    all.push([x,z,.97+r()*.65]);
  }
  for(const [cx,cz,rad] of all){
    const distant=mistBasinRadius(cx,cz)>.89;
    const num=(distant?4:5)+Math.floor(3*r());
    for(let k=0;k<num;k++){
      const ang=TAU*k/num+(r()-.5)*.58,radius=rad*(.18+.65*r());
      const x=cx+Math.cos(ang)*radius,z=cz+Math.sin(ang)*radius,y=mistEarthHeight(x,z)-.04;
      const h=3.2+r()*3.5,thick=.051+.052*r(),dx=Math.cos(ang)*(.34+.81*r()),dz=Math.sin(ang)*(.34+.81*r());
      const bend=.11*Math.sin(ang*3.+x);
      const at=t=>[x+dx*t*t-dz*bend*Math.sin(t*Math.PI),y+h*t,z+dz*t*t+dx*bend*Math.sin(t*Math.PI)];
      const tint=pick(culms,r),nodes=(distant?5:6)+Math.floor(r()*3),baseAngle=r()*TAU,N=distant?4:6;
      let old=null;
      for(let n=0;n<=nodes;n++){
        const t=n/nodes;
        const rows=n===0?[[0,1]]:n===nodes?[[t,.48]]:(distant?[[t-.006,1.], [t+.006,1.13]]:[[t-.006,1.02],[t+.005,1.16],[t+.012,.99]]);
        for(const [f,w] of rows){
          const p=at(f),rr=thick*(1-.39*f)*w,ring=[];
          for(let j=0;j<N;j++){const a=baseAngle+j/N*TAU;ring.push([p[0]+rr*Math.cos(a),p[1],p[2]+rr*Math.sin(a)]);}
          if(old)for(let j=0;j<N;j++){const q=(j+1)%N,col=w>1.04?'#b3ae7b':tint;stems.tri(old[j],ring[j],ring[q],col);stems.tri(old[j],ring[q],old[q],col);}
          old=ring;
        }
        // A young culm sheds a dry sheath one node at a time. Narrow,
        // peeling points sit directly against the green stem.
        if(!distant&&n>0&&n<4&&(k+n)%3===1){
          const turn=baseAngle+n*2.14,rr=thick*(1.-.39*t),base=at(t+.004);
          const q=(a,lift,flare)=>[base[0]+Math.cos(a)*rr*flare,base[1]+lift,base[2]+Math.sin(a)*rr*flare];
          const A=q(turn-.96,0,1.17),B=q(turn,0,1.21),C=q(turn+.94,0,1.17);
          const tip=q(turn+.2,h*.063,1.82),ridge=q(turn+.08,h*.030,1.30);
          stems.tri(A,ridge,B,'#968458','#a7966e','#ac996e');stems.tri(B,ridge,C,'#ac996e','#a7966e','#8d835e');
          stems.tri(A,tip,ridge,'#988b68','#c4b184','#ac996e');stems.tri(ridge,tip,C,'#ac996e','#c4b184','#877e58');
        }
        if(n<Math.ceil(nodes*.47))continue;
        for(let j=0;j<(n%2?1:2);j++){
          const p=at(t),a=ang+n*1.77+j*2.18+(r()-.5)*.65,reach=.37+.52*r(),cx=Math.cos(a),cz=Math.sin(a);
          const p1=[p[0]+cx*reach*.62,p[1]+.24+.13*r(),p[2]+cz*reach*.62],end=[p[0]+cx*reach,p1[1]+.11,p[2]+cz*reach];
          shoot(stems,...p,...p1,.015,'#747f50');shoot(stems,...p1,...end,.011,'#798353');
          const length=.64+.34*r();
          leaves.add(p1,a,length,.115,-.13-.22*r(),length*(.30+.10*r()),(r()-.5)*.19,1,.77+.24*r(),distant?2:3);
        }
      }
    }
  }
  const bamboo=stems.positions.length/3;
  floorCover(leaves,stems);
  const woodStart=stems.positions.length/3;
  backdropTrees(stems,gallery);
  const culmMesh=stems.mesh(root,{name:'마디가 불룩한 대숲',double:false,cast:true});
  const types=new Int8Array(culmMesh.geometry.attributes.position.count);
  types.fill(1,0,bamboo);types.fill(-1,woodStart);culmMesh.geometry.setAttribute('culmSurface',new THREE.BufferAttribute(types,1));
  culmMesh.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float culmSurface;varying float onCulm;varying vec3 bambooPoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n onCulm=culmSurface;bambooPoint=position;');
    shader.fragmentShader='varying vec3 bambooPoint;varying float onCulm;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 p=bambooPoint;float rib=p.x*137.+p.z*91.+.75*sin(p.y*3.1+p.x*7.7);
        float line=(.55*sin(rib)+.31*sin(rib*1.68+2.*p.z))*(1.-smoothstep(.37,1.48,fwidth(rib)));
        float age=sin(p.y*3.85+p.x*7.9)*sin(p.z*8.3+.20*p.y);
        float bamboo=max(onCulm,0.),bark=max(-onCulm,0.);
        diffuseColor.rgb*=1.+bamboo*(.108*line+.046*age);
        diffuseColor.rgb+=bamboo*vec3(.010,.020,.006)*max(0.,age);
        float groove=sin((p.x*.78+p.z*.62)*41.+2.9*sin(p.y*.45+p.x*2.6));
        float patina=sin(p.x*2.+.54*p.y)*cos(p.z*1.4-.36*p.y);
        diffuseColor.rgb*=1.+bark*(.055*groove+.10*patina);
        diffuseColor.rgb+=bark*vec3(.003,.010,.007)*max(0.,patina);`);
  };culmMesh.material.customProgramCacheKey=()=>'mist-bamboo-fibres-v1';
  return leaves;
}

function banksAndLedges(root,leaves,rosettes,ledges,wind){
  const r=seeded(632011);
  // Curved straps make a separate rosette on each damp bank. Most sit only
  // ankle-high, so three segments per leaf preserve their silhouette here.
  for(const [x,y,z,turn,size,tone] of rosettes){
    for(let k=0;k<8;k++){
      const a=turn+2.4*k+(r()-.5)*.37,reach=size*(.36+.31*r()),lift=size*(.26+.23*r());
      leaves.add([x,y,z],a,reach,lift,.14*size,reach*(.28+.10*r()),size*(r()-.5)*.095,2,tone*(.88+.18*r()),4);
    }
  }
  for(const [x,y,z,size] of ledges){
    const n=4+Math.floor(r()*4);
    for(let k=0;k<n;k++){
      const a=Math.PI*.5+(r()-.5)*2.71,reach=(.19+.47*r())*size,drop=(.30+.55*r())*size;
      leaves.add([x,y,z],a,reach,size*(.07+.14*r()),-drop,reach*(.22+.17*r()),size*(r()-.5)*.14,k%3?3:0,.72+r()*.29,4);
    }
  }
  const mesh=leaves.mesh();mesh.name='outer-canopy-leaves';mesh.userData.botanicalName='대숲의 가지·물가와 절벽의 양치류';
  mesh.receiveShadow=true;mesh.customDepthMaterial=forestLeafMotion(mesh.material,wind);root.add(mesh);
}

function boulders(rocks,r){
  for(const [x,z,rad] of MIST_STONES){
    const y=mistEarthHeight(x,z),rise=(.62+.42*r())*rad,a=r()*TAU,dx=rad*(.75+.17*r()),dz=rad*(.63+.18*r());
    rocks.add(x,y+.24*rise,z,dx,rise*1.10,dz,pick(['#69746d','#687971','#6e7169'],r),0,a,.07,.74+.24*r());
  }
  for(let i=0;i<185;i++){
    const z=-15.30+r()*36,x=-14.9+29.8*r(),d=mistBankDistance(x,z);
    if(d< -1.0||d>.75||mistPathDistance(x,z)<.84)continue;
    const y=mistEarthHeight(x,z),size=.091+.27*r(),a=r()*TAU;
    rocks.add(x,y+size*.24,z,size,size*.74,size*.73,pick(['#879388','#727c74','#8e9588','#747972'],r),0,a,0,d>.08?.77:.27);
  }
}
function thicketFringes(s,r,large,small){
  for(let i=0;i<MIST_FERNS.length;i++){
    const [x,z,rad]=MIST_FERNS[i],y=mistEarthHeight(x,z),h=1.18+r()*.79;
    s.beam(x,y-.10,z,x+.048,y+h,z+.038,rad*.60,'#554f3e');
    for(let k=0;k<12;k++){
      const a=k*2.399,rr=rad*(.47+.055*Math.sin(k));
      s.part('leaf',x+.038+Math.cos(a)*rr,y+h*(.16+k*.067),z+.026+Math.sin(a)*rr,rad*.25,.078,rad*.29,
        k%3?'#685d45':'#746c50',-.43,a,.22);
    }
    for(let i=0;i<2;i++){
      const a=r()*TAU,tall=.32+r()*.23,bx=x+.05,bz=z+.04,ca=Math.cos(a),sa=Math.sin(a);
      s.beam(bx,y+h-.06,bz,bx+ca*.082,y+h+tall,bz+sa*.082,.030,'#718654');
      let px=bx+ca*.082,py=y+h+tall,pz=bz+sa*.082;
      for(let k=1;k<=7;k++){const an=k*.72,rr=.092*(1-.063*k),xx=bx+ca*(.174-rr*Math.cos(an)),yy=y+h+tall+rr*Math.sin(an),zz=bz+sa*(.174-rr*Math.cos(an));
        s.beam(px,py,pz,xx,yy,zz,.027-k*.001,'#88a05a');px=xx;py=yy;pz=zz;}
    }
    large.push([x+.048,y+h,z+.038,r()*TAU,.86+r()*.32,.84+.23*r()]);
  }
  for(let n=0;n<600&&small.length<43;n++){
    const x=(r()-.5)*36,z=(r()-.5)*37;
    if(mistBasinRadius(x,z)>1.07||mistBankDistance(x,z)<.68||mistPathDistance(x,z)<1.27)continue;
    if(MIST_BEDS.some(b=>Math.abs(x-b.x)<2.78&&Math.abs(z-b.z)<2.18)||MIST_STATIONS.some(p=>Math.hypot(p.x-x,p.z-z)<1.6))continue;
    small.push([x,mistEarthHeight(x,z)+.045,z,r()*TAU,.55+r()*.85,.74+.35*r()]);
  }
}
function brookPlants(r){
  const out=[];
  for(let i=0;i<530&&out.length<67;i++){
    const x=(r()-.5)*30,z=(r()-.5)*35,d=mistBankDistance(x,z);
    if(d<.39||d>2.1||mistPathDistance(x,z)<1.16||MIST_BEDS.some(b=>Math.abs(b.x-x)<2.13&&Math.abs(b.z-z)<1.81))continue;
    out.push([x,mistEarthHeight(x,z)+.015,z,r()*TAU,.69+r()*.71,.76+.29*r()]);
  }
  return out;
}
function backdropTrees(wood,canopy){
  // One tapered, jointed surface follows each live stem all the way to the
  // crown. Keep its lower radius and ash-grey bark through the first fork.
  function bole(path,radii,sides,turn,color){
    const tone=new THREE.Color(color),tint=Array.from({length:sides},(_,j)=>{
      const t=turn+TAU*j/sides;return tone.clone().multiplyScalar(.86+.20*(.5+.5*Math.cos(t-.23))+.065*Math.sin(2.*t+.68));
    });
    let previous;
    for(let n=0;n<path.length;n++){
      const p=path[n],a=path[Math.max(0,n-1)],b=path[Math.min(path.length-1,n+1)];
      const axis=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
      const side=new THREE.Vector3(0,0,1).cross(axis);if(side.lengthSq()<.001)side.set(1,0,0);else side.normalize();
      const normal=new THREE.Vector3().crossVectors(axis,side),ring=[];
      for(let j=0;j<sides;j++){
        const angle=turn+TAU*j/sides,c=Math.cos(angle)*radii[n],s=Math.sin(angle)*radii[n];
        ring.push([p[0]+c*side.x+s*normal.x,p[1]+c*side.y+s*normal.y,p[2]+c*side.z+s*normal.z]);
      }
      if(previous)for(let j=0;j<sides;j++){
        const k=(j+1)%sides;wood.tri(previous[j],previous[k],ring[k],tint[j],tint[k],tint[k]);
        wood.tri(previous[j],ring[k],ring[j],tint[j],tint[k],tint[j]);
      }
      previous=ring;
    }
  }
  const colors=['#456a55','#567b5a','#658352','#779269','#88a16d'];
  const grove=seeded(462823);
  function evergreen(x,z,h,width,back){
    const y=mistEarthHeight(x,z)-.32,turn=grove()*TAU,sx=Math.cos(turn),sz=Math.sin(turn),sweep=h*(.08+.06*grove());
    const foot=[x,y,z],hip=[x-sx*sweep*.22,y+h*.29,z-sz*sweep*.22],fork=[x+sx*sweep*.42,y+h*.57,z+sz*sweep*.24];
    const head=[x+sx*sweep*.95,y+h*.87,z+sz*sweep*.83],bark=pick(['#75705b','#8b826d','#7c7c66','#72715f'],grove);
    const top=[head[0]+sx*width*.82,head[1]+h*.097,head[2]+sz*width*1.07];
    bole([foot,hip,fork,head,top],[width*1.12,width*.82,width*.66,width*.34,width*.06],back?4:6,turn,bark);
    if(!back)for(let j=0;j<3;j++){
      const a=turn+j*TAU/3,dx=Math.cos(a),dz=Math.sin(a),spread=width*(2.25+.29*Math.cos(a+.6));
      const xx=x+dx*spread,zz=z+dz*spread,tip=[xx,mistEarthHeight(xx,zz)-.035,zz];
      const left=[x-dz*width*.42,y+.075,z+dx*width*.42],right=[x+dz*width*.44,y+.075,z-dx*width*.44];
      const stem=[x+dx*width*.81,y+width*2.85,z+dz*width*.81];wood.tri(left,stem,tip,bark);wood.tri(stem,right,tip,bark);
    }
    const count=back?2:4;
    for(let j=0;j<count;j++){
      const a=turn+j*2.40+(grove()-.5)*.64,w=h*(.17+.12*grove()),dx=Math.cos(a)*w,dz=Math.sin(a)*w;
      const t=j/count,base=j%2?fork:hip,xx=head[0]+dx,zz=head[2]+dz,yy=y+h*(.71+.16*t+.105*grove());
      const elbow=[xx-.19*dx,yy-.09*h,zz-.19*dz],crest=[xx,yy+.026*h,zz];
      const tip=[xx+.16*dx,yy+h*.079,zz+.16*dz];
      bole([base,elbow,crest,tip],[width*(back?.37:.47),width*.29,width*.14,width*.035],back?3:4,turn+j*.41,bark);
      const rx=h*(.21+.075*grove()),ry=rx*(.57+.21*grove()),rz=rx*(.76+.23*grove());
      // Outside the walkable basin the trunks and scaffold are already
      // present. Attach each photographed laurel spray along that same limb.
      const fans=back?10:17;
      for(let n=0;n<fans;n++){
        const t=.13+.86*n/(fans-1),segment=t<.61?[elbow,crest]:[crest,tip],u=t<.61?t/.61:(t-.61)/.39;
        const seat=segment[0].map((v,k)=>v+(segment[1][k]-v)*u);
        const bearing=a+n*2.39996+.26*Math.sin(j*3.21+n),forkAngle=Math.cos(bearing),forkZ=Math.sin(bearing);
        const reach=(.83+.40*Math.sin(n*3.73)**2)*(1.-.23*t),lift=(.81*t-.32+.24*Math.cos(n*2.17))*ry;
        const axis=[forkAngle*rx*reach,lift,forkZ*rz*reach],span=(.38+.16*Math.sin(n*4.32)**2)*rx;
        const across=[-forkZ*span,ry*(.19+.16*Math.sin(bearing*2.13)),forkAngle*span];
        canopy.branch(seat,axis,across,[forkAngle*.41,.88,forkZ*.41],colors[n%3],colors[2+n%3],2,true,'laurel');
      }
      if(!back&&j%2===0){
        const vine=1.16+1.55*grove(),tone=colors[j+1];
        for(let k=0;k<3;k++){
          const t=k/3,ax=xx+.15*Math.sin(turn+t*4.),az=zz+.11*Math.cos(turn-t*3.3);
          canopy.branch([ax,yy-.10-t*vine,az],[.075*Math.cos(turn+t*4.),-vine*.37,.066*Math.sin(turn-t*3.3)],[-sz*.18,.01,sx*.18],[.18,.89,.42],'#416a50',tone,2,true);
        }
      }
    }
  }
  for(let i=0;i<34;i++){
    // Break the regular ring with trees of different ages, including sprouts
    // close to a parent and gaps in the canopy at the wettest cuts.
    const a=TAU*(i+.28*grove())/34,gap=.5+.5*Math.sin(a*3.1-.44),radius=19.1+4.15*grove()+gap*1.25;
    const x=Math.cos(a)*radius,z=1.+Math.sin(a)*(radius+4.);
    const h=4.50+4.88*grove();
    evergreen(x,z,h,h*(.029+.011*grove()),false);
    if(i%3===1){
      const b=a+.08+.036*grove(),xx=Math.max(-29.,Math.min(29.,Math.cos(b)*(radius+5.5))),zz=Math.max(-30.,Math.min(30.,1.+Math.sin(b)*(radius+7.4)));
      evergreen(xx,zz,h*(1.11+.23*grove()),h*.027,true);
    }
  }
}

function fernBanks(leaves){
  const r=seeded(592766),centres=[[-5.5,-12.1,.85],[-3.6,-13.5,.74],[1.9,-12.6,1.2],[3.3,-9.1,1.5],[-7.1,-7.7,1.65],
    [-7.6,-3.0,1.52],[-2.8,-2.1,1.04],[5.95,-.8,1.48],[2.9,2.7,1.6],[-8.05,6.2,1.4],[6.6,10.6,1.02],[-5.0,13.4,1.6],[-12.4,8.4,1.63]];
  for(const [cx,cz,span] of centres)for(let j=0;j<13;j++){
    const a=r()*TAU,d=span*Math.sqrt(r()),x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d*.76;
    const bank=mistBankDistance(x,z);
    if(bank<.14||mistPathDistance(x,z)<.86||MIST_BEDS.some(b=>Math.abs(x-b.x)<2.13&&Math.abs(z-b.z)<1.45))continue;
    const slope=Math.abs(mistEarthHeight(x+.17,z)-mistEarthHeight(x-.17,z))+Math.abs(mistEarthHeight(x,z+.17)-mistEarthHeight(x,z-.17));
    if(slope>.95)continue;
    const kind=j%5===2?2:j%3?3:0,scale=.67+.61*r(),height=mistEarthHeight(x,z)-.014;
    for(let k=0;k<4;k++){
      const dir=a+k*2.40,reach=scale*(.19+.26*r()),rise=scale*(.13+.15*r());
      leaves.add([x,height,z],dir,reach,rise,kind===2?.07*scale:-.045*scale,reach*(kind===2?.26:.32),scale*(r()-.5)*.075,kind,.65+.25*r(),2);
    }
  }
}
export function createMistFlora(root,scenery,rocks,ledges=[]){
  const r=seeded(1843769),wind={value:0},large=[],small=[];
  const gallery=new WoodlandSprigs(true);
  const leaves=stands(root,r,gallery);boulders(rocks,r);thicketFringes(scenery,r,large,small);
  fernBanks(leaves);
  const backdrop=distantLeaves(),treeLine=shootCell(gallery.shoots,null,backdrop,shootFrame);
  treeLine.distance.receiveShadow=false;root.add(treeLine.group);
  backdrop.onBeforeCompile=shader=>{
    shader.uniforms.frondWind=wind;
    shader.vertexShader='uniform float frondWind;attribute vec4 shootCentre128;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float bend=shootCentre128.w/1024.;transformed.x+=.019*bend*sin(frondWind+.60*position.z+.46*position.x);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 photo=texture2D(map,vMapUv);diffuseColor.a*=photo.a;
      float lum=dot(photo.rgb,vec3(.24,.65,.11));
      diffuseColor.rgb*=clamp(.52+1.42*sqrt(lum),.53,1.49)*mix(vec3(1.),clamp((photo.rgb+.045)/(lum+.045),vec3(.53),vec3(1.55)),.32);`);
  };
  backdrop.customProgramCacheKey=()=>'mist-laurel-treeline';
  instancedLeaves(root,forestFrondCrown('treeFern',1744),large,wind,'큰 나무고사리 우산');
  instancedLeaves(root,forestFrondCrown('maidenhair',971),small,wind,'개울가의 숲고사리');
  banksAndLedges(root,leaves,brookPlants(r),ledges,wind);
  return t=>{wind.value=t;};
}
