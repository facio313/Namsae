import * as THREE from 'three';
import {landscapeAtlas} from './landscape-atlas.js';
import {clamp,seeded,smooth,TAU} from './world-geometry.js';
import {surfaceMap} from './surface-maps.js';
import {valleyFoliage,valleyWinterLimbs} from './valley-ranges.js';

const sectors=6,columns=40;
const rings=Array.from({length:57},(_,i)=>26+1.48*i);
const ranges=[
  [41,3.6,9.0,5.3,.7],
  [58,5.7,12.1,11.8,2.8],
  [77,6.8,14.2,18.0,5.45],
  [98,4.3,13.0,20.8,1.5]
];
const rock=new THREE.Color('#9d9b84'),shade=new THREE.Color('#565e5a'),forest=new THREE.Color('#4b6559');
const meadow=new THREE.Color('#898a62'),snow=new THREE.Color('#c3cece'),colour=new THREE.Color();
const coldShale=new THREE.Color('#58636b');

function hash(x,z){
  const n=Math.imul(x,1597334677)^Math.imul(z,3812015801),h=Math.imul(n^(n>>>13),2246822519);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);
  const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}

// The enclosing ranges share one continuous surface. Spurs wander up each face
// and meet at the crest, leaving lower valleys through which the next face is seen.
// Erosion fans descend from the saddles into the low basin. Individual
// branches have metre-wide beds, still visible at both terrain resolutions.
function channelDepth(x,z,r,a){
  const slope=smooth(29.4,38.4,r)*(1.-smooth(62,80,r));
  if(!slope)return 0;
  const channel=a*8.+.089*(r-40)+.51*Math.sin(a*4.1+.11*r)+.15*Math.cos(.28*r+a*15.);
  const bed=Math.abs(Math.sin(channel)),fork=Math.abs(Math.sin(2.*channel+.093*r+.67*Math.cos(a*7.)));
  return slope*((1.-smooth(.04,.54,bed))*(1.05+.64*noise(x*.085,z*.084))+
    (1.-smooth(.06,.33,fork))*(.37+.31*noise(x*.135,z*.13)));
}
function elevation(x,z){
  const r=Math.hypot(x,z),a=Math.atan2(z,x),outer=smooth(29,36,r);
  // A narrow glacial pass preserves the view from the bronze arc to the
  // distant summit. Its shoulders continue above the pass to either side.
  const gap=Math.atan2(Math.sin(a+1.91),Math.cos(a+1.91));
  const opening=Math.exp(-(gap*gap)/.032);
  let ground=-3.1+2.75*outer;
  for(let i=0;i<ranges.length;i++){
    const [centre,swing,width,height,phase]=ranges[i];
    const u=a+phase,along=centre+swing*(.65*Math.sin(3*u)+.37*Math.cos(7*u+.6))+
      1.5*Math.sin(13*u-.26);
    const delta=r-along,dist=Math.abs(delta)/width;
    if(dist>=1.35)continue;
    const crest=Math.max(0,1-dist/1.35);
    const cirque=Math.abs(Math.sin(3*a+phase+.41*Math.sin(4*a+phase)));
    const horn=1-Math.abs(Math.sin(7*a+phase+.66*Math.sin(3*u)));
    const rockTooth=1-Math.abs(Math.sin(18*a+phase+1.16*Math.sin(5*a)));
    const aspect=.74+.37*cirque+.32*horn+.11*rockTooth;
    const runnel=Math.abs(Math.sin(14*a+phase+delta*.14+.65*Math.sin(4*a+phase)));
    const tributary=Math.abs(Math.sin(31*a+phase+delta*.28+.69*Math.cos(11*a+delta*.066)));
    const gullies=1-(1-runnel)**3*(.22+.30*(1-crest))-(1-tributary)**4*.093;
    ground+=height*aspect*(crest**1.55)*gullies*(1-opening*(i===0?.13:i===1?.25:.20));
  }
  const rough=noise(x*.33,z*.33)-.5,coarse=noise(x*.11,z*.11)-.5;
  // The lowest spillway below the sundial cuts through the front ridge, so
  // its dry yellow shoulder no longer hides the blue upper cirques behind it.
  const creek=x+7.8+.46*(r-41)+1.73*Math.sin(.17*r);
  const pass=1.-smooth(0.,8.3,Math.abs(creek));
  const erosion=pass*(1.-smooth(0.,11.,Math.abs(r-40)))*2.45*(z<0?1:0);
  return ground+outer*(rough*.89+coarse*1.83)-channelDepth(x,z,r,a)-erosion;
}
// Barycentric height on the triangles actually drawn at this quality. A tree
// placed on the analytical peak can float when that sharp peak falls between
// two vertices, especially on the lighter terrain.
let gridHeights;
function groundSampler(){
  const width=columns*sectors;
  if(!gridHeights){
    gridHeights=new Float32Array(rings.length*width);
    for(let j=0;j<rings.length;j++)for(let i=0;i<width;i++){
      const a=i*TAU/width,r=rings[j];
      gridHeights[j*width+i]=elevation(r*Math.cos(a),r*Math.sin(a));
    }
  }
  return (x,z,step=1)=>{
    const a=(Math.atan2(z,x)+TAU)%TAU,angleStep=TAU*step/width;
    const i=Math.min(width-step,Math.floor(a/angleStep)*step),next=(i+step)%width;
    const delta=a-i*TAU/width,r=Math.hypot(x,z),along=r*Math.sin(delta)/Math.sin(angleStep);
    const radial=along+r*Math.sin(angleStep-delta)/Math.sin(angleStep);
    const j=clamp(Math.floor((radial-rings[0])/((rings[1]-rings[0])*step))*step,0,rings.length-1-step);
    const lower=rings[j],upper=rings[j+step],h=clamp((radial-lower)/(upper-lower));
    const A=gridHeights[j*width+i],B=gridHeights[j*width+next];
    const C=gridHeights[(j+step)*width+i],D=gridHeights[(j+step)*width+next];
    const b=along/lower;
    if(b+h<=1)return A+(B-A)*b+(C-A)*h;
    const d=(along-(1-h)*lower)/upper;
    return B*(1-h)+C*(h-d)+D*d;
  };
}

