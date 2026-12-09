import {RICE_BANK_HILL} from './rice-paddy-layout.js';
import {careAddress,resolveCareSite} from './care-sites.js';
import {readOrganCare,canTendSite} from './plant-care.js';
import {emptyPlantCare} from './plant-care-state.js';
import {FRUIT_TREES,canPruneOrchardTree} from './orchard.js';
import {graftFruitCount} from './orchard-grafts.js';
import {VOLCANIC_FRUITS} from './volcanic-garden.js';
import {ricePhase} from './rice-paddy.js';
import {growPlantOrgans,keepOrganCut,plantPartName} from './plant-organ-growth.js';

function organSite(ctx, address) {
  const target = careAddress(address);
  if (!target) return null;
  // A legacy whole-terrace reading has no lamina of its own. The bank-side
  // hill is also the plant the paddy workbench shows at this position.
  return resolveCareSite(ctx,target.kind==='rice' && target.hill===undefined ? {...target,hill:RICE_BANK_HILL} : target);
}

function developmentOf(site, study) {
  if (study.development) return study.development;
  if (study.propagation) return study.propagation;
  if (study.pollination) return {stage:study.pollination.stage, stageName:study.pollination.stageName};
  if (study.cover) return {stage:study.cover.tuftStage};
  if (site.address.kind==='rice') return ricePhase({...site.plant,growth:site.growth});
  if (site.address.kind==='mist') {
    const stage = site.growth<.22 ? 'sprout' : site.growth<.61 ? 'leaf' : site.growth<1 ? 'bulking' : 'ripe';
    return {stage};
  }
  return null;
}

function currentModel(ctx, site, study, options) {
  const development = developmentOf(site,study);
  const model = growPlantOrgans(ctx.farm,site,study,development,options);
  const kind = site.address.kind, variety = site.varietyId;
  let fruitCount = null;
  if (kind==='tree') fruitCount = FRUIT_TREES[site.cropId].varieties[variety].fruitCount + Number(site.plant.pruned);
  if (kind==='graft') fruitCount = graftFruitCount(site.plant);
  if ((kind==='case' || kind==='island') && VOLCANIC_FRUITS[site.cropId]) fruitCount = VOLCANIC_FRUITS[site.cropId].varieties[variety].quantity;
  return {...model, fruitCount};
}

export function readPlantOrgans(ctx, address, study, options) {
  const site = organSite(ctx,address);
  if (!site) return null;
  const current = study?.key===site.key && study.cropId===site.cropId && study.varietyId===site.varietyId &&
    study.leaf?.at===ctx.farm.elapsed && study.growth===site.growth && study.moisture===site.moisture ? study : readOrganCare(ctx,site);
  return currentModel(ctx,site,current,options);
}

const failed = message => ({ok:false,message});

export function cutPlantOrgan(ctx, address, command) {
  const site = organSite(ctx,address), farm = ctx?.farm;
  if (!site || !command || farm.specimens?.[site.key]?.seed!==command.seed) return failed('포기가 바뀌었어요. 다시 골라 주세요.');
  if (!canTendSite(ctx,site)) return failed('포기가 자라는 곳으로 이동해 주세요.');
  if (farm.plantCare?.revision===Number.MAX_SAFE_INTEGER) return failed('돌봄 기록을 더 저장할 수 없어요.');
  const study = readOrganCare(ctx,site), model = currentModel(ctx,site,study);
  if (model.seed!==command.seed) return failed('포기가 바뀌었어요. 다시 골라 주세요.');
  const organ = model.organs.find(o=>o.id===command.id), at = command.at;
  if (!organ?.cuttable || !Number.isFinite(at) || at<0 || organ.retained-at < .01-1e-9) return failed('가위가 닿을 수 있는 잎이나 가지 부분을 골라 주세요.');

  // Weigh only the removed area. Taking a tip from a sound blade has a
  // smaller physiological effect than removing an infected lateral shoot.
  const lost = new Set();
  let total = 0, removed = 0, infected = 0;
  for (const node of model.organs) {
    if (lost.has(node.parentId) || node.parentId===organ.id && node.attach>=at) lost.add(node.id);
    if (node.kind!=='leaf') continue;
    const area = node.length * node.width, portion = lost.has(node.id) ? node.retained : node.id===organ.id ? organ.retained-at : 0;
    total += area*node.retained;
    removed += area*portion;
    infected += area*portion*node.rot;
  }
  keepOrganCut(farm,site,organ,at);
  const state = farm.plantCare ??= emptyPlantCare(), leaf = study.leaf;
  if (removed>0 && total>0) {
    state.plants[site.key] = {...leaf, disease:Math.max(0,leaf.disease - 60*infected/total),
      prune:Math.min(100,leaf.prune + 40*removed/total)};
  }
  if (organ.kind==='branch' && site.address.kind==='tree' && canPruneOrchardTree(site.plant)) site.plant.pruned=true;
  state.revision++;
  const name = plantPartName(organ,site.cropId);
  const message = at===0 ? name+' '+organ.number+'번을 밑동에서 잘랐어요.' :
    name+' '+organ.number+'번을 길이의 '+Math.round(at*100)+'%를 남기고 잘랐어요.';
  return {ok:true,message};
}
