import {zlibSync,unzlibSync} from 'three/addons/libs/fflate.module.js';

// The JSON envelope, including photo thumbnails and every other extension,
// retains its existing 1 MiB file limit. Only an otherwise oversized garden
// uses this representation of its bounded precision-care tables.
export const CARE_ENCODING='zlib-v1';
const RAW_LIMIT=4*1024*1024;
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
let lastPlain='',lastPacked=null;
function base64(bytes){
  const parts=[];
  for(let i=0;i<bytes.length;i+=8192)parts.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
  return btoa(parts.join(''));
}
function adler32(bytes){
  let a=1,b=0;
  for(let i=0;i<bytes.length;){
    const end=Math.min(bytes.length,i+5552);
    for(;i<end;i++){a+=bytes[i];b+=a;}
    a%=65521;b%=65521;
  }
  return (b*65536+a)>>>0;
}
export function packCareState(care){
  const text=JSON.stringify(care);
  if(text===lastPlain)return lastPacked;
  const bytes=encoder.encode(text);
  if(bytes.length>RAW_LIMIT)return null;
  const data=base64(zlibSync(bytes,{level:1}));
  lastPlain=text;lastPacked=Object.freeze({version:1,encoding:CARE_ENCODING,bytes:bytes.length,data});
  return lastPacked;
}
export function unpackCareState(record){
  if(record?.version!==1||record.encoding!==CARE_ENCODING||Object.keys(record).length!==4||
      !Number.isSafeInteger(record.bytes)||record.bytes<1||record.bytes>RAW_LIMIT||typeof record.data!=='string'||
      !record.data.length||record.data.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(record.data))return null;
  try{
    const binary=atob(record.data),packed=Uint8Array.from(binary,c=>c.charCodeAt(0));
    if(packed.length<6)return null;
    const bytes=unzlibSync(packed,{out:new Uint8Array(record.bytes+1)});
    if(bytes.length!==record.bytes)return null;
    const checksum=new DataView(packed.buffer,packed.byteOffset+packed.byteLength-4,4).getUint32(0);
    if(adler32(bytes)!==checksum)return null;
    return JSON.parse(decoder.decode(bytes));
  }catch{return null;}
}
