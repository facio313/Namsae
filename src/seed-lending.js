import {CROPS,REGIONS,getConditions,varietyAvailable} from './farm.js';

const count=n=>Number.isSafeInteger(n)&&n>=0;
const bookKinds=['standard','early'];
const fail=message=>({ok:false,message});
const sample=(crop,variety)=>crop+'/'+variety;
function nativeSample(region,crop,variety){
  return Object.hasOwn(REGIONS,region)&&Object.hasOwn(CROPS,crop)&&CROPS[crop].regionId===region&&bookKinds.includes(variety);
}
function valid(library){
  const loan=library?.active,returns=library?.returns;
  if(library?.version!==1||!count(library.revision)||!returns||typeof returns!=='object'||Array.isArray(returns))return false;
  if(loan!==null&&(!loan||!nativeSample(loan.region,loan.crop,loan.variety)||!count(loan.day)||!loan.day||!count(loan.harvests)))return false;
  return Object.entries(returns).every(([key,day])=>{
    const parts=key.split('/');
    return parts.length===3&&nativeSample(...parts)&&count(day)&&day>0;
  });
}
export function seedLending(archive){
  if(archive.seedLending===undefined)return {version:1,revision:0,active:null,returns:{}};
  return valid(archive.seedLending)?archive.seedLending:null;
}
export function loanCanReturn(loan,farm,journal){
  return !!loan&&loan.region===farm.regionId&&farm.seeds[loan.crop]>0&&
    journal.harvests[loan.region][loan.crop][loan.variety]>loan.harvests;
}
export function borrowSeed(archive,farm,journal,region,crop,variety,revision){
  const book=seedLending(archive);
  if(!book||!count(revision+1)||book.revision!==revision||region!==farm.regionId||book.active)return fail('열려 있는 씨앗 대출 기록을 다시 확인해 주세요.');
  if(!nativeSample(region,crop,variety)||!varietyAvailable(farm,crop,variety)||archive.gardens[region].samples[sample(crop,variety)])
    return fail('이 정원에서 재배할 수 있는 미보전 품종을 골라 주세요.');
  const seeds=farm.seeds[crop],harvests=journal.harvests[region][crop][variety];
  if(!count(seeds)||!count(seeds+1)||!count(harvests)||!count(harvests+1))return fail('이 품종의 씨앗 수와 수확 기록을 확인해 주세요.');
  farm.seeds[crop]++;
  book.active={region,crop,variety,day:getConditions(farm).day,harvests};
  book.revision++;archive.seedLending=book;
  return {ok:true,message:CROPS[crop].varieties[variety].name+' 씨 한 알을 빌렸어요. 이 정원에서 같은 품종을 수확하면 씨를 돌려줄 수 있어요.'};
}
export function returnSeed(archive,farm,journal,region,revision,harvested){
  const book=seedLending(archive),loan=book?.active;
  if(!loan||!count(revision+1)||book.revision!==revision||region!==farm.regionId||region!==loan.region)
    return fail('빌린 정원의 현재 대출 기록을 확인해 주세요.');
  if(harvested!==true&&harvested!==false)return fail('돌려줄 씨앗을 확인해 주세요.');
  const {crop,variety}=loan,day=getConditions(farm).day;
  if(!count(farm.seeds[crop])||!farm.seeds[crop])return fail('돌려줄 씨앗 한 알이 필요해요.');
  if(harvested&&!loanCanReturn(loan,farm,journal))return fail('씨를 빌린 뒤 이 정원에서 같은 품종을 한 번 수확해 주세요.');
  if(harvested){
    archive.gardens[region].samples[sample(crop,variety)]??=day;
    book.returns[region+'/'+sample(crop,variety)]=day;
  }
  farm.seeds[crop]--;book.active=null;book.revision++;
  return {ok:true,message:harvested?CROPS[crop].varieties[variety].name+' 씨 한 알을 돌려줬어요. 종자 보관소에서 이 품종을 보전해요.':'씨앗 한 알을 돌려주고 대출을 마쳤어요.'};
}
