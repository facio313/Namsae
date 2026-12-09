// Measure the optical centre and focal length in viewfinder units. These
// values describe the photograph even when the next screen has another shape.
export function measurePhotoFraming(camera,area,frame){
  if(!area.width||!area.height||!frame.width||!frame.height)return null;
  const m=camera.projectionMatrix.elements;
  return {
    focal:m[5]*area.height/(2*frame.height),
    centerX:((1-m[8])*area.width/2+area.left-frame.left)/frame.width,
    centerY:((1+m[9])*area.height/2+area.top-frame.top)/frame.height,
  };
}

export function fitPhotoFraming(camera,area,frame,framing){
  if(!area.width||!area.height||!frame.width||!frame.height)return;
  const m=camera.projectionMatrix.elements;
  const pixels=framing.focal*frame.height;
  m[0]=2*pixels/area.width;m[5]=2*pixels/area.height;
  m[8]=1-2*(frame.left-area.left+framing.centerX*frame.width)/area.width;
  m[9]=2*(frame.top-area.top+framing.centerY*frame.height)/area.height-1;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
