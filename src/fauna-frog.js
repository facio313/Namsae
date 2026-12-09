import {MathUtils} from 'three';
import {point,randomSource} from './model-form.js';
import {contours,FaunaForm,limb,footSolver} from './fauna-anatomy.js';

export const FROG_FOCUS_HEIGHT=.081;

const TAU=Math.PI*2,p=point,smooth=(t,a,b)=>MathUtils.smoothstep(t,a,b);
const leaf='#80b768',olive='#599055',cream='#ddd4a4',line='#574e3d';

function back(form){
  contours(form,[[-.101,.041,.016,.015],[-.088,.046,.037,.028],[-.070,.051,.051,.035],
    [-.046,.056,.060,.042],[-.018,.060,.063,.045],[.009,.062,.061,.039],[.032,.063,.056,.031],
    [.050,.062,.043,.021],[.056,.062,.024,.012]],24,(z,h)=>{
    if(h<-.34)return cream;
    if(h<-.10)return '#d1cc92';
    if(h<.13)return line;
    if(h<.28)return '#acc77c';
    return h>.73?'#83b96e':'#75a667';
  },true);
  const rand=randomSource(36);
  for(const s of [-1,1])for(let i=0;i<15;i++){
    const z=-.076+rand()*.093,w=.045+.013*Math.sin(Math.PI*(z+.082)/.118);
    const a=.64+rand()*.67,x=s*Math.cos(a)*w,r=.001+rand()*.002;
    const y=.054+.005*Math.sin((z+.081)*23)+Math.sin(a)*(.034+.009*Math.sin((z+.081)*25));
    form.rock(p(x,y,z),p(r,.0007,r*1.3),i%4?'#8dbb70':'#6c9f60');
  }
}
function headSkin(f){
  contours(f,[[-.032,.002,.034,.017],[-.021,.006,.053,.026],[-.007,.010,.062,.032],
    [.009,.010,.066,.032],[.024,.008,.064,.030],[.039,.006,.056,.023],
    [.052,.002,.043,.015],[.061,.001,.026,.009],[.065,.000,.007,.004]],24,
    (z,h)=>{
      const stripe=.20-.07*z/.060,width=.24*(1-smooth(z,.025,.057));
      if(h<-.31)return cream;
      if(h<-.11)return '#bbca92';
      if(Math.abs(h-stripe)<width)return '#5f7451';
      return h>.75?'#91bc70':'#83b66b';
    },true);
  for(const s of [-1,1]){
    // The eyes sit inside an arched brow. The horizontal pupil and rounded
    // tympanum are recognizable both from the water and from the bank above.
    f.oval(p(s*.046,.027,.016),p(.0205,.0168,.020),'#83ad63',[.05,0,s*.24]);
    f.oval(p(s*.052,.029,.0245),p(.0153,.0130,.0127),'#525440');
    f.oval(p(s*.054,.030,.0270),p(.0141,.0118,.0126),'#cfaa5d');
    f.oval(p(s*.056,.0308,.0357),p(.0109,.0032,.0056),'#343a2c',[.08,s*.33,s*.09]);
    f.rock(p(s*.057,.0341,.0386),p(.0026,.0022,.0019),'#ede9c4',true);
    const brow=[p(s*.039,.035,.032),p(s*.047,.041,.023),p(s*.054,.038,.012),p(s*.057,.029,.005)];
    for(let i=1;i<brow.length;i++)f.stem(brow[i-1],brow[i],.0043,.0035,leaf,8);
    f.oval(p(s*.062,.010,-.006),p(.0026,.0095,.0103),'#626c49');
    f.oval(p(s*.0634,.0102,-.006),p(.0018,.0070,.0081),'#89965b');
    const lip=[p(s*.062,-.006,.002),p(s*.061,-.004,.018),p(s*.054,-.003,.038),p(s*.034,-.003,.055),p(s*.004,-.003,.064)];
    for(let i=1;i<lip.length;i++)f.stem(lip[i-1],lip[i],.0019,.0012,'#777858',7);
    f.oval(p(s*.023,.014,.052),p(.0028,.0013,.0029),'#516b46');
  }
}
function sac(f){
  f.oval(p(0,0,0),p(.033,.023,.024),'#dac991');
  for(const s of [-1,1])for(let i=0;i<3;i++){
    const x=s*(.0062+i*.0073),z=.024*Math.sqrt(1-(x/.034)**2)*.88;
    const a=p(x,-.009,z),b=p(x*1.08,-.001,z+.0019);
    f.stem(a,b,.00082,.00047,'#c5b585',6);
  }
}
export function treeFrog(){
  const body=new FaunaForm(),head=new FaunaForm(),throat=new FaunaForm(),legs=[];
  back(body);headSkin(head);sac(throat);
  for(const s of [-1,1])for(const front of [false,true]){
    // A long folded hind leg has its knee in front of the hip, unlike the
    // forearm. Four finger pads and five partially webbed hind toes.
    const hip=p(s*(front?.044:.040),front?.062:.053,front?.023:-.061);
    const knee=p(s*(front?.077:.082),front?.031:.048,front?-.001:-.034);
    const ankle=p(s*(front?.072:.084),front?.011:.015,front?.055:-.089);
    const toe=p(s*(front?.077:.097),.0055,front?.067:-.077);
    const leg=limb((s<0?'left':'right')+(front?' hand':' foot'),body,hip,knee,ankle,toe,
      {upper:front?olive:leaf,lower:front?'#92ae66':'#759d5b',sole:'#acb879',radii:front?[.0115,.0083,.0067,.0024]:[.023,.014,.009,.0027],
        pad:'#bec98d',front,web:!front,bands:!front});
    legs.push({front,pose:footSolver(leg)});
  }
  function pose(t,still,rigs,world,write,site,shelf,focus){
    const cycle=((t%14)+14)%14,calling=cycle>=2.3&&cycle<9.6;
    const envelope=smooth(cycle,2.3,2.68)*(1-smooth(cycle,9.19,9.6));
    const croak=still?(calling?.62:.07):envelope*Math.max(0,Math.sin((cycle-2.35)*TAU*1.7))**.74;
    const breath=still?0:.0017*Math.sin(t*1.7),phase=((t%28)+28)%28;
    // It occasionally shifts from one side of the warm rock to the other:
    // crouch, push off, extend the hind legs, cushion the landing on the hands.
    const outbound=phase<14,hop=outbound?phase-10.25:phase-24.25;
    const direction=outbound?1:-1,progress=still?0:smooth(hop,.11,.41);
    const compression=still?0:smooth(hop,0,.08)*(1-smooth(hop,.09,.18));
    const flight=still?0:Math.sin(Math.PI*progress),touch=still?0:smooth(hop,.36,.42)*(1-smooth(hop,.45,.66));
    const motion=still?0:(outbound?progress:1-progress);
    const x=(motion-.5)*.078,z=(motion-.5)*.034;
    const by=breath-.007*compression+.054*flight-.005*touch,heading=1.19;
    world.position.set(site.x+x,shelf,site.z+z);world.rotation.set(0,heading,0);world.updateMatrix();
    const c=Math.cos(heading),si=Math.sin(heading),ax=.078*c-.034*si,az=.078*si+.034*c;
    for(const leg of legs){
      const lo=leg.front?0:.14,hi=leg.front?.76:1;
      const reach=smooth(progress,lo,hi),swing=Math.sin(Math.PI*MathUtils.clamp((progress-lo)/(hi-lo),0,1));
      const localX=direction*ax*(reach-progress),localZ=direction*az*(reach-progress);
      const lift=(leg.front?.044:.036)*swing;
      leg.pose(rigs[0],0,0,0,localX,lift-by,localZ+swing*(leg.front?.002:-.006),swing*(leg.front?.004:.010));
    }
    rigs[0].flush();
    write(0,0,by,0,0,0,0);
    write(1,0,.074+by,.031,-.085-.087*croak-.10*flight,still?0:.074*Math.sin(t*.65),0);
    write(2,0,.056+by-.008*croak,.066+.013*croak,0,0,0,.65+.93*croak,.53+1.15*croak,.54+1.13*croak);
    focus.copy(world.position);focus.y+=FROG_FOCUS_HEIGHT+by;
    return calling?'calling':'resting';
  }
  return {shapes:[body,head,throat],pose};
}
