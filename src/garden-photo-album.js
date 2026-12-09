import {MIN_WALK_PITCH,MAX_WALK_PITCH} from './view-elevation.js';
import {CROPS,REGIONS} from './farm.js';
import {getSeason} from './seasons.js';
import {validPortraitStance} from './photo-portrait-stance.js';
import {trailSpec} from './trail-world-paths.js';

export const PHOTO_LIMIT=20;
export const PHOTO_BASE64_LIMIT=24000;
export const PHOTO_MAX_EDGE=1024;
const ratios={'16:9':[16,9],'1:1':[1,1],'4:5':[4,5]};
const kinds=['garden','island','mist','trail','cottage','conservatory'];
const weather=['clear','cloudy','rain','mist','snow'];
const originalFiles=new WeakMap();
const owns=(table,id)=>typeof id==='string'&&Object.hasOwn(table,id);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const range=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi;
const reply=(ok,code,message,id)=>id===undefined?{ok,code,message}:{ok,code,message,id};

function noteText(value){
  return Array.from(value.replace(/[\t\r\n\u2028\u2029]+/gu,' ').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,'').replace(/\s+/gu,' ').trim()).slice(0,60).join('');
}

function readSite(site){
  if(!kinds.includes(site?.kind)||!owns(REGIONS,site.regionId))return null;
  const {kind,regionId}=site;
  if((kind==='island'&&regionId!=='coast')||(kind==='mist'&&regionId!=='meadow')||(kind==='conservatory'&&regionId!=='highland'))return null;
  if(kind==='trail'){
    if(!trailSpec(site.from,site.to)||(regionId!==site.from&&regionId!==site.to))return null;
    return {kind,regionId,from:site.from,to:site.to};
  }
  return {kind,regionId};
}

export function samePhotoSite(a,b){
  const left=readSite(a),right=readSite(b);
  if(!left||!right||left.kind!==right.kind)return false;
  if(left.kind==='trail')return (left.from===right.from&&left.to===right.to)||(left.from===right.to&&left.to===right.from);
  return left.regionId===right.regionId;
}

function readPortraitGear(g){
  if(!g||!['plant','water','harvest','inspect','none'].includes(g.tool)||!range(g.lamp,0,1))return null;
  const gear={tool:g.tool,lamp:g.lamp};
  if(g.cropId!==undefined){
    if(g.tool!=='plant'||!owns(CROPS,g.cropId))return null;
    gear.cropId=g.cropId;
  }
  if(g.grip!==undefined){
    if(g.tool==='none'||!Array.isArray(g.grip)||g.grip.length!==4||
      !g.grip.every(v=>Number.isInteger(v)&&Math.abs(v)<=1000)||Math.abs(Math.hypot(...g.grip)-1000)>2)return null;
    gear.grip=g.grip.slice();
  }
  return gear;
}

function readPose(pose){
  if(!pose||!['wide','shoulder'].includes(pose.mode)||!range(pose.x,-128,128)||!range(pose.z,-128,128)||
    !Number.isFinite(pose.angle)||!Number.isFinite(pose.yaw)||!range(pose.pitch,MIN_WALK_PITCH,MAX_WALK_PITCH)||!range(pose.distance,2.7,26))return null;
  const {x,z,angle,yaw,pitch,distance,mode}=pose;
  const out={x,z,angle,yaw,pitch,distance,mode};
  if(pose.shoulderWidth!==undefined){
    if(mode!=='shoulder'||!range(pose.shoulderWidth,.16,1))return null;
    out.shoulderWidth=pose.shoulderWidth;
  }
  if(pose.focus){
    const f=pose.focus;
    if(!range(f.x,-128,128)||!range(f.z,-128,128)||!range(f.y,-12,65)||!range(f.reach,.30,6.01)||Math.hypot(f.x-x,f.z-z)>9)return null;
    if(f.kind!==undefined&&(f.kind!=='gardener'||Math.hypot(f.x-x,f.z-z)>.85))return null;
    out.focus={x:f.x,y:f.y,z:f.z,reach:f.reach,...(f.kind?{kind:f.kind}:{})};
    if(f.gear!==undefined){
      const gear=readPortraitGear(f.gear);
      if(f.kind!=='gardener'||!gear)return null;
      out.focus.gear=gear;
    }
    if(f.stance!==undefined){
      if(f.kind!=='gardener'||!validPortraitStance(f.stance))return null;
      out.focus.stance=f.stance.slice();
    }
  }
  return out;
}