// Low birch and oak follow sheltered hollows. Beyond the last broad crowns
// the thin conifer stands continue up to the exposed granite.
function broadleafHabitat(x,z,y,slope){
  const belt=1-smooth(5.8,11.9,y),cliff=1-smooth(.73,1.65,slope);
  const hollow=.60*noise(x*.082+.71,z*.105-2.4)+.28*noise(x*.16-z*.037,z*.12)+.12*noise(x*.28,z*.23);
  return smooth(.32,.62,hollow)*belt*cliff;
}
function terrain(x,z,paint=false){
  const y=elevation(x,z),dx=(elevation(x+.52,z)-elevation(x-.52,z))/1.04;
  const dz=(elevation(x,z+.52)-elevation(x,z-.52))/1.04;
  const slope=Math.hypot(dx,dz),patch=noise(x*.14,z*.14)*.64+noise(x*.37,z*.37)*.36;
  const timber=(1-smooth(10.5,17.0,y))*(1-.74*smooth(.5,1.5,slope));
  const grove=timber*smooth(.32,.72,patch+(dz*.12+dx*.05));
  const exposed=clamp(.58*smooth(.32,1.6,slope)+.58*smooth(8.4,16.4,y)+.27*(noise(.22*x+1,.22*z)-.45));
  const point={y,dx,dz,slope,grove,exposed,broad:broadleafHabitat(x,z,y,slope)};
  if(!paint)return point;
  const drift=smooth(15.8+dx*.95,20.3+dx*.95,y)*smooth(.45,.71,noise(x*.071-6,z*.13)+dz*.14-.10*Math.max(0,slope-1.4));
  colour.copy(meadow).lerp(forest,grove*.93).lerp(rock,exposed).lerp(shade,smooth(.38,1.8,slope)*(.14+.33*patch)).lerp(snow,drift*.89);
  // At this distance a few broad differences between fractured rock beds read
  // better than a noisy high-frequency pattern. Atmospheric fog remains global.
  const bed=Math.sin(.29*x+.64*y-.14*z+2.4*noise(x*.11,z*.11));
  const distance=Math.hypot(x,z),radial=(dx*x+dz*z)/distance;
  const ravine=clamp((elevation(x+2.4,z-1.4)+elevation(x-2.4,z+1.4)-2*y)*.38);
  const channel=channelDepth(x,z,distance,Math.atan2(z,x)),alcove=clamp(ravine+.25*channel)*(.42+.58*smooth(3,13,y));
  colour.lerp(coldShale,(alcove*.31+smooth(.5,1.4,-radial)*.14)*exposed);
  colour.multiplyScalar((.83+.21*patch+.18*bed*exposed+.075*noise(x*.5,z*.5))*(1.-.34*alcove));
  point.colour=colour;return point;
}

