import {imageSize,PHOTO_BASE64_LIMIT} from './garden-photo-album.js';

const ratios={'16:9':[16,9],'1:1':[1,1],'4:5':[4,5]};

export function albumDimensions(ratio,longEdge=360){
  if(!Object.hasOwn(ratios,ratio))throw new Error('사진 화면비를 확인해 주세요.');
  const [w,h]=ratios[ratio],scale=Math.floor(Math.min(360,longEdge)/Math.max(w,h));
  if(!Number.isFinite(scale)||scale<1)throw new Error('사진 크기를 확인해 주세요.');
  return {width:w*scale,height:h*scale};
}

export function isFrameInside(frame,view){
  if(!frame||!view)return false;
  return Number.isFinite(frame.left+frame.top+frame.width+frame.height+view.left+view.top+view.width+view.height)&&
    frame.width>=2&&frame.height>=2&&frame.left>=view.left-.5&&frame.top>=view.top-.5&&
    frame.left+frame.width<=view.left+view.width+.5&&frame.top+frame.height<=view.top+view.height+.5;
}

export function hasScenePixels(source){
  if(!source||source.width<2||source.height<2)return false;
  // Check the scene before the optional title strip can cover a lost frame.
  const probe=document.createElement('canvas');probe.width=probe.height=8;
  const context=probe.getContext('2d',{willReadFrequently:true});if(!context)return false;
  context.drawImage(source,0,0,8,8);
  const {data}=context.getImageData(0,0,8,8);
  for(let i=0;i<data.length;i+=4)if(data[i+3]&&data[i]+data[i+1]+data[i+2]>0)return true;
  return false;
}

export function encodeAlbumPhoto(source,ratio){
  if(!Object.hasOwn(ratios,ratio))throw new Error('사진 화면비를 확인해 주세요.');
  const [w,h]=ratios[ratio];
  if(!Number.isInteger(source?.width)||!Number.isInteger(source?.height)||source.width<2||source.height<2||source.width*h!==source.height*w){
    throw new Error('촬영한 화면과 사진 비율이 맞지 않아요.');
  }
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('사진일지 그림을 만들 수 없어요.');
  for(const limit of [360,304,256,208,160,112]){
    const {width,height}=albumDimensions(ratio,Math.min(limit,Math.max(source.width,source.height)));
    canvas.width=width;canvas.height=height;
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,width,height);
    for(const quality of [.84,.70,.56]){
      const image=canvas.toDataURL('image/jpeg',quality);
      if(image.length>PHOTO_BASE64_LIMIT)continue;
      const size=imageSize(image);
      if(!size||size.width!==width||size.height!==height)throw new Error('촬영한 그림을 읽을 수 없어요.');
      return {image,width,height};
    }
  }
  throw new Error('사진일지에 들어갈 크기로 줄이지 못했어요.');
}
