import {CROPS,varietyAvailable} from './farm.js';
import {specimenImage} from './specimen-image.js';
import {wateringAdvice} from './watering-dose.js';
import {sharedWaterRange} from './shared-watering.js';
import {advanceTrays,trayWateringPlan,liftTray,sowTray,waterTray,LIFT_TRAY_AT,TRAY_LIMIT} from './seed-trays.js';

const pct=value=>Math.round(value*100)+'%';
export function seedTrayPanel({seedTrays,farm,transplant,prefs}){
  let selection=null;
  function render(){
    advanceTrays(seedTrays,farm);
    const tray=seedTrays.gardens[farm.regionId],choices=[];
    for(const crop of Object.values(CROPS))for(const variety of Object.values(crop.varieties)){
      if(!varietyAvailable(farm,crop.id,variety.id)||farm.seeds[crop.id]<1)continue;
      choices.push({value:crop.id+'/'+variety.id,label:variety.name+' · '+farm.seeds[crop.id]+'알'});
    }
    if(!choices.some(c=>c.value===selection)){
      const hand=prefs.cropId+'/'+prefs.varietyId;
      selection=choices.some(c=>c.value===hand)?hand:choices[0]?.value??'';
    }
    const selector=choices.map(c=>'<option value="'+c.value+'" '+(c.value===selection?'selected':'')+'>'+c.label+'</option>').join('');
    const cells=tray.cells.map((c,i)=>{
      const name=c?CROPS[c.cropId].varieties[c.varietyId].name:'빈 칸';
      const progress=!c?'씨앗 한 알을 심을 수 있어요.':pct(c.growth)+' 성장 · '+(c.growth>=TRAY_LIMIT?'야외로 옮길 때예요.':c.growth<LIFT_TRAY_AT?'뿌리를 내리는 중':'운반 화분으로 옮길 수 있어요.');
      const disabled=c?!!transplant.held||c.growth<LIFT_TRAY_AT:!choices.length;
      const image=c?'<img src="'+specimenImage(c.cropId,c.varietyId)+'" alt="">':'<span class="tray-empty" aria-hidden="true"></span>';
      return '<article class="tray-pocket">'+image+'<div><small>'+(i+1)+'번 칸</small><h3>'+name+'</h3><p>'+progress+'</p></div><button type="button" class="action alt" data-cmd="tray-'+(c?'lift':'sow')+'" data-id="'+i+'" '+(disabled?'disabled':'')+'>'+(c?'화분에 담기':'파종')+'</button></article>';
    }).join('');
    const plan=trayWateringPlan(seedTrays,farm);
    const stock=choices.length?'<label for="tray-variety">심을 씨앗</label><select class="tray-variety" id="tray-variety">'+selector+'</select>':'<p>씨앗 수첩에서 먼저 씨앗을 챙기세요.</p>';
    const held=transplant.held?'<p class="sub">운반 화분에 '+CROPS[transplant.held.cropId].varieties[transplant.held.varietyId].name+' 한 포기가 있어요.</p>':'';
    return '<div class="nursery-tray"><div class="tray-supplies"><section class="tray-moisture"><h3>상자의 흙 수분</h3><p><strong>'+pct(tray.moisture)+'</strong></p>'+
      '<meter min="0" max="1" value="'+tray.moisture+'" aria-label="육묘상자 수분"></meter><small>20%까지 내려가면 어린 포기가 자라기를 멈춰요.</small>'+
      '<p>'+sharedWaterRange(plan)+'</p><button class="action" type="button" data-cmd="tray-dose" '+(!plan.recommendedMl?'disabled':'')+'>'+wateringAdvice(plan)+(plan.recommendedMl?' 주기':'')+'</button>'+
      '<details><summary>직접 급수</summary><button class="action alt" type="button" data-cmd="tray-water" '+(tray.moisture>=.99?'disabled':'')+'>상자 가득 채우기</button></details></section>'+
      '<div class="tray-seeds">'+stock+held+'</div></div><div class="tray-pockets">'+cells+
      '<p class="tray-guide">12%부터 운반 화분에 담을 수 있어요. 42%까지 자란 포기는 야외 밭으로 옮겨 심으세요.</p></div></div>';

  }
  function act(cmd,id,selected){
    if(typeof selected==='string')selection=selected;
    if(cmd==='tray-water'||cmd==='tray-dose')return waterTray(seedTrays,farm,cmd==='tray-dose');
    if(cmd==='tray-lift')return liftTray(seedTrays,farm,transplant,Number(id));
    if(cmd==='tray-sow'){
      const [crop,variety]=(selection??'').split('/');
      return sowTray(seedTrays,farm,Number(id),crop,variety);
    }
  }
  return {render,act};
}
