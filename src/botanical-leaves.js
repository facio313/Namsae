import * as THREE from 'three';
import broadOutlines from './crop-leaf-outlines.json' with {type:'json'};
import {lavenderBlade} from './botanical-lavender-leaf.js';
import {cropBlade,peaStipule} from './botanical-crop-blade.js';
import {gridNormals,detailGrid,detailPatch} from './botanical-detail.js';

// Half profiles run from petiole to tip. Margins, midribs and the amount of
// transverse cupping distinguish the silhouettes before any texture is seen.
export {gridNormals} from './botanical-detail.js';
const shapes={
  cotyledon:{width:[.06,.70,1,.93,.55,.04],rows:7,ribs:'wax',fold:.13},
  pea:{width:[.025,.63,.91,1,.97,.80,.46,.025],rows:7,ribs:'wax',fold:.20},
  stipule:{width:[.32,.94,1,.79,.64,.37,.08,.012],rows:7,ribs:'feather',fold:.18},
  tomato:{width:[.025,.66,.46,.87,.66,1,.72,.84,.59,.62,.31,.24,.015],rows:14,ribs:'leaflets',fold:.24,tooth:.095},
  strawberry:{width:[.025,.39,.72,.91,1,.98,.84,.53,.025],rows:18,ribs:'leaflets',fold:.19,tooth:.135},
  eggplant:{width:[.018,.19,.61,.82,.72,.94,1,.83,.98,.91,.77,.82,.64,.47,.37,.22,.009],rows:18,ribs:'velvet',fold:.28,tooth:.061},
  lavender:{width:[.075,.73,1,.97,.77,.46,.06],rows:6,ribs:'parallel',fold:.41},
  ginger:{width:[.028,.30,.67,.91,1,.96,.80,.57,.31,.11,.010],rows:8,ribs:'leaflets',fold:.27},
  corn:{width:[.38,.78,.97,1,.91,.80,.66,.48,.27,.01],rows:12,ribs:'parallel',fold:.28},
  carrot:{width:[.06,.65,1,.91,.41,.015],rows:4,ribs:'feather',fold:.19},
  plum:{width:[.018,.026,.41,.71,.92,1,.89,.71,.43,.22,.012],rows:9,ribs:'feather',fold:.25,tooth:.052},
  apple:{width:[.026,.033,.51,.82,.96,1,.96,.74,.49,.23,.012],rows:10,ribs:'velvet',fold:.25,tooth:.068},
  satsuma:{width:[.039,.057,.027,.51,.81,.98,1,.87,.60,.34,.09,.016],rows:9,ribs:'wax',fold:.33},
  smooth:{width:[.045,.63,.93,1,.82,.44,.02],rows:8,ribs:'feather',fold:.19},
};
const side5=[-1,-.46,0,.46,1],side3=[-1,0,1];
const clamp=x=>Math.max(0,Math.min(1,x));
const color=new THREE.Color();

function outline(profile,t){
  const index=t*(profile.length-1),i=Math.floor(index),k=index-i;
  return profile[i]+((profile[i+1]??profile[i])-profile[i])*k;
}

function vertexShade(f,gain){
  f.colors.push(color.r*gain,color.g*gain,color.b*gain);
}

