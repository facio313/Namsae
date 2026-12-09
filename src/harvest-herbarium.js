import {getCultivarCollection} from './cultivar-collection.js';
import {getConditions} from './farm.js';
import {escapeText} from './panel-text.js';
import {gardenText,loadGardenFont} from './garden-lettering.js';
import {pressedFlowerSpecimens} from './rain-garden.js';
import {specimenImage} from './specimen-image.js';
import './harvest-herbarium.css';

const palette={
  meadow:['#546b54','온대 숲과 다랑논'],coast:['#506e72','온난한 바닷가'],highland:['#726b78','서늘한 고원'],
  island:['#886d57','건조한 화산섬'],mist:['#5a7163','습윤한 대숲 골짜기']
};
const ink='#38443b',secondary='#536154',paper='#f8f6ef';
const margin=48,columns=6,rowHeight=104,width=1200;
const cellWidth=(width-2*margin)/columns;
const fmt=(weight,size)=>weight+' '+size+'px '+gardenText;

export function herbariumRecord(context){
  const collection=getCultivarCollection(context),date=getConditions(context.farm);
  const gardens=context.prefs?.gardenNames;
  const pressed=pressedFlowerSpecimens(context.rainGarden).map(specimen=>({
    ...specimen,art:specimenImage('pressed-'+specimen.species)
  }));
  return {...collection,date:date.year+'년차 '+date.season+' '+date.seasonDay+'일',
    pressed,
    regions:collection.regions.map(region=>({...region,gardenName:gardens?.[region.id]??''}))};
}

function imageFrom(url){
  return new Promise((resolve,reject)=>{
    const image=new Image();image.onload=()=>resolve(image);
    image.onerror=()=>reject(new Error('표본 그림을 열 수 없어요.'));
    image.src=url;
  });
}

function stamp(g,x,y,done){
  g.save();g.translate(x,y);g.strokeStyle=secondary;g.fillStyle=secondary;
  g.lineWidth=2.5;g.beginPath();g.arc(0,0,38,0,Math.PI*2);g.stroke();
  g.lineWidth=.9;g.beginPath();g.arc(0,0,32,0,Math.PI*2);g.stroke();
  g.textAlign='center';g.font=fmt(600,22);g.fillText('남새',0,3);
  g.font=fmt(600,9);g.fillText(done?'전 품종 수확':'수확 기록',0,19);
  g.restore();
}

