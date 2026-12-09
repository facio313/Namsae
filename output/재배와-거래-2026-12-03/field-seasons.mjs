// Run from the repository root. Set --wall to visit at the real elapsed time.
// node output/재배와-거래-2026-12-03/field-seasons.mjs /path/to/result.json [--wall]
import assert from 'node:assert/strict';
import {writeFileSync,renameSync} from 'node:fs';
import * as F from '../../src/farm.js';
import * as R from '../../src/rice-paddy.js';
import * as O from '../../src/ox-field.js';
import * as B from '../../src/harvest-basket.js';
import * as S from '../../src/save-game.js';
import {restoreFieldwork} from '../../src/fieldwork.js';
import {createJournal} from '../../src/journal.js';

const file=process.argv[2],wall=process.argv.includes('--wall');
if(!file)throw new Error('결과 JSON 경로가 필요합니다.');
const limit=16800,interval=30,started=performance.now();
let farm=F.createFarm(),field=restoreFieldwork(),basket=B.restoreBasket(),paddy=R.restorePaddy(null,farm),ox=O.restoreOxField(null,farm);
const journal=createJournal(),prefs={cropId:'carrot',varietyId:'standard',tool:'plant'};
const observations={started:new Date().toISOString(),wall,interval,limit,events:{},snapshots:[],purchases:[],errors:[]};
let wallet=farm.coins,carrotSeeds=farm.seeds.carrot,seedRice={...paddy.seeds},straw=field.supplies.mulch;
function write(){writeFileSync(file+'.tmp',JSON.stringify(observations));renameSync(file+'.tmp',file);}
function action(result,name,coins=0){
  assert.ok(result.ok,name+' '+result.message);wallet+=coins;assert.equal(farm.coins,wallet,name);
  observations.events[name]=(observations.events[name]??0)+1;
}
function landWork(actionName){return R.workPaddyLand(paddy,farm,actionName,paddy.annex.revision);}
function rowWork(actionName,row){return O.workOxField(ox,farm,basket,actionName,row,ox.revision,'standard');}
function visitRice(){
  F.travel(farm,'meadow');
  if(paddy.annex.phase==='available'&&farm.coins>=R.PADDY_ANNEX_PRICE){
    action(landWork('buy'),'buyAnnex',-R.PADDY_ANNEX_PRICE);
    observations.purchases.push({land:'paddy',elapsed:farm.elapsed,balance:wallet});
    action(landWork('prepare'),'preparePaddy');
  }
  for(const [index,view] of R.getPaddyPlots(paddy,farm).entries()){
    const plot=paddy.plots[index],id=index===1?'noeul':'yeoul';
    if(view.canHarvest){
      action(R.harvestRice(paddy,farm,index,plot.revision,basket),'harvestRice.'+index,R.RICE_VARIETIES[id].coins);
      seedRice[id]+=2;
      action(R.collectPaddyStraw(paddy,farm,field,index,plot.revision),'gatherStraw');
      assert.equal(field.supplies.mulch,++straw);
    }
    const gate=['heading','ripening'].includes(view.stage)?'drain':'fill';
    if(plot.gate!==gate)action(R.setPaddyGate(paddy,farm,index,gate,plot.revision),'gate.'+gate);
    if(view.canPlant&&paddy.seeds[id]>0){
      action(R.plantRice(paddy,farm,index,id,plot.revision),'sowRice.'+index);
      seedRice[id]--;
    }
  }
  assert.deepEqual(paddy.seeds,seedRice);
}
function visitOx(){
  F.travel(farm,'highland');
  if(!ox.owned&&paddy.annex.phase==='ready'&&wallet>=O.OX_LAND_PRICE+8){
    action(rowWork('buy'),'buyField',-O.OX_LAND_PRICE);
    observations.purchases.push({land:'ox',elapsed:farm.elapsed,balance:wallet});
  }
  if(!ox.owned)return;
  for(const [i,row] of O.oxFieldView(ox).rows.entries()){
    if(row.readyToHarvest){
      action(rowWork('harvest',i),'harvestCarrot.'+i,3*F.CROPS.carrot.varieties.standard.value);
      carrotSeeds+=3;
    }
  }
  let v=O.oxFieldView(ox);
  if(v.bare.length>=2&&!v.job&&wallet>=v.hirePrice&&Math.floor(ox.harvests.standard/9)%2===1){
    action(rowWork('hire'),'hireOx',-v.hirePrice);
  }else{
    for(const i of v.bare)for(let n=ox.rows[i].worked;n<O.OX_HAND_STROKES;n++)action(rowWork('hand',i),'handPass');
  }
  for(const [i,row] of O.oxFieldView(ox).rows.entries()){
    if(row.ready){
      if(carrotSeeds<3&&wallet>=F.CROPS.carrot.price){
        action(rowWork('seed-pack'),'buySeeds',-F.CROPS.carrot.price);
        carrotSeeds+=F.SEEDS_PER_PACKET;
      }
      if(carrotSeeds>=3){action(rowWork('sow',i),'sowCarrot.'+i);carrotSeeds-=3;}
    }
    const crop=ox.rows[i].crop;
    if(crop&&crop.moisture<50&&!O.oxFieldView(ox).rows[i].readyToHarvest)action(rowWork('water',i),'waterCarrot');
  }
  assert.equal(farm.seeds.carrot,carrotSeeds);
}
function restore(){
  const extensions={paddy:R.serializePaddy(paddy),oxField:O.serializeOxField(ox),basket};
  const result=S.exportGame({farm,fieldwork:field,journal,positions:{},prefs,extensions});
  assert.ok(result.ok,result.message);
  const parsed=S.parseGameFile(result.text);assert.ok(parsed.ok,parsed.message);
  const data=parsed.data;
  farm=data.farm;field=restoreFieldwork(data.fieldwork);basket=B.restoreBasket(data.extensions.basket);
  paddy=R.restorePaddy(data.extensions.paddy,farm);ox=O.restoreOxField(data.extensions.oxField,farm);
  assert.deepEqual(paddy,extensions.paddy);assert.deepEqual(ox,extensions.oxField);assert.deepEqual(basket,extensions.basket);
  assert.equal(farm.coins,wallet);assert.equal(field.supplies.mulch,straw);
  observations.events.fileRestores=(observations.events.fileRestores??0)+1;
}
function step(seconds){
  F.advanceFarm(farm,seconds);R.advancePaddy(paddy,farm);O.advanceOxField(ox,farm);
  visitRice();visitOx();
  const {day,season,year}=F.getConditions(farm);
  if(day!==observations.snapshots.at(-1)?.day){
    restore();
    observations.snapshots.push({day,season,year,elapsed:farm.elapsed,wallet,annex:paddy.annex.phase,field:ox.owned,seedRice:{...seedRice},straw,carrotSeeds,rice:{...paddy.harvests},carrots:ox.harvests.standard});
    write();
  }
}
try{
  step(0);
  while(farm.elapsed<limit){
    const next=Math.min(limit,farm.elapsed+interval);
    if(wall)await new Promise(done=>setTimeout(done,Math.max(0,1000*next-(performance.now()-started))));
    step(next-farm.elapsed);
  }
  restore();
  assert.ok(observations.events['harvestRice.2']>0&&observations.events['harvestCarrot.2']>0&&observations.events.hireOx>0);
  observations.elapsed=farm.elapsed;observations.finished=new Date().toISOString();
}catch(e){observations.errors.push(e.stack);process.exitCode=1;}
finally{write();console.log(JSON.stringify({elapsed:farm.elapsed,days:observations.snapshots.length,purchases:observations.purchases,last:observations.snapshots.at(-1),errors:observations.errors}));}