function cotyledon(f,base,angle,length,width,rise,tint,options){
  const start=f.positions.length/3,rows=14,cols=5,uv=[],ca=Math.cos(angle),sa=Math.sin(angle);
  const broad=['pumpkin','lettuce','strawberry'].includes(options.embryo),fold=options.fold??0;
  const twist=options.twist??0;const arch=options.arch??.15;
  color.set(f.palette?.[tint]??tint);
  for(let j=0;j<=rows;j++){
    const theta=j*Math.PI/rows,t=(1-Math.cos(theta))*.5;
    const profile=.012+.988*Math.sin(theta)**(broad?.78:1.15)*(.76+.35*t);
    for(const s of side5){
      const half=width*profile,edge=Math.abs(s),spread=half*s*(1-.62*fold);
      const ahead=length*t+.014*length*t*s*Math.sin(theta);
      const wax=half*(.145+.35*fold)*edge**1.45;
      const y=rise*t+length*arch*Math.sin(Math.PI*t)+wax+half*twist*s*t;
      f.positions.push(base.x+ca*ahead-sa*spread,base.y+y,base.z+sa*ahead+ca*spread);
      vertexShade(f,.965+.044*Math.sin(theta)+.035*(1-edge));uv.push(.5+s*profile*.48,t);
    }
  }
  gridNormals(f,start,rows,cols);
  for(let j=0;j<rows;j++)for(let i=0;i<cols-1;i++){
    const a=start+j*cols+i;f.indices.push(a,a+1,a+cols,a+1,a+cols+1,a+cols);
  }
  detailGrid(f,start,rows,cols,false,3,4);f.surface?.(start,'wax',uv);
}

export function leafBlade(f,kind,base,angle,length,width,rise,tint,options={}){
  const profile=shapes[kind]??shapes.smooth;
  if(kind==='lavender'&&length>.014){lavenderBlade(f,base,angle,length,width,rise,tint,options);return;}
  if(kind==='cotyledon'){cotyledon(f,base,angle,length,width,rise,tint,options);return;}
  if(kind==='stipule'&&length>.034){peaStipule(f,base,angle,length,width,rise,tint,options);return;}
  if((kind==='strawberry'||kind==='tomato'||kind==='eggplant'||kind==='pea')&&length>.031&&width>.0068){
    cropBlade(f,kind,base,angle,length,width,rise,tint,options,profile);return;
  }
  const little=length<.059||width<.013;
  const rows=kind==='carrot'&&length<.048?2:little?Math.min(5,profile.rows):profile.rows;
  const sides=little||options.spareRib||['carrot','lavender','pea','stipule'].includes(kind)||kind==='tomato'&&length<.142?side3:side5;
  const study=['strawberry','tomato','eggplant','ginger','pea','corn'].includes(kind)&&length>.044?[]:null;
  const start=f.positions.length/3,uv=[],ca=Math.cos(angle),sa=Math.sin(angle);
  const arch=options.arch??.19,curl=options.curl??0;
  color.set(f.palette?.[tint]??tint);
  const twist=options.twist??Math.sin(angle*5.4+base.y*4.7)*.21;
  for(let j=0;j<=rows;j++){
    const t=j/rows,body=outline(profile.width,t),line=Math.sin(Math.PI*t);
    const bend=rise*t+arch*length*line;
    for(let k=0;k<sides.length;k++){
      const s=sides[k],edge=Math.abs(s),outer=edge*edge;
      const tooth=little?0:(profile.tooth??0)*(j%2===1?1:-.57)*line;
      const edgeWave=outer*Math.sin(t*13+angle+s*.48);
      const breadth=width*body*(1+outer*tooth+.032*edgeWave),across=s*breadth+curl*t*t;
      const forward=length*t-outer*tooth*width*.47;
      const fold=width*body*profile.fold*(.74*outer+.26*edge);
      const y=bend-fold+twist*s*width*body*t+width*edgeWave*body*.055;
      f.positions.push(base.x+ca*forward-sa*across,base.y+y,base.z+sa*forward+ca*across);
      const shine=1.01+.065*(1-edge)*line+(s<0?-.026:.015)*edge+.018*t;
      vertexShade(f,shine);uv.push(.5+s*body*.47,t);study?.push(.5+s*.5,t);
    }
  }
  const cols=sides.length;
  gridNormals(f,start,rows,cols);
  for(let j=0;j<rows;j++)for(let i=0;i<cols-1;i++){
    const a=start+j*cols+i;
    f.indices.push(a,a+1,a+cols,a+1,a+cols+1,a+cols);
  }
  const fieldStep=(kind==='tomato'&&length<.18||kind==='strawberry')?3:2;
  detailGrid(f,start,rows,cols,false,fieldStep);
  f.surface?.(start,profile.ribs,uv);
  if(study)f.studySurface?.(start,kind,study,angle);
}

