import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,CROPS} from '../src/farm.js';
import {createJournal,recordGardenAction} from '../src/journal.js';
import {restoreBasket,sellStored} from '../src/harvest-basket.js';
import {advanceOxField,OX_LAND_PRICE,restoreOxField,serializeOxField,workOxField} from '../src/ox-field.js';
import {getCultivarCollection} from '../src/cultivar-collection.js';
import {cultivarStart} from '../src/cultivar-start.js';
import {activeCultivarSites} from '../src/cultivar-sites.js';
import {cultivarWalkSteps} from '../src/cultivar-walk.js';
import {projectAdvice} from '../src/garden-projects.js';
import {harvestRecords} from '../src/fieldbook-pages.js';
import {oxFieldPanel} from '../src/ox-field-ui.js';
import {exportGame,parseGameFile} from '../src/save-game.js';

const modules=await import('node:module');
function skipStylesheet(url,context,next){
  if(url.endsWith('/harvest-herbarium.css'))return {format:'module',source:'',shortCircuit:true};
  return next(url,context);
}
if(modules.registerHooks)modules.registerHooks({load:skipStylesheet});
else modules.register('data:text/javascript,'+encodeURIComponent('export const load='+skipStylesheet));
const {herbariumPanel}=await import('../src/harvest-herbarium.js');

