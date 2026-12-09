import {cropVisualAge} from './crop-growth-stage.js';
import * as THREE from 'three';
import {gardenText,loadGardenFont} from './garden-lettering.js';
import {gardenOutput} from './garden-output.js';
import {createIcons, X, RotateCcw, RotateCw, ChevronUp, ChevronDown, ZoomIn, ZoomOut, Focus, Download, NotebookPen, PersonStanding} from 'lucide';
import {CROPS, REGIONS, SOIL_RULES, weatherNameOnDay, varietyLabel} from './farm.js';
import {getSeason} from './seasons.js';
import {bedConditions} from './greenhouse.js';
import {STAGES,stageOf} from './seed-archive.js';
import {createPlant, createGardener} from './models.js';
import {randomSource} from './model-form.js';
import './observation.css';

const clamp=THREE.MathUtils.clamp;
const iconSet={X,RotateCcw,RotateCw,ChevronUp,ChevronDown,ZoomIn,ZoomOut,Focus,Download,NotebookPen,PersonStanding};
const glyph=name=>'<i data-lucide="'+name+'" aria-hidden="true"></i>';
const pct=n=>Math.round(n*100)+'%';
const two=n=>String(n).padStart(2,'0');
const control=(cmd,label,icon)=>`<button type="button" data-obs="${cmd}" aria-label="${label}" title="${label}">${glyph(icon)}</button>`;
const defaultView=()=>({azimuth:.61,elevation:.30,zoom:1});
let instance=0;

function observe(farm,b,c){
  const region=REGIONS[farm?.regionId],cell=farm?.regions?.[farm.regionId]?.beds?.[b]?.[c];
  if(!Number.isInteger(b)||!Number.isInteger(c)||!region||!cell?.cropId||!Object.hasOwn(CROPS,cell.cropId))return null;
  const crop=CROPS[cell.cropId],variety=crop.varieties[cell.varietyId];
  if(!variety)return null;
  const conditions=bedConditions(farm,b,region.id);
  const {day,hour,minute,sheltered}=conditions;
  return subjectFromRecord({regionId:region.id,b,c,cropId:crop.id,varietyId:variety.id,growth:cell.growth,moisture:cell.moisture,day,hour,minute,sheltered});
}

function subjectFromRecord(record){
  const {day,hour,minute,regionId,cropId,varietyId}=record;
  const region=REGIONS[regionId],crop=CROPS[cropId],variety=crop.varieties[varietyId],season=getSeason(day);
  const date=season.year+'년 '+season.name+' '+season.seasonDay+'일';
  const growth=record.growth===1?'수확 가능':record.moisture<=SOIL_RULES.minGrowingMoisture?'수분 부족으로 성장 대기':'성장 중';
  const weather=record.sheltered===true?'온실':weatherNameOnDay(regionId,day);
  return {record,crop,variety,region,date,time:two(hour)+':'+two(minute),growth,weather};

}