function indices(cols,rows,step){
  const out=[],stride=cols+1;
  for(let j=0;j<rows;j+=step)for(let i=0;i<cols;i+=step){
    const a=j*stride+i,b=a+step,c=a+step*stride,d=c+step;
    out.push(a,b,c,b,d,c);
  }
  return out;
}
function lodGeometry(position,normal,col,index,light,uv){
  const g=new THREE.BufferGeometry();
  for(const [name,array,size] of [['position',position,3],['normal',normal,3],['color',col,3],['uv',uv,2]]){
    if(array)g.setAttribute(name,new THREE.Float32BufferAttribute(array,size));
  }
  g.setIndex(index);g.computeBoundingSphere();g.computeBoundingBox();
  const full=g.index,small=new THREE.Uint16BufferAttribute(light,1);
  return {g,quality:on=>{
    const next=on?small:full;if(g.index===next)return;
    g.dispose();g.setIndex(next);
  }};
}

const treelineImage=new URL('./art/alpine-treeline.webp',import.meta.url);
const spruceTexture=landscapeAtlas(treelineImage,'구름재 가문비와 낙엽송 수림');

function addCrags(sector,buffers,high,low,ground){
  const {pos,norm,col,cover,lightPos}=buffers,rnd=seeded(8091+sector*353);
  const grey=new THREE.Color(),face=new THREE.Vector3(),edge=new THREE.Vector3();
  function polygon(a,b,c,tint,light,coarse){
    face.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    edge.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);face.cross(edge).normalize();
    if(face.y<0){const tmp=b;b=c;c=tmp;face.negate();}
    const k=pos.length/3;
    for(const v of [a,b,c]){
      pos.push(v[0],v[1],v[2]);lightPos.push(v[0],v[3],v[2]);norm.push(face.x,face.y,face.z);col.push(tint.r*light,tint.g*light,tint.b*light);
      cover.push(clamp(face.y*.61+face.z*.23),0,1,0);
    }
    high.push(k,k+1,k+2);if(coarse)low.push(k,k+1,k+2);
  }
  for(let group=0;group<60;group++){
    const a=TAU*(sector+rnd())/sectors,r=38+45*rnd(),x=r*Math.cos(a),z=r*Math.sin(a),t=terrain(x,z);
    if(t.slope<.50||t.y<4.0||t.grove>.55||rnd()>.68)continue;
    // The long joint runs across the hillside. Its exposed downhill face is
    // broken into individual planes, while the uphill edge sinks into the soil.
    const sx=t.dz/t.slope,sz=-t.dx/t.slope,ux=t.dx/t.slope,uz=t.dz/t.slope;
    const shards=2+Math.floor(rnd()*5);
    for(let stone=0;stone<shards;stone++){
      const offset=(stone-(shards-1)/2)*1.17,across=(rnd()-.5)*1.6;
      const cx=x+sx*offset+ux*across,cz=z+sz*offset+uz*across;
      const width=.50+rnd()*.94,length=.65+rnd()*1.18,lift=.22+rnd()*.52;
      const coarse=stone%2===0,rows=[];
      grey.set(stone%3===0?'#979381':stone%3===1?'#8d8879':'#a9a697');
      for(const u of [-1,-.49,.24,.78,1]){
        const bulge=.15+.85*Math.sqrt(Math.max(0,1-u*u))*(.84+.20*rnd()),side=(rnd()-.5)*.19;
        const point=(v,height)=>{
          const xx=cx+sx*u*length+ux*v*width,zz=cz+sz*u*length+uz*v*width;
          return [xx,ground(xx,zz)+height,zz,ground(xx,zz,2)+height];
        };
        rows.push([point(-.94*bulge,-.075),point(-.43*bulge+side,lift*bulge),point(.35*bulge+side,lift*bulge*.89),point(.89*bulge,-.095)]);
      }
      for(let i=1;i<rows.length;i++)for(let j=0;j<3;j++){
        const A=rows[i-1],B=rows[i],light=(j===1?1.03:j===2?.92:.80)*(.95+.10*rnd());
        polygon(A[j],B[j],B[j+1],grey,light,coarse);
        polygon(A[j],B[j+1],A[j+1],grey,light,coarse);
      }
    }
  }
}

