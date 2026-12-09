import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,advanceFarm,getConditions} from '../src/farm.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {createJournal} from '../src/journal.js';
import {restoreBasket} from '../src/harvest-basket.js';
import {restoreWindowBasil,advanceWindowBasil,tendWindowBasil,basilWindowView,serializeWindowBasil,firstBasilHarvests} from '../src/window-basil.js';
import {packBasil,packPottedBasil,parcelFor,readSeedlingParcel,receiveBasil,restoreSeedlingPost,serializeSeedlingPost} from '../src/seedling-post.js';

import {seedlingPostPanel} from '../src/seedling-post-ui.js';

const makeId=()=>'12345678-abcd-4321-8234-123456789abc';
function garden(){
  const farm=createFarm(),basil=restoreWindowBasil(null,farm),post=restoreSeedlingPost(),basket=restoreBasket();
  const win=()=>basilWindowView(basil,farm);
  const tend=(action,slot=0)=>tendWindowBasil(basil,farm,basket,action,slot,win().revision);
  const grow=seconds=>{advanceFarm(farm,seconds);advanceWindowBasil(basil,farm);};
  return {farm,basil,post,basket,win,tend,grow};
}
function makeParcel(g){
  assert.equal(g.tend('buy').ok,true);g.grow(58);assert.equal(g.tend('cut').ok,true);
  assert.equal(packBasil(g.post,g.basil,g.farm,'meadow',g.win().revision,makeId).ok,false);
  g.grow(90);
  const oldRevision=g.win().revision;
  const pack=()=>packBasil(g.post,g.basil,g.farm,'meadow',oldRevision,makeId);
  assert.equal(pack().ok,true);assert.equal(pack().ok,false);
  const p=parcelFor(g.post,1);
  return readSeedlingParcel(JSON.stringify(p)).parcel;
}
test('a rooted cutting moves once from the sender, keeps the mother, and grows into a saleable plant in a second garden',()=>{
  const a=garden(),b=garden(),p=makeParcel(a);
  assert.equal(a.win().cutting,null);assert.ok(a.win().slots[0]);
  assert.deepEqual(parcelFor(restoreSeedlingPost(serializeSeedlingPost(a.post)),1),p);
  assert.equal(receiveBasil(a.post,a.basil,a.farm,p,'meadow',0,a.win().revision).ok,false);
  b.farm.regionId='coast';
  assert.equal(receiveBasil(b.post,b.basil,b.farm,p,'coast',1,b.win().revision).ok,false);
  assert.deepEqual(b.post.received,{});
  assert.equal(receiveBasil(b.post,b.basil,b.farm,p,'coast',0,b.win().revision).ok,true);
  assert.equal(b.win().slots[0].source,'gift');assert.equal(b.win().slots[0].originRegion,'meadow');
  const resumed=restoreSeedlingPost(structuredClone(serializeSeedlingPost(b.post)));
  assert.equal(receiveBasil(resumed,b.basil,b.farm,p,'coast',0,b.win().revision).ok,false);
  assert.equal(b.tend('water').ok,true);b.grow(80);const coins=b.farm.coins;
  assert.equal(b.tend('harvest').ok,true);assert.equal(b.farm.coins,coins+4);
});
test('a packet holds just its own named fields, and malformed or newer data leaves both gardens untouched',()=>{
  const b=garden(),a=garden(),p=makeParcel(a);
  for(const invalid of [null,{...p,number:-1},{...p,issuer:'x'},{...p,species:'unregistered'},{...p,day:2.5},{...p,version:2},{...p,coins:500}]){
    const r=readSeedlingParcel(JSON.stringify(invalid));assert.equal(r.ok,false);
    assert.equal(receiveBasil(b.post,b.basil,b.farm,invalid,'meadow',0,b.win().revision).ok,false);
  }
  assert.equal(readSeedlingParcel('가'.repeat(1024)).ok,false);
  assert.equal(readSeedlingParcel('{').ok,false);
  assert.deepEqual(b.win().slots,[null]);assert.deepEqual(b.post.received,{});
  const future={version:7,labels:[{future:true}]},post=restoreSeedlingPost(future);
  assert.equal(receiveBasil(post,b.basil,b.farm,p,'meadow',0,b.win().revision).ok,false);
  assert.deepEqual(serializeSeedlingPost(post),future);
});

