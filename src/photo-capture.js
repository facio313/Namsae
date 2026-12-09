import * as THREE from 'three';

// The crop uses the same projection as the guide drawn over the live canvas.
// Rendering again at output resolution preserves leaf and timber detail.
export function captureFrame(renderer,world,camera,frame,size,draw=(scene,lens)=>renderer.render(scene,lens)){
  const area=renderer.domElement.getBoundingClientRect();
  const left=Math.max(0,frame.left-area.left),top=Math.max(0,frame.top-area.top);
  const width=Math.min(frame.width,area.width-left),height=Math.min(frame.height,area.height-top);
  if(width<1||height<1||!Number.isFinite(width+height))throw new Error('촬영 범위를 확인할 수 없습니다.');
  const output=document.createElement('canvas');
  output.width=Math.min(4096,Math.max(1,Math.round(size.width)));
  output.height=Math.min(4096,Math.max(1,Math.round(size.height)));
  const ctx=output.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('사진 파일을 만들 수 없습니다.');
  const fullSize=renderer.getSize(new THREE.Vector2()),pixelRatio=renderer.getPixelRatio();
  const lens=camera.clone();
  // Remap the rendered camera directly so a returning photo's off-centre
  // projection is preserved in the downloaded image too.
  const crop=new THREE.Matrix4().set(
    area.width/width,0,0,(area.width-2*left-width)/width,
    0,area.height/height,0,(2*top+height-area.height)/height,
    0,0,1,0,
    0,0,0,1
  );
  lens.projectionMatrix.premultiply(crop);
  lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
  try{
    renderer.setDrawingBufferSize(output.width,output.height,1);
    draw(world,lens);
    ctx.drawImage(renderer.domElement,0,0);
  }finally{
    renderer.setDrawingBufferSize(fullSize.x,fullSize.y,pixelRatio);
    draw(world,camera);
  }
  return output;
}
