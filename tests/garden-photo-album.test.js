import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFarm} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {createSaveSlot,exportGame,MAX_SAVE_BYTES} from '../src/save-game.js';
import {PHOTO_BASE64_LIMIT,PHOTO_LIMIT,PHOTO_MAX_EDGE,addGardenPhoto,imageSize,removeGardenPhoto,renameGardenPhotoNote,restorePhotoAlbum,samePhotoSite,serializePhotoAlbum} from '../src/garden-photo-album.js';

const asUrl=(mime,bytes)=>'data:image/'+mime+';base64,'+Buffer.from(bytes).toString('base64');
const gameArtwork=readFileSync(new URL('../public/specimens/plum-early.webp',import.meta.url));

// A plain grey baseline JPEG, constructed in memory. Each 8x8 block has a
// zero DC difference and no AC coefficients. No thumbnails are written to disk.
function jpeg(width=8,height=8,bytes=0){
  const segment=(marker,data)=>[255,marker,(data.length+2)>>8,(data.length+2)&255,...data];
  const frame=segment(192,[8,height>>8,height&255,width>>8,width&255,1,1,17,0]);
  const quant=segment(219,[0,...Array(64).fill(1)]);
  const huffman=segment(196,[0,1,...Array(15).fill(0),0,16,1,...Array(15).fill(0),0]);
  const scan=segment(218,[1,1,0,0,63,0]);
  const bits=2*Math.ceil(width/8)*Math.ceil(height/8),entropy=Array(Math.ceil(bits/8)).fill(0);
  if(bits%8)entropy[entropy.length-1]=(1<<(8-bits%8))-1;
  const data=[255,216,...quant,...frame,...huffman,...scan,...entropy,255,217];
  if(bytes){const spare=bytes-data.length-4;if(spare<0)throw Error('JPEG target is too short');data.splice(2,0,...segment(254,Array(spare).fill(32)));}
  return Buffer.from(data);
}
const capture=(changes={})=>({image:asUrl('jpeg',jpeg()),site:{kind:'garden',regionId:'meadow'},pose:{x:2,z:-4.5,angle:1,yaw:-.7,pitch:.8,distance:12,mode:'wide'},
  ratio:'1:1',day:35,year:2,seasonId:'spring',seasonDay:3,hour:9,minute:27,weatherId:'clear',temperature:17,showAvatar:false,showInfo:true,note:'아침 텃밭',...changes});
const add=(album,changes={})=>addGardenPhoto(album,capture(changes),album.revision);
const backed=album=>({farm:createFarm(),journal:createJournal(),extensions:{photoAlbum:serializePhotoAlbum(album)}});
const imageBytes=(url)=>Buffer.from(url.slice(url.indexOf(',')+1),'base64');

test('a narrow shoulder photograph retains the camera placement when revisited on a wide screen',()=>{
  const album=restorePhotoAlbum(null),pose={...capture().pose,mode:'shoulder',shoulderWidth:.314};
  assert.ok(add(album,{pose}).ok);
  assert.equal(restorePhotoAlbum(serializePhotoAlbum(album)).entries[0].pose.shoulderWidth,.314);
  for(const change of [{shoulderWidth:0},{shoulderWidth:Infinity},{mode:'wide'}]){
    assert.equal(add(album,{pose:{...pose,...change}}).ok,false);
  }
  assert.ok(add(album,{pose:{...capture().pose,mode:'shoulder'}}).ok);
  assert.equal(album.entries[0].pose.shoulderWidth,undefined);
});

