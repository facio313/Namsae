// Vertical projection onto a stored triangle. Indices address the packed xyz
// array directly so the walking loop can query it without allocating vectors.
function heightOnFace(vertices,a,b,c,x,z){
  const bx=vertices[b]-vertices[a],bz=vertices[b+2]-vertices[a+2];
  const cx=vertices[c]-vertices[a],cz=vertices[c+2]-vertices[a+2];
  const dx=x-vertices[a],dz=z-vertices[a+2],det=bx*cz-bz*cx;
  const u=(dx*cz-dz*cx)/det,v=(bx*dz-bz*dx)/det;
  if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001){
    return vertices[a+1]+u*(vertices[b+1]-vertices[a+1])+v*(vertices[c+1]-vertices[a+1]);
  }
}

// Terrain is laid on a jittered grid. Its analytical height function still
// describes the part of the landscape outside the mesh.
export function terrainContact(geometry,count,spacing,outside,rowCount=count){
  const vertices=geometry.attributes.position.array,indices=geometry.index.array;
  const middle=(count-1)*.5,middleRow=(rowCount-1)*.5,last=count-2,lastRow=rowCount-2;
  function heightInCell(x,z,col,row){
    const start=(row*(count-1)+col)*6;
    for(let i=start;i<start+6;i+=3){
      const h=heightOnFace(vertices,indices[i]*3,indices[i+1]*3,indices[i+2]*3,x,z);
      if(h!==undefined)return h;
    }
  }
  return (x,z)=>{
    const col=Math.floor(x/spacing+middle),row=Math.floor(z/spacing+middleRow);
    if(col< -1||row< -1||col>last+1||row>lastRow+1)return outside(x,z);
    if(col>=0&&col<=last&&row>=0&&row<=lastRow){
      const h=heightInCell(x,z,col,row);
      if(h!==undefined)return h;
    }
    // Jitter is less than a fifth of a cell. Only a neighbouring cell can
    // contain a point that fell beyond its nominal square.
    for(let j=Math.max(0,row-1);j<=Math.min(lastRow,row+1);j++){
      for(let i=Math.max(0,col-1);i<=Math.min(last,col+1);i++){
        if(i===col&&j===row)continue;
        const h=heightInCell(x,z,i,j);
        if(h!==undefined)return h;
      }
    }
    return outside(x,z);
  };
}

// Soil crumbs, straw and paving share an exact upper surface. Index just the
// upward faces in the horizontal footprint touched by each triangle.
export function meshContact(geometry,cellSize){
  const vertices=geometry.attributes.position.array,indices=geometry.index?.array,cells=new Map();
  const key=(i,j)=>i*65536+j,cell=coordinate=>Math.floor(coordinate/cellSize);
  const length=indices?indices.length:vertices.length/3;
  for(let t=0;t<length;t+=3){
    const a=(indices?indices[t]:t)*3,b=(indices?indices[t+1]:t+1)*3,c=(indices?indices[t+2]:t+2)*3;
    const up=(vertices[b+2]-vertices[a+2])*(vertices[c]-vertices[a])-(vertices[b]-vertices[a])*(vertices[c+2]-vertices[a+2]);
    if(up<=1e-12)continue;
    const minX=cell(Math.min(vertices[a],vertices[b],vertices[c])),maxX=cell(Math.max(vertices[a],vertices[b],vertices[c]));
    const minZ=cell(Math.min(vertices[a+2],vertices[b+2],vertices[c+2])),maxZ=cell(Math.max(vertices[a+2],vertices[b+2],vertices[c+2]));
    for(let i=minX;i<=maxX;i++)for(let j=minZ;j<=maxZ;j++){
      const id=key(i,j);
      if(!cells.has(id))cells.set(id,[]);
      cells.get(id).push(a,b,c);
    }
  }
  return (x,z,base=-Infinity)=>{
    const nearby=cells.get(key(cell(x),cell(z)));
    if(!nearby)return base;
    let top=base;
    for(let i=0;i<nearby.length;i+=3){
      const h=heightOnFace(vertices,nearby[i],nearby[i+1],nearby[i+2],x,z);
      if(h>top)top=h;
    }
    return top;
  };
}
