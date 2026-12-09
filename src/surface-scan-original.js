export function decodeScanBitmap(blob){
  return createImageBitmap(blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
}

// Blob URLs avoid a second download. If a local image source is unavailable,
// the existing photograph URL still works with the ordinary image loader.
export async function restoreScanImage(loader,blob,url){
  let local;
  try{
    local=URL.createObjectURL(blob);
    return await loader.loadAsync(local);
  }catch{return loader.loadAsync(url);}
  finally{if(local)URL.revokeObjectURL(local);}
}

export function retainScanBitmap(texture,bitmap,original){
  texture.onUpdate=()=>{
    texture.onUpdate=null;
    original().then(image=>{texture.image=image;bitmap.close();},error=>{
      // The successfully uploaded bitmap remains a source for another context.
      console.warn('표면 원본 이미지를 다시 열지 못했습니다.',error);
    });
  };
  return bitmap;
}
