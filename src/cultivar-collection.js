import {careIdeal} from './plant-care-catalog.js';
import {CROPS,REGIONS} from './farm.js';
import {FRUIT_TREES} from './orchard.js';
import {PADDY_WATER,RICE_VARIETIES} from './rice-paddy.js';
import {MIST_CROPS} from './mist-garden.js';
import {VOLCANIC_FRUITS} from './volcanic-garden.js';
import {BASIL,readableWindowBasil} from './window-basil.js';
import {POTATO} from './potato-field.js';
import {OLIVE,OLIVE_CULTIVAR} from './olive-terrace.js';
import {readableOxField} from './ox-field.js';
import {HEIRLOOMS} from './seed-selection.js';
import {SEASONS} from './seasons.js';
import {specimenImage} from './specimen-image.js';

const origins={...Object.fromEntries(Object.entries(REGIONS).map(([k,r])=>[k,r.name])),island:'검은모래섬',mist:'비안개숲'};
const pct=n=>Math.round(n*100)+'%';
function record(label,count,unit){
  return {label,count:Number.isSafeInteger(count)&&count>0?count:0,unit};
}

// These ledgers use different units. Each one is shown in its own unit and only
// a recorded harvest counts towards the collection, including after a sale.
export function getCultivarCollection(context){
  const {journal,orchard,paddy,mistGarden,volcanicGarden,travelPlants}=context;
  const regions=Object.entries(origins).map(([id,name])=>({id,name,total:0,grown:0,entries:[]}));
  const byRegion=new Map(regions.map(r=>[r.id,r]));
  function add(origin,crop,v,kind,art,records,care){
    const region=byRegion.get(origin),grown=records.some(r=>r.count>0);
    region.entries.push({id:crop.id+'/'+v.id,cropId:crop.id,varietyId:v.id,name:v.name,cropName:crop.name,art,kind,origin,records,grown,care});
    region.total++;if(grown)region.grown++;
  }
  const oxField=context.oxField??context.extensions?.oxField;
  const hasOxField=readableOxField(oxField,context.farm)&&oxField.owned;
  for(const crop of Object.values(CROPS))for(const v of Object.values(crop.varieties)){
    const records=Object.entries(REGIONS).map(([id,r])=>record(r.name+' 밭과 토분',journal?.harvests?.[id]?.[crop.id]?.[v.id],'회'));
    if(crop.id==='carrot'&&hasOxField&&Object.hasOwn(oxField.harvests,v.id))
      records.push(record('구름재 공동 경작지',oxField.harvests[v.id],'뿌리'));
    const [low,high]=careIdeal('moisture',crop.id,v.id,0);
    const care=v.id==='heirloom'?HEIRLOOMS[crop.id].seasonName+'에 '+origins[crop.regionId]+'에서 생육이 빨라져요. 같은 밭의 기본·조생 품종 사이에서 꽃가루를 나누어 육성할 수 있어요.':
      '품종의 기본 생육 시간은 '+v.growSeconds+'초예요. 게임 속 뿌리의 적정 수분은 '+low+'~'+high+'%예요. 물뿌리개를 들면 흙에 맞는 양이 보여요.';
    add(crop.regionId,crop,v,v.id==='heirloom'?'육성 품종':'밭작물',specimenImage(crop.id,v.id),records,care);
  }
  for(const crop of Object.values(FRUIT_TREES))for(const v of Object.values(crop.varieties)){
    const season=SEASONS.find(s=>s.id===crop.peakSeason).name;
    add(crop.regionId,crop,v,'과수',specimenImage(crop.id+'-'+v.id),
      [record('본토 과수원 · 원줄기와 접가지',orchard?.harvests?.[crop.id]?.[v.id],'개')],
      season+'에 결실이 빨라져요. 과수원에서 같은 과일의 다른 품종을 접붙이면 두 품종을 한 그루에서 기를 수 있어요.');
  }
  const localBasil=context.windowBasil??context.extensions?.windowBasil;
  const basil=localBasil?.version>=2&&!readableWindowBasil(localBasil,context.farm)?null:localBasil;
  add('meadow',BASIL,{...BASIL.varieties.standard,name:'스위트바질'},'창가 허브',specimenImage('basil'),
    Object.entries(REGIONS).map(([id,r])=>record(r.name+' 오두막 창가',basil?.gardens?.[id]?.harvests,'묶음')),
    '이슬골의 대표 창가 작물이에요. 본토 세 오두막 어디서나 기를 수 있어요. 잎을 딸 때 아랫잎과 뿌리를 남기면 같은 포기에서 새잎이 자라요. 뿌리내린 곁순은 토분이나 물재배 병에서 계속 기를 수 있어요.');
  add('meadow',POTATO,POTATO.varieties.standard,'밭감자',specimenImage('potato-standard'),
    [record('이슬골 씨감자밭 · 씨감자로 남긴 알 포함',context.potatoes?.harvested,'알')],
    '싹눈이 있는 씨감자 한 알을 이랑에 심어요. 잎이 퍼졌을 때 줄기 밑에 흙을 북돋우면 알이 더 굵어져요. 잎이 누렇게 마르면 캐세요.');
  const olive=context.oliveTerrace;
  add('coast',OLIVE,OLIVE_CULTIVAR,'해안 과수',specimenImage('olive-standard'),
    Object.values(OLIVE.varieties).map(v=>record('파도곶 해풍 올리브밭 · '+v.name,olive?.version===1&&!olive.readOnly?olive.harvests?.[v.id]:0,'개')),
    '한 나무에서 초록 열매를 따거나 가지에 두었다가 완숙과를 딸 수 있어요. 수확하면 다음 꽃눈이 자라고, 겨울에는 꽃과 새순의 성장이 멎고 이미 맺힌 초록 열매는 계속 익어요.');
  const rice={id:'rice',name:'벼'};
  for(const v of Object.values(RICE_VARIETIES)){
    add('meadow',rice,v,'논벼',specimenImage('rice-'+v.id),[record('이슬골 다랑논',paddy?.harvests?.[v.id],'회')],
      '어린 벼는 수위를 '+pct(PADDY_WATER.vegetative)+' 이상으로 유지하고, 이삭이 팬 뒤에는 '+pct(PADDY_WATER.ripening)+' 이하로 낮춰 낟알을 익혀요.');
  }
  for(const [origin,crops,garden] of [['island',VOLCANIC_FRUITS,volcanicGarden],['mist',MIST_CROPS,mistGarden]]){
    for(const crop of Object.values(crops))for(const v of Object.values(crop.varieties)){
      const records=[record(origins[origin]+(origin==='mist'?' 두둑':' 돌담밭'),garden?.harvests?.[crop.id]?.[v.id],'개')];
      for(const [id,r] of Object.entries(REGIONS))records.push(record(r.name+' 오두막',travelPlants?.harvests?.[id]?.[crop.id]?.[v.id],'개'));
      const care=crop.description??(crop.id==='cactus'?'두꺼운 줄기 덕분에 마른 돌담밭에서도 자라요. 익은 열매를 따면 같은 포기에서 다시 열려요.':'마른 돌담밭에 안개 그물의 물을 주세요. 포도는 흙이 촉촉할 때 더 빨리 자라요.');
      add(origin,crop,v,origin==='mist'?'뿌리작물':'섬 과실',specimenImage(crop.id+'-'+v.id),records,care);
    }
  }
  return {total:regions.reduce((s,r)=>s+r.total,0),grown:regions.reduce((s,r)=>s+r.grown,0),regions};
}
