import {DAY_SECONDS} from '../garden-weather.js';
import {randomSource} from '../random-source.js';
import {growPlantOrgans,keepOrganCut} from '../plant-organ-growth.js';
import {validSpecimenRecord} from '../plant-organ-state.js';
import {createOrganWorkbench} from '../plant-organ-workbench.js';

// One catalog specimen per species, separate from the actual garden plots.
// A real hour advances one simulated day, including axillary growth after cuts.
const hour=3600000;
function elapsedAt(born,now){return Math.floor(Math.max(0,now-born)*DAY_SECONDS/hour);}

export function openLivingSpecimen(plant,trigger){
  const key='catalog/'+plant.id,storageKey='namsae.living-specimen.v1.'+plant.id;
  function read(){
    const raw=localStorage.getItem(storageKey),now=Date.now();
    let record,born;
    if(raw!==null){
      const stored=JSON.parse(raw);
      ({record,born}=stored);
      if(!Number.isSafeInteger(born)||born<0||!validSpecimenRecord(record,elapsedAt(born,now))||
        record.cropId!==plant.id||record.varietyId!=='standard')throw new Error('이 표본의 저장 기록을 읽을 수 없어요.');
    }else born=now;
    const farm={elapsed:elapsedAt(born,now),specimens:record?{[key]:record}:{}};
    const site={address:{kind:'catalog'},key,cropId:plant.id,varietyId:'standard',plantIdentity:null};
    if(!record){
      record={seed:Math.floor(Math.random()*0xffffffff)+1,cropId:plant.id,varietyId:'standard',identity:''};
      farm.specimens[key]=record;
      localStorage.setItem(storageKey,JSON.stringify({born,record}));
    }
    const rng=randomSource(record.seed),days=farm.elapsed/DAY_SECONDS;
    site.growth=Math.min(1,.62+.29*rng()+days*.11);
    // Different ages, humidity and exposure within the collection also vary
    // the healthy green, chlorotic margins and wet lesions on individual blades.
    site.moisture=.30+.60*rng();
    const study={signs:{pallor:.14+.36*rng(),spots:.16+.34*rng()},readings:{waterlogging:Math.max(0,(site.moisture-.72)*180)}};
    const development=plant.id==='daisy'?{stage:site.growth>.78?'bloom':'bud'}:null;
    const model=growPlantOrgans(farm,site,study,development);
    return {farm,site,model,born};
  }
  const target={key,name:plant.name,label:'도감 관찰 표본'};
  const container=document.createElement('div');
  document.body.append(container);
  let timer,bench;
  const onRoute=()=>bench.close();
  function release(){
    clearInterval(timer);
    window.removeEventListener('hashchange',onRoute);
    container.remove();
    if(trigger.isConnected)trigger.focus({preventScroll:true});
  }
  bench=createOrganWorkbench(container,{
    returnLabel:'도감으로',onClose:release,
    readOrgans:()=>read().model,
    cutOrgan(_,cut){
      try{
        const {site,farm,born,model}=read();
        const organ=model.organs.find(o=>o.id===cut.id);
        if(model.seed!==cut.seed||!organ?.cuttable||!Number.isFinite(cut.at)||cut.at<0||organ.retained-cut.at<.01-1e-9)
          return {ok:false,message:'가위가 닿을 부위를 다시 골라 주세요.'};
        keepOrganCut(farm,site,organ,cut.at);
        localStorage.setItem(storageKey,JSON.stringify({born,record:farm.specimens[key]}));
        return {ok:true,message:'자른 자리를 이 표본에 저장했어요.'};
      }catch{return {ok:false,message:'표본의 절단 기록을 저장할 수 없어요.'};}
    }
  });
  if(!bench.open([target],key)){
    release();return false;
  }
  window.addEventListener('hashchange',onRoute);
  timer=setInterval(()=>bench.refresh([target]),4200);
  return true;
}