// The plant and its seed are identical to the selected world cell. The core makes the soil surface readable at seedling scale.
function soilSample(radius,moisture,seed){
  const n=28,depth=radius*.45,r=randomSource(seed),pos=[],colors=[];
  const base=new THREE.Color('#775c42').lerp(new THREE.Color('#4c4034'),clamp(moisture,0,1));
  const rings=[[],[],[],[]],levels=[0,-depth*.32,-depth*.62,-depth],width=[.99,1,.96,.89];
  const paint=new THREE.Color();
  function triangle(a,b,c,tone,light=1){
    pos.push(...a,...b,...c);
    paint.copy(tone).multiplyScalar(light);
    for(let j=0;j<3;j++)colors.push(paint.r,paint.g,paint.b);
  }
  for(let i=0;i<n;i++){
    const angle=i/n*Math.PI*2,rough=.97+r()*.065,xx=Math.cos(angle)*radius*rough,zz=Math.sin(angle)*radius*rough;
    for(let j=0;j<4;j++){
      const yy=levels[j]+(j===0?0:radius*.022*Math.sin(angle*3.2+j)+radius*.010*Math.cos(angle*8.3));
      rings[j].push([xx*width[j],yy,zz*width[j]]);
    }
  }
  const strata=[base,base.clone().lerp(new THREE.Color('#967452'),.45),new THREE.Color('#aa8560')],speck=new THREE.Color();
  const inner=[.33,.67].map((size,ring)=>Array.from({length:n},(_,i)=>{
    const a=(i+(ring===0?.29:.60))/n*Math.PI*2,d=radius*size*(.94+.10*r());
    return [Math.cos(a)*d,radius*(.002+.007*r()),Math.sin(a)*d];
  }));
  for(let i=0;i<n;i++){
    const next=(i+1)%n;
    triangle([0,radius*.004,0],inner[0][next],inner[0][i],base,.95+r()*.09);
    for(const [inside,outside] of [[inner[0],inner[1]],[inner[1],rings[0]]]){
      triangle(inside[i],outside[next],outside[i],base,.94+r()*.11);
      triangle(inside[i],inside[next],outside[next],base,.94+r()*.10);
    }
    for(let j=0;j<3;j++){
      const light=.90+r()*.15;
      triangle(rings[j][i],rings[j][next],rings[j+1][i],strata[j],light);
      triangle(rings[j+1][i],rings[j][next],rings[j+1][next],strata[j],light*.99);
      // Mineral grains follow the exposed side faces of the core.
      for(let k=0;k<3;k++){
        const along=.15+r()*.69,down=.18+r()*.61;
        const onBand=(d)=>THREE.MathUtils.lerp(THREE.MathUtils.lerp(rings[j][i][d],rings[j][next][d],along),THREE.MathUtils.lerp(rings[j+1][i][d],rings[j+1][next][d],along),down);
        const x=onBand(0)*1.006,y=onBand(1),z=onBand(2)*1.006,w=radius*(.012+.018*r()),angle=(i+.5)/n*Math.PI*2;
        const dx=-Math.sin(angle)*w,dz=Math.cos(angle)*w;
        speck.copy(strata[j]).lerp(new THREE.Color(k===1?'#584734':'#ad9270'),.46);
        triangle([x-dx,y,z-dz],[x+dx*.11,y+w*.48,z+dz*.11],[x+dx,y-w*.17,z+dz],speck);
      }
    }
    triangle([0,-depth,0],rings[3][i],rings[3][next],strata[2],.81);
  }
  for(let i=0;i<92;i++){
    const a=r()*Math.PI*2,rad=Math.sqrt(r())*radius*.94,x=Math.cos(a)*rad,z=Math.sin(a)*rad,w=radius*(.010+.027*r());
    speck.copy(base).lerp(new THREE.Color(i%4?'#9a8163':'#453a2d'),.37+r()*.35);
    triangle([x-w,radius*.003,z],[x+w*.32,radius*.008,z+w*.49],[x+w,radius*.004,z-w*.49],speck);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
  const result=new THREE.Mesh(geometry,material);
  result.position.y=-radius*.009;
  result.name='관찰용 토양 단면';
  return result;
}

function specimen(record){
  const {b,c,cropId,varietyId,growth,moisture}=record,seed=97+b*7+c;
  const plant=createPlant(cropId,cropVisualAge(growth,seed),seed,varietyId,record.moisture);
  const size=new THREE.Box3().setFromObject(plant,true).getSize(new THREE.Vector3());
  const radius=clamp(Math.max(size.x,size.z)*.51,.038,.42);
  const soil=soilSample(radius,moisture,seed+37);
  const group=new THREE.Group();group.add(plant,soil);
  return {group,dispose(){group.removeFromParent();plant.userData.dispose();soil.geometry.dispose();soil.material.dispose();}};
}

function createStudio(canvas){
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setClearColor(0,0);
  renderer.outputColorSpace=gardenOutput;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.001,100);
  const key=new THREE.DirectionalLight(0xffedc9,2.24),fill=new THREE.DirectionalLight(0xc4ded3,1.08);
  key.position.set(-3.0,5.5,3.2);fill.position.set(2.4,2.5,-3.6);
  scene.add(new THREE.HemisphereLight(0xf4f5e8,0xa49877,1.52),key,fill);
  const sample=new THREE.Group();scene.add(sample);
  let current=null,other=null,gardener=null;
  const center=new THREE.Vector3(),dimensions=new THREE.Vector3(),bounds=new THREE.Box3();
  function measure(){
    bounds.setFromObject(sample,true);
    bounds.getCenter(center);bounds.getSize(dimensions);
  }
  function clear(){
    current?.dispose();other?.dispose();gardener?.dispose();
    sample.clear();current=null;other=null;gardener=null;
    renderer.renderLists.dispose();renderer.setDrawingBufferSize(1,1,1);
  }
  function setSubject({record}){
    clear();current=specimen(record);sample.add(current.group);measure();
  }
  function compare(enable){
    if(!current)return;
    if(enable&&!gardener){
      gardener=createGardener();
      const pb=new THREE.Box3().setFromObject(current.group,true);
      gardener.object.position.set(pb.max.x+.45,0,Math.min(-.08,pb.min.z*.43));
      gardener.object.rotation.y=-.22;gardener.update(0,false,'idle');
      sample.add(gardener.object);
    }else if(!enable&&gardener){
      gardener.object.removeFromParent();gardener.dispose();gardener=null;
    }
    measure();
  }
  function compareStage(record){
    other?.dispose();other=null;
    if(record&&current){
      other=specimen(record);
      const present=new THREE.Box3().setFromObject(current.group,true),past=new THREE.Box3().setFromObject(other.group,true);
      const gap=Math.max(.045,(present.max.x-present.min.x)*.18);
      other.group.position.x=present.min.x-past.max.x-gap;
      sample.add(other.group);
    }
    measure();
  }
  let surfaceW=0,surfaceH=0,ratio=0;
  function draw(width,height,pixelRatio,view){
    if(!current||width<1||height<1)return 0;
    if(width!==surfaceW||height!==surfaceH||ratio!==pixelRatio||canvas.width<2){
      renderer.setDrawingBufferSize(width,height,pixelRatio);surfaceW=width;surfaceH=height;ratio=pixelRatio;
    }
    const aspect=width/height,y=view.elevation,horizontal=Math.hypot(dimensions.x,dimensions.z);
    // Fit the full azimuth envelope. Turning the plant does not cause the lens to zoom in and out.
    const fullHeight=Math.max(dimensions.y*Math.cos(y)+horizontal*Math.abs(Math.sin(y)),horizontal/aspect)*1.18;
    const span=Math.max(.04,fullHeight)/view.zoom;
    camera.top=span/2;camera.bottom=-span/2;camera.left=-span*aspect/2;camera.right=span*aspect/2;
    const distance=Math.max(1,horizontal+dimensions.y)*2.5;
    camera.position.set(Math.sin(view.azimuth)*Math.cos(y),Math.sin(y),Math.cos(view.azimuth)*Math.cos(y)).multiplyScalar(distance).add(center);
    camera.lookAt(center);camera.updateProjectionMatrix();renderer.render(scene,camera);
    return height/span;
  }
  return {setSubject,compare,compareStage,draw,clear,dispose(){
    clear();renderer.forceContextLoss();renderer.dispose();
  }};
}

