import {readFileSync} from 'node:fs';
import {createFarm,advanceFarm} from '../../src/farm.js';
import {createJournal,recordGardenAction} from '../../src/journal.js';
import {restoreFieldwork,visitPlace} from '../../src/fieldwork.js';
import {restoreCoverCrops} from '../../src/cover-crops.js';
import {restorePaddy,workPaddyLand} from '../../src/rice-paddy.js';
import {restoreBorders} from '../../src/flower-borders.js';
import {restoreIrrigation} from '../../src/irrigation.js';
import {restoreHomestead} from '../../src/homestead.js';
import {PHOTO_LIMIT,PHOTO_BASE64_LIMIT,addGardenPhoto,restorePhotoAlbum,serializePhotoAlbum} from '../../src/garden-photo-album.js';
import {applyPlantCare} from '../../src/plant-care.js';
import {emptyPlantCare,soilAt} from '../../src/plant-care-state.js';
import {careHabitat} from '../../src/plant-care-water.js';
import {allCareKeys} from './care-capacity.js';

function filledAlbum(){
  const source=readFileSync(new URL('../fixtures/album/square.jpg',import.meta.url)),album=restorePhotoAlbum(null);
  const size=PHOTO_BASE64_LIMIT*3/4;
  for(let i=0;i<PHOTO_LIMIT;i++){
    // Pad a genuine camera JPEG with its own valid, distinct comment segment.
    const comment=Buffer.alloc(size-source.length,65+i);
    comment[0]=255;comment[1]=254;comment.writeUInt16BE(comment.length-2,2);
    const image='data:image/jpeg;base64,'+Buffer.concat([source.subarray(0,2),comment,source.subarray(2)]).toString('base64');
    const capture={image,site:{kind:'garden',regionId:'meadow'},pose:{x:2,z:-4.5,angle:1,yaw:-.7,pitch:.8,distance:12,mode:'wide'},
      ratio:'1:1',day:35,year:2,seasonId:'spring',seasonDay:3,hour:9,minute:27,weatherId:'clear',temperature:17,
      showAvatar:false,showInfo:true,note:'🌱'.repeat(60)};
    if(!addGardenPhoto(album,capture,album.revision).ok)throw Error('Cannot build full garden photo album');
  }
  return serializePhotoAlbum(album);
}
export function richCareGarden(){
  const farm=createFarm(),journal=createJournal(),fieldwork=restoreFieldwork(),state=farm.plantCare=emptyPlantCare();
  farm.coins=1e6;
  const paddy=restorePaddy(null,farm);workPaddyLand(paddy,farm,'buy',0);workPaddyLand(paddy,farm,'prepare',1);
  const first='bed/meadow/0/0';
  for(const action of ['feedN','feedP','feedK','compost','loosen','screen','sprinkle','mist']){
    const done=applyPlantCare({farm},first,action,2,action==='screen'?{facing:'west'}:{});
    if(!done.ok)throw Error(done.message);
  }
  advanceFarm(farm,29);applyPlantCare({farm},first,'removePests',2);
  const soil=structuredClone(state.soils[first]),leaf=structuredClone(state.plants[first]);
  state.soils={};state.plants={};state.credits={};
  for(const key of allCareKeys()){
    const [kind,,,slot]=key.split('/');
    const site=careHabitat(farm,key,kind==='cover'?{cropId:'clover'}:{});
    state.soils[key]={...soilAt(state,key,farm.elapsed,site),settings:soil.settings,screenFacing:soil.screenFacing,mist:soil.mist,surface:soil.surface};
    // Active cover crops occupy the ordinary vegetable cells. One runner cup
    // per bed can be reached from any of its six historic anchor positions.
    if(kind!=='bed'&&(kind!=='runner'||slot==='0'))state.plants[key]={...leaf,history:{...leaf.history,originKey:key}};
    state.credits[key]=2**19-1;
  }
  const receipt={key:'rice/meadow/0',at:farm.elapsed,cropId:'rice',varietyId:'yeoul',quantity:1,
    plants:Array.from({length:29},(_,i)=>{
      const key=i?'rice/meadow/0/'+(i-1):'rice/meadow/0';
      return {key,...leaf.history,originKey:key,final:{moisture:76.9,disease:20.9,nitrogen:79.6,phosphorus:42.1,potassium:63.9}};
    })};
  state.harvests=Array.from({length:16},()=>structuredClone(receipt));
  for(const region of ['meadow','coast','highland']){
    visitPlace(fieldwork,region,'bridge');
    recordGardenAction(journal,{type:'harvest',regionId:region,cropId:'carrot',varietyId:'standard'});
  }
  return {farm,journal,fieldwork,positions:{meadow:{x:-1,z:2},coast:{x:3,z:4},highland:{x:4,z:2}},
    extensions:{photoAlbum:filledAlbum(),cover:restoreCoverCrops(null,farm),paddy,
      borders:restoreBorders(null,farm),irrigation:restoreIrrigation(null,farm),homestead:restoreHomestead()}};
}
export function memoryStorage(){
  const records=new Map();
  return {get length(){return records.size;},key:i=>Array.from(records.keys())[i]??null,
    getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,String(value)),removeItem:key=>records.delete(key)};
}