const fromFriend=(g,parcel,slot)=>receiveBasil(g.post,g.basil,g.farm,parcel,g.farm.regionId,slot,g.win().revision);
const fixture={format:'namsae.seedling',version:1,species:'basil',issuer:makeId(),number:1,originRegion:'meadow',day:1};

test('each gifted plant records only its first paid or basketed harvest, across different pots and gardens',()=>{
  const g=garden();g.farm.coins=40;
  g.farm.regionId='coast';g.tend('extend');
  assert.ok(fromFriend(g,fixture,0).ok);
  assert.ok(!fromFriend(g,fixture,1).ok);
  assert.ok(fromFriend(g,{...fixture,number:2},1).ok);
  g.tend('water',0);g.tend('water',1);
  assert.ok(!g.tend('harvest').ok);
  g.farm.regionId='highland';assert.ok(fromFriend(g,{...fixture,number:3,originRegion:'coast'},0).ok);
  g.tend('water');g.grow(240);
  assert.deepEqual(firstBasilHarvests(g.basil),[]);
  const firstDay=getConditions(g.farm).day;
  const coins=g.farm.coins;g.farm.coins=Number.MAX_SAFE_INTEGER;
  assert.ok(!g.tend('harvest').ok);assert.deepEqual(firstBasilHarvests(g.basil),[]);
  g.farm.coins=coins;const revision=g.win().revision;
  assert.equal(g.tend('harvest').coins,4);assert.equal(g.farm.coins,coins+4);
  assert.ok(!tendWindowBasil(g.basil,g.farm,g.basket,'harvest',0,revision).ok);
  g.tend('water');g.grow(240);assert.equal(g.tend('harvest').coins,4);
  g.farm.regionId='coast';g.basket.mode='store';const secondDay=getConditions(g.farm).day;
  g.basket.stock.basil.standard=Number.MAX_SAFE_INTEGER;assert.ok(!g.tend('harvest',0).ok);
  assert.equal(firstBasilHarvests(g.basil).length,1);
  g.basket.stock.basil.standard=0;
  assert.equal(g.tend('harvest',1).stored,1);assert.equal(g.tend('harvest',0).stored,1);
  assert.equal(g.basket.stock.basil.standard,2);assert.equal(g.farm.coins,coins+8);
  const records=[{regionId:'coast',slot:0,originRegion:'meadow',day:secondDay},
    {regionId:'coast',slot:1,originRegion:'meadow',day:secondDay},
    {regionId:'highland',slot:0,originRegion:'coast',day:firstDay}];
  assert.deepEqual(firstBasilHarvests(g.basil),records);
  assert.deepEqual(firstBasilHarvests(restoreWindowBasil(JSON.parse(JSON.stringify(serializeWindowBasil(g.basil))),g.farm)),records);
  assert.deepEqual(Object.keys(serializeSeedlingPost(g.post)),['version','issuer','outgoing','received']);
  assert.deepEqual(Object.keys(parcelFor(restoreSeedlingPost({version:1,issuer:makeId(),outgoing:[{originRegion:'meadow',day:1}],received:{}}),1)),Object.keys(fixture));
});

test('a nursery plant and a local cutting grown from a gift cannot issue a gift card',()=>{
  const g=garden();g.farm.coins=40;g.tend('extend');
  assert.ok(fromFriend(g,fixture,0).ok);g.tend('water');g.grow(76);
  assert.ok(g.tend('cut',0).ok);g.grow(90);assert.ok(g.tend('transplant',1).ok);
  g.tend('water',1);g.grow(76);assert.ok(g.tend('harvest',1).ok);
  g.farm.regionId='highland';assert.ok(g.tend('buy').ok);g.tend('water');g.grow(76);assert.ok(g.tend('harvest').ok);
  assert.deepEqual(firstBasilHarvests(g.basil),[]);
});