// The highland garden and its mountain pass sample the same six slopes.
// Keep the baked Float32 terrain values, without retaining any scene, GPU
// attribute, seasonal material or camera-dependent index.
const paintedSlopes=[];
function paintedSlope(sector){
  if(paintedSlopes[sector])return paintedSlopes[sector];
  const pos=[],norm=[],col=[],habitatCover=[];
  for(const radius of rings)for(let i=0;i<=columns;i++){
    const a=TAU*(sector+i/columns)/sectors,x=radius*Math.cos(a),z=radius*Math.sin(a);
    const point=terrain(x,z,true),length=Math.hypot(point.dx,1,point.dz);
    pos.push(x,point.y,z);norm.push(-point.dx/length,1/length,-point.dz/length);
    col.push(point.colour.r,point.colour.g,point.colour.b);
    const lee=clamp(.58+.20*point.dz-.12*point.dx+(noise(x*.21,z*.21)-.5)*.52);
    habitatCover.push(lee*(1-.63*smooth(.78,2.8,point.slope))*(.48+.52*smooth(4,14,point.y)),point.grove,point.exposed,point.broad);
  }
  return paintedSlopes[sector]={pos:new Float32Array(pos),norm:new Float32Array(norm),col:new Float32Array(col),cover:new Float32Array(habitatCover)};
}
function makeRange(group,sector,landMaterial,woodMaterial,ground){
  const base=paintedSlope(sector),habitatCover=Array.from(base.cover);
  let pos=Array.from(base.pos),norm=Array.from(base.norm),col=Array.from(base.col);
  const high=indices(columns,rings.length-1,1),lowRange=indices(columns,rings.length-1,2);
  let lightPos=pos.slice();
  addCrags(sector,{pos,norm,col,cover:habitatCover,lightPos},high,lowRange,ground);
  const slope=lodGeometry(pos,norm,col,high,lowRange);
  slope.g.setAttribute('mountainCover',new THREE.Float32BufferAttribute(habitatCover,4));
  const wall=new THREE.Mesh(slope.g,landMaterial);
  wall.name='alpine-range';patchPosition(wall,slope,lightPos);group.add(wall);

  const rand=seeded(58177+sector*183),uv=[],idx=[],low=[],foliage=[];
  pos=[];norm=[];col=[];lightPos=[];
  function tree(x,z,height,half,kind,leafTone,radiusAngle,vertexTint,small){
    const theta=Math.atan2(z,x)+Math.PI/2+(rand()-.5)*.56;
    const ex=Math.cos(theta)*half,ez=Math.sin(theta)*half,y=ground(x,z)-.09,lowY=ground(x,z,2)-.09;
    const k=pos.length/3,nx=-Math.cos(radiusAngle)*.41,nz=-Math.sin(radiusAngle)*.41;
    for(const [buffer,base] of [[pos,y],[lightPos,lowY]])buffer.push(x-ex,base,z-ez,x+ex,base,z+ez,x+ex,base+height,z+ez,x-ex,base+height,z-ez);
    for(let j=0;j<4;j++){
      norm.push(nx,.91,nz);foliage.push(leafTone);const light=j<2?.79:1.17;
      col.push(vertexTint.r*light,vertexTint.g*light,vertexTint.b*light);
    }
    const u=(kind%2)*.5,v=kind<2?.5:0,mirror=rand()<.5;
    const left=u+(mirror?.494:.006),right=u+(mirror?.006:.494);
    uv.push(left,v+.005,right,v+.005,right,v+.495,left,v+.495);idx.push(k,k+1,k+2,k,k+2,k+3);
    if(small)low.push(k,k+1,k+2,k,k+2,k+3);
  }
  for(let stand=0;stand<191;stand++){
    const a=TAU*(sector+rand())/sectors,r=32+43*rand(),cx=r*Math.cos(a),cz=r*Math.sin(a);
    const habitat=terrain(cx,cz);
    if(habitat.grove<.055||rand()>.32+habitat.grove*.90)continue;
    const radius=1.0+rand()*3.1,count=3+Math.floor(rand()*12),spine=TAU*rand();
    for(let i=0;i<count;i++){
      const dist=Math.sqrt(rand())*radius,t=rand()*TAU;
      const x=cx+dist*(Math.cos(t)*Math.cos(spine)-.52*Math.sin(t)*Math.sin(spine));
      const z=cz+dist*(Math.cos(t)*Math.sin(spine)+.52*Math.sin(t)*Math.cos(spine));
      const spot=terrain(x,z);if(spot.slope>1.95||spot.y>15.8)continue;
      const h=(.68+1.10*rand())*(1-smooth(9,17,spot.y)*.49)*(1-.23*dist/radius);
      const species=spot.y>11&&rand()<.33?3:Math.floor(rand()*3);
      const half=h*(species===2?.79:species===3?.70:.47)*(.84+.23*rand());
      const tint=new THREE.Color(i%3===0?'#d0dbc9':'#e2dfc9').multiplyScalar(.85+.34*rand());
      tree(x,z,h,half,species,-1,a,tint,i%2===0);
    }
  }
  // The sheltered rim is discontinuous: small open meadows split substantial
  // clumps, with similar autumn pigment on neighbouring branches and crowns.
  const tint=new THREE.Color();
  for(let stand=0;stand<93;stand++){
    const a=TAU*(sector+rand())/sectors,r=32.2+35*rand(),cx=r*Math.cos(a),cz=r*Math.sin(a);
    const t=terrain(cx,cz);
    if(t.y<-.45||t.broad<.18||rand()>.32+.76*t.broad)continue;
    const belt=1.9+3.2*rand(),angle=Math.atan2(-t.dx,t.dz),span=.39+.34*rand();
    const species=rand()<.42?1:rand()<.64?0:3;
    const colour=.14+(species===1?.72:.02)+.18*(rand()-.5),count=6+Math.floor(rand()*11);
    for(let n=0;n<count;n++){
      const radius=Math.sqrt(rand())*belt,bearing=rand()*TAU;
      const u=radius*Math.cos(bearing),v=radius*Math.sin(bearing)*span;
      const x=cx+Math.cos(angle)*u-Math.sin(angle)*v,z=cz+Math.sin(angle)*u+Math.cos(angle)*v;
      const h=(1.63+1.9*rand())*(.76+.31*t.broad)*(1-.17*radius/belt);
      const kind=rand()<.84?species:rand()<.53?1:0;
      tint.setScalar(.84+rand()*.29);
      tree(x,z,h,h*(kind===1?.39:kind===0?.60:.62)*(.90+.19*rand()),kind,clamp(colour+(rand()-.5)*.26),a,tint,n%2===0);
    }
  }
  const belt=lodGeometry(pos,norm,col,idx,low,uv);
  belt.g.setAttribute('alpineLeaf',new THREE.Float32BufferAttribute(foliage,1));
  const woods=new THREE.Mesh(belt.g,woodMaterial);woods.name='alpine-copse';patchPosition(woods,belt,lightPos);group.add(woods);
}

