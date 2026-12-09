import {COVER_SPECIES,getCoverBeds} from './cover-crops.js';
import {dripControls} from './drip-controls.js';
import {connectDrip,pauseDrip,disconnectMissingDrip} from './irrigation.js';
import {SITES,FIXTURES,installFixture,turnFixture,takeDownFixture,collectCompost,irrigateBed} from './homestead.js';
import {icon} from './icons.js';
import {REGIONS} from './farm.js';
export function fixturePanel(home,farm,field,irrigation,cover){
  let siteId='west',removing=false;
  const selected=()=>home.sites[farm.regionId][siteId];
  const button=(cmd,label,id='',disabled=false,alt=false)=>`<button type="button" class="action ${alt?'alt':''}" data-cmd="${cmd}" data-id="${id}" ${disabled?'disabled':''}>${label}</button>`;
  function render(){
    const site=selected(),f=FIXTURES[site.fixture];
    const list=SITES.map(s=>{
      const stock=home.sites[farm.regionId][s.id];
      return `<button type="button" class="site-option ${s.id===siteId?'selected':''}" aria-pressed="${s.id===siteId}" data-cmd="fixture-site" data-id="${s.id}">${icon(FIXTURES[stock.fixture]?.icon??'map-pin')}<strong>${s.name}</strong><small>${FIXTURES[stock.fixture]?.name??'빈 자리'}</small></button>`;
    }).join('');
    const siteName=SITES.find(s=>s.id===siteId).name;
    const intro=`<section class="fixture-workshop"><div class="fixture-spread"><aside class="fixture-sites"><h3>${REGIONS[farm.regionId].name}의 설비</h3>
      <p>보유 ${farm.coins}동전</p><div class="site-options" role="group" aria-label="설치할 자리">${list}</div></aside><div class="fixture-desk">`;
    const end='</div></div></section>';
    if(!f)return intro+`<h4>${siteName}에 놓을 설비</h4>`+Object.values(FIXTURES).map(fx=>`<article class="fixture-choice">
      <i class="workshop-art fixture-art ${fx.id}" aria-hidden="true"></i><div><strong>${fx.name}</strong><small>${fx.description}</small>
      ${button('fixture-install',fx.price+'동전 · 설치',fx.id,fx.price>farm.coins)}</div></article>`).join('')+end;
    let tools;
    if(site.fixture==='barrel'){
      const stands=cover?.version===1&&!cover.readOnly?getCoverBeds(cover,farm):[];
      const irrigationButton=i=>{
        const row=stands[i],planted=row?.species&&row.stage!=='stubble';
        const name=planted?COVER_SPECIES[row.species].name+' 밭':'밭';
        return button('fixture-irrigate',(i+1)+'번 '+name+'에 빗물 한 통 주기',i,site.rain<35||planted&&!row.canSoak,true);
      };
      tools=`<p>모은 물 ${Math.floor(site.rain/35)}/2통 · 다음 통 ${Math.floor(site.rain%35/35*100)}%</p><div class="actions">${[0,1,2,3].map(irrigationButton).join('')}</div>`;
    }else if(site.fixture==='bin'){
      tools=`<p>수확 부산물 ${site.scraps}/9몫 · 저장한 퇴비 ${field.supplies.compost}개</p>${button('fixture-collect','퇴비 한 몫 꺼내기','',site.scraps<3)}`;
    }else tools='<p>해 질 무렵부터 아침까지 불을 밝힙니다.</p>';
    const actions=removing?
      `<p>이 설비를 정리하고 동전 ${Math.floor(f.price/2)}개를 회수할까요?${site.fixture==='bin'||site.fixture==='barrel'?' 안에 모은 내용물도 비워집니다.':''}</p><div class="actions">${button('fixture-remove','정리하기')}${button('fixture-keep','취소','',false,true)}</div>`:
      `<div class="actions">${button('fixture-visit','설비로 걸어가기')}${button('fixture-turn','90° 돌리기','',false,true)}${button('fixture-ask-remove','설비 정리','',false,true)}</div>`;
    return intro+`<div class="fixture-installed"><header><i class="workshop-art fixture-art ${f.id}" aria-hidden="true"></i><div><small>${siteName} · 방향 ${site.turn*90}°</small><h4>${f.name}</h4></div></header>
      ${tools}</div><div class="fixture-actions">${actions}</div>${site.fixture==='barrel'&&!removing?dripControls(irrigation,farm,siteId,cover):''}`+end;
  }
  function handle(cmd,id,context){
    if(!cmd.startsWith('fixture-'))return false;
    if(cmd==='fixture-site'){if(SITES.some(s=>s.id===id))siteId=id;removing=false;}
    else if(cmd==='fixture-ask-remove')removing=true;
    else if(cmd==='fixture-keep')removing=false;
    else if(cmd==='fixture-visit'){
      const spot=SITES.find(s=>s.id===siteId);
      context.walk(spot);return true;
    }else{
      const actions={
        'fixture-install':()=>installFixture(home,farm,siteId,id),'fixture-turn':()=>turnFixture(home,farm,siteId),
        'fixture-remove':()=>removing?takeDownFixture(home,farm,siteId):null,'fixture-collect':()=>collectCompost(home,farm,field,siteId),
        'fixture-drip':()=>connectDrip(irrigation,home,farm,siteId,Number(id)),
        'fixture-drip-pause':()=>pauseDrip(irrigation,farm,siteId),
        'fixture-drip-branch':()=>connectDrip(irrigation,home,farm,siteId,Number(id),true),
        'fixture-drip-branch-pause':()=>pauseDrip(irrigation,farm,siteId,true),
        'fixture-irrigate':()=>irrigateBed(home,farm,siteId,Number(id),cover)
      };
      const response=actions[cmd]?.();
      if(response){if(response.ok){disconnectMissingDrip(irrigation,home);context.changed();}context.hint(response.message);}
      removing=false;
    }
    context.refresh();return true;
  }
  return {render,handle,select(id){if(SITES.some(x=>x.id===id))siteId=id;removing=false;}};
}