test('old gifted pots only qualify when a recorded zero proves no harvest and unrecognised saves stay intact',()=>{
  const g=garden();assert.ok(fromFriend(g,fixture,0).ok);g.tend('water');g.grow(76);
  const old=structuredClone(serializeWindowBasil(g.basil));delete old.gardens.meadow.slots[0].firstGiftHarvestDay;
  for(const oldHarvests of [3,undefined,0]){
    const raw=structuredClone(old),win=raw.gardens.meadow;
    if(oldHarvests===undefined)delete win.harvests;
    else win.harvests=oldHarvests;
    const once=restoreWindowBasil(raw,g.farm),twice=restoreWindowBasil(serializeWindowBasil(once),g.farm);
    assert.deepEqual(firstBasilHarvests(twice),[]);
    assert.ok(tendWindowBasil(twice,g.farm,g.basket,'harvest',0,twice.gardens.meadow.revision).ok);
    assert.equal(firstBasilHarvests(twice).length,oldHarvests===0?1:0);
  }
  for(const invalid of [{...old,version:8},...[-1,2,'tomorrow'].map(day=>{
    const raw=structuredClone(old);raw.gardens.meadow.slots[0].firstGiftHarvestDay=day;return raw;
  })]){
    const locked=restoreWindowBasil(invalid,g.farm);
    assert.deepEqual(firstBasilHarvests(locked),[]);assert.deepEqual(serializeWindowBasil(locked),invalid);
    assert.ok(!tendWindowBasil(locked,g.farm,g.basket,'harvest',0,0).ok);
  }
});

test('post panel offers a manually downloadable PNG with only the first harvest details and its botanical specimen',async t=>{
  const g=garden(),scene={building:'cottage',place:{id:'cottage-basil'}};
  const ui=seedlingPostPanel({farm:g.farm,scene,windowBasil:g.basil,seedlingPost:g.post});
  assert.doesNotMatch(ui.render(),/data-post-news/);
  g.farm.regionId='coast';fromFriend(g,fixture,0);assert.doesNotMatch(ui.render(),/data-post-news/);
  g.tend('water');g.grow(240);assert.ok(g.tend('harvest').ok);
  assert.match(ui.render(),/첫 수확 카드 PNG 내려받기/);
  const lines=[],draws=[],drawn=[],png='data:image/png;base64,fixture';
  globalThis.Image=class{
    width=195;height=115;
    set src(url){draws.push(url);queueMicrotask(()=>this.onload());}
  };
  const canvas={getContext:()=>({fillRect(){},strokeRect(){},fillText(text){lines.push(text);},drawImage(img){drawn.push(img);}}),
    toDataURL(type){assert.equal(type,'image/png');return png;}};
  globalThis.document={createElement(tag){assert.equal(tag,'canvas');return canvas;}};
  t.after(()=>{delete globalThis.document;delete globalThis.Image;});
  const link={removeAttribute(){}},img={},status={},caption={};
  const section={isConnected:true,querySelector:q=>({select:null,img,a:link,'[data-post-news-status]':status,'[data-post-news-caption]':caption})[q]};
  const body={querySelector:()=>section};
  const before=structuredClone({post:g.post,basil:g.basil,farm:g.farm,basket:g.basket});
  await ui.mount(body);await ui.mount(body);
  assert.equal(link.href,png);assert.equal(link.hidden,false);assert.equal(img.src,png);
  assert.equal(link.download,'남새-바질-첫수확-파도곶 정원-1번-2일차.png');
  assert.deepEqual(draws.length,1);assert.match(draws[0],/basil-light.webp/);assert.equal(drawn.length,1);
  assert.ok(lines.includes('스위트바질 잎 한 묶음을 땄어요.'));
  assert.ok(lines.includes('이슬골 정원'));assert.ok(lines.includes('파도곶 정원 · 창가 1번 토분'));assert.ok(lines.includes('1년차 봄 2일  (2일차)'));
  assert.ok(!lines.join(' ').includes(fixture.issuer));assert.match(caption.textContent,/파도곶/);
  assert.deepEqual({post:g.post,basil:g.basil,farm:g.farm,basket:g.basket},before);
  scene.building=null;assert.doesNotMatch(ui.render(),/data-post-news/);
});