test('camera information, JPEG and real static WebP assets round-trip, detach and sort newest first',()=>{
  const a=restorePhotoAlbum(undefined),source=capture({framing:{focal:.75,centerX:-.07,centerY:1.03}});
  assert.deepEqual(imageSize(source.image),{width:8,height:8});assert.ok(addGardenPhoto(a,source,0).ok);
  source.pose.x=23;source.site.regionId='coast';source.framing.focal=12;
  const picture=a.entries[0];assert.equal(picture.pose.x,2);assert.equal(picture.site.regionId,'meadow');assert.equal(picture.framing.focal,.75);
  const webp=asUrl('webp',gameArtwork),size=imageSize(webp);assert.ok(size&&size.width===size.height);
  const b=add(a,{image:webp,site:{kind:'island',regionId:'coast'}});assert.equal(b.id,2);
  const copy=restorePhotoAlbum(JSON.parse(JSON.stringify(serializePhotoAlbum(a))));assert.equal(copy.readOnly,undefined);assert.deepEqual(copy.entries.map(p=>p.id),[2,1]);
  assert.deepEqual(copy.entries[1].pose,picture.pose);assert.equal(copy.entries[1].showAvatar,false);assert.equal(copy.entries[1].showInfo,true);
  assert.deepEqual(copy.entries[1].framing,picture.framing);assert.equal(copy.entries[0].framing,undefined);
  const legacy=structuredClone(a);delete legacy.entries[0].showInfo;delete legacy.entries[0].showAvatar;const old=restorePhotoAlbum(legacy);assert.ok(old.entries[0].showInfo&&old.entries[0].showAvatar);
});

test('header, container length, codec signature, scan boundary, dimensions, canonical base64 and selected ratio must match',()=>{
  const bytes=jpeg(),webp=Buffer.from(gameArtwork);
  const huge=Buffer.from(bytes),off=huge.indexOf(Buffer.from([255,192]));huge.writeUInt16BE(PHOTO_MAX_EDGE+1,off+7);
  const noScan=Buffer.concat([bytes.subarray(0,bytes.indexOf(Buffer.from([255,218]))),Buffer.from([255,217])]);
  const wrongWebp=Buffer.from(webp);wrongWebp.writeUInt32LE(webp.length-10,4);
  const minusJpeg=bytes.subarray(0,-4),partialRIFF=webp.subarray(0,20);
  for(const [mime,data] of [['jpeg',huge],['jpeg',noScan],['jpeg',minusJpeg],['webp',wrongWebp],['webp',partialRIFF],['jpeg',webp],['webp',bytes],['jpeg',Buffer.concat([bytes,Buffer.from([0])])]]){
    assert.equal(imageSize(asUrl(mime,data)),null);
  }
  for(const raw of ['data:image/png;base64,AAAA','data:image/jpeg;base64,AB==','data:image/jpeg;base64,AA A=',asUrl('jpeg',bytes)+'\n','https://example.invalid/picture.jpg',
    asUrl('jpeg',jpeg(8,8,18001))])assert.equal(imageSize(raw),null);
  const a=restorePhotoAlbum(null);assert.equal(add(a,{ratio:'16:9'}).ok,false);assert.equal(add(a,{image:asUrl('jpeg',jpeg(32,18)),ratio:'16:9',width:64,height:36}).ok,false);
  assert.ok(add(a,{image:asUrl('jpeg',jpeg(32,18)),ratio:'16:9'}).ok);assert.ok(add(a,{image:asUrl('jpeg',jpeg(16,20)),ratio:'4:5'}).ok);
  assert.ok(imageBytes(a.entries[0].image).length>0);
});

test('opaque or damaged albums preserve the entire original file without overwriting or deleting a photograph',()=>{
  const a=restorePhotoAlbum(null);add(a);add(a);
  const valid=structuredClone(a);const damaged=structuredClone(a);damaged.entries[0].image='truncated';
  const duplicate=structuredClone(a);duplicate.entries[1].id=2;
  const larger=structuredClone(a);larger.entries.push({...larger.entries[0],id:3});larger.revision=4;larger.entries[2].width=100;
  const unknown={version:2,entries:[{extra:'opaque'}],other:true};
  for(const raw of [damaged,duplicate,larger,unknown,{version:1,revision:3,entries:{}}]){
    const frozen=JSON.stringify(raw),read=restorePhotoAlbum(raw);assert.ok(read.readOnly);assert.equal(add(read).code,'read-only');
    assert.equal(removeGardenPhoto(read,1,read.revision).code,'read-only');assert.ok(JSON.stringify(serializePhotoAlbum(read))===frozen);
    assert.ok(JSON.stringify(JSON.parse(exportGame(backed(read)).text).extensions.photoAlbum)===frozen);
  }
  assert.deepEqual(restorePhotoAlbum(valid).entries.map(p=>p.id),[2,1]);assert.equal(restorePhotoAlbum(damaged).entries.length,1);
});

