import {decodeScanBitmap} from './surface-scan-original.js';

export default async function decodeSurfaceScan({data}){
  const url=typeof data==='string'?data:data.url;
  try{
    let blob=data.blob;
    if(!blob){
      const response=await fetch(url);
      if(!response.ok)throw new Error('Surface scan '+response.status);
      blob=await response.blob();
    }
    const bitmap=await decodeScanBitmap(blob);
    self.postMessage({url,blob,bitmap},[bitmap]);
  }catch(error){self.postMessage({url,error:String(error)});}
}
if(typeof self!=='undefined'&&typeof document==='undefined')self.onmessage=decodeSurfaceScan;
