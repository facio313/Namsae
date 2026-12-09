import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const source=name=>import(pathToFileURL(resolve('src',name+'.js')));
const {CROPS,DAY_SECONDS,createFarm,emptyCell,getConditions,getWateringPlan,plantCell}=await source('farm');
const {advanceGarden}=await source('garden-clock');
const {restoreBorders}=await source('flower-borders');
const {restoreHomestead,installFixture}=await source('homestead');
const {restoreIrrigation,connectDrip}=await source('irrigation');
const {restorePotYard,placePot,advancePotYard}=await source('pot-yard');
const {forecastWaterVisit}=await source('water-visit');

let worlds=0,checked=0;
const reasons={},mismatches=[],places={},weather=new Set();
for(const crop of Object.values(CROPS)){
  for(const day of [0,3,7,8,11,15,16,19,23,24,27,31]){
    for(const offset of [0,143,169]){
      const farm=createFarm(),region=crop.regionId;
      farm.elapsed=day*DAY_SECONDS+offset;
      farm.regionId=region;
      farm.coins=100;
      farm.seeds[crop.id]=20;
      if(crop.discovery)farm.discoveries[crop.id]=true;
      const home=restoreHomestead(),irrigation=restoreIrrigation(null,farm);
      const borders=restoreBorders(null,farm),potYard=restorePotYard(null,farm);
      const actual={farm,borders,home,irrigation,potYard},garden=farm.regions[region];
      garden.greenhouseBed=2;
      assert.ok(installFixture(home,farm,'west','barrel').ok);
      assert.ok(connectDrip(irrigation,home,farm,'west',1).ok);
      home.sites[region].west.rain=day%2?2:20;
      const targets=[];
      for(const [bed,place] of ['openBed','dripBed','greenhouse'].entries()){
        garden.beds[bed]=garden.beds[bed].map(()=>emptyCell());
        for(let position=0;position<3;position++){
          const cell=garden.beds[bed][position];
          assert.ok(plantCell(farm,cell,crop.id).ok);
          cell.moisture=[.96,.66,.43][position];
          cell.growth=[.02,.62,.90][position];
          targets.push({place,key:'bed/'+region+'/'+bed+'/'+position,cell});
        }
      }
      for(const [index,z] of [10.5,12,13.75].entries()){
        assert.ok(placePot(potYard,farm,4.5,z).ok);
        const cell=potYard.gardens[region][index];
        assert.ok(plantCell(farm,cell,crop.id).ok);
        cell.moisture=offset===0?.95:offset===143?.62:.48;
        cell.growth=day%2?.83:.08;
        targets.push({place:['shadedPot','openPot','sunnyPot'][index],key:'pot/'+region+'/'+index,cell});
      }
      const before=JSON.stringify(actual);
      for(const target of targets)target.forecast=forecastWaterVisit(actual,target.key);
      assert.equal(JSON.stringify(actual),before);
      worlds++;
      for(let second=0;second<=DAY_SECONDS;second++){
        if(second%(DAY_SECONDS/24)===0){
          const climate=getConditions(farm,region);
          weather.add(climate.weatherId);
          for(const t of targets){
            if(t.seen)continue;
            const ml=getWateringPlan(t.cell,farm,t.key).recommendedMl;
            const reason=t.cell.growth>=1?'harvest':ml?'water':second===DAY_SECONDS?'enough':null;
            if(!reason)continue;
            const f=t.forecast;
            if(!f||reason!==f.reason||second!==f.hours*DAY_SECONDS/24||climate.day!==f.day||
                climate.hour!==f.hour||climate.minute!==f.minute||(reason==='water'&&ml!==f.ml)){
              mismatches.push({crop:crop.id,day,offset,place:t.place,key:t.key,reason,ml,second,forecast:f});
            }
            checked++;t.seen=true;
            reasons[reason]=(reasons[reason]??0)+1;
            places[t.place]=(places[t.place]??0)+1;
          }
          if(targets.every(t=>t.seen))break;
        }
        if(second<DAY_SECONDS){
          advanceGarden(farm,borders,home,irrigation,1);
          advancePotYard(potYard,farm);
        }
      }
    }
  }
}
console.log(JSON.stringify({worlds,checked,places,reasons,weather:[...weather],mismatches:mismatches.length,samples:mismatches.slice(0,10)},null,2));
if(mismatches.length)process.exitCode=1;
