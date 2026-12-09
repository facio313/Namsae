import {ImageLoader,Texture} from 'three';
import {decodeScanBitmap,restoreScanImage,retainScanBitmap} from './surface-scan-original.js';
import SurfaceScanWorker from './surface-scan-worker.js?worker&inline';

let worker;
const jobs=new Map();
function close(){worker?.terminate();worker=null;}
function failed(event){
  const error=new Error(event.message||'Could not receive the surface photograph');
  for(const job of jobs.values())job.reject(error);
  jobs.clear();close();
}
async function decode(url){
  let photo=url;
  if(url.startsWith('blob:')){
    const blob=await (await fetch(url)).blob();
    // In a file document WebKit's opaque worker can receive a Blob but
    // cannot read it. The owner can decode the same pixels asynchronously.
    if(location.protocol==='file:')return {url,blob,bitmap:await decodeScanBitmap(blob)};
    photo={url,blob};
  }
  return new Promise((resolve,reject)=>{
    if(!worker){
      const current=worker=new SurfaceScanWorker();
      current.onmessage=({data})=>{
        const job=jobs.get(data.url);
        if(worker!==current||!job){data.bitmap?.close();return;}
        jobs.delete(data.url);
        if(!jobs.size)close();
        if(data.bitmap)job.resolve(data);else job.reject(new Error(data.error));
      };
      current.onerror=current.onmessageerror=event=>{if(worker===current)failed(event);};
    }
    jobs.set(url,{resolve,reject});
    try{worker.postMessage(photo);}
    catch(error){jobs.delete(url);if(!jobs.size)close();reject(error);}
  });
}

export function loadSurfaceScan(url,complete,failed){
  const texture=new Texture(),loader=new ImageLoader();
  const absolute=new URL(url,document.baseURI).href;
  decode(absolute).then(({blob,bitmap})=>{
    // Keep the encoded source for camera/lens renderers and future context
    // restores. Its temporary flipped pixels are needed for the first upload.
    return retainScanBitmap(texture,bitmap,()=>restoreScanImage(loader,blob,url));
  },()=>loader.loadAsync(url)).then(image=>{texture.image=image;texture.needsUpdate=true;complete();},failed);
  return texture;
}
