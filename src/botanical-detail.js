import {BufferAttribute} from 'three';

// Normals from the continuous midrib and cross-blade tangents. This avoids a
// dark crease along mirrored triangles or a hard shadow at each margin tooth.
export function gridNormals(f,start,rows,columns){
  const p=f.positions;
  for(let j=0;j<=rows;j++)for(let i=0;i<columns;i++){
    const prev=(start+Math.max(0,j-1)*columns+i)*3,next=(start+Math.min(rows,j+1)*columns+i)*3;
    const left=(start+j*columns+Math.max(0,i-1))*3,right=(start+j*columns+Math.min(columns-1,i+1))*3;
    const ax=p[right]-p[left],ay=p[right+1]-p[left+1],az=p[right+2]-p[left+2];
    const bx=p[next]-p[prev],by=p[next+1]-p[prev+1],bz=p[next+2]-p[prev+2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,n=Math.hypot(nx,ny,nz)||1;
    f.normals.push(nx/n,ny/n,nz/n);
  }
}

// Join two transverse sections with different numbers of ribs. A pointed
// end is a single vertex; the broad centre can have additional side lanes.
export function joinBladeRows(indices,previous,prevSides,ring,sides){
  if(!previous.length)return;
  if(previous.length===1){
    for(let j=0;j+1<ring.length;j++)indices.push(previous[0],ring[j+1],ring[j]);
    return;
  }
  if(ring.length===1){
    for(let j=0;j+1<previous.length;j++)indices.push(previous[j],previous[j+1],ring[0]);
    return;
  }
  let a=0,b=0;
  while(a<previous.length-1||b<ring.length-1){
    const x=prevSides[a+1]??Infinity,y=sides[b+1]??Infinity,old=previous[a];
    if(y<=x){indices.push(old,ring[b+1],ring[b]);b++;}
    if(x<=y){indices.push(old,previous[a+1],ring[b]);a++;}
  }
}

// Every range references the original vertices, tissue UVs and wilt target.
// A field can omit subpixel folds without adding a mesh or draw.
export function detailPatch(form,from,indices,distant=indices){
  if(form.detailPatches&&distant.length<form.indices.length-from)
    form.detailPatches.push({from,to:form.indices.length,indices,distant});
}

function samples(last,stride,mid){
  const keep=[];
  for(let i=0;i<=last;i++)if(i===last||i%stride===0||mid&&i===Math.floor(last/2))keep.push(i);
  return keep;
}

function grid(start,cols,ys,xs,reverse){
  const indices=[];
  for(let j=1;j<ys.length;j++)for(let k=1;k<xs.length;k++){
    const a=start+ys[j-1]*cols+xs[k-1],b=start+ys[j-1]*cols+xs[k];
    const c=start+ys[j]*cols+xs[k-1],d=start+ys[j]*cols+xs[k];
    if(reverse)indices.push(a,c,b,b,c,d);
    else indices.push(a,b,c,b,d,c);
  }
  return indices;
}

export function detailGrid(form,start,rows,cols,reverse=false,stepRow=2,stepCol=2,closed=false){
  if(!form.detailPatches)return;
  const length=cols-1,ys=samples(rows,stepRow,false),xs=samples(length,stepCol,true);
  const medium=grid(start,cols,ys,xs,reverse);
  // The veins of a tapering leaf and the belly of a fruit must both survive
  // at a distance. A closed tube also needs at least three radial facets.
  const coarseRows=samples(rows,Math.max(4,stepRow+1),true);
  let coarseCols;
  if(closed){
    const count=Math.min(length,Math.max(3,Math.ceil(length/4)));
    coarseCols=Array.from({length:count+1},(_,i)=>Math.round(i*length/count));
  }else{
    coarseCols=cols<=5?[0,Math.floor(length/2),length]:samples(length,Math.max(4,stepCol+1),true);
  }
  const distant=grid(start,cols,coarseRows,coarseCols,reverse);
  detailPatch(form,form.indices.length-rows*length*6,medium,distant.length<medium.length?distant:medium);
}

function countIndices(full,patches,key){
  return full.length-patches.reduce((sum,p)=>sum+p.to-p.from-p[key].length,0);
}
function pack(destination,offset,source,patches,key){
  let i=0;
  for(const p of patches){
    destination.set(source.subarray(i,p.from),offset);offset+=p.from-i;
    destination.set(p[key],offset);offset+=p[key].length;i=p.to;
  }
  destination.set(source.subarray(i),offset);
}

export function installPlantDetail(mesh,patches,nearDensity=193){
  if(!patches?.length)return;
  const geometry=mesh.geometry,full=geometry.index.array,nearCount=full.length;
  const middleCount=countIndices(full,patches,'indices'),farCount=countIndices(full,patches,'distant');
  if(nearCount-middleCount<180)return;
  const useFar=middleCount-farCount>=150,farStart=nearCount+middleCount;
  const all=new full.constructor(farStart+(useFar?farCount:0));all.set(full);
  pack(all,nearCount,full,patches,'indices');if(useFar)pack(all,farStart,full,patches,'distant');
  geometry.setIndex(new BufferAttribute(all,1));
  geometry.setDrawRange(0,nearCount);
  let colourLevel=0,shadowLevel=0;
  function density(camera,height){
    const lens=camera.projectionMatrix.elements[5]*height*.5;
    if(camera.isOrthographicCamera)return lens;
    const w=mesh.matrixWorld.elements,v=camera.matrixWorldInverse.elements;
    const depth=-(v[2]*w[12]+v[6]*w[13]+v[10]*w[14]+v[14]);
    return lens/Math.max(.01,depth);
  }
  function level(density,previous){
    if(density>nearDensity*(previous===0?177/193:209/193))return 0;
    return useFar&&density<(previous===2?117:96)?2:1;
  }
  function range(which){
    if(which===2)geometry.setDrawRange(farStart,farCount);
    else if(which===1)geometry.setDrawRange(nearCount,middleCount);
  }
  function select(renderer,unused,camera){
    colourLevel=camera.isPerspectiveCamera?level(density(camera,renderer.domElement.height),colourLevel):0;
    range(colourLevel);
  }
  function shadow(renderer,unused,camera,lightCamera){
    const map=renderer.getRenderTarget?.();
    if(!map||!lightCamera){select(renderer,unused,camera);return;}
    // A 1–2 cm notch cannot cast a separate shadow when a world metre
    // covers only a few depth-map texels. The colour pass still follows
    // the photographer's lens, independently of the shadow's resolution.
    const screen=camera.isPerspectiveCamera?density(camera,renderer.domElement.height):Infinity;
    shadowLevel=level(Math.min(screen,density(lightCamera,map.height)*1.34),shadowLevel);
    range(shadowLevel);
  }
  const restore=()=>geometry.setDrawRange(0,nearCount);
  const {onBeforeRender,onAfterRender,onBeforeShadow,onAfterShadow}=mesh;
  mesh.onBeforeRender=select;mesh.onAfterRender=restore;
  mesh.onBeforeShadow=shadow;mesh.onAfterShadow=restore;
  // An adult tree reuses its interactive mesh through leaf fall and return.
  const release=()=>Object.assign(mesh,{onBeforeRender,onAfterRender,onBeforeShadow,onAfterShadow});
  release.distantRange=useFar?{start:farStart,count:farCount}:{start:nearCount,count:middleCount};
  return release;
}