test('gardens served over local Wi-Fi can package rooted basil with random bytes when randomUUID is unavailable',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'crypto');
  t.after(()=>{if(original)Object.defineProperty(globalThis,'crypto',original);else delete globalThis.crypto;});
  const g=garden();assert.ok(g.tend('buy').ok);g.grow(58);assert.ok(g.tend('cut').ok);g.grow(90);
  Object.defineProperty(globalThis,'crypto',{configurable:true,value:{}});
  assert.equal(packBasil(g.post,g.basil,g.farm,'meadow',g.win().revision).ok,false);
  assert.ok(g.win().cutting.rooted);
  Object.defineProperty(globalThis,'crypto',{configurable:true,value:{getRandomValues(bytes){return bytes.fill(0x9d);}}});
  assert.ok(packBasil(g.post,g.basil,g.farm,'meadow',g.win().revision).ok);
  assert.equal(parcelFor(g.post,1).issuer,'9d9d9d9d-9d9d-4d9d-9d9d-9d9d9d9d9d9d');
  assert.ok(readSeedlingParcel(JSON.stringify(parcelFor(g.post,1))).ok);
});

const differentId=()=>'fedcba98-4567-4abc-adcb-987654321abc';
function rootAndHarvestGarden(){
  const g=garden();g.farm.regionId='coast';g.grow(160);
  const packet={...fixture,originRegion:'meadow'};
  assert.ok(fromFriend(g,packet,0).ok);g.tend('water');g.grow(76);
  assert.ok(g.tend('harvest').ok);g.grow(55);
  return g;
}
test('packing a mature mother frees its own pot, retains a rooted side shoot and issues an ordinary transferable v1 parcel once',()=>{
  const g=garden(),friend=garden(),state=()=>structuredClone({win:g.basil,post:g.post,basket:g.basket,farm:g.farm});
  const pack=(row,rev=g.win().revision,id=makeId)=>packPottedBasil(g.post,g.basil,g.farm,'meadow',row,rev,id);
  assert.ok(g.tend('buy').ok);g.tend('water');g.grow(51);
  let before=state();
  assert.equal(pack(0).ok,false);assert.deepEqual(state(),before);
  g.tend('cut');g.tend('water');g.grow(90);
  assert.ok(g.win().cutting.rooted);assert.equal(g.win().slots[0].growth,1);
  const revision=g.win().revision;before=state();
  assert.equal(packPottedBasil(g.post,g.basil,g.farm,'coast',0,revision,makeId).ok,false);
  for(const slot of [null,undefined,1,-1,NaN])assert.equal(pack(slot).ok,false);
  assert.equal(pack(0,revision,()=>null).ok,false);
  assert.deepEqual(state(),before);
  assert.ok(pack(0).ok);assert.equal(g.win().slots[0],null);assert.ok(g.win().cutting.rooted);
  assert.deepEqual(g.farm,before.farm);assert.deepEqual(g.basket,before.basket);
  assert.equal(g.win().harvests,0);assert.deepEqual(firstBasilHarvests(g.basil),[]);
  const p=readSeedlingParcel(JSON.stringify(parcelFor(g.post,1))).parcel;
  assert.deepEqual(Object.keys(p),Object.keys(fixture));assert.equal(p.version,1);
  assert.equal(pack(0,revision).ok,false);assert.equal(pack(0).ok,false);
  assert.equal(packBasil(g.post,g.basil,g.farm,'meadow',revision,makeId).ok,false);
  assert.equal(fromFriend(g,p,0).ok,false);assert.equal(g.win().slots[0],null);
  assert.ok(packBasil(g.post,g.basil,g.farm,'meadow',g.win().revision,makeId).ok);
  assert.equal(parcelFor(g.post,2).number,2);assert.equal(g.win().cutting,null);
  friend.farm.regionId='highland';assert.ok(fromFriend(friend,p,0).ok);
  assert.equal(friend.win().slots[0].growth,.24);
  friend.tend('water');friend.grow(76);
  assert.ok(packPottedBasil(friend.post,friend.basil,friend.farm,'highland',0,friend.win().revision,differentId).ok);
  assert.equal(fromFriend(friend,p,0).ok,false);assert.equal(friend.win().slots[0],null);
  assert.ok(fromFriend(g,parcelFor(friend.post,1),0).ok);assert.equal(g.win().slots[0].originRegion,'highland');
});
test('later gifts planted in the same pot on the same day keep distinct first-harvest cards after send, sale and reload',()=>{
  const g=rootAndHarvestGarden();
  const card={regionId:'coast',slot:0,originRegion:'meadow',day:getConditions(g.farm).day};
  const dispatch=()=>packPottedBasil(g.post,g.basil,g.farm,'coast',0,g.win().revision,differentId);
  assert.deepEqual(firstBasilHarvests(g.basil),[card]);assert.ok(dispatch().ok);
  assert.deepEqual(firstBasilHarvests(g.basil),[card]);
  assert.equal(parcelFor(g.post,1).originRegion,'coast');
  assert.ok(!fromFriend(g,fixture,0).ok);
  assert.ok(fromFriend(g,{...fixture,number:2},0).ok);
  g.tend('water');g.grow(76);assert.equal(g.tend('harvest').coins,4);
  assert.equal(getConditions(g.farm).day,card.day);
  const cards=[{...card,edition:2},card];
  assert.deepEqual(firstBasilHarvests(g.basil),cards);
  g.tend('water');g.grow(55);assert.ok(dispatch().ok);
  assert.deepEqual(firstBasilHarvests(g.basil),cards);
  const file=exportGame({farm:g.farm,journal:createJournal(),extensions:{
    windowBasil:serializeWindowBasil(g.basil),seedlingPost:serializeSeedlingPost(g.post)}});
  assert.ok(file.ok);
  const saved=parseGameFile(file.text);assert.ok(saved.ok);
  const {windowBasil:raw,seedlingPost:mail}=saved.data.extensions;
  assert.deepEqual(firstBasilHarvests(restoreWindowBasil(raw,saved.data.farm)),cards);
  assert.deepEqual(restoreSeedlingPost(mail).received,g.post.received);
  assert.equal(g.win().harvests,2);
  for(const broken of [{slot:1,originRegion:'meadow',day:1},{slot:0,originRegion:'absent',day:1},{slot:0,originRegion:'meadow',day:999}]){
    const bad=structuredClone(raw);bad.gardens.coast.pastGiftHarvests[0]=broken;
    const locked=restoreWindowBasil(bad,g.farm);assert.ok(basilWindowView(locked,g.farm).locked);
    assert.deepEqual(serializeWindowBasil(locked),bad);assert.deepEqual(firstBasilHarvests(locked),[]);
  }
});
test('the post previews a particular mature pot, allows keeping it, and requires a fresh confirmation after a competing action',async()=>{
  const g=rootAndHarvestGarden();
  let changes=0;const hints=[];
  const ui=seedlingPostPanel({farm:g.farm,scene:{building:'cottage',place:{id:'cottage-basil'}},windowBasil:g.basil,seedlingPost:g.post,changed(){changes++;},hint:s=>hints.push(s)});
  const token=cmd=>ui.render().match(new RegExp('data-cmd="'+cmd+'" data-id="([^"]+)"'))?.[1];
  const act=(cmd,id=token(cmd))=>ui.handle(cmd,id,()=>{});
  assert.equal(token('post-pot-confirm'),undefined);
  const before=structuredClone(g.basil),original=token('post-pot');
  act('post-pot-confirm',original);assert.equal(changes,0);
  act('post-pot');assert.match(ui.render(),/파도곶 정원 창가 1번 토분.*이슬골 정원에서 받은 모종.*모주 전체가 떠나고 1번 토분이 비어요/s);
  assert.deepEqual(g.basil,before);
  act('post-keep');act('post-pot-confirm',original);assert.equal(changes,0);assert.deepEqual(g.basil,before);
  act('post-pot');g.tend('water');act('post-pot-confirm',original);
  assert.equal(changes,0);assert.equal(g.post.outgoing.length,0);assert.ok(g.win().slots[0]);assert.match(hints.at(-1),/바뀌었어요/);
  act('post-pot');const reviewed=token('post-pot-confirm');ui.reset();
  act('post-pot-confirm',reviewed);assert.equal(changes,0);
  act('post-pot');act('post-pot-confirm');act('post-pot-confirm',reviewed);
  assert.equal(g.post.outgoing.length,1);assert.equal(changes,1);assert.equal(g.win().slots[0],null);
  assert.match(ui.render(),/1호 봉투 내려받기/);assert.match(ui.render(),/첫 수확 카드 PNG/);
  const input=p=>({files:[{size:200,text:async()=>JSON.stringify(p)}]});
  await ui.readFile(input({...fixture,number:2}),()=>true,()=>{});const replaced=token('post-plant');
  await ui.readFile(input({...fixture,originRegion:'highland',number:3}),()=>true,()=>{});
  act('post-plant',replaced);assert.equal(g.win().slots[0],null);
  act('post-plant');assert.equal(g.win().slots[0].originRegion,'highland');assert.equal(changes,2);
});
test('old and new first-harvest PNGs from the same pot remain separately selectable with one manual download per card',async t=>{
  const g=rootAndHarvestGarden();
  assert.ok(packPottedBasil(g.post,g.basil,g.farm,'coast',0,g.win().revision,differentId).ok);
  assert.ok(fromFriend(g,{...fixture,number:2},0).ok);g.tend('water');g.grow(76);g.tend('harvest');
  const ui=seedlingPostPanel({farm:g.farm,scene:{building:'cottage',place:{id:'cottage-basil'}},windowBasil:g.basil,seedlingPost:g.post});
  const html=ui.render();assert.match(html,/coast:0:1/);assert.match(html,/coast:0:2/);
  const lines=[],clicks=[],link={removeAttribute(){},click:()=>clicks.push('automatic')},image={},status={},caption={};
  const choice={value:'coast:0:2',addEventListener(){}};
  const section={isConnected:true,querySelector:q=>({select:choice,img:image,a:link,'[data-post-news-status]':status,'[data-post-news-caption]':caption})[q]};
  const body={querySelector:()=>section};
  globalThis.Image=class{width=190;height=110;set src(_){queueMicrotask(()=>this.onload());}};
  globalThis.document={createElement(tag){
    assert.equal(tag,'canvas');
    const mine=[];lines.push(mine);
    return {getContext:()=>({fillRect(){},strokeRect(){},drawImage(){},fillText:s=>mine.push(s)}),toDataURL:()=>'data:image/png;base64,'+lines.length};
  }};
  t.after(()=>{delete globalThis.document;delete globalThis.Image;});
  const before=structuredClone(g.basil);
  await ui.mount(body);const newest={file:link.download,href:link.href};
  assert.match(newest.file,/-2번째.png$/);assert.match(caption.textContent,/2번째 소식/);assert.ok(lines[0].some(s=>s.includes('2번째 소식')));
  choice.value='coast:0:1';await ui.mount(body);
  assert.notEqual(link.download,newest.file);assert.notEqual(link.href,newest.href);assert.equal(link.hidden,false);
  assert.doesNotMatch(caption.textContent,/2번째 소식/);assert.ok(!lines[1].some(s=>s.includes('2번째 소식')));
  assert.deepEqual(g.basil,before);assert.deepEqual(clicks,[]);
});