test('notes stay single-line, allow sixty Unicode code points and require the displayed revision to change or delete',()=>{
  const a=restorePhotoAlbum(null);const shot=add(a,{note:'  봄\n걷기\u0000 <꽃> & 풀\u202e '});assert.equal(a.entries[0].note,'봄 걷기 <꽃> & 풀');
  assert.equal(renameGardenPhotoNote(a,shot.id,'새 기록',0).code,'stale');assert.equal(removeGardenPhoto(a,shot.id,0).code,'stale');assert.equal(a.revision,1);
  assert.ok(renameGardenPhotoNote(a,shot.id,'꽃🌱'.repeat(40),1).ok);assert.equal(Array.from(a.entries[0].note).length,60);assert.ok(a.entries[0].note.endsWith('🌱'));
  assert.equal(renameGardenPhotoNote(a,shot.id,a.entries[0].note,2).code,'unchanged');assert.equal(a.revision,2);
  assert.equal(removeGardenPhoto(a,shot.id,1).code,'stale');assert.ok(removeGardenPhoto(a,shot.id,2).ok);assert.equal(removeGardenPhoto(a,shot.id,2).code,'stale');
  const next=add(a);assert.equal(next.id,4);assert.equal(removeGardenPhoto(a,shot.id,a.revision).code,'missing');assert.equal(a.entries.length,1);
  assert.equal(addGardenPhoto(a,capture(),undefined).code,'stale');
});

test('twenty maximum-size images stay comfortably inside a portable save and a full album never rotates entries',()=>{
  const a=restorePhotoAlbum(null),max=asUrl('jpeg',jpeg(8,8,18000));assert.equal(max.slice(max.indexOf(',')+1).length,PHOTO_BASE64_LIMIT);
  for(let i=0;i<PHOTO_LIMIT;i++)assert.ok(add(a,{image:max,note:'🌱'.repeat(60)}).ok);
  const ids=a.entries.map(p=>p.id),file=exportGame(backed(a));assert.ok(file.ok);const fileBytes=Buffer.byteLength(file.text);
  assert.ok(fileBytes>480000&&fileBytes<MAX_SAVE_BYTES*.55);assert.equal(add(a).code,'full');assert.deepEqual(a.entries.map(p=>p.id),ids);
  assert.equal(a.revision,PHOTO_LIMIT);assert.equal(restorePhotoAlbum(JSON.parse(file.text).extensions.photoAlbum).entries.length,20);
});

test('coordinates, place kinds, reversible trail endpoints, calendar facts and framing are validated independently',()=>{
  const a=restorePhotoAlbum(null),p=capture().pose;
  for(const site of [{kind:'conservatory',regionId:'highland'},{kind:'cottage',regionId:'meadow'},{kind:'trail',regionId:'coast',from:'coast',to:'highland'}]){
    assert.ok(add(a,{site}).ok);
  }
  assert.ok(samePhotoSite({kind:'trail',regionId:'meadow',from:'meadow',to:'coast'},{kind:'trail',regionId:'coast',from:'coast',to:'meadow'}));
  assert.equal(samePhotoSite({kind:'island',regionId:'coast'},{kind:'garden',regionId:'coast'}),false);
  assert.equal(samePhotoSite({kind:'cottage',regionId:'meadow'},{kind:'cottage',regionId:'coast'}),false);
  for(const changes of [{site:{kind:'island',regionId:'meadow'}},{site:{kind:'trail',regionId:'meadow',from:'coast',to:'highland'}},{pose:{...p,x:Infinity}},{pose:{...p,pitch:4}},{pose:{...p,mode:'warp'}},
    {year:1},{seasonId:'winter'},{seasonDay:9},{hour:25},{minute:-1},{weatherId:'unlisted'},{showInfo:1},{showAvatar:undefined},{framing:{focal:0,centerX:0,centerY:0}},{framing:{focal:1,centerX:-5,centerY:0}}]){
    assert.equal(add(a,changes).ok,false);
  }
  assert.equal(a.entries.length,3);assert.ok(add(a,{framing:{focal:50,centerX:-4,centerY:5}}).ok);
});