const u16=(a,p)=>a[p]*256+a[p+1];
const le24=(a,p)=>a[p]+256*a[p+1]+65536*a[p+2];
const le32=(a,p)=>le24(a,p)+16777216*a[p+3];
const ascii=(a,p)=>String.fromCharCode(a[p],a[p+1],a[p+2],a[p+3]);
const dimensions=(width,height)=>Number.isInteger(width)&&Number.isInteger(height)&&range(width,1,PHOTO_MAX_EDGE)&&range(height,1,PHOTO_MAX_EDGE)?{width,height}:null;

// Walk frame/scan boundaries as well as the signature. A partial upload with
// only a size header must never become a photo in the album.
function jpegSize(a){
  if(a[0]!==255||a[1]!==216)return null;
  let p=2,frame=null,scanned=false;
  while(p<a.length){
    if(a[p++]!==255)return null;
    while(a[p]===255)p++;
    const marker=a[p++];
    if(marker===217)return p===a.length&&scanned?frame:null;
    if(!marker||marker===216||(marker>=208&&marker<=215)||p+2>a.length)return null;
    const size=u16(a,p),end=p+size;
    if(size<2||end>a.length)return null;
    if(marker>=192&&marker<=207&&![196,200,204].includes(marker)){
      const components=a[p+7];
      if(frame||![8,12,16].includes(a[p+2])||!range(components,1,4)||size!==8+3*components)return null;
      frame=dimensions(u16(a,p+5),u16(a,p+3));if(!frame)return null;
    }
    if(marker!==218){p=end;continue;}
    if(!frame||!range(a[p+2],1,4)||size!==6+2*a[p+2])return null;
    p=end;const begin=p;
    while(p<a.length){
      if(a[p]!==255){p++;continue;}
      let next=p+1;while(a[next]===255)next++;
      if(a[next]===0||(a[next]>=208&&a[next]<=215)){p=next+1;continue;}
      break;
    }
    if(p===begin)return null;
    scanned=true;
  }
  return null;
}

function webpSize(a){
  if(a.length<22||ascii(a,0)!=='RIFF'||ascii(a,8)!=='WEBP'||le32(a,4)!==a.length-8)return null;
  let p=12,canvas=null,image=null;
  while(p+8<=a.length){
    const type=ascii(a,p),length=le32(a,p+4),start=p+8,end=start+length;
    p=end+(length%2);
    if(p>a.length||(length%2&&a[end]!==0))return null;
    if(type==='ANIM'||type==='ANMF')return null;
    if(type==='VP8X'){
      if(canvas||image||start!==20||length!==10||(a[start]&0xc3)||a[start+1]||a[start+2]||a[start+3])return null;
      canvas=dimensions(1+le24(a,start+4),1+le24(a,start+7));if(!canvas)return null;
    }
    if(type==='VP8 '){
      const tag=le24(a,start);
      if(image||length<11||(tag&1)||!(tag&16)||((tag>>1)&7)>3||(tag>>5)>length-10||
        a[start+3]!==157||a[start+4]!==1||a[start+5]!==42)return null;
      image=dimensions((a[start+6]+a[start+7]*256)&16383,(a[start+8]+a[start+9]*256)&16383);if(!image)return null;
    }
    if(type==='VP8L'){
      if(image||length<6||a[start]!==47||(a[start+4]>>5)!==0)return null;
      const packed=le32(a,start+1);
      image=dimensions(1+(packed&16383),1+(Math.floor(packed/16384)&16383));if(!image)return null;
    }
  }
  if(p!==a.length||!image||(canvas&&(canvas.width!==image.width||canvas.height!==image.height)))return null;
  return image;
}

export function imageSize(url){
  if(typeof url!=='string'||url.length>PHOTO_BASE64_LIMIT+23)return null;
  const image=/^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
  if(!image||image[0].length!==url.length||image[2].length>PHOTO_BASE64_LIMIT||image[2].length%4!==0)return null;
  // Reject non-canonical trailing bits accepted by forgiving base64 decoders.
  const raw=atob(image[2]);if(btoa(raw)!==image[2])return null;
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return image[1]==='jpeg'?jpegSize(bytes):webpSize(bytes);
}

