import {REGIONS} from './garden-weather.js';
import {gardenText,loadGardenFont} from './garden-lettering.js';
import {getSeason} from './seasons.js';
import {specimenImage} from './specimen-image.js';

export function describeBasilHarvest(record){
  const {year,name,seasonDay}=getSeason(record.day);
  return {
    when:year+'년차 '+name+' '+seasonDay+'일',
    from:REGIONS[record.originRegion].name,
    where:REGIONS[record.regionId].name+' · 창가 '+(record.slot+1)+'번 토분'+(record.edition?' · '+record.edition+'번째 소식':''),
    picked:'스위트바질 잎 한 묶음'
  };
}

function loadSpecimen(){
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(new Error('바질 표본을 열 수 없어요.'));
    image.src=specimenImage('basil');
  });
}

export async function basilHarvestPng(record){
  const [image]=await Promise.all([loadSpecimen(),loadGardenFont()]);
  const canvas=document.createElement('canvas');
  canvas.width=760;canvas.height=420;
  const g=canvas.getContext('2d');
  if(!g)throw new Error('소식 카드를 그릴 수 없어요.');
  const {when,from,where,picked}=describeBasilHarvest(record);
  const ink='#273c30',muted='#4b6355';
  function line(text,x,y,weight,size,colour){
    g.fillStyle=colour;g.font=weight+' '+size+'px '+gardenText;g.fillText(text,x,y);
  }
  g.fillStyle='#f9f5e9';g.fillRect(0,0,760,420);
  g.strokeStyle='#adb9a6';g.lineWidth=2;g.strokeRect(12,12,736,396);
  line('남새   /   창가에서 보낸 소식',40,59,600,18,muted);
  line('바질 첫 수확',37,130,700,51,ink);
  line('건네주신 모종에서',40,179,500,24,ink);
  line(picked+'을 땄어요.',40,216,500,24,ink);
  const scale=Math.min(228/image.width,155/image.height);
  const w=image.width*scale,h=image.height*scale;
  g.drawImage(image,585-w/2,149-h/2,w,h);
  g.fillStyle='#adb9a6';g.fillRect(40,244,680,1);
  for(const [i,[label,value]] of [['모종을 보낸 곳',from],['모종을 기른 곳',where],['첫 수확일',when+'  ('+record.day+'일차)']].entries()){
    const y=286+i*42;
    line(label,40,y,500,18,muted);line(value,196,y,600,21,ink);
  }
  const png=canvas.toDataURL('image/png');
  if(!png.startsWith('data:image/png;'))throw new Error('소식 카드 그림을 저장할 수 없어요.');
  return png;
}