async function paint(canvas,record){
  const entries=record.regions.flatMap(region=>region.entries.filter(e=>e.grown));
  const images=new Map(await Promise.all(entries.map(async entry=>[entry.id,await imageFrom(entry.art)])));
  const flowers=await Promise.all(record.pressed.map(specimen=>imageFrom(specimen.art)));
  await loadGardenFont();
  if(!canvas.isConnected)return;
  const height=195+record.regions.reduce((y,r)=>y+57+Math.ceil(r.entries.length/columns)*rowHeight,0)+(flowers.length?204:0)+65;
  canvas.width=width;canvas.height=height;
  const g=canvas.getContext('2d');if(!g)throw new Error('이 브라우저에서 표본첩을 그릴 수 없어요.');
  g.fillStyle=paper;g.fillRect(0,0,width,height);
  g.fillStyle='#e8ece3';g.fillRect(18,18,width-36,158);
  g.strokeStyle='#b4bcae';g.lineWidth=1;g.strokeRect(17.5,17.5,width-35,height-35);
  g.textAlign='left';g.fillStyle=secondary;g.font=fmt(600,17);g.fillText('남새  /  다섯 정원의 재배 기록',margin,56);
  g.fillStyle=ink;g.font=fmt(700,65);g.fillText('수확 표본첩',margin-3,130);
  const flowerCount=record.pressed.length?'   ·   압화 '+record.pressed.length+'종':'';
  g.font=fmt(500,18);g.fillStyle=secondary;g.fillText(record.date+'   ·   '+record.total+'품종 중 '+record.grown+'품종 수확'+flowerCount,margin,163);
  stamp(g,width-margin-40,101,record.grown===record.total);
  let y=193;
  for(const region of record.regions){
    const [color,climate]=palette[region.id];
    g.fillStyle=color;g.fillRect(margin,y+3,4,25);
    g.font=fmt(700,25);g.fillText(region.name,margin+14,y+25);
    const titleEnd=margin+14+g.measureText(region.name).width;
    g.fillStyle=secondary;g.font=fmt(500,15);g.fillText(region.gardenName?climate+' · '+region.gardenName:climate,titleEnd+19,y+23,width-titleEnd-190);
    g.fillStyle=color;g.textAlign='right';g.font=fmt(600,17);g.fillText(region.grown+' / '+region.total+'품종',width-margin,y+23);g.textAlign='left';
    g.strokeStyle='#bdc4ad';g.lineWidth=1;g.beginPath();g.moveTo(margin,y+37.5);g.lineTo(width-margin,y+37.5);g.stroke();
    for(const [i,entry] of region.entries.entries()){
      const center=margin+(i%columns+.5)*cellWidth,top=y+43+Math.floor(i/columns)*rowHeight;
      const img=images.get(entry.id);
      if(img){
        const scale=Math.min(145/img.width,72/img.height);
        const w=img.width*scale,h=img.height*scale;
        g.drawImage(img,center-w/2,top+73-h,w,h);
      }else{
        g.save();g.strokeStyle='#b7bba3';g.setLineDash([3,4]);g.lineWidth=1.4;g.beginPath();g.ellipse(center,top+48,18,23,.6,0,Math.PI*2);g.stroke();g.restore();
      }
      g.textAlign='center';g.fillStyle=img?ink:'#65705f';g.font=fmt(img?600:400,18);
      g.fillText(entry.name,center,top+93,cellWidth-10);
    }
    g.textAlign='left';y+=57+Math.ceil(region.entries.length/columns)*rowHeight;
  }
  if(flowers.length){
    g.fillStyle=ink;g.font=fmt(700,26);g.fillText('정원에서 눌러 말린 꽃',margin,y+31);
    for(const [i,specimen] of record.pressed.entries()){
      const x=margin+i*(width-2*margin)/2,top=y+48;
      g.fillStyle='#ede9da';g.fillRect(x,top,(width-2*margin)/2-14,139);
      g.drawImage(flowers[i],x+10,top+8,104,123);
      g.fillStyle=ink;g.font=fmt(700,24);g.fillText(specimen.name,x+137,top+43);
      g.fillStyle=secondary;g.font=fmt(500,19);
      g.fillText('이슬골 빗물정원 · '+specimen.source,x+137,top+77);
      g.fillText('채집일 '+specimen.date,x+137,top+108);
    }
  }
  g.fillStyle=secondary;g.font=fmt(500,15);g.fillText('직접 거둔 품종에 표본 그림을 남깁니다.',margin,height-36);
  g.textAlign='right';g.fillText('남새  ·  '+record.date,width-margin,height-36);
}

