import {Color,MathUtils,Vector3} from 'three';
import {polar} from './model-form.js';
import {detailGrid,gridNormals} from './botanical-detail.js';
import {stalk} from './botanical-stalk.js';

const tau=2*Math.PI;

// The blade grows out of the open overlapping sheath. Its pale collar and
// raised back lip mark the junction between blade and culm.
export function maizeSheath(f,foot,lip,angle,radius,shade){
  const start=f.positions.length/3,n=10,uv=[],from=new Color(shade),edge=new Color('#a2b675'),ink=new Color();
  const axis=lip.clone().sub(foot).normalize(),u=polar(angle,1,0).projectOnPlane(axis).normalize(),v=axis.clone().cross(u);
  const normal=new Vector3(),p=new Vector3(),rows=[0,.57,.89,1];
  for(const [j,t] of rows.entries())for(let i=0;i<=n;i++){
    const s=i/n,a=(s-.5)*tau*(1.04-.114*t),side=Math.cos(a);
    normal.copy(u).multiplyScalar(side).addScaledVector(v,Math.sin(a));
    const r=radius*(1.13-.14*t+.036*Math.sin(Math.PI*s)+.078*t**4);
    p.copy(foot).lerp(lip,t).addScaledVector(normal,r);
    p.addScaledVector(axis,radius*t**3*(.20+.49*side+.13*Math.sin(a)));
    normal.addScaledVector(axis,.06-.13*t).normalize();
    f.positions.push(p.x,p.y,p.z);f.normals.push(normal.x,normal.y,normal.z);
    ink.copy(from).lerp(edge,.12*t+(j===3?.38:.04)*(.58+.41*s));
    f.colors.push(ink.r,ink.g,ink.b);uv.push(s,t);
    if(j<3&&i<n){const k=start+j*(n+1)+i;f.indices.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);}
  }
  detailGrid(f,start,3,n+1,false,2,2,true);
  f.surface(start,'parallel',uv);f.studySurface(start,'maize-sheath',uv);
}

export function maizeBraceRoots(f,growth,center,radii,phase){
  if(growth<=.445)return;
  for(let row=0;row<2;row++){
    const t=row?.065:.036,node=center(t),stalkWidth=radii(t),count=row?4:6;
    for(let j=0;j<count;j++){
      const a=phase+j*tau/count+row*.51+.11*Math.sin(j*2.61);
      const born=.445+.21*row+.041*(.5+.5*Math.cos(j*1.67+phase));
      const growthAtNode=MathUtils.smoothstep(growth,born,born+.16);
      if(!growthAtNode)continue;
      const seat=node.clone().add(polar(a,stalkWidth*.89,-.0008));
      const breadth=(.039+.015*row+.014*Math.sin(j+phase)**2)*growthAtNode;
      const reach=seat.clone().add(polar(a+.15*(row-.5),breadth,0));
      const soil=f.soilAt?.(reach.x,reach.z)??0;
      reach.y=seat.y+((soil-.0058)-seat.y)*growthAtNode;
      const elbow=seat.clone().lerp(reach,.42).add(polar(a,.007*growthAtNode,.014*growthAtNode));
      const shoulder=seat.clone().lerp(elbow,.37),end=elbow.clone().lerp(reach,.76);
      const w=(.0067-.0008*row)*Math.sqrt(growthAtNode);
      const collar=row?'#ab917b':'#b4a48a';
      stalk(f,[seat,shoulder,elbow,end,reach],[w*.83,w,w*.83,w*.55,w*.31],
        [collar,collar,'#bcae87','#b0a277','#938268'],{sides:6,pattern:'stalk',capEnd:true});
    }
  }
}

export function maizeBlade(f,base,a,length,width,age,index,tint){
  const start=f.positions.length/3,rows=15,cols=7,uv=[];
  const color=new Color(f.palette?.[tint]??tint),ridge=new Color('#bbc687'),ink=new Color();
  const twist=Math.sin(index*2.03)*.70+.21;
  for(let j=0;j<=rows;j++){
    const t=j/rows,spread=t**1.34,arch=Math.sin(t**.84*Math.PI);
    const direction=a+(.11+.14*age)*Math.sin(index*1.62)*t+.096*Math.sin(t*Math.PI)*Math.cos(index);
    const ca=Math.cos(direction),sa=Math.sin(direction);
    const breadth=width*(.24*(1-t)+.92*Math.sin(t**.85*Math.PI)**.77+.009);
    const centerY=length*((.28-.36*age)*t+(.47+.04*Math.sin(index))*arch);
    const along=length*(.12*t+.88*spread),curve=width*.27*Math.sin(3*t+index)*t;
    // The sheathing base stands almost upright. The blade flattens, then
    // twists and curls downward as its distal section bears its own weight.
    const turn=twist*t+.19*Math.sin(t*7+index)*t;
    for(let k=0;k<cols;k++){
      const s=(k-3)/3,edge=Math.abs(s),ripple=Math.sin(17*t+index+2.2*s)*t*edge**2;
      const cross=s*breadth*(1+.045*ripple)*Math.cos(turn)+curve;
      const wave=width*(.089*ripple+.031*Math.sin(31*t+index*.7)*edge**3*t);
      const y=centerY+s*breadth*Math.sin(turn)+(1-edge**.67)*breadth*(.11+.14*(1-t))+wave;
      f.positions.push(base.x+ca*along-sa*cross,base.y+y,base.z+sa*along+ca*cross);
      ink.copy(color).lerp(ridge,(k===3?.24:.011)*(1-t*.61));
      ink.multiplyScalar(.99+.045*edge+.028*Math.sin(t*4.1+s));
      f.colors.push(ink.r,ink.g,ink.b);uv.push(.5+s*.48,t);
    }
  }
  gridNormals(f,start,rows,cols);
  for(let j=0;j<rows;j++)for(let k=0;k<cols-1;k++){const v=start+j*cols+k;f.indices.push(v,v+1,v+cols,v+1,v+cols+1,v+cols);}
  detailGrid(f,start,rows,cols,false,3,3);
  f.surface(start,'parallel',uv);f.studySurface(start,'corn',uv,a);f.bend(start*3,base,a,.465,length,.19);
}

