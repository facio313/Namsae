import {FRUIT_TREES} from './orchard.js';
import {REGIONS} from './farm.js';
import {getGraftView,cutScion,attachScion,undoGraft,discardScion,harvestGraft} from './orchard-grafts.js';

const name=twig=>FRUIT_TREES[twig.fruitId].varieties[twig.varietyId].name;
const button=(label,cmd,token,alt=true)=>'<button class="action'+(alt?' alt':'')+'" data-cmd="graft-'+cmd+'" data-id="'+token+'">'+label+'</button>';
const key=v=>[v.regionId,v.slot,v.revision].join('/');
const workNames={cut:'눈가지 받기',attach:'눈가지 접붙이기',harvest:'접가지 열매 따기'};

export function orchardGraftPanel({grafts,orchard,farm,scene,basket}){
  let discard=null;
  function card(tree,index,nearby){
    if(!tree)return '';
    const v=getGraftView(grafts,orchard,farm,farm.regionId,index),token=key(v),b=v.branch;
    const buttons=[];
    if(nearby){
      if(v.canCut)buttons.push(button('이 나무에서 눈가지 받기','cut',token));
      if(v.canAttach)buttons.push(button(name(v.held)+' 눈가지 접붙이기','attach',token,false));
      if(v.canHarvest)buttons.push(button(b.name+' '+b.quantity+'개 접가지에서 따기','harvest',token,false));
      if(v.canUndo)buttons.push(button('방금 붙인 눈가지 다시 들기','undo',token));
    }
    const growth=b?(b.union<1?'활착 '+Math.round(b.union*100)+'%':b.ripeness<1?'열매 성장 '+Math.round(b.ripeness*100)+'%':'열매 '+b.quantity+'개'):'';
    const reason=nearby?(v.held&&!b?v.attachReason:!v.held&&!b?v.cutReason:''):'';
    if(!b&&!buttons.length&&!reason)return '';
    return '<div class="graft-branch">'+(b?'<strong>접가지 · '+b.name+'</strong><small>'+b.stageName+' · '+growth+'</small>':'')+
      (reason?'<small>'+reason+'</small>':'')+(buttons.length?'<div class="actions">'+buttons.join('')+'</div>':'')+'</div>';
  }
  function top(){
    const held=grafts.held;
    if(!held)return '';
    const token=farm.regionId+'/0/'+grafts.revision;
    const controls=discard===token?'<p>이 눈가지를 내려놓을까요?</p><div class="actions">'+button('눈가지 내려놓기','discard',token,false)+button('계속 가지고 다니기','keep',token)+'</div>':
      button('눈가지 내려놓기…','ask-discard',token);
    return '<section class="specimen"><strong>가지 주머니 · '+name(held)+'</strong><p>'+REGIONS[held.fromRegion].name+' '+(held.fromSlot+1)+'번 나무에서 받았어요. 같은 과일의 다른 품종이 자라는 다 큰 나무로 가져가세요.</p>'+controls+'</section>';
  }
  function handle(cmd,token,{changed,hint,refresh}){
    if(!cmd?.startsWith('graft-'))return false;
    const m=/^(meadow|coast|highland)\/([01])\/(0|[1-9]\d*)$/.exec(token??'');
    if(!m||m[1]!==farm.regionId||Number(m[3])!==grafts.revision){hint('접가지 상태가 바뀌었어요. 지금 나무를 다시 확인해 주세요.');refresh();return true;}
    const [region,slot,revision]=[m[1],Number(m[2]),Number(m[3])],kind=cmd.slice(6);
    if(kind==='ask-discard'||kind==='keep'){discard=kind==='ask-discard'?token:null;refresh();return true;}
    if(kind==='discard'&&discard!==token)return true;
    if(kind!=='discard'&&(scene.building||scene.trail||scene.place?.id!=='orchard'||scene.place.treeIndex!==slot)){
      hint('먼저 해당 나무 앞으로 걸어가 주세요.');return true;
    }
    // Read the physical branch before harvesting or undoing removes its fruit.
    const before=getGraftView(grafts,orchard,farm,region,slot);
    const out=kind==='cut'?cutScion(grafts,orchard,farm,slot,revision,region):
      kind==='attach'?attachScion(grafts,orchard,farm,slot,revision,region):
      kind==='undo'?undoGraft(grafts,orchard,farm,slot,revision,region):
      kind==='discard'?discardScion(grafts,farm,revision):
      kind==='harvest'?harvestGraft(grafts,orchard,farm,basket,slot,revision,region):null;
    if(!out)return false;
    discard=null;
    if(out.ok){if(Object.hasOwn(workNames,kind))scene.graftWork(kind,slot,workNames[kind],before);changed('graft',kind);}
    refresh();hint(out.message);return true;
  }
  return {card,top,handle,reset(){discard=null;}};
}