export function herbariumPanel(context){
  let current=null,objectURL=null;
  function close(){
    current=null;
    if(objectURL)URL.revokeObjectURL(objectURL);
    objectURL=null;
  }
  function html(){
    const r=herbariumRecord(context);
    const alt=r.regions.map(region=>{
      const names=region.entries.filter(entry=>entry.grown).map(entry=>entry.name);
      return [region.name+' '+region.grown+' / '+region.total+'품종',...names].join(' · ');
    }).join('. ');
    const harvestCaption=r.grown===0?'작물을 처음 수확하면 그 품종의 그림이 빈 자리를 채웁니다.':
      r.grown===r.total?'다섯 정원의 '+r.total+'품종을 모두 수확했어요.':r.date+'까지 직접 수확한 '+r.grown+'품종을 그림으로 남겼어요.';
    const caption=r.pressed.length?'빗물정원에서 눌러 말린 꽃 '+r.pressed.length+'종을 간직하고 있어요. '+harvestCaption:harvestCaption;
    const first=r.regions.find(region=>region.id===context.farm.regionId&&region.grown)||r.regions.find(region=>region.grown);
    const ledger=r.regions.map(region=>{
      const grown=region.entries.filter(entry=>entry.grown);
      const inside=grown.length?'<ul>'+grown.map(entry=>'<li><img alt="" width="46" height="46" loading="lazy" src="'+escapeText(entry.art)+'"><span>'+escapeText(entry.name)+'</span></li>').join('')+'</ul>':
        '<p>이 원산지에서 거둔 품종이 아직 없습니다.</p>';
      return '<details name="herbarium-region"'+(region===first?' open':'')+'><summary><strong>'+escapeText(region.name)+
        '</strong><span>'+region.grown+' / '+region.total+'품종</span></summary>'+inside+'</details>';
    }).join('');
    const flowers=r.pressed.length?'<section class="herbarium-flowers"><h3>정원에서 눌러 말린 꽃</h3>'+
      r.pressed.map(s=>'<figure><img alt="" width="58" height="69" src="'+escapeText(s.art)+'"><figcaption><strong>'+
        escapeText(s.name)+'</strong><span>이슬골 빗물정원 · '+escapeText(s.source)+'</span><span>채집일 '+escapeText(s.date)+'</span></figcaption></figure>').join('')+
      '<button type="button" class="action alt" data-cmd="herbarium-rain-garden">채집한 빗물정원으로 걷기</button></section>':'';
    const flowerAlt=r.pressed.map(s=>s.name+' 압화, '+s.source+', '+s.date+' 채집').join('. ');
    return '<section class="herbarium-page"><p>'+escapeText(caption)+'</p>'+
      '<div class="herbarium-controls"><a class="action alt" data-herbarium-file hidden>표본첩 PNG 저장</a></div>'+
      '<div class="herbarium-layout"><div class="herbarium-register" aria-label="원산지별 수확 표본">'+ledger+flowers+'</div>'+
      '<details class="herbarium-print" open><summary>그림으로 펼친 표본첩</summary>'+
      '<div class="herbarium-paper" role="region" aria-label="표본첩 그림"><canvas role="img" aria-label="'+escapeText([alt,flowerAlt].filter(Boolean).join('. '))+'"></canvas></div>'+
      '<button type="button" class="chip" data-cmd="herbarium-zoom" aria-pressed="false" disabled>크게 보기</button></details></div>'+
      '<small data-herbarium-status role="status">표본 그림을 펴고 있어요.</small></section>';
  }
  async function mount(body){
    close();
    const canvas=body.querySelector('.herbarium-paper canvas');if(!canvas)return;
    const record=herbariumRecord(context);current=canvas;
    try{
      await paint(canvas,record);
      if(current!==canvas||!canvas.isConnected)return;
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(current!==canvas||!canvas.isConnected)return;
      if(!blob)throw new Error('표본 그림을 저장할 수 없어요.');
      const file=body.querySelector('[data-herbarium-file]');
      const flowerSuffix=record.pressed.length?'-압화'+record.pressed.length+'종':'';
      objectURL=URL.createObjectURL(blob);file.href=objectURL;file.download='남새-수확표본첩-'+record.grown+'품종'+flowerSuffix+'.png';file.hidden=false;
      body.querySelector('[data-cmd=herbarium-zoom]').disabled=false;
      body.querySelector('[data-herbarium-status]').hidden=true;
    }catch{
      if(current===canvas&&canvas.isConnected)body.querySelector('[data-herbarium-status]').textContent='표본 그림을 읽지 못했어요. 표본첩을 다시 열어 주세요.';
    }
  }
  function zoom(body){
    const paper=body.querySelector('.herbarium-paper'),button=body.querySelector('[data-cmd=herbarium-zoom]');
    const enlarged=paper.classList.toggle('enlarged');button.setAttribute('aria-pressed',String(enlarged));
    button.textContent=enlarged?'한눈에 보기':'크게 보기';paper.scrollLeft=0;paper.scrollTop=0;
    if(enlarged){
      paper.tabIndex=0;paper.setAttribute('data-pad-pan','');paper.focus({preventScroll:true});
    }else{paper.removeAttribute('tabindex');paper.removeAttribute('data-pad-pan');}
  }
  return {html,mount,zoom,close};
}
