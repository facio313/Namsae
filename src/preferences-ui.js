import {COATS,tidyName,CAMERA_SPEEDS,CLOCK_SPEEDS,LAMP_MODES} from './personalization.js';
import {INTERFACE_THEMES} from './appearance.js';
import {REGIONS} from './farm.js';
import {escapeText} from './panel-text.js';

const chapters={gardener:'내 정원',view:'화면과 조작',time:'시간과 소리'};
const choices=(cmd,items,selected)=>'<div class="pref-choices">'+items.map(([id,label])=>
  '<button type="button" class="pref-choice" data-cmd="'+cmd+'" data-id="'+id+'" aria-pressed="'+(selected===id)+'">'+label+'</button>').join('')+'</div>';
const setting=(heading,control,note='')=>'<section class="pref-section"><h3>'+heading+'</h3>'+control+(note?'<small class="sub">'+note+'</small>':'')+'</section>';

export function preferencePanel(farm,prefs,scene,sound){
  let current='gardener';
  function gardener(){
    const region=farm.regionId,place=REGIONS[region].name;
    const coats=Object.entries(COATS).map(([id,coat])=>[id,'<i class="glaze-sample" style="--glaze:'+coat.colors[2]+'"></i>'+coat.name]);
    return setting('내 정원의 이름','<label for="garden-name" class="sub">'+place+'의 문패에 표시할 이름 · 최대 18자</label>'+
        '<div class="pref-name"><input id="garden-name" maxlength="36" autocomplete="off" value="'+escapeText(prefs.gardenNames[region]??'')+'" placeholder="'+place+'"><button class="action" data-cmd="pref-name">적용</button></div>')+
      setting('정원사의 유약',choices('pref-coat',coats,prefs.coat))+
      setting('풍경 사진','<div class="pref-photo-links"><button class="book-text-link" type="button" data-cmd="photo-open">카메라 열기 ↗</button><button class="book-text-link" type="button" data-cmd="open-photos">사진일지 보기 ↗</button></div>','같은 자리에서 찍은 계절별 풍경을 비교해 보세요.');
  }
  function view(){
    const status=scene.qualityStatus();
    const qualityNote=prefs.quality==='auto'?'현재 해상도 '+Math.round(status.scale*100)+'% · '+(status.simplified?'간소화한 풍경':'기본 풍경')+'. 움직임에 맞춰 자동으로 조절합니다.':
      prefs.quality==='light'?'먼 풀과 나무, 그림자를 단순하게 그리고 화면 갱신을 초당 약 30회로 제한합니다.':'먼 풀과 나무까지 자세히 그리고 기기 화면에 맞춰 해상도를 높입니다.';
    const themes=Object.entries(INTERFACE_THEMES).map(([id,label])=>[id,`<i class="theme-sample" aria-hidden="true"></i>${label}`]);
    return setting('화면 테마',choices('pref-theme',themes,prefs.theme))+
      setting('화면 품질',choices('pref-quality',[['auto','기기 기준'],['light','가볍게'],['high','선명하게']],prefs.quality),qualityNote)+
      setting('야외 시점',choices('pref-view',[['wide','넓게 보기'],['shoulder','정원사 어깨 너머']],prefs.walkCamera),'정원과 산책길에서는 키보드 V로도 시점을 바꿀 수 있어요.')+
      setting('시점 회전 감도',choices('pref-camera',[['slow','천천히'],['normal','보통'],['fast','빠르게']],prefs.cameraSpeed))+
      setting('조작 안내 대비',choices('pref-contrast',[['system','기기 설정'],['standard','기본'],['high','높게']],prefs.contrast))+
      setting('정원사의 작업등',choices('pref-lamp',Object.entries(LAMP_MODES),prefs.lampMode),'가슴에 단 등이 앞쪽 밭을 비춥니다. 키보드 L로도 바꿀 수 있어요.')+
      '<button type="button" class="book-text-link" data-cmd="open-help">조작 안내 열기 ↗</button>';
  }
  function time(){
    const volume=Math.round(prefs.volume*100);
    return setting('정원 시간',choices('pref-clock',[['regular','보통 · 하루 4분'],['relaxed','느긋하게 · 하루 8분']],prefs.clockSpeed),'느긋한 시간에서는 작물과 날씨가 절반 속도로 변합니다. 정원사는 평소 속도로 걸어요.')+
      '<section class="pref-section"><div class="pref-sound-line"><h3 id="garden-sound-label">정원 소리</h3><button id="garden-sound" type="button" data-cmd="audio" role="switch" aria-labelledby="garden-sound-label" aria-checked="'+sound.enabled+'"><i aria-hidden="true"></i><span>'+(sound.enabled?'켜짐':'꺼짐')+'</span></button></div>'+
      '<label class="volume-label" for="garden-volume">음량 <span id="volume-value">'+volume+'%</span></label><input id="garden-volume" type="range" min="0" max="100" value="'+volume+'"></section>';
  }
  function render(){
    const tabs=Object.entries(chapters).map(([id,label])=>'<button type="button" data-cmd="pref-section" data-id="'+id+'" aria-pressed="'+(current===id)+'" aria-controls="settings-content">'+label+'</button>').join('');
    return '<div class="settings-spread"><div class="settings-modes" role="group" aria-label="설정 항목">'+tabs+'</div><div class="settings-content" id="settings-content" role="region" aria-label="'+chapters[current]+'">'+({gardener,view,time}[current])()+'</div></div>';
  }
  function handle(cmd,id,ctx){
    if(!cmd.startsWith('pref-'))return false;
    if(cmd==='pref-section'){
      if(Object.hasOwn(chapters,id))current=id;
      ctx.refresh();return true;
    }
    if(cmd==='pref-name'){
      const name=tidyName(document.querySelector('#garden-name').value);
      if(name)prefs.gardenNames[farm.regionId]=name;else delete prefs.gardenNames[farm.regionId];
      ctx.hint('정원 이름을 적용했어요.');
    }else if(cmd==='pref-coat'&&Object.hasOwn(COATS,id))prefs.coat=id;
    else if(cmd==='pref-theme'&&Object.hasOwn(INTERFACE_THEMES,id))prefs.theme=id;
    else if(cmd==='pref-quality'&&['auto','light','high'].includes(id))prefs.quality=id;
    else if(cmd==='pref-lamp'&&Object.hasOwn(LAMP_MODES,id))prefs.lampMode=id;
    else if(cmd==='pref-clock'&&Object.hasOwn(CLOCK_SPEEDS,id))prefs.clockSpeed=id;
    else if(cmd==='pref-camera'&&Object.hasOwn(CAMERA_SPEEDS,id))prefs.cameraSpeed=id;
    else if(cmd==='pref-view'&&['wide','shoulder'].includes(id))prefs.walkCamera=id;
    else if(cmd==='pref-contrast'&&['system','standard','high'].includes(id))prefs.contrast=id;
    else return false;
    ctx.apply();ctx.refresh();return true;
  }
  return {render,handle};
}
