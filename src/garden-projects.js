import {potatoProjectAdvice} from './potato-project.js';
import {getCultivarCollection} from './cultivar-collection.js';
import {activeCultivarSites} from './cultivar-sites.js';
import {compareCultivarSites} from './cultivar-walk.js';
import {WINGS} from './conservatory-layout.js';
import {CROPS,REGIONS} from './farm.js';
import {HEIRLOOMS,selectionAt} from './seed-selection.js';
import {FRUIT_TREES} from './orchard.js';
import {archiveTotal,offersFor} from './seed-archive.js';
import {seasonalBasket} from './harvest-basket.js';
import {coverBlocksPlanting} from './cover-crops.js';

export const PROJECTS = {
  potato:{name:'씨감자 한 알로 두 이랑 가꾸기',unit:'가지',total:5,purpose:'첫이랑의 수미감자를 캐서 한 알은 씨감자로 남기고 나머지는 팔아 보세요. 24동전에 곁이랑을 사서 그곳에서도 직접 감자를 캐세요.'},
  archive:{name:'씨앗을 지키는 집',unit:'품종',total:18,purpose:'세 오두막에 지역의 기본·조생 씨앗을 보전하세요.'},
  selection:{name:'내 밭에서 태어난 품종',unit:'품종',total:3,purpose:'완두, 토마토, 단호박의 꽃가루를 나눠 세 육성 품종을 길러 보세요.'},
  orchard:{name:'세 나무의 첫 수확',unit:'종',total:3,purpose:'자두·온주밀감·사과를 한 번씩 직접 따세요.'},
  exchange:{name:'이웃과 나눈 사계절',unit:'인장',total:12,purpose:'세 정원지기에게 사계절 꾸러미를 전하세요.'},
  exhibition:{name:'세 바람 식물원의 첫 전시',unit:'화단',total:3,purpose:'샘가·모래·돌담 화단마다 직접 기른 식물 한 품종을 도감에 남기세요.'},
  collection:{name:'다섯 기후의 수확 일지',unit:'품종',total:getCultivarCollection({}).total,purpose:'밭과 오두막 창가, 논과 과수원, 섬과 숲에서 각 품종의 첫 수확을 남기세요.'},
  transfer:{name:'다른 땅에 내린 뿌리',unit:'경로',total:6,purpose:'각 정원의 어린 포기를 다른 두 기후로 옮겨, 그곳에서 다 키워 수확하세요.'},
};
export function trackGardenProject(prefs,project,cultivar=null){
  prefs.project=project;
  // A saved preference survives a missing key when the next revision is merged.
  prefs.followCultivar=project==='collection'?cultivar:null;
}
const regions=Object.keys(REGIONS);
const localFirst=r=>[r,...regions.filter(other=>other!==r)];
const next=(count,hint,action,button,extra={})=>({count,hint,action,button,...extra});
const map=(count,r,why)=>next(count,REGIONS[r].name+'에서 '+why,'map','세계 지도 열기');
const focus=(count,b,c,why)=>next(count,(b+1)+'번 밭 '+(c+1)+'번 칸'+why,'cell','그 칸으로 걷기',{b,c});
const complete=count=>next(count,'계획을 마쳤습니다.','done','기록 완료');

function archiveAdvice({farm,journal,archive}){
  const count=regions.reduce((sum,r)=>sum+archiveTotal(archive,r),0);
  const r=localFirst(farm.regionId).find(r=>archiveTotal(archive,r)<6);
  if(!r)return complete(count);
  if(r!==farm.regionId)return map(count,r,'지역 씨앗을 보전하세요.');
  const offers=offersFor(archive,farm,journal);
  if(offers.some(o=>o.canDonate))return next(count,'수확한 품종의 씨앗을 오두막에 가져가세요.','cottage','오두막으로 걷기');
  const missing=offers.find(o=>!o.day);
  const crop=CROPS[missing.cropId];
  if(crop.discovery&&!farm.discoveries[crop.id])return next(count,'지역 나눔터에서 '+crop.name+' 씨앗을 배우세요.','habitat','나눔터로 걷기',{place:crop.discovery});
  return next(count,missing.name+' 품종을 길러 이 정원에서 수확하세요.','archive','보전 목록 열기');
}

function selectionAdvice({farm}){
  const count=Object.keys(farm.bred??{}).length;
  const r=localFirst(farm.regionId).find(r=>Object.entries(HEIRLOOMS).some(([id,e])=>e.regionId===r&&!farm.bred?.[id]));
  if(!r)return complete(count);
  if(r!==farm.regionId)return map(count,r,'다음 육성 품종을 만나세요.');
  const crop=Object.keys(HEIRLOOMS).find(id=>HEIRLOOMS[id].regionId===r),beds=farm.regions[r].beds;
  for(const stage of ['marked','ready']){
    for(const [b,bed] of beds.entries())for(const [c,cell] of bed.entries()){
      if(cell.cropId!==crop||selectionAt(farm,b,c)?.stage!==stage)continue;
      const why=stage==='ready'?'의 두 품종이 꽃필 때예요.':cell.growth===1?'의 표식 포기를 수확하세요.':'의 표식 포기를 익혀 주세요.';
      return focus(count,b,c,why);
    }
  }
  return next(count,CROPS[crop].name+' 기본·조생 품종을 같은 밭에 심으세요.','overview','내 텃밭 열기');
}

