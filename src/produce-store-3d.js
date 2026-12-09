import {roomPart} from './cottage-shell.js';
import {CROPS} from './farm.js';
import {SHELVES,dryingTrays} from './produce-store.js';

const crateWood=['#b99066','#ad8059','#be986f'],endGrain='#956946';
const colours={potato:'#ad8756',basil:'#6b8a45',plum:'#8e5d78',apple:'#b25a3e',satsuma:'#d2943f',
  grape:'#7e637c',ginger:'#bf9f68',taro:'#93734f',rice:'#c3a975',cactus:'#ad6265'};
function crate(m,x){
  m.box(x,.018,0,.61,.035,.44,endGrain);
  for(const side of [-1,1]){
    for(const z of [-.19,.19])m.box(x+side*.273,.107,z,.042,.205,.036,endGrain);
    for(let slat=0;slat<2;slat++){
      const y=.066+slat*.091;
      m.box(x,y,side*.211,.61,.068,.021,crateWood[slat]);
      m.box(x+side*.292,y,0,.021,.068,.42,crateWood[2-slat]);
    }
  }
  m.box(x,.15,.226,.154,.064,.009,'#dfd5b2');
}
function bundle(m,x,z,lot,i){
  const [id,grade]=lot.split('/');
  const tint=CROPS[id]?.color??colours[id]??'#a39563';
  if(id==='olive'){
    const skin=grade==='ripe'?'#4c3549':'#8b9348';
    for(const dx of [-.027,.026])m.ball(x+dx,.119,z,.034,.046,.034,skin);
    m.stem([x-.022,.148,z],[x,.163,z+.02],.005,.003,'#7b7952',5);
  }else if(id==='carrot'){
    m.stem([x-.052,.103,z+.036],[x+.026,.136,z-.012],.006,.034,tint,7);
    for(let k=0;k<2;k++)m.leaf(x+.023,.14,z-.012,.5+i+k*1.2,.066,.021,.061,'#6c8550');
  }else if(['basil','lavender','lettuce','rice'].includes(id)){
    for(let k=0;k<3;k++)m.leaf(x,.105,z,.6+i+k*1.4,.118,.043,.118,tint);
    m.stem([x,.099,z],[x+.018,.166,z],.014,.009,'#9d9b64',5);
  }else{
    m.stone(x,.12,z,.079,.084,.071,tint);
  }
}
function dryingDish(m,x,job,stage){
  const z=.032;
  m.stem([x,.199,z],[x,.226,z],.10,.136,'#c2ac84',16);
  m.stem([x,.226,z],[x,.231,z],.121,.121,'#b39b72',16);
  if(!job)return;
  const tomato=job.cropId==='tomato';
  const seedColour=tomato?['#aa804d','#c29c5f','#dec48a'][stage-1]:['#b2a47c','#ccbe94','#e8dab1'][stage-1];
  // A newly spread batch still sits on a dark damp patch. As it dries, the
  // patch retreats and the pale seeds show through on the woven surface.
  if(stage<3){
    const radius=stage===1?.093:.052;
    m.stem([x,.231,z],[x,.233,z],radius,radius,stage===1?'#876846':'#9b805b',12);
  }
  for(let i=0;i<9;i++){
    const r=.026*Math.sqrt(i),angle=i*2.4;
    m.ball(x+r*Math.cos(angle),.237,z+r*Math.sin(angle),tomato?.011:.018,.005,tomato?.008:.011,seedColour);
  }
  if(stage===3)m.box(x+.10,.258,z+.059,.033,.057,.012,'#e1c16f');
}
// The crates sit on the crown of the existing seed cabinet. Parenting keeps
// them with the cabinet when the indoor camera cuts it away or picks the shelf.
export function createProduceStoreDisplay(shelf,material,state,region,farm){
  let revision=-1,lastStages='',mesh=null;
  function sync(){
    const s=state.gardens[region];
    const trays=dryingTrays(s,farm?.elapsed??0);
    const stages=trays.map(t=>!t.job?0:t.ready?3:t.progress>=.5?2:1);
    const stagesKey=stages.join('');
    if(s.revision===revision&&lastStages===stagesKey)return;
    revision=s.revision;lastStages=stagesKey;
    if(mesh){mesh.removeFromParent();mesh.geometry.dispose();}
    const items=Object.entries(s.stock).flatMap(([key,n])=>Array(n).fill(key));
    mesh=roomPart(material,'수확물을 남겨 둔 나무 상자',m=>{
      let start=0;
      for(let tier=0;tier<=s.level;tier++){
        const x=(tier-1)*.68,end=SHELVES[tier].capacity;
        crate(m,x);
        const lot=items.slice(start,end);
        for(let i=0;i<Math.min(lot.length,6);i++){
          bundle(m,x+(i%3-1)*.145,(Math.floor(i/3)-.5)*.14,lot[Math.floor(i*lot.length/Math.min(lot.length,6))],i);
        }
        dryingDish(m,x,trays[tier].job,stages[tier]);
        start=end;
      }
    });
    mesh.position.set(0,2.214,-.015);shelf.add(mesh);
  }
  sync();
  return {sync};
}