test('two local writers cannot overwrite a newer album, and reloading preserves the winning entry and note',async()=>{
  const files=new Map(),storage={getItem:k=>files.get(k)??null,setItem:(k,v)=>files.set(k,v),removeItem:k=>files.delete(k)};
  const client=()=>createSaveSlot({storage,withLock:fn=>fn(),now:()=>123456789});
  const one=client(),two=client(),a=restorePhotoAlbum(null);assert.equal(one.load().status,'empty');add(a);
  assert.ok((await one.save(backed(a))).ok);const b=restorePhotoAlbum(two.load().data.extensions.photoAlbum);
  renameGardenPhotoNote(a,1,'첫 정원의 봄',1);assert.ok((await one.save(backed(a))).ok);
  assert.ok(removeGardenPhoto(b,1,b.revision).ok);assert.equal((await two.save(backed(b))).status,'conflict');
  const after=restorePhotoAlbum(two.load().data.extensions.photoAlbum);assert.equal(after.entries.length,1);assert.equal(after.entries[0].note,'첫 정원의 봄');
});

test('a close-up restores its three-dimensional subject and working distance',()=>{
  const album=restorePhotoAlbum(null),pose=capture().pose;
  const focus={x:1.3,y:.62,z:-3.4,reach:.71};
  assert.ok(add(album,{pose:{...pose,focus}}).ok);
  const restored=restorePhotoAlbum(JSON.parse(JSON.stringify(serializePhotoAlbum(album))));
  assert.deepEqual(restored.entries[0].pose.focus,focus);
  for(const invalid of [{...focus,reach:0},{...focus,x:101},{...focus,y:Infinity}]){
    assert.equal(add(album,{pose:{...pose,focus:invalid}}).code,'invalid');
  }
  assert.equal(restored.entries.length,1);
});

test('a close portrait returns to the keeper’s face in a saved upward view',()=>{
  const a=restorePhotoAlbum(null),p=capture().pose;
  const focus={kind:'gardener',x:p.x+.02,y:1.11,z:p.z-.11,reach:2.17};
  assert.ok(add(a,{pose:{...p,pitch:-.31,focus}}).ok);
  const saved=restorePhotoAlbum(JSON.parse(JSON.stringify(serializePhotoAlbum(a))));
  assert.deepEqual(saved.entries[0].pose.focus,focus);assert.equal(saved.entries[0].pose.pitch,-.31);
  assert.equal(add(a,{pose:{...p,focus:{...focus,x:p.x+4}}}).code,'invalid');
});

test('portrait stances survive export and import while earlier portrait photographs remain readable',()=>{
  const album=restorePhotoAlbum(null),standing=[0,-8,655,0,0,1000,...Array.from({length:18},()=>[0,0,0,1000]).flat()];
  const pose=capture().pose,focus={kind:'gardener',x:pose.x+.06,y:1.09,z:pose.z+.14,reach:2.17};
  assert.ok(add(album,{pose:{...pose,focus}}).ok);
  assert.ok(add(album,{pose:{...pose,focus:{...focus,stance:standing}}}).ok);
  const expected=standing.slice();standing[1]=-100;
  const roundtrip=restorePhotoAlbum(JSON.parse(exportGame(backed(album)).text).extensions.photoAlbum);
  assert.ok(!roundtrip.readOnly);
  assert.deepEqual(roundtrip.entries[0].pose.focus.stance,expected);
  assert.equal(roundtrip.entries[1].pose.focus.stance,undefined);
  for(const stance of [[0],Array(78).fill(0),[...expected.slice(0,-1),Infinity]]){
    assert.equal(add(album,{pose:{...pose,focus:{...focus,stance}}}).ok,false);
  }
});