function orchardAdvice({farm,orchard}){
  const fruited=id=>Object.values(orchard.harvests[id]).some(n=>n>0);
  const count=Object.keys(FRUIT_TREES).filter(fruited).length;
  if(count===3)return complete(count);
  const id=localFirst(farm.regionId).map(r=>Object.keys(FRUIT_TREES).find(id=>FRUIT_TREES[id].regionId===r)).find(id=>!fruited(id));
  const tree=FRUIT_TREES[id];
  return tree.regionId===farm.regionId?next(count,'과수원에서 '+tree.name+'나무의 열매를 살펴보세요.','orchard','과수원 열기'):map(count,tree.regionId,tree.name+'나무를 살펴보세요.');
}

function exchangeAdvice({farm,basket}){
  const count=regions.reduce((sum,r)=>sum+[1,2,4,8].filter(bit=>basket.deliveries[r].seasons&bit).length,0);
  if(count===12)return complete(count);
  const orders=localFirst(farm.regionId).map(r=>seasonalBasket(basket,farm,r));
  const order=orders.find(o=>!(basket.deliveries[o.regionId].seasons&(1<<o.season)));
  if(!order)return next(count,'이번 계절 인장을 모았어요. 일기표에서 다음 계절을 확인하세요.','forecast','일기표 열기');
  if(order.regionId!==farm.regionId)return map(count,order.regionId,'이번 계절 꾸러미를 전하세요.');
  if(order.ready)return next(count,order.title+' 재료가 준비됐어요. 정원지기를 만나세요.','keeper','정원지기 만나러 걷기');
  if(basket.mode==='sell')return next(count,'수확 바구니에서 ‘바구니에 담기’를 고르세요.','basket','수확 바구니 열기');
  const item=order.ingredients.find(row=>row.missing),name=item.variety?CROPS[item.id].varieties[item.variety].name:(CROPS[item.id]??FRUIT_TREES[item.id]).name;
  return next(count,name+' '+item.missing+'개를 더 수확해 바구니에 담으세요.','basket','꾸러미 재료 보기');
}

function transferAdvice({farm,transplant,cover}){
  const rows=Object.values(transplant.ledger??{}),count=rows.length;
  if(count===6)return complete(count);
  const done=(from,to)=>rows.some(r=>r.originRegion===from&&r.destinationRegion===to);
  const here=farm.regionId,held=transplant.held;
  const beds=farm.regions[here].beds;
  const target=Object.entries(transplant.placements[here]).find(([,p])=>p.originRegion!==here&&!done(p.originRegion,here));
  if(target){
    const [b,c]=target[0].split(':').map(Number),crop=beds[b][c];
    return focus(count,b,c,crop.growth===1?'의 이웃 모종이 익었어요. 수확하세요.':'에서 옮겨 온 포기를 돌봐 주세요.');
  }
  if(held){
    const to=regions.find(r=>r!==held.originRegion&&!done(held.originRegion,r));
    if(to && (here===held.originRegion||done(held.originRegion,here)))return map(count,to,'들고 있는 포기를 심으세요.');
    for(const [b,bed] of beds.entries()){
      if(coverBlocksPlanting(cover,here,b))continue;
      const c=bed.findIndex(cell=>!cell.cropId);
      if(c>=0)return focus(count,b,c,'에 운반 중인 포기를 옮겨 심으세요.');
    }
    return next(count,'텃밭에서 먼저 빈 칸 하나를 마련하세요.','overview','내 텃밭 열기');
  }
  if(regions.every(r=>r===here||done(here,r))){
    const from=regions.find(origin=>regions.some(r=>r!==origin&&!done(origin,r)));
    return map(count,from,'다음 포기의 여행을 시작하세요.');
  }
  const place=Object.values(CROPS).find(c=>c.discovery&&c.regionId===here).discovery;
  return next(count,'어린 포기를 들어 올리거나 지역 나눔터에서 모종을 받으세요.','habitat','나눔터로 걷기',{place});
}

