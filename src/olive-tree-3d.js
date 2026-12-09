import {Form,point,makeMaterial,randomSource} from './model-form.js';
import {OLIVE_PLOT} from './olive-terrace-layout.js';

const circle=Math.PI*2;
const wood='#887e6c',twig='#a39b77';
const extra=(p,angle,reach,lift)=>p.clone().add(point(Math.cos(angle)*reach,lift,Math.sin(angle)*reach));

// A folded lanceolate blade. The second pair of facets belongs to its pale underside.
function blade(f,base,angle,size,roll){
  const tip=extra(base,angle,size,size*(.18+.52*Math.sin(roll))),mid=base.clone().lerp(tip,.45);
  const across=point(-Math.sin(angle)*Math.cos(roll),Math.sin(roll),Math.cos(angle)*Math.cos(roll)).multiplyScalar(size*.17);
  const left=mid.clone().add(across),right=mid.clone().sub(across);
  const ridge=mid.clone();ridge.y+=size*.063;
  const belly=mid.clone();belly.y-=size*.022;
  for(const [a,b,top] of [[base,left,'#5e7761'],[left,tip,'#72876b'],[tip,right,'#617e65'],[right,base,'#496952']]){
    f.triangle(a,b,ridge,top);f.triangle(b,a,belly,'#bec6ad');
  }
}

export function fruitingOliveTwig(f,base,angle,length,rise,stage,seed){
  const r=randomSource(seed),middle=extra(base,angle,length*.60,rise*.72),end=extra(base,angle+.13,length,rise);
  f.stem(base,middle,length*.023,length*.014,twig,5);f.stem(middle,end,length*.014,length*.006,'#a3a583',5);
  for(let i=0;i<6;i++){
    const t=.11+i*.155,origin=(t<.60?base.clone().lerp(middle,t/.60):middle.clone().lerp(end,(t-.60)/.40));
    const span=length*(.59-.029*i);
    for(const side of [-1,1])blade(f,origin,angle+side*(.78+r()*.32),span*(.9+r()*.21),side*(.12+r()*1.90));
    if((i===1||i===3)&&(stage==='green'||stage==='ripe'||stage==='flowers')){
      for(let j=0;j<(i===1?2:1);j++){
        const sway=angle+1.6-j*3.1,stem=extra(origin,sway,length*(.063+.071*j),-length*(.09+.07*j));
        f.stem(origin,stem,.008,.004,'#8b9563',5);
        if(stage==='flowers'){
          for(let k=0;k<4;k++)f.oval(extra(stem,k*circle/4,.023,.008),point(.028,.018,.024),'#e6e1bd');
          f.oval(stem,point(.011,.016,.011),'#d0aa56');
        }else{
          const s=length*(.125+.017*r()),center=stem.clone();center.y-=s*.96;
          f.oval(center,point(s*.81,s*1.19,s*.83),stage==='green'?(j?'#abb05f':'#829b44'):(j?'#53404e':'#3d3547'),[.11,0,.18-j*.36]);
        }
      }
    }
  }
}

// The permanent silhouette has a low forked trunk and open crown. Opposite leaves
// grow on current twigs and the crop hangs from their leaf axils.
export function oliveTree(f,base,stage){
  const r=randomSource(1732),knee=extra(base,2.7,.10,.49),fork=extra(base,.78,.14,.96);
  f.stem(base,knee,.152,.125,'#827b69',9);f.stem(knee,fork,.129,.091,wood,8);
  for(let i=0;i<5;i++){
    const a=.38+i*circle/5,root=i%2?knee:fork,elbow=extra(root,a,.32+r()*.16,.49+r()*.17);
    const node=extra(elbow,a+.20,.39+r()*.10,.31+r()*.19);
    f.stem(root,elbow,.070,.045,wood);f.stem(elbow,node,.046,.030,'#948b72');
    for(let j=0;j<3;j++){
      const b=a+(j-1)*.98,start=j===1?node:elbow.clone().lerp(node,.70);
      const joint=extra(start,b,.29+r()*.23,.12+r()*.53);
      f.stem(start,joint,.032,.015,'#91886f',6);
      for(let k=0;k<3;k++){
        const axis=b+(k-1)*1.0,origin=k===1?joint:start.clone().lerp(joint,.72);
        fruitingOliveTwig(f,origin,axis,.37+r()*.21,.05+r()*.32,k===1?stage:'rest',33+i*31+j*5+k);
      }
    }
  }
}

export function createOliveTerrace(parent,ground){
  const site=OLIVE_PLOT,material=makeMaterial(),f=new Form(),base=point(site.x,ground(site.x,site.z),site.z);
  for(let i=0;i<20;i++){
    const a=i*circle/20,stone=extra(base,a,1.16,0);
    stone.y=ground(stone.x,stone.z)+.043;
    f.rock(stone,point(.20,.10,.12),i%3?'#a6a08c':'#c0b59c',true,[.09,-a,.04]);
  }
  const stake=extra(base,2.36,1.03,0);stake.y=ground(stake.x,stake.z);
  const sign=stake.clone();sign.y+=.68;
  f.stem(stake,sign,.045,.039,'#8f7356');f.box(sign,point(.52,.27,.078),'#aa956f',[.04,-.31,0],true);
  const branch=sign.clone().add(point(-.17,-.06,.040));
  f.stem(branch,branch.clone().add(point(.30,.10,.09)),.014,.008,'#556d4d');
  for(let j=0;j<3;j++)f.oval(branch.clone().add(point(.055+.075*j,.024+.02*j,.036+.021*j)),point(.032,.044,.019),'#5c5a40');
  const fixture=f.mesh(material,'해풍 올리브밭 낮은 경계석과 표찰');parent.add(fixture);
  let specimen=null,previous=null;
  return stage=>{
    if(stage===previous)return;
    previous=stage;
    if(specimen){specimen.removeFromParent();specimen.geometry.dispose();specimen=null;}
    if(stage==='land')return;
    const plant=new Form();oliveTree(plant,base,stage);
    specimen=plant.mesh(material,'해풍 미션올리브 나무');parent.add(specimen);
  };
}