// Five broad lobes share one continuous squash blade. The two basal lobes
// extend behind the attachment and leave a genuine sinus around the petiole.
const squashMargin=broadOutlines.squash;
const squashOutline=[...squashMargin,...squashMargin.slice(1,-1).reverse().map(([x,z])=>[-x,z])];

export function squashLeaf(f,base,angle,length,halfWidth,rise,tint,seed=0){
  const start=f.positions.length/3,ca=Math.cos(angle),sa=Math.sin(angle),uv=[];
  const rings=7,n=squashOutline.length;
  color.set(f.palette?.[tint]??tint);
  function sample(x,z){
    const side=x*halfWidth,along=z*length;
    const radius=Math.hypot(x,z),flank=Math.abs(x),theta=Math.abs(Math.atan2(x,z));
    const ray=Math.min(theta,Math.abs(theta-.96),Math.abs(theta-1.84),Math.abs(theta-2.40));
    const rib=Math.exp(-((ray*radius/.051)**2))*Math.min(1,radius*7);
    const ridge=(.019+.007*Math.sin(z*6.7+seed))*rib;
    const bowl=.105*Math.sin(Math.max(0,z)*Math.PI)-.093*x*x+.071*Math.max(0,-z);
    const lobe=.033*flank**1.5*Math.sin(11.2*z+3*x+seed)+.030*x*z*Math.sin(seed+.41);
    const v=rise*z+length*(bowl+ridge+lobe);
    return [base.x+along*ca-side*sa,base.y+v,base.z+along*sa+side*ca];
  }
  function append(x,z){
    f.positions.push(...sample(x,z));const a=sample(x-.003,z),b=sample(x+.003,z),c=sample(x,z-.003),d=sample(x,z+.003);
    const vx=b[0]-a[0],vy=b[1]-a[1],vz=b[2]-a[2],wx=d[0]-c[0],wy=d[1]-c[1],wz=d[2]-c[2];
    const nx=vy*wz-vz*wy,ny=vz*wx-vx*wz,nz=vx*wy-vy*wx,mag=Math.hypot(nx,ny,nz)||1;
    f.normals.push(nx/mag,ny/mag,nz/mag);vertexShade(f,1.035-.041*Math.abs(x)+.018*Math.sin(z*5));
    uv.push(.5+x*.49,clamp((z+.25)/1.26));
  }
  // The insertion sits behind the visual centre. Fan the curved skin from
  // inside every lobe so the concave rear margins never cross triangles.
  const middle=.465;append(0,middle);
  for(let r=1;r<=rings;r++){
    const t=r/rings;
    for(const [x,z] of squashOutline)append(x*t,middle+(z-middle)*t);
  }
  const first=f.indices.length;
  for(let i=0;i<n;i++){
    const next=(i+1)%n;
    f.indices.push(start,start+1+i,start+1+next);
    for(let r=1;r<rings;r++){
      const a=start+1+(r-1)*n+i,b=start+1+(r-1)*n+next;
      f.indices.push(a,a+n,b+n,a,b+n,b);
    }
  }
  if(f.detailPatches){
    const far=[];
    for(let i=0;i<n;i+=2){
      const next=(i+2)%n,at=start+1+2*n,outer=start+1+(rings-1)*n;
      far.push(start,at+i,at+next,at+i,outer+i,outer+next,at+i,outer+next,at+next);
    }
    detailPatch(f,first,far);
  }
  f.surface?.(start,'palmate',uv);f.studySurface?.(start,'squash',uv,angle);
  f.bend?.(start*3,base,angle,.44,length);
}