function setup(){
  const farm=createFarm();
  farm.regionId='highland';farm.coins=OX_LAND_PRICE+8;
  const ctx={farm,journal:createJournal(),basket:restoreBasket({mode:'store'}),oxField:restoreOxField(null,farm),scene:{place:{id:'oxField'}}};
  const work=(action,row,variety)=>workOxField(ctx.oxField,farm,ctx.basket,action,row,ctx.oxField.revision,variety);
  const hand=i=>{for(let j=0;j<3;j++)assert.ok(work('hand',i).ok);};
  const tick=s=>{farm.elapsed+=s;advanceOxField(ctx.oxField,farm);};
  const entry=id=>getCultivarCollection(ctx).regions.flatMap(r=>r.entries).find(e=>e.id==='carrot/'+id);
  const sites=id=>activeCultivarSites(ctx,'carrot',id).filter(s=>s.station==='oxField');
  return {ctx,work,hand,tick,entry,sites};
}
test('the atlas routes both carrot varieties to the actual highland row and singles out a ripe unrecorded variety',()=>{
  const {ctx,work,hand,tick,entry,sites}=setup();
  const first=cultivarStart(entry('early'),ctx);
  assert.equal(first.seedBook,true);assert.equal(first.startSite.regionId,'highland');
  assert.match(first.steps.at(-1),/36동전/);assert.equal(first.startSite.oxRow,undefined);
  assert.equal(sites('early').length,0);
  assert.ok(work('buy').ok);hand(2);
  assert.equal(cultivarStart(entry('early'),ctx).startSite.oxRow,2);
  assert.ok(work('sow',2,'early').ok);assert.ok(work('water',2).ok);
  assert.ok(work('seed-pack').ok);hand(0);assert.ok(work('sow',0,'standard').ok);
  let [early]=sites('early');assert.equal(early.oxRow,2);assert.equal(early.harvestable,false);
  assert.equal(sites('standard')[0].oxRow,0);assert.notEqual(sites('standard')[0].id,early.id);
  assert.match(early.status,/생장 0% · 흙 수분 100%/);
  assert.deepEqual(cultivarWalkSteps('meadow',null,early).at(-1),{kind:'find-plant',site:early});
  tick(CROPS.carrot.varieties.early.growSeconds);
  [early]=sites('early');assert.ok(early.harvestable);assert.match(sites('standard')[0].status,/물 필요/);
  assert.equal(projectAdvice('collection',ctx).entry,'carrot/early');
  assert.match(projectAdvice('collection',ctx).hint,/3번 고랑.*수확 가능/);
  ctx.prefs={project:'collection',followCultivar:'carrot/early'};
  assert.match(projectAdvice('collection',ctx).hint,/구름재.*3번 고랑.*수확 가능/);
  const html=oxFieldPanel(ctx).render();
  assert.match(html,/data-cmd="furrow-cultivar" data-id="2">아침당근 도감/);
  assert.match(html,/data-cmd="furrow-cultivar" data-id="0">노을당근 도감/);
  assert.equal(getCultivarCollection(ctx).grown,0);
});
test('one cultivar survives harvest, basket sale and reload with ordinary bed harvests in times and communal crops in roots',()=>{
  const {ctx,work,hand,tick,entry,sites}=setup(),{farm,journal,basket}=ctx;
  assert.ok(work('buy').ok);hand(0);assert.ok(work('sow',0,'early').ok);assert.ok(work('water',0).ok);
  tick(CROPS.carrot.varieties.early.growSeconds);
  const before=structuredClone(journal),result=work('harvest',0);
  assert.equal(result.stored,3);assert.equal(work('harvest',0).ok,false);assert.deepEqual(journal,before);
  assert.equal(getCultivarCollection(ctx).total,40);assert.equal(getCultivarCollection(ctx).grown,1);
  assert.equal(sites('early').length,0);assert.equal(farm.harvests.carrot,3);
  assert.ok(sellStored(basket,farm,'carrot','early',3,basket.revision).ok);
  const backup=exportGame({farm,journal,extensions:{oxField:serializeOxField(ctx.oxField)}});
  assert.equal(backup.ok,true);
  const loaded=parseGameFile(backup.text);
  assert.equal(loaded.ok,true);assert.equal(getCultivarCollection(loaded.data).grown,1);
  ctx.oxField=restoreOxField(loaded.data.extensions.oxField,farm);
  assert.equal(basket.stock.carrot.early,0);
  assert.ok(recordGardenAction(journal,{regionId:'highland',type:'harvest',cropId:'carrot',varietyId:'early'}));
  assert.ok(recordGardenAction(journal,{regionId:'coast',type:'harvest',cropId:'carrot',varietyId:'early'}));
  assert.deepEqual(entry('early').records.map(r=>[r.count,r.unit]),[[0,'회'],[1,'회'],[1,'회'],[3,'뿌리']]);
  assert.equal(getCultivarCollection(ctx).grown,1);assert.equal(projectAdvice('collection',ctx).count,1);
  assert.equal(entry('standard').grown,false);
  const herbarium=herbariumPanel(ctx).html();
  assert.match(herbarium,/직접 수확한 1품종/);
  assert.match(herbarium,/<span>아침당근<\/span>/);
  assert.doesNotMatch(herbarium,/<span>노을당근<\/span>/);
  const page=harvestRecords(farm,journal,ctx.oxField);
  assert.match(page,/구름재 정원 밭과 토분에서 거둔 작물 <strong>1포기/);
  assert.match(page,/아침당근 · 3뿌리/);assert.match(page,/노을당근 · 0뿌리/);
  assert.match(page,/data-cmd="record-cultivar" data-id="carrot\/early"/);
  farm.regionId='coast';
  assert.doesNotMatch(harvestRecords(farm,journal,ctx.oxField),/공동 경작지/);
});
test('absent, future and inconsistent communal ledgers cannot unlock a specimen or invent a walking destination',()=>{
  const {ctx,entry,sites}=setup();
  ctx.basket.stock.carrot.standard=48;ctx.farm.harvests.carrot=48;
  const original=structuredClone(ctx.oxField);
  for(const raw of [undefined,{...original,version:2,harvests:{standard:3,early:0}},{...original,owned:true,harvests:{standard:1,early:0}},
    {...original,owned:true,job:{},harvests:{standard:3,early:0}}]){
    ctx.oxField=raw;
    assert.equal(getCultivarCollection(ctx).grown,0);assert.equal(sites('standard').length,0);
    assert.equal(cultivarStart(entry('standard'),ctx).startSite,undefined);
    assert.doesNotMatch(harvestRecords(ctx.farm,ctx.journal,raw),/공동 경작지/);
  }
});
