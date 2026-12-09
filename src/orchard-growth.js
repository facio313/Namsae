import {MathUtils} from 'three';

const ease=(age,start,end)=>MathUtils.smoothstep(age,start,end);

export function boleWidth(maturity){return .23+.77*maturity**.83;}
export function treeScale(stage,maturity,id='plum'){
  const whip={apple:.174,plum:.242,satsuma:.295}[id];
  return whip+(1-whip)*maturity**.91;
}

export function growthScaffold(forms,anchor,order){
  if(!forms.growth)return null;
  const born=.034+.33*order+.044*Math.sin(1.34+order*14.)**2;
  const branch={anchor,born,full:.49+.40*order,wood:[],leaf:[]};
  for(const part of ['wood','leaf'])branch[part].push(forms[part].positions.length/3);
  forms.growth.branches.push(branch);return branch;
}

export function closeScaffold(forms,branch,firstCut){
  if(!branch)return;
  for(const part of ['wood','leaf'])branch[part].push(forms[part].positions.length/3);
  for(let k=firstCut;k<forms.cutSites.length;k++)forms.growth.cuts[k]=branch;
}

export function growingCut(point,branch,age){
  if(branch&&age<1)point.lerp(branch.anchor,1-ease(age,branch.born,branch.full));
  return point;
}

function contract(data,from,to,anchor,factor){
  if(factor>=1)return;
  const x=anchor.x*(1-factor),y=anchor.y*(1-factor),z=anchor.z*(1-factor);
  for(let i=from*3;i<to*3;i+=3){
    data[i]=x+data[i]*factor;data[i+1]=y+data[i+1]*factor;data[i+2]=z+data[i+2]*factor;
  }
}

// A leaf opens at its own petiole and follows the parent limb out of its bud.
// All growth poses share the final tree's wood, leaf positions, cuts and roots.
// A stem that has not emerged yet contracts exactly to its insertion point.
export function growingGeometry(mesh,part,forms){
  const growth=forms?.growth;
  if(!growth||!mesh.visible||!['wood','leaf'].includes(part))return null;
  const geometry=mesh.geometry,position=geometry.attributes.position,adult=position.array.slice();
  const branches=growth.branches.map(b=>({...b,range:b[part]}));
  const leaves=part==='leaf'?growth.leaves:[];
  let branchIndex=0;
  for(const leaf of leaves){
    while(branchIndex<branches.length&&branches[branchIndex].range[1]<=leaf.first)branchIndex++;
    const b=branches[branchIndex],attached=b&&leaf.first>=b.range[0];
    const order=.5+.5*Math.sin(leaf.at.x*14.23+leaf.at.z*19.08+leaf.at.y*8.13);
    leaf.born=attached?Math.max(.115,b.born+.028)+.14*order:.18+.17*order;
    leaf.full=Math.min(.98,leaf.born+.21+.17*order);
  }
  // Retain the mature bound for frustum culling while the crown expands.
  geometry.computeBoundingSphere();
  let previous=-1;
  return age=>{
    if(age!==1&&Math.abs(previous-age)<.0013)return;
    previous=age;const target=position.array;target.set(adult);
    if(age<1){
      for(const leaf of leaves){
        const unfold=ease(age,leaf.born,leaf.full);
        contract(target,leaf.first,leaf.last,leaf.at,leaf.retained?.76+.24*unfold:unfold);
      }
      for(const branch of branches){
        contract(target,branch.range[0],branch.range[1],branch.anchor,ease(age,branch.born,branch.full));
      }
    }
    position.needsUpdate=true;geometry.computeBoundingBox();
  };
}

export function openingBlossoms(mesh,blooms){
  if(!blooms?.length||!mesh.visible)return null;
  const geometry=mesh.geometry,positions=geometry.attributes.position,open=positions.array.slice();
  const normals=geometry.attributes.normal,atRest=normals.array.slice();
  let last=-1;
  return ripeness=>{
    const age=Math.max(0,Math.min(1,(ripeness-.10)/.30));
    if(Math.abs(age-last)<.002)return;
    last=age;
    const target=positions.array,posed=normals.array;
    for(const flower of blooms){
      const {at,normal,offset}=flower,opening=ease(age,offset,offset+.38);
      const fading=ease(age,.69+offset,1.+offset*.24),spread=.20+.80*opening-.31*fading;
      const bend=.73*(1.-opening)-.39*fading,down=.15*fading;
      for(let i=3*flower.first;i<3*flower.last;i+=3){
        const x=open[i]-at.x,y=open[i+1]-at.y,z=open[i+2]-at.z;
        const axial=x*normal.x+y*normal.y+z*normal.z;
        const cross=Math.sqrt(Math.max(0,x*x+y*y+z*z-axial*axial));
        const fold=axial*(1.-spread)+cross*bend;
        target[i]=at.x+spread*x+fold*normal.x;
        target[i+1]=at.y+spread*y+fold*normal.y-cross*down;
        target[i+2]=at.z+spread*z+fold*normal.z;
        // The outside of the bud turns into the petal face. Transport its
        // normal through the same radial fold so its moving high light follows.
        const radial=cross>1.e-7?1/cross:0;
        const rx=(x-normal.x*axial)*radial,ry=(y-normal.y*axial)*radial,rz=(z-normal.z*axial)*radial;
        const height=atRest[i]*normal.x+atRest[i+1]*normal.y+atRest[i+2]*normal.z;
        let nx=(atRest[i]-normal.x*height)/spread+normal.x*height;
        let ny=(atRest[i+1]-normal.y*height)/spread+normal.y*height;
        let nz=(atRest[i+2]-normal.z*height)/spread+normal.z*height;
        const turn=(bend*height-down*ny)/(spread-down*ry);
        nx-=rx*turn;ny-=ry*turn;nz-=rz*turn;
        const length=1/(Math.hypot(nx,ny,nz)||1);
        posed[i]=nx*length;posed[i+1]=ny*length;posed[i+2]=nz*length;
      }
    }
    positions.needsUpdate=true;normals.needsUpdate=true;
  };
}
