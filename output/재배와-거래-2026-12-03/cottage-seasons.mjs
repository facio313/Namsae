// node output/재배와-거래-2026-12-03/cottage-seasons.mjs result.json [--wall]
import assert from 'node:assert/strict';
import {writeFileSync,renameSync} from 'node:fs';
import * as F from '../../src/farm.js';
import * as H from '../../src/window-basil.js';
import * as B from '../../src/harvest-basket.js';
import * as S from '../../src/produce-store.js';
import * as Save from '../../src/save-game.js';
import {restoreBorders} from '../../src/flower-borders.js';
import {restoreFieldwork} from '../../src/fieldwork.js';
import {createJournal,recordGardenAction} from '../../src/journal.js';

const file=process.argv[2],wall=process.argv.includes('--wall');
if(!file)throw new Error('결과 JSON 경로가 필요합니다.');
const interval=30,limit=14400,t0=performance.now(),region='meadow',variety='standard';
let f=F.createFarm(),h=H.restoreWindowBasil(null,f),s=S.restoreProduceStore(),b=B.restoreBasket(),j=createJournal(),borders=restoreBorders(null,f);
const prefs={tool:'plant',cropId:'tomato',varietyId:variety},fieldwork=restoreFieldwork();
const trace={wall,started:new Date().toISOString(),interval,limit,investments:[],events:{},daily:[],errors:[]};
let wallet=f.coins,maxTrays=0;
const fields=[['tomato',1],['pumpkin',2]];
const food=Object.fromEntries(fields.map(([crop])=>[crop,{picked:0,dried:0,sold:0,collected:0,seeds:f.seeds[crop]}]));
function record(key,result,coins=0){
  assert.ok(result.ok,key+' '+result.message);
  wallet+=coins;assert.equal(f.coins,wallet,key);
  trace.events[key]=(trace.events[key]??0)+1;
}
function publish(){writeFileSync(file+'.tmp',JSON.stringify(trace));renameSync(file+'.tmp',file);}
function tendBasil(){
  const v=H.basilWindowView(h,f),slot=v.slots[0];
  const work=(action,location,coins)=>record('basil.'+action,H.tendWindowBasil(h,f,b,action,location,H.basilWindowView(h,f).revision),coins);
  b.mode='sell';
  if(!slot){work('buy',0,-H.BASIL.seedlingPrice);return;}
  if(slot.waterMl<70)work('water',0);
  if(!v.hydro&&!v.cutting&&slot.growth>=.75&&wallet>=H.BASIL.hydro.lidPrice)work('cut',0);
  else if(slot.growth===1)work('harvest',0,H.BASIL.varieties.standard.unitValue);
  if(v.cutting?.rooted&&wallet>=H.BASIL.hydro.lidPrice){
    work('hydro-grow','jar',-H.BASIL.hydro.lidPrice);
    trace.investments.push({item:'hydro',at:f.elapsed,wallet});
  }
  const tank=H.basilWindowView(h,f).hydro;
  if(!tank?.plant)return;
  if(tank.plant.growth===1)work('hydro-harvest','jar',H.BASIL.varieties.standard.unitValue);
  if(tank.waterMl<60)work('hydro-water','jar');
  if(tank.feed<30&&wallet>=H.BASIL.hydro.feedPrice)work('hydro-feed','jar',-H.BASIL.hydro.feedPrice);
}
function tendBeds(){
  b.mode='store';
  for(const [crop,bed] of fields){
    const cell=f.regions[region].beds[bed][5],row=food[crop];
    if(cell.cropId&&cell.growth===1){
      const harvest=B.gatherBed(b,borders,f,bed,5);record('pick.'+crop,harvest);
      row.picked+=harvest.quantity;row.seeds++;
      recordGardenAction(j,{type:'harvest',regionId:region,cropId:crop,varietyId:variety});
    }
    if(!cell.cropId){
      record('sow.'+crop,F.plant(f,bed,5,crop,variety));row.seeds--;
      recordGardenAction(j,{type:'plant',regionId:region,cropId:crop,varietyId:variety});
    }
    if(F.getWateringPlan(cell,f,'bed/meadow/'+bed+'/5').recommendedMl>0)record('water.'+crop,F.water(f,bed,5));
  }
}
function manageShelf(){
  const shelf=s.gardens[region];
  for(const {slot,job,ready} of S.dryingTrays(shelf,f.elapsed)){
    if(!ready)continue;
    record('collect.'+job.cropId,S.collectDriedSeeds(s,f,region,shelf.revision,slot));
    food[job.cropId].collected++;food[job.cropId].seeds+=F.SEEDS_PER_PACKET;
  }
  const next=S.SHELVES[shelf.level+1];
  if(next&&h.gardens[region].reservoir&&wallet>=next.price+2){
    record('shelf.expand',S.expandProduceStore(s,f,region,shelf.revision),-next.price);
    trace.investments.push({item:'shelf.'+shelf.level,at:f.elapsed,wallet});
  }
  const priority=fields.map(([crop])=>crop).sort((a,c)=>food[a].dried-food[c].dried);
  for(const crop of priority){
    if(!b.stock[crop][variety])continue;
    const row=food[crop],lot=crop+'/'+variety;
    if(S.dryingTrays(shelf,f.elapsed).some(t=>!t.job)){
      record('reserve.'+crop,S.moveStoredProduce(s,b,f,{region,revision:shelf.revision,basketRevision:b.revision,cropId:crop,varietyId:variety,amount:1,direction:'reserve'}));
      record('dry.'+crop,S.startDryingSeeds(s,f,region,shelf.revision,crop,variety));row.dried++;
      assert.equal(shelf.stock[lot]??0,0);
    }
    const amount=b.stock[crop][variety];
    if(amount){
      const payment=amount*B.produceValue(crop,variety);
      record('sell.'+crop,B.sellStored(b,f,crop,variety,amount,b.revision),payment);row.sold+=amount;
    }
    assert.equal(row.picked,row.sold+row.dried+b.stock[crop][variety],crop);
  }
  const occupied=S.dryingTrays(shelf,f.elapsed).filter(t=>t.job);
  maxTrays=Math.max(maxTrays,occupied.length);
  for(const [crop] of fields){
    assert.equal(f.seeds[crop],food[crop].seeds,crop);
    assert.equal(occupied.filter(t=>t.job.cropId===crop).length,food[crop].dried-food[crop].collected);
  }
}
function restore(){
  const extensions={windowBasil:H.serializeWindowBasil(h),produceStore:S.serializeProduceStore(s),basket:b,borders};
  const packed=Save.exportGame({farm:f,journal:j,prefs,fieldwork,positions:{},extensions});assert.ok(packed.ok,packed.message);
  const parsed=Save.parseGameFile(packed.text);assert.ok(parsed.ok,parsed.message);
  const data=parsed.data,ex=data.extensions;f=data.farm;j=data.journal;
  h=H.restoreWindowBasil(ex.windowBasil,f);s=S.restoreProduceStore(ex.produceStore);b=B.restoreBasket(ex.basket);borders=restoreBorders(ex.borders,f);
  assert.deepEqual(h,extensions.windowBasil);assert.deepEqual(s,extensions.produceStore);assert.deepEqual(b,extensions.basket);assert.equal(f.coins,wallet);
  trace.events.fileRestores=(trace.events.fileRestores??0)+1;
}
function step(delta){
  F.advanceFarm(f,delta);H.advanceWindowBasil(h,f);tendBasil();tendBeds();manageShelf();
  const {day,season,year}=F.getConditions(f);
  if(day!==trace.daily.at(-1)?.day){
    restore();const tank=H.basilWindowView(h,f).hydro;
    trace.daily.push({day,season,year,elapsed:f.elapsed,wallet,shelf:s.gardens[region].level,maxTrays,stock:structuredClone(food),tank:tank&&{water:tank.waterMl,feed:tank.feed},basil:h.gardens[region].harvests});publish();
  }
}
try{
  step(0);
  while(f.elapsed<limit){
    const next=Math.min(limit,f.elapsed+interval);
    if(wall)await new Promise(done=>setTimeout(done,Math.max(0,next*1000-(performance.now()-t0))));
    step(next-f.elapsed);
  }
  restore();assert.equal(maxTrays,3);assert.ok((trace.events['basil.hydro-harvest']??0)>0);assert.equal(trace.investments.length,3);
  trace.elapsed=f.elapsed;trace.finished=new Date().toISOString();trace.final={wallet,maxTrays,food,basil:h.gardens[region].harvests};
}catch(e){trace.errors.push(e.stack);process.exitCode=1;}
finally{publish();console.log(JSON.stringify({elapsed:f.elapsed,days:trace.daily.length,final:trace.final,errors:trace.errors}));}
