import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkSounds,workSoundKind} from '../src/sound-work.js';
import {createFarm} from '../src/farm.js';
import {restoreBasket} from '../src/harvest-basket.js';
import {restoreOrchard} from '../src/orchard.js';
import {restoreRunners,getRunnerCup} from '../src/strawberry-runners.js';
import {restoreTransplant} from '../src/transplant.js';
import {orchardPanel} from '../src/orchard-ui.js';
import {runnerCupPanel} from '../src/runner-cup-ui.js';
import {fieldShortcut} from '../src/field-shortcut.js';

test('a ripe tree reports the same single physical harvest through its detail panel and field shortcut',()=>{
  for(const shortcut of [false,true]){
    const farm=createFarm(),orchard=restoreOrchard(null,farm),basket=restoreBasket();
    orchard.gardens.meadow[0].ripeness=1;
    const mark={id:'orchard',treeIndex:0},scene={place:mark,chore(){},quickWork(){}};
    const sounds=[],events={changed(field,action){sounds.push(workSoundKind(action,field));},refresh(){},hint(){}};
    if(shortcut){
      const control=fieldShortcut({farm,orchard,basket,scene},{querySelector:()=>({}),setAttribute(){}},events);
      control.refresh();control.use();control.use();
    }else{
      const panel=orchardPanel(orchard,farm,scene,basket);
      panel.handle('orchard-harvest','0',events);panel.handle('orchard-harvest','0',events);
    }
    assert.deepEqual(sounds,['harvest']);
  }
});

test('runner pin, stale second click, watering and rejected early separation emit only completed hands-on work',()=>{
  const farm=createFarm(),runners=restoreRunners(null,farm),transplant=restoreTransplant(null,farm);
  const b=0,c=1,events=[],scene={nearBedCell:()=>true,runnerWork(){}};
  farm.regions.meadow.beds[b][c]={cropId:'strawberry',varietyId:'early',growth:.8,moisture:.61};
  const panel=runnerCupPanel({farm,runners,transplant,scene,changed(field,action){events.push(workSoundKind(action,field));},hint(){}});
  const rev=()=>String(getRunnerCup(runners,farm,'meadow',b).revision);
  const run=(action,token=rev())=>panel.handle('runner-'+action,token,b,c,{walk(){},render(){}});
  runners.gardens.meadow[b].moisture=.25;
  const first=rev();run('approach');run('pin',first);run('pin',first);run('lift');run('water');run('water');
  assert.deepEqual(events,['pin','water']);
});

test('successful rapid operations each produce their own envelopes while inspection, purchases and automatic work have no cue',()=>{
  const sounds=[],work=createWorkSounds({note:(...v)=>sounds.push(['note',...v]),rustle:(...v)=>sounds.push(['noise',...v]),warm:{},between:(a,b)=>(a+b)/2});
  const record=(field,action,t=0)=>{sounds.length=0;work(workSoundKind(action,field),t);return [...sounds];};
  assert.deepEqual(record('display','record'),[]);
  assert.deepEqual(record('orchard','buy'),[]);
  assert.deepEqual(record('irrigation','water'),[]);
  assert.deepEqual(record('runner','approach'),[]);
  assert.deepEqual(record('orchard','prune'),record('graft','cut'));
  assert.notDeepEqual(record('runner','pin'),record('runner','lift'));
  assert.notDeepEqual(record('graft','attach'),record('graft','cut'));
  const open=record('paddy','fill'),close=record('paddy','hold',.026),drain=record('paddy','drain',.04);
  assert.ok(open.length>3&&close.length>3&&drain.length>3);
  assert.notDeepEqual(open.map(v=>v.slice(2)),close.map(v=>v.slice(2)));
  assert.notDeepEqual(open.map(v=>v.slice(2)),drain.map(v=>v.slice(2)));
  assert.deepEqual(record('cover','turn'),record('mist','harvest'));
});

test('close tending follows the material, dose and screen position without scheduling one audio voice per selected plant',()=>{
  const events=[],run=createWorkSounds({note:(...v)=>events.push(['tone',...v]),rustle:(...v)=>events.push(['noise',...v]),warm:{},between:(a,b)=>(a+b)/2});
  const sample=(id,dose,pan,count)=>{
    events.length=0;run(workSoundKind(id,'care'),1,{dose,pan,count,moisture:.47});return structuredClone(events);
  };
  const small=sample('sprinkle',1,-.5,1),large=sample('sprinkle',3,.5,1);
  assert.ok(small.length<large.length);
  assert.ok(small.every(e=>e.at(-1).pan<0)&&large.every(e=>e.at(-1).pan>0));
  assert.deepEqual(large,sample('sprinkle',3,.5,6));
  assert.notDeepEqual(sample('feedP',2,0,2),sample('loosen',2,0,2));
  assert.deepEqual(sample('inspect',1,0,1),[]);
});
