import {MathUtils} from 'three';

// A tree's litter falls within its crown and drifts a little to the lee of
// its trunk. The geometry already marks compacted paths, gravel and shore.
// Coastal sand and forest humus occupy opposite ends of the same channel.
export function coverUnderTrees(geometry,trees,region){
  const pos=geometry.getAttribute('position'),cover=geometry.getAttribute('substrate'),cells=new Map();
  const cell=5,key=(x,z)=>x*1024+z;
  for(const tree of trees){
    if(tree.h<1.75)continue;
    const crown={oak:.30,birch:.25,willow:.32,laurel:.245,pine:.225,fir:.22,larch:.23}[tree.species]??.235;
    const length=Math.min(3.75,tree.h*crown)+tree.r*.53;
    const phase=Math.sin(tree.x*1.73+tree.z*.41),width=length*(.83+.12*phase);
    const x=tree.x+length*.12*phase,z=tree.z-length*.11;
    const patch={x,z,ix:1/length,iz:1/width,phase};
    for(let i=Math.floor((x-length*1.11)/cell);i<=Math.floor((x+length*1.11)/cell);i++)
      for(let j=Math.floor((z-width*1.11)/cell);j<=Math.floor((z+width*1.11)/cell);j++){
        const id=key(i,j);let bin=cells.get(id);if(!bin)cells.set(id,bin=[]);bin.push(patch);
      }
  }
  const coast=region==='coast';
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),bin=cells.get(key(Math.floor(x/cell),Math.floor(z/cell)));
    if(!bin)continue;
    const existing=cover.getY(i);
    if(coast&&existing>.09)continue;
    let duff=coast?0:existing;
    for(const t of bin){
      const dx=(x-t.x)*t.ix,dz=(z-t.z)*t.iz,fringe=.075*Math.sin(3.74*x+z+t.phase)*Math.cos(1.82*z-.73*x);
      const distance=Math.sqrt(dx*dx+dz*dz)+fringe;
      const fallen=(1.-MathUtils.smoothstep(distance,.38,1.06))*.95;
      duff=Math.max(duff,fallen);
    }
    cover.setY(i,coast?(duff>.01?-duff:existing):duff);
  }
  cover.needsUpdate=true;
}