function exhibitionAdvice({conservatory,transplant,farm}){
  const recorded=new Set(Object.values(conservatory.catalog).map(p=>p.wingId));
  const missing=regions.filter(r=>!recorded.has(r)),count=recorded.size;
  if(!missing.length)return complete(count);
  const go=(r,message)=>next(count,WINGS[r].name+'에서 '+message,'hall','식물원 화단으로 가기',{wing:r});
  for(const r of missing){
    if(conservatory.wings[r].plots.some(p=>p?.growth===1))return go(r,'다 자란 식물을 도감에 남기세요.');
  }
  if(transplant.held){
    const r=missing.find(r=>conservatory.wings[r].plots.some(p=>!p));
    if(r)return go(r,'들고 있는 모종을 심으세요.');
  }
  for(const r of missing){
    if(conservatory.wings[r].plots.some(Boolean))return go(r,'흙의 수분을 살피고 식물을 길러 주세요.');
  }
  const place=Object.values(CROPS).find(c=>c.discovery&&c.regionId===farm.regionId).discovery;
  return next(count,'어린 포기를 운반 화분에 담아 구름재 돌문으로 가져가세요.','habitat','지역 나눔터로 걷기',{place});
}

function collectionAdvice(context){
  const data=getCultivarCollection(context);
  if(context.prefs?.project==='collection'&&context.prefs.followCultivar){
    const wanted=context.prefs.followCultivar;
    const region=data.regions.find(r=>r.entries.some(entry=>entry.id===wanted));
    const entry=region?.entries.find(e=>e.id===wanted);
    if(entry){
      const [site]=activeCultivarSites(context,entry.cropId,entry.varietyId)
        .sort((a,b)=>compareCultivarSites(a,b,context.scene,context.farm.regionId));
      const place=site&&data.regions.find(r=>r.id===site.regionId);
      const hint=site?place.name.replace(/ 정원$/,'')+' · '+site.label+' · '+site.status:
        region.name.replace(/ 정원$/,'')+' 품종 · 처음 기르는 법 보기';
      return next(data.grown,hint,'cultivars','이 품종 도감 열기',{entry:entry.id,focusName:entry.name});
    }
  }
  if(data.grown===data.total)return next(data.grown,'다섯 지역의 수확이 모두 모였어요. 완성한 표본첩을 펼쳐 보세요.','herbarium','완성한 표본첩 펼치기');
  const here=context.scene?.outdoorKind??context.farm.regionId;
  const local=data.regions.find(r=>r.id===here);
  if(here==='mist'||here==='island'){
    let growing=null;
    for(const entry of local.entries.filter(e=>!e.grown)){
      for(const site of activeCultivarSites(context,entry.cropId,entry.varietyId).filter(s=>s.regionId===here)){
        const plant=(here==='mist'?context.mistGarden:context.volcanicGarden)?.plots?.[site.slot];
        const amount=here==='mist'?plant?.growth:plant?.ripeness;
        const ripe=amount===1;
        const advice=next(data.grown,site.label+'의 '+entry.name+(ripe?' 첫 수확을 할 수 있어요.':'를 돌보고 첫 수확을 기록해 보세요.'),'cultivars','이 포기의 재배지 보기',{entry:entry.id});
        if(ripe)return advice;
        if(!growing||amount>growing.amount)growing={amount,advice};
      }
    }
    if(growing)return growing.advice;
  }
  if(!context.scene?.outdoorKind){
    const missing=new Set(data.regions.flatMap(r=>r.entries.filter(e=>!e.grown).map(e=>e.id)));
    const localCrops={meadow:['basil/standard','potato/standard'],coast:['basil/standard','olive/standard'],highland:['basil/standard','carrot/standard','carrot/early']};
    for(const entry of localCrops[here]??[]){
      if(!missing.has(entry))continue;
      const [id,variety]=entry.split('/');
      const ripe=activeCultivarSites(context,id,variety).find(s=>s.regionId===here&&s.harvestable&&(id!=='carrot'||s.station==='oxField'));
      if(ripe)return next(data.grown,ripe.label+' · '+ripe.status,'cultivars','첫 수확하러 가기',{entry});
    }
    for(const [b,bed] of context.farm.regions[context.farm.regionId].beds.entries())for(const [c,cell] of bed.entries()){
      if(cell.growth===1&&missing.has(cell.cropId+'/'+cell.varietyId)){
        const name=CROPS[cell.cropId].varieties[cell.varietyId].name;
        return focus(data.grown,b,c,'에서 '+name+' 첫 수확을 할 수 있어요.');
      }
    }
  }
  const region=local?.grown<local?.total?local:data.regions.find(r=>r.grown<r.total);
  const entry=region.entries.find(e=>!e.grown);
  return next(data.grown,region.name+'의 '+entry.name+'을 길러 수확을 기록해 보세요.','cultivars','도감에서 이 품종 보기',{entry:entry.id});
}
const advisors={potato:potatoProjectAdvice,collection:collectionAdvice,exhibition:exhibitionAdvice,archive:archiveAdvice,selection:selectionAdvice,orchard:orchardAdvice,exchange:exchangeAdvice,transfer:transferAdvice};
export function projectAdvice(id,context){
  if(!Object.hasOwn(PROJECTS,id))return null;
  return {...PROJECTS[id],...advisors[id](context),id};
}
