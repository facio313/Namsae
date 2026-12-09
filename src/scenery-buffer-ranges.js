// These dynamic attributes each keep one pending interval. WebGL may skip a
// culled mesh for several frames before it consumes that interval.
export function updateSceneryRange(attribute,start,end){
  if(end<=start)return;
  const pending=attribute.updateRanges[0];
  if(pending){
    end=Math.max(end,pending.start+pending.count);
    pending.start=Math.min(start,pending.start);pending.count=end-pending.start;
  }else attribute.addUpdateRange(start,end-start);
  attribute.needsUpdate=true;
}

// Meadow plants have immutable placement matrices. A visibility change can
// shorten a draw or keep a previous slot without writing that matrix again.
export function staticPlantBatch(mesh){
  const sources=[],attribute=mesh.instanceMatrix;
  let first=Infinity,end=0;
  attribute.onUpload(()=>attribute.clearUpdateRanges());
  return {
    mesh,
    begin(){mesh.count=0;first=Infinity;end=0;},
    add(matrix){
      const i=mesh.count++;
      if(sources[i]===matrix)return;
      mesh.setMatrixAt(i,matrix);sources[i]=matrix;first=Math.min(first,i);end=i+1;
    },
    finish(){mesh.visible=mesh.count>0;updateSceneryRange(attribute,first*16,end*16);}
  };
}