function readPhoto(input,legacy=false){
  if(!input||!owns(ratios,input.ratio)||!count(input.day)||input.day<1||!count(input.hour)||input.hour>23||
    !count(input.minute)||input.minute>59||!weather.includes(input.weatherId)||!range(input.temperature,-80,80)||
    (input.note!==undefined&&typeof input.note!=='string'))return null;
  const season=getSeason(input.day);
  if(input.year!==season.year||input.seasonDay!==season.seasonDay||input.seasonId!==season.id)return null;
  const showAvatar=legacy&&input.showAvatar===undefined?true:input.showAvatar;
  const showInfo=legacy&&input.showInfo===undefined?true:input.showInfo;
  if(typeof showAvatar!=='boolean'||typeof showInfo!=='boolean')return null;
  let framing;
  if(input.framing!==undefined){
    const f=input.framing;
    if(!f||!range(f.focal,.05,50)||!range(f.centerX,-4,5)||!range(f.centerY,-4,5))return null;
    framing={focal:f.focal,centerX:f.centerX,centerY:f.centerY};
  }
  const site=readSite(input.site),pose=readPose(input.pose);if(!site||!pose)return null;
  const size=imageSize(input.image);if(!size)return null;
  if((input.width!==undefined&&input.width!==size.width)||(input.height!==undefined&&input.height!==size.height))return null;
  const [w,h]=ratios[input.ratio];
  if(Math.abs(size.width*h-size.height*w)>Math.max(w,h))return null;
  const {day,year,seasonId,seasonDay,hour,minute,weatherId,temperature,ratio,image}=input;
  return {image,...size,note:noteText(input.note??''),site,pose,ratio,showAvatar,showInfo,...(framing?{framing}:{}),day,year,seasonId,seasonDay,hour,minute,weatherId,temperature};
}

function storeReadonly(album,raw){
  Object.defineProperty(album,'readOnly',{value:true});
  originalFiles.set(album,structuredClone(raw));
  return album;
}

export function restorePhotoAlbum(raw){
  const album={version:1,revision:0,entries:[]};
  if(raw===null||raw===undefined)return album;
  if(raw.version!==1||!count(raw.revision)||!Array.isArray(raw.entries))return storeReadonly(album,raw);
  album.revision=raw.revision;
  let broken=raw.entries.length>PHOTO_LIMIT||Object.keys(raw).some(k=>!['version','revision','entries'].includes(k));
  const ids=new Set();
  for(const entry of raw.entries){
    if(album.entries.length===PHOTO_LIMIT)break;
    if(!count(entry?.id)||entry.id<1||entry.id>album.revision||ids.has(entry.id)){broken=true;continue;}
    const photo=readPhoto(entry,true);
    if(!photo||entry.width!==photo.width||entry.height!==photo.height){broken=true;continue;}
    if(Object.keys(entry).some(k=>k!=='id'&&!Object.hasOwn(photo,k)))broken=true;
    ids.add(entry.id);album.entries.push({id:entry.id,...photo});
  }
  album.entries.sort((a,b)=>b.id-a.id);
  return broken?storeReadonly(album,raw):album;
}

export function serializePhotoAlbum(album){
  return originalFiles.has(album)?structuredClone(originalFiles.get(album)):album;
}

function writable(album,expectedRevision){
  if(originalFiles.has(album)||album.readOnly)return reply(false,'read-only','기록 형식을 확인할 수 없어 이 사진일지는 읽기 전용으로 열었어요.');
  if(album.revision!==expectedRevision||!count(album.revision+1))return reply(false,'stale','사진일지가 바뀌었어요. 다시 열어 현재 기록을 확인해 주세요.');
  return null;
}

export function addGardenPhoto(album,input,expectedRevision){
  const problem=writable(album,expectedRevision);if(problem)return problem;
  if(album.entries.length>=PHOTO_LIMIT)return reply(false,'full',PHOTO_LIMIT+'장이 찼어요. 사진일지에서 한 장을 지워 주세요.');
  const photo=readPhoto(input);
  if(!photo)return reply(false,'invalid','사진 파일 또는 촬영 장소와 구도 정보를 확인해 주세요.');
  const id=++album.revision;album.entries.unshift({id,...photo});return reply(true,'added','정원 사진을 일지에 남겼어요.',id);
}

export function renameGardenPhotoNote(album,id,note,expectedRevision){
  const problem=writable(album,expectedRevision);if(problem)return problem;
  const photo=album.entries.find(p=>p.id===id);
  if(!photo||typeof note!=='string')return reply(false,'invalid','한 줄 기록을 남길 사진을 확인해 주세요.');
  const clean=noteText(note);if(photo.note===clean)return reply(false,'unchanged','이미 같은 기록이 담겨 있어요.');
  photo.note=clean;album.revision++;
  return reply(true,'renamed',clean?'사진의 한 줄 기록을 고쳤어요.':'사진의 한 줄 기록을 지웠어요.',id);
}

export function removeGardenPhoto(album,id,expectedRevision){
  const problem=writable(album,expectedRevision);if(problem)return problem;
  const at=album.entries.findIndex(p=>p.id===id);
  if(at<0)return reply(false,'missing','지울 사진을 다시 골라 주세요.');
  album.entries.splice(at,1);album.revision++;return reply(true,'removed','선택한 사진 한 장을 일지에서 지웠어요.',id);
}