function measureBar(pixelsPerMetre,width){
  if(!pixelsPerMetre)return {pixels:0,text:''};
  const sizes=[.005,.01,.02,.05,.10,.20,.50,1,2,5];
  const maxPixels=Math.min(90,width*.25);
  let metres=sizes[0];
  for(const value of sizes)if(value*pixelsPerMetre<=maxPixels)metres=value;
  return {pixels:Math.round(metres*pixelsPerMetre),text:metres>=1?metres+' m':Math.round(metres*1000)/10+' cm'};
}

function composeNote(studio,webgl,subject,view,compare){
  const w=1080,h=1410,paper=document.createElement('canvas');
  paper.width=w;paper.height=h;
  const ctx=paper.getContext('2d');
  if(!ctx)throw new Error('관찰 카드 캔버스를 열 수 없어요.');
  const {record:r,crop,variety,region,date,time}=subject;
  const style=getComputedStyle(document.documentElement);
  const ink=style.getPropertyValue('--ui-ink').trim(),quiet=style.getPropertyValue('--ui-muted').trim(),rule=style.getPropertyValue('--ui-rule').trim(),edge=62;
  const paperColor=style.getPropertyValue('--ui-paper').trim(),wash=style.getPropertyValue('--ui-wash').trim();
  function text(value,x,y,size,color=ink){
    ctx.fillStyle=color;ctx.font=size+' '+gardenText;ctx.fillText(value,x,y);
  }
  function line(x1,y1,x2,y2,color,thick=2){
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=thick;ctx.stroke();
  }
  ctx.fillStyle=paperColor;ctx.fillRect(0,0,w,h);
  ctx.fillStyle=wash;ctx.fillRect(0,0,w,116);
  text('남새',edge,90,'700 44px');
  const titleX=edge+ctx.measureText('남새').width+25;
  text('정원 관찰 기록',titleX,85,'24px',quiet);
  ctx.textAlign='right';text('정원 '+r.day+'일째',w-edge,83,'26px',quiet);ctx.textAlign='left';
  line(edge,116,w-edge,116,rule);
  text(variety.name,edge,213,'600 66px');
  text(crop.botanical,edge,265,'italic 34px',quiet);
  ctx.textAlign='right';text(crop.name+' · '+varietyLabel(variety.id),w-edge,265,'25px',quiet);ctx.textAlign='left';
  const px=edge,py=315,pw=w-edge*2,ph=732;
  const field=ctx.createRadialGradient(px+pw*.48,py+ph*.41,0,px+pw*.50,py+ph*.46,pw*.72);
  field.addColorStop(0,paperColor);field.addColorStop(1,wash);
  ctx.fillStyle=field;ctx.fillRect(px,py,pw,ph);
  const ppm=studio.draw(pw,ph,1,view);ctx.drawImage(webgl,px,py,pw,ph);
  const bar=measureBar(ppm,pw);
  const bx=px+31,by=py+ph-29;
  line(bx,by,bx+bar.pixels,by,ink,2);line(bx,by-6,bx,by+1,ink,2);line(bx+bar.pixels,by-6,bx+bar.pixels,by+1,ink,2);
  text(bar.text,bx,by-15,'20px',quiet);
  if(compare){ctx.textAlign='right';text(compare,px+pw-25,by,'19px',quiet);ctx.textAlign='left';}
  text(region.name,edge,1133,'600 43px');
  text(date+' · '+time+' · '+subject.weather,edge,1179,'27px',quiet);
  line(edge,1212,w-edge,1212,rule);
  text('성장률',edge,1263,'23px',quiet);text(pct(r.growth),edge,1322,'52px');
  text('토양 수분',380,1263,'23px',quiet);text(pct(r.moisture),380,1322,'52px');
  text('관찰 위치',677,1263,'23px',quiet);text((r.b+1)+'번 상자 · '+(r.c+1)+'번 칸',677,1315,'32px');
  return new Promise((resolve,reject)=>paper.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG 생성 실패')),'image/png'));
}

function contents(prefix,hasRecord){
  return `<header class="obs-header"><span>식물 관찰</span>${control('close','관찰창 닫기','x')}</header>
  <div class="obs-grid"><section class="obs-specimen" aria-label="입체 표본">
    <span class="obs-gesture" aria-hidden="true"></span>
    <div class="obs-field"><canvas tabindex="0" aria-label="작물 3D 표본. 방향키로 돌리고 더하기와 빼기 키로 확대하거나 축소할 수 있습니다."></canvas>
    <div class="obs-scale" aria-hidden="true"><span></span><i></i></div></div>
    <div class="obs-tools" role="group" aria-label="표본 시점">
      <div>${control('left','왼쪽으로 회전','rotate-ccw')}${control('right','오른쪽으로 회전','rotate-cw')}${control('up','위에서 보기','chevron-up')}${control('down','아래에서 보기','chevron-down')}</div>
      <div>${control('out','축소','zoom-out')}${control('in','확대','zoom-in')}${control('reset','기본 시점 복원','focus')}</div>
    </div></section>
    <div class="obs-info"><div class="obs-entry"><div class="obs-ident"><p class="obs-location"></p><h2 id="${prefix}-title"></h2><i class="obs-botanical" lang="la"></i>
      <p class="obs-type"></p></div>
    <dl class="obs-metrics"><div><dt>성장률</dt><dd data-value="growth"></dd><i aria-hidden="true"></i></div>
      <div><dt>토양 수분</dt><dd data-value="moisture"></dd><i aria-hidden="true"></i></div></dl>
    <div class="obs-log"><span class="obs-date"></span><span class="obs-bed"></span></div>
    </div><div class="obs-entry-tools"><button type="button" class="obs-compare" data-obs="compare" aria-pressed="false">${glyph('person-standing')}정원사와 크기 비교</button>
    <div class="obs-history" hidden><div class="obs-stages" role="group" aria-label="이 지역에서 기록한 생육 단계"></div>
      <button type="button" class="obs-compare" data-obs="compare-stage" aria-pressed="false">다른 생육 단계와 크기 비교</button></div>
    <div class="obs-actions">${hasRecord?`<button type="button" class="obs-record" data-obs="record">${glyph('notebook-pen')}수첩에 기록</button>`:''}
      <button type="button" class="obs-download" data-obs="download">${glyph('download')}관찰 카드 PNG 저장</button></div>
    <div class="obs-status" role="status" aria-live="polite"></div></div></div></div>`;
}

export function setupObservation({getFarm,onRecord,onClose}={}){
  if(typeof getFarm!=='function')throw new TypeError('getFarm is required for plant observations');
  const dialog=document.createElement('dialog'),prefix='plant-observation-'+(++instance);
  dialog.className='observation-lens';dialog.setAttribute('aria-labelledby',prefix+'-title');
  dialog.innerHTML=contents(prefix,typeof onRecord==='function');
  createIcons({icons:iconSet,root:dialog});document.body.append(dialog);
  const field=dialog.querySelector('.obs-field'),canvas=field.querySelector('canvas');
  const status=dialog.querySelector('.obs-status'),scale=field.querySelector('.obs-scale');
  const button=cmd=>dialog.querySelector('[data-obs="'+cmd+'"]');
  const events=new AbortController(),opts={signal:events.signal},urls=new Map(),pointers=new Map();
  let studio=null,subject=null,view=defaultView(),comparison=false,frame=0,returnTo=null,lost=false,disposed=false;
  let stages=[],contrasted=null;
  const history=dialog.querySelector('.obs-history'),stageList=history.querySelector('.obs-stages');
  const notify=text=>{status.textContent=text;};
  const companion=()=>stages.find(r=>r!==subject?.record&&r.growth<subject.record.growth)??stages.find(r=>r!==subject?.record);
  function resetStageComparison(){
    contrasted=null;studio?.compareStage(null);button('compare-stage').setAttribute('aria-pressed','false');
  }
  function showHistory(){
    history.hidden=!stages.length;
    stageList.replaceChildren();
    for(const [i,r] of stages.entries()){
      const chip=document.createElement('button');chip.type='button';chip.dataset.obsStage=String(i);
      chip.setAttribute('aria-pressed',String(r===subject.record));chip.textContent=STAGES[stageOf(r.growth)]+' '+pct(r.growth);
      stageList.append(chip);
    }
    const partner=companion();
    button('compare-stage').hidden=!partner;
    if(partner)button('compare-stage').textContent=STAGES[stageOf(partner.growth)]+' '+pct(partner.growth)+' 표본과 크기 비교';
  }
  function draw(){
    if(!dialog.open||!subject||!studio||lost)return;
    const w=field.clientWidth,h=field.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(window.devicePixelRatio||1,1.7,1450/Math.max(w,h));
    const ppm=studio.draw(w,h,ratio,view),bar=measureBar(ppm,w);
    scale.style.setProperty('--scale-width',bar.pixels+'px');scale.querySelector('span').textContent=bar.text;
    button('out').disabled=view.zoom<=.64;button('in').disabled=view.zoom>=3.2;
  }
  function invalidate(){
    if(!frame && dialog.open && subject)frame=requestAnimationFrame(()=>{frame=0;draw();});
  }
  const resize=new ResizeObserver(invalidate);resize.observe(field);
  function zoom(factor){view.zoom=clamp(view.zoom*factor,.64,3.2);invalidate();}
  function rotate(a,e){view.azimuth=(view.azimuth+a)%(Math.PI*2);view.elevation=clamp(view.elevation+e,-1.46,1.48);invalidate();}
  function manipulate(cmd){
    if(!studio||lost)return false;
    if(cmd==='left')rotate(-Math.PI/10,0);
    else if(cmd==='right')rotate(Math.PI/10,0);
    else if(cmd==='up')rotate(0,.17);
    else if(cmd==='down')rotate(0,-.17);
    else if(cmd==='in')zoom(1.22);
    else if(cmd==='out')zoom(1/1.22);
    else if(cmd==='reset'){view=defaultView();invalidate();}
    else if(cmd==='compare'){
      if(contrasted)resetStageComparison();
      comparison=!comparison;studio.compare(comparison);view.zoom=1;
      button('compare').setAttribute('aria-pressed',String(comparison));invalidate();
    }else if(cmd==='compare-stage'){
      if(!companion())return false;
      if(comparison){comparison=false;studio.compare(false);button('compare').setAttribute('aria-pressed','false');}
      contrasted=contrasted?null:companion();
      studio.compareStage(contrasted);view.zoom=1;
      button('compare-stage').setAttribute('aria-pressed',String(!!contrasted));invalidate();
    }else return false;
    return true;
  }
  function metadata(){
    dialog.querySelector('.obs-gesture').textContent=window.matchMedia('(pointer: coarse)').matches?'한 손가락으로 회전 · 두 손가락으로 확대':'드래그로 회전 · 휠로 확대';
    const {record:r,variety,crop,region,date,time,growth}=subject;
    dialog.querySelector('h2').textContent=variety.name;
    dialog.querySelector('.obs-location').textContent=region.name+' · '+region.climate;
    dialog.querySelector('.obs-botanical').textContent=crop.botanical;
    dialog.querySelector('.obs-type').textContent=crop.name+' · '+varietyLabel(variety.id)+' · '+growth;
    for(const [key,n] of [['growth',r.growth],['moisture',r.moisture]]){
      const dd=dialog.querySelector('[data-value="'+key+'"]');dd.textContent=pct(n);dd.parentElement.style.setProperty('--level',pct(n));
    }
    dialog.querySelector('.obs-date').textContent=date+' · '+time+' · '+subject.weather;
    dialog.querySelector('.obs-bed').textContent=(r.b+1)+'번 재배상자 · '+(r.c+1)+'번 칸';
    canvas.setAttribute('aria-label',variety.name+' 3D 표본. 방향키로 회전, 더하기와 빼기 키로 확대·축소, Home 키로 기본 시점 복원.');
  }
  function present(next){
    if(!dialog.open)returnTo=document.activeElement;
    subject=next;view=defaultView();comparison=false;contrasted=null;pointers.clear();notify('');metadata();showHistory();
    button('compare').setAttribute('aria-pressed','false');
    button('compare-stage').setAttribute('aria-pressed','false');
    if(button('record')){button('record').disabled=!!stages.length;button('record').hidden=!!stages.length;}
    if(!dialog.open)dialog.showModal();
    try{
      studio??=createStudio(canvas);studio.setSubject(subject);
      if(lost)throw new Error('context lost');
      button('download').disabled=false;button('compare').disabled=false;draw();
    }catch{
      button('download').disabled=true;button('compare').disabled=true;notify('3D 표본을 표시할 수 없어요. 관찰 수치는 아래에서 확인할 수 있어요.');
    }
    return true;
  }
  function open(b,c){
    if(disposed)return false;
    const next=observe(getFarm(),b,c);if(!next)return false;
    stages=[];return present(next);
  }
  function openSaved(r,series){
    if(disposed||!r||!series.includes(r))return false;
    stages=series;return present(subjectFromRecord(r));
  }
  function finish(){
    if(!subject)return;
    subject=null;stages=[];contrasted=null;pointers.clear();cancelAnimationFrame(frame);frame=0;studio?.clear();
    const previous=returnTo;returnTo=null;
    if(previous?.isConnected)previous.focus({preventScroll:true});
    onClose?.();
  }
  function close(){if(dialog.open)dialog.close();finish();}
  function release(url){URL.revokeObjectURL(url);clearTimeout(urls.get(url));urls.delete(url);}
  async function saveCard(){
    if(!subject||!studio||lost)return;
    const selected=subject;button('download').disabled=true;notify('관찰 카드를 만들고 있어요.');
    try{
      await loadGardenFont();
      if(subject!==selected||disposed||lost)return;
      let promise;
      try{const caption=comparison?'정원사와 크기 비교':contrasted?'비교 표본 · '+STAGES[stageOf(contrasted.growth)]+' '+pct(contrasted.growth):'';promise=composeNote(studio,canvas,selected,view,caption);}finally{draw();}
      const blob=await promise;
      if(subject!==selected||disposed)return;
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download='남새_'+selected.variety.name+'_'+selected.region.name.replaceAll(' ','')+'_'+selected.record.day+'일.png';
      dialog.append(link);link.click();link.remove();
      urls.set(url,setTimeout(()=>release(url),1500));
      notify('관찰 카드를 PNG로 저장했어요.');
    }catch{if(subject===selected)notify('PNG를 만들 수 없어요. 다시 시도해 주세요.');}
    finally{if(subject===selected)button('download').disabled=lost;}
  }
  async function record(){
    if(!subject||stages.length||typeof onRecord!=='function')return;
    const selected=subject;button('record').disabled=true;
    try{
      const result=await onRecord({...selected.record});
      if(subject!==selected)return;
      if(result===false||result?.ok===false){button('record').disabled=false;notify(result?.message||'기록을 저장할 수 없어요.');}
      else notify(result?.message||'수첩에 관찰을 기록했어요.');
    }catch{if(subject===selected){button('record').disabled=false;notify('수첩에 기록할 수 없어요. 다시 시도해 주세요.');}}
  }
  dialog.addEventListener('click',e=>{
    const stage=e.target.closest('[data-obs-stage]')?.dataset.obsStage;
    if(stage!==undefined){
      const entry=stages[Number(stage)];
      if(entry){present(subjectFromRecord(entry));stageList.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});}
      return;
    }
    const cmd=e.target.closest('button[data-obs]')?.dataset.obs;
    if(cmd==='close')close();
    else if(cmd==='download')void saveCard();
    else if(cmd==='record')void record();
    else if(cmd)manipulate(cmd);
  },opts);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();},opts);
  dialog.addEventListener('close',()=>{if(!dialog.open)finish();},opts);
  const shortcuts={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down','+':'in','=':'in','-':'out',Home:'reset'};
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();close();}
    else if(e.target===canvas && Object.hasOwn(shortcuts,e.key)){e.preventDefault();manipulate(shortcuts[e.key]);}
  },opts);
  dialog.addEventListener('keyup',e=>e.stopPropagation(),opts);
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(subject)zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?12:1),-500,500)*.0016));},{...opts,passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(!subject||e.button!==0)return;e.preventDefault();canvas.focus({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  },opts);
  const pinch=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y);};
  canvas.addEventListener('pointermove',e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    const before=pointers.size===2?pinch():0;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2){const after=pinch();if(before>5&&after>5)zoom(after/before);}
    else if(pointers.size===1)rotate(-(e.clientX-old.x)*.011,(e.clientY-old.y)*.008);
  },opts);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>pointers.delete(e.pointerId),opts);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;if(subject){button('download').disabled=true;notify('그래픽 연결을 복구하고 있어요.');}},opts);
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;if(subject){button('download').disabled=false;notify('');invalidate();}},opts);
  return {open,openSaved,close,get showing(){return dialog.open;},dispose(){
    if(disposed)return;disposed=true;close();events.abort();resize.disconnect();
    for(const url of [...urls.keys()])release(url);
    studio?.dispose();studio=null;dialog.remove();
  }};
}