function patchPosition(mesh,lod,coarse){
  const high=mesh.geometry.attributes.position,low=new THREE.Float32BufferAttribute(coarse,3);
  mesh.userData.setSceneryLight=on=>{
    const next=on?low:high;if(mesh.geometry.attributes.position===next)return;
    lod.quality(on);mesh.geometry.setAttribute('position',next);
  };
}

export function addHighlandRanges(group){
  const land=new THREE.MeshLambertMaterial({vertexColors:true});
  const weather={weatherWet:{value:0},weatherSnow:{value:0},weatherRain:{value:0},weatherTime:{value:0},weatherSky:{value:new THREE.Color()}};
  const season={value:0};land.userData.weather=weather;
  const fractured=surfaceMap('stone'),moor=surfaceMap('moor');
  land.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,weather,{mountainSeason:season});
    if(fractured&&moor)Object.assign(shader.uniforms,{alpineStone:{value:fractured},alpineMoor:{value:moor}});
    shader.vertexShader='attribute vec4 mountainCover;varying vec4 alpineHabitat;varying vec4 alpinePoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n alpineHabitat=mountainCover;alpinePoint=vec4(position,normal.y);');
    shader.fragmentShader='uniform float weatherWet,weatherSnow,mountainSeason;varying vec4 alpineHabitat;varying vec4 alpinePoint;\n'+
      (fractured&&moor?'uniform sampler2D alpineStone,alpineMoor;\n':'')+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        ${fractured&&moor?`vec3 p=alpinePoint.xyz;float top=smoothstep(.47,.91,alpinePoint.w);
        vec2 cliff=vec2(.86*p.x-.51*p.z,.9*p.y+.21*p.z);
        vec3 grit=mix(texture2D(alpineStone,cliff*.33).rgb,texture2D(alpineStone,p.xz*.27).rgb,top);
        vec3 turf=texture2D(alpineMoor,p.xz*.26+vec2(.09*p.y,0.)).rgb;
        float seamPhase=p.y*4.3+.61*p.x+.33*p.z+1.7*sin(p.x*.7-p.z*.41);
        float seam=smoothstep(.61,.96,sin(seamPhase))*(1.-smoothstep(.55,2.,fwidth(seamPhase)));
        float vein=(dot(grit,vec3(.24,.64,.12))-.34)*2.65+(seam-.3)*.20;
        float heath=(dot(turf,vec3(.24,.64,.12))-.14)*5.1;
        float fold=p.y*1.19+.27*p.x-.38*p.z+1.09*sin(p.x*.29+p.z*.15);
        float ledge=smoothstep(.22,.86,sin(fold))*(1.-smoothstep(.65,2.5,fwidth(fold)));
        vec3 lichen=texture2D(alpineMoor,p.xz*.057+vec2(.017*p.y,.015*p.x)).rgb;
        float scrub=smoothstep(.075,.165,dot(lichen,vec3(.24,.64,.12)));
        vec3 bank=mix(vec3(.76,.84,.87),vec3(1.12,1.01,.80),scrub);
        diffuseColor.rgb*=mix(bank,mix(vec3(.75,.82,.89),vec3(1.10,1.05,1.),ledge),alpineHabitat.z*.72);
        // Sparse low heather, gravel and exposed slabs form larger connected
        // patches between the trees, while the dense rock grain fades in distance.
        diffuseColor.rgb*=clamp(1.+mix(heath,vein,alpineHabitat.z),.50,1.68);
        diffuseColor.rgb+=.20*mix(turf-vec3(dot(turf,vec3(.26,.62,.12))),grit-vec3(dot(grit,vec3(.26,.62,.12))),alpineHabitat.z);`:''}
        float seasonSnow=max(weatherSnow,mountainSeason>1.5?.70:0.);
        float slope=smoothstep(.22,.83,alpinePoint.w),height=smoothstep(0.,16.,alpinePoint.y);
        float gritBreak=${fractured&&moor?'clamp(vein*.26,-.125,.125)':'0.'};
        float pocket=seasonSnow*(.18+.38*height+.26*slope)+alpineHabitat.x*.33+gritBreak;
        float alpineSnow=smoothstep(.45,.77,pocket)*smoothstep(.02,.22,seasonSnow);
        float autumn=float(mountainSeason==1.);
        float woodland=alpineHabitat.w*(1.-.86*alpineHabitat.z);
        diffuseColor.rgb*=mix(vec3(1.),mix(vec3(1.03,1.,.97),vec3(1.38,.92,.65),woodland),autumn);
        diffuseColor.rgb*=1.-weatherWet*(.12+.12*alpineHabitat.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.71,.73)*(.91+.31*gritBreak),alpineSnow*.87);`);
  };
  land.customProgramCacheKey=()=>'alpine-wooded-snowfields-v2';
  const wood=new THREE.MeshLambertMaterial({vertexColors:true,map:spruceTexture(),alphaTest:.30,side:THREE.DoubleSide});
  const summerLeaves=valleyFoliage(),leafAtlas={value:summerLeaves};
  wood.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{mountainSeason:season,deciduousAtlas:leafAtlas});
    s.vertexShader='attribute float alpineLeaf;varying float leafTone;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nleafTone=alpineLeaf;');
    s.fragmentShader='uniform float mountainSeason;uniform sampler2D deciduousAtlas;varying float leafTone;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`#ifdef USE_MAP
        vec4 tree;
        if(leafTone<0.)tree=texture2D(map,vMapUv);
        else {
          tree=texture2D(deciduousAtlas,vMapUv);
          if(mountainSeason==1.){
            float leaf=clamp((tree.g-tree.b)*9.5,.12,1.);
            float luma=dot(tree.rgb,vec3(.26,.63,.11));
            vec3 autumn=mix(vec3(.43,.095,.030),vec3(.69,.39,.068),smoothstep(.04,.92,leafTone));
            tree.rgb=mix(tree.rgb,autumn*clamp(.38+2.85*luma,.38,1.60),leaf);
          }
        }diffuseColor*=tree;
        #endif`);
  };wood.customProgramCacheKey=()=>'alpine-mixed-treeline-v1';
  const ranges=new THREE.Group();ranges.name='구름재 산줄기';
  ranges.userData.setCanopySeason=id=>{season.value=id==='winter'?2:id==='autumn'?1:0;leafAtlas.value=id==='winter'?valleyWinterLimbs():summerLeaves;};
  group.add(ranges);
  const ground=groundSampler();
  for(let sector=0;sector<sectors;sector++)makeRange(ranges,sector,land,wood,ground);
}
