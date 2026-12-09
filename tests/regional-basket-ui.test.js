import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,travel} from '../src/farm.js';
import {restoreBasket} from '../src/harvest-basket.js';
import {basketPanel} from '../src/basket-ui.js';
import {restoreOrchard} from '../src/orchard.js';
import {orchardPanel} from '../src/orchard-ui.js';
import {restoreGrafts} from '../src/orchard-grafts.js';
import {fieldShortcut} from '../src/field-shortcut.js';
import {MIST_BEDS} from '../src/mist-layout.js';
import {ISLAND_PITS} from '../src/island-layout.js';
import {restoreMistGarden,enterMistGarden,plantMistRoot} from '../src/mist-garden.js';
import {restoreVolcanicGarden,enterVolcanicGarden,plantVolcanicFruit} from '../src/volcanic-garden.js';

test('each travelling basket shows its local return route and the illustrations of the stored harvest',()=>{
  const farm=createFarm(),basket=restoreBasket(),view=basketPanel(basket,farm);
  const crops={rice:'noeul',taro:'standard',ginger:'early',grape:'standard',cactus:'early',apple:'early'};
  for(const [id,v] of Object.entries(crops))basket.stock[id][v]=2;
  for(const loc of ['island','mist']){
    const html=view.render(loc);
    assert.ok(html.includes('data-cmd="'+loc+'-book"'));
    assert.ok(!html.includes('data-cmd="walk-keeper"'));
    for(const [id,v] of Object.entries(crops))assert.ok(html.includes('/specimens/'+id+'-'+v+'.webp'));
  }
  assert.ok(view.render().includes('data-cmd="walk-keeper"'));
});

test('a changed basket choice refreshes the physical harvest shortcut before collecting the crop',()=>{
  for(const local of ['mist','island']){
    const farm=createFarm(),basket=restoreBasket(),island=local==='island';
    const site=island?ISLAND_PITS[0]:MIST_BEDS[0],crop=island?'grape':'ginger';
    const scene={island,mist:!island,place:site,mistWork(){},islandWork(){}};
    const ctx={farm,basket,scene};
    if(island){
      travel(farm,'coast');ctx.volcanicGarden=restoreVolcanicGarden(null,farm);enterVolcanicGarden(ctx.volcanicGarden,farm);
      assert.ok(plantVolcanicFruit(ctx.volcanicGarden,farm,0,crop,'early').ok);
      Object.assign(ctx.volcanicGarden.plots[0],{maturity:1,ripeness:1});
    }else{
      ctx.mistGarden=restoreMistGarden(null,farm);enterMistGarden(ctx.mistGarden,farm);
      assert.ok(plantMistRoot(ctx.mistGarden,farm,0,crop,'early',0).ok);
      ctx.mistGarden.plots[0].growth=1;
    }
    const label={},button={querySelector:()=>label,setAttribute(){}};
    const work=fieldShortcut(ctx,button,{changed(){},hint(){},sound:{action(){}}});
    work.refresh();assert.match(label.textContent,/팔기/);
    basket.mode='store';const coins=farm.coins;
    assert.ok(work.use());assert.equal(basket.stock[crop].early,0);assert.match(label.textContent,/담기/);
    assert.ok(work.use());assert.ok(basket.stock[crop].early>0);assert.equal(farm.coins,coins);
    assert.doesNotMatch(label.textContent,/팔기/);
  }
});


test('the orchard shows where ripe fruit will go and includes pruned fruit in its sale quote',()=>{
  const farm=createFarm(),orchard=restoreOrchard(undefined,farm),basket=restoreBasket();
  const tree=orchard.gardens.meadow[0],scene={place:{id:'orchard',treeIndex:0}};
  const view=orchardPanel(orchard,farm,scene,basket,restoreGrafts(undefined,orchard,farm));
  tree.ripeness=1;tree.pruned=true;
  assert.match(view.render(),/열매 4개 수확해 판매 · 12동전/);
  basket.mode='store';
  assert.match(view.render(),/열매 4개 바구니에 담기/);
  tree.ripeness=.4;
  assert.match(view.render(),/data-cmd="orchard-harvest"[^>]*disabled[^>]*>익으면 수확/);
});

test('choosing a partial sale previews the proceeds and retained units and cannot reuse a stale quote',()=>{
  const farm=createFarm(),basket=restoreBasket(),view=basketPanel(basket,farm);
  basket.stock.tomato.standard=11;
  assert.match(view.render(),/팔 수량 고르기/);
  const button={dataset:{}},output={};
  const input={dataset:{saleQuantity:'tomato:standard:0'},valueAsNumber:4,
    closest(){return {querySelector:selector=>selector==='button'?button:output};}};
  view.updateQuantity(input);
  assert.match(output.textContent,/24동전.*7개 남음/);
  assert.equal(farm.coins,12);assert.equal(basket.stock.tomato.standard,11);
  const ticket=button.dataset.id,events={changed(){},refresh(){},hint(){}};
  for(const invalid of [NaN,0,1.5,12]){
    input.valueAsNumber=invalid;view.updateQuantity(input);
    assert.equal(button.disabled,true);assert.equal(button.dataset.id,'');
  }
  view.handle('basket-sell',ticket,events);view.handle('basket-sell',ticket,events);
  assert.equal(farm.coins,36);assert.equal(basket.stock.tomato.standard,7);
  input.valueAsNumber=2;view.updateQuantity(input);
  assert.equal(button.disabled,true);assert.match(output.textContent,/바구니가 바뀌었어요/);
});
