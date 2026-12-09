import {point} from './model-form.js';
import {finish as C,chip,hull,upperSurface,frontSurface,plate,pipe,washer} from './gardener-surface.js';
import {islandMoss,mossCascade} from './gardener-moss.js';
import {carryingHarness} from './gardener-pack.js';

function rivet(f,x,y,z,r=.005){
  f.stem(point(x,y,z),point(x,y,z+.0025),r,r*.84,C.bronze,8);
  f.stem(point(x,y,z+.0025),point(x,y,z+.0032),r*.57,r*.51,C.ironLight,7);
}

function resealedNeck(f){
  f.stem(point(0,.406,-.003),point(0,.549,-.003),.097,.072,C.gasket,14);
  for(let i=0;i<4;i++){
    const y=.451+i*.022,r=.086-i*.003;
    f.stem(point(0,y,-.003),point(0,y+.009,-.003),r,r*.98,i%2?C.ironLight:C.iron,14);
  }
  // A tied work scarf escapes the collar at the rear left.
  hull(f,[[.442,.114,.089,.099],[.452,.131,.099,.108],[.472,.127,.101,.104],[.486,.108,.082,.096]],
    ['#945f47',C.scarf,'#c58b62']);
  f.triangle(point(-.066,.472,-.091),point(-.139,.378,-.143),point(-.080,.352,-.152),C.scarf);
  f.triangle(point(-.066,.472,-.091),point(-.080,.352,-.152),point(-.049,.397,-.134),'#a26549');
}

export function chest(f){
  hull(f,[[-.045,.122,.098,.083],[-.025,.170,.116,.121],[.032,.179,.124,.119],
    [.066,.145,.111,.099]], [C.iron,C.sage,C.olive]);
  for(const s of [-1,1]){
    const piece=[[s*.018,-.020],[s*.109,-.036],[s*.166,-.003],[s*.154,.049],[s*.028,.058]];
    plate(f,piece,.089,.125,C.olive,{rim:C.sage,bevel:.10});
    rivet(f,s*.133,.027,.124);
  }
  const apron=[[-.049,.053],[.047,.052],[.052,-.022],[.009,-.052],[-.044,-.026]];
  plate(f,apron,.108,.137,C.glaze,{rim:C.sage,wall:C.gasket,bevel:.07});
  for(let j=0;j<2;j++)f.stem(point(-.026,.023-j*.013,.1375),point(.026,.023-j*.013,.1375),.0021,.0021,C.sage,5);
  hull(f,[[.042,.113,.096,.095],[.064,.132,.109,.106],[.121,.144,.113,.114]],
    [C.gasket,C.iron]);
  for(let i=0;i<3;i++){
    const y=.064+i*.018;
    f.stem(point(0,y,0),point(0,y+.007,0),.126,.126,i%2?C.ironLight:C.gasket,14);
  }
  hull(f,[[.085,.125,.096,.099],[.110,.167,.117,.119],[.176,.209,.149,.138],
    [.302,.235,.159,.150],[.381,.244,.141,.139],[.442,.207,.115,.103],
    [.455,.169,.101,.090]], [C.gasket,C.sage,C.glaze,C.glaze,C.glaze,C.ivory]);
  // A raised ceramic collar and its soft dark seal sit immediately below the helmet.
  hull(f,[[.411,.181,.109,.096],[.439,.201,.113,.103],[.450,.201,.111,.102],[.464,.180,.101,.089]],
    [C.glaze,C.sage,C.olive]);
  for(const s of [-1,1]){
    plate(f,[[s*.018,.161],[s*.112,.151],[s*.193,.194],[s*.222,.287],[s*.217,.356],
      [s*.160,.389],[s*.103,.382],[s*.085,.341],[s*.086,.296],[s*.058,.275]],
      .110,.160,C.glaze,{rim:C.ivory,wall:C.sage,bevel:.047});
    pipe(f,[point(s*.211,.274,.139),point(s*.181,.223,.155),point(s*.148,.201,.161)],.0023,C.ironLight,5);
    chip(f,s*.179,.195,.161,.018,-s*.36);chip(f,s*.191,.221,.161,.011,s*.44);rivet(f,s*.175,.337,.160,.0055);
  }
  pipe(f,[point(-.154,.431,.108),point(-.092,.443,.123),point(.090,.443,.123),point(.154,.431,.108)],.003,C.sage,7);
  // The whole underside leans back. The grille bridges both raised front
  // plates, so none of its dark opening disappears into their bevels.
  const vent=y=>.137+(y-.112)*.45;
  const grille=[[-.093,.203],[.093,.203],[.111,.177],[.081,.112],[-.080,.112],[-.112,.177]];
  plate(f,grille.map(([x,y])=>[x,y,vent(y)]),-.004,.009,C.gasket,{rim:C.ironLight,bevel:.10});
  for(let i=0;i<4;i++){
    const y=.125+i*.017,w=.065+i*.007;
    const blade=[[-w,y],[w,y],[w-.003,y+.006],[-w+.003,y+.006]];
    plate(f,blade.map(([x,h])=>[x,h,vent(h)]),.009,.015,C.ironLight,{rim:C.olive,bevel:.08});
  }
  for(const s of [-1,1])rivet(f,s*.092,.177,vent(.177)+.010,.0037);
  const lampY=.341;
  const oct=(r)=>Array.from({length:8},(_,i)=>{const a=Math.PI/8+i*Math.PI/4;return [Math.cos(a)*r,lampY+Math.sin(a)*r];});
  plate(f,oct(.082),.122,.164,C.iron,{rim:C.sage,bevel:.065});plate(f,oct(.066),.163,.179,C.bronze,{rim:C.brass,bevel:.08});
  f.stem(point(0,lampY,.178),point(0,lampY,.187),.047,.043,C.gasket,16);
  f.stem(point(0,lampY,.184),point(0,lampY,.191),.039,.036,C.brassEdge,16);
  f.oval(point(0,lampY,.192),point(.032,.034,.008),C.lamp);
  for(const s of [-1,1]){rivet(f,s*.054,lampY+.039,.177,.004);rivet(f,s*.055,lampY-.036,.177,.004);}
  resealedNeck(f);carryingHarness(f);
}

export function helmet(f){
  const crown=hull(f,[[-.006,.135,.103,.108],[.014,.165,.127,.127],[.081,.198,.141,.145],
    [.157,.219,.150,.163],[.260,.221,.154,.166],[.315,.199,.144,.158],
    [.350,.167,.117,.130],[.365,.103,.084,.088]], 
    [C.sage,C.glaze,C.glaze,C.glaze,C.glaze,C.ivory,C.glaze]);
  const mask=[[-.168,.277],[-.100,.308],[.094,.310],[.171,.280],[.187,.214],
    [.173,.154],[.099,.081],[.054,.053],[-.060,.055],[-.119,.086],[-.178,.156],[-.187,.218]];
  plate(f,mask,.132,.169,C.olive,{wall:C.gasket,rim:C.ivory,bevel:.08});
  const window=[[-.156,.260],[-.091,.283],[.088,.286],[.157,.258],[.168,.213],
    [.149,.158],[.082,.094],[.048,.076],[-.055,.077],[-.081,.091],[-.151,.157],[-.168,.215]];
  plate(f,window,.160,.179,C.visor,{rim:C.iron,wall:C.gasket,bevel:.053});
  // The mask has two subtly folded cheeks and a brushed central bridge.
  for(const s of [-1,1]){
    plate(f,[[s*.011,.209],[s*.130,.224],[s*.151,.194],[s*.094,.129],[s*.042,.089],[s*.01,.092]],
      .175,.182,C.glass,{rim:C.visor,bevel:.08});
    pipe(f,[point(s*.212,.153,.052),point(s*.204,.111,.068),point(s*.180,.089,.088)],.003,C.sage,5);
    washer(f,point(s*.205,.195,-.024),point(s,0,0),.078,.026,{base:C.gasket,rim:C.sage,core:C.glaze});
    washer(f,point(s*.231,.195,-.024),point(s,0,0),.030,.006,{base:C.olive,rim:C.brass,core:C.iron});
    f.stem(point(s*.237,.189,-.036),point(s*.237,.199,-.013),.0026,.0026,C.ironLight,5);
    rivet(f,s*.171,.266,.161,.0045);
  }
  plate(f,[[-.010,.249],[.012,.248],[.023,.173],[.005,.159],[-.022,.173]],.181,.189,C.olive,{rim:C.ironLight,bevel:.18});
  const brow=[[-.178,.273],[-.133,.313],[-.042,.326],[.082,.325],[.154,.309],[.181,.275],
    [.128,.278],[.060,.292],[-.072,.290],[-.134,.274]];
  const forehead=plate(f,brow,.126,.165,C.glaze,{rim:C.ivory,bevel:.06});
  for(const [x,y,w,rot] of [[-.111,.298,.013,.24],[.119,.294,.009,-.26],[-.151,.143,.009,.7],[.099,.098,.010,.4]]){
    chip(f,x,y,.168,w,rot);
  }
  // The rear service hatch sweeps under the crown instead of ending in a box.
  hull(f,[[.100,.107,.006,.012,0,-.149],[.117,.138,.010,.019,0,-.155],
    [.192,.145,.015,.017,0,-.158],[.220,.119,.014,.011,0,-.156]], [C.sage,C.olive,C.glaze]);
  for(let j=0;j<3;j++){
    const y=.128+j*.019,w=.064+j*.005;
    f.stem(point(-w,y,-.175),point(w,y,-.175),.0038,.004,C.gasket,6);
  }
  for(const s of [-1,1])washer(f,point(s*.115,.180,-.168),point(0,0,-1),.008,.007,{rim:C.bronze});
  const surface=(x,z)=>upperSurface(crown,x,z,.329);
  islandMoss(f,-.103,.351,.027,.100,.095,707,surface);
  const faceDepth=(x,y)=>Math.max(frontSurface(crown,x,y,.109),frontSurface(forehead,x,y,.109));
  mossCascade(f,[[-.083,.344],[-.103,.329],[-.121,.315],[-.133,.294],[-.149,.277]],.017,715,faceDepth);
  for(let rail=0;rail<2;rail++){
    const outline=[[-.067,.041],[-.090,.085],[-.122,.107],[-.150,.098],[-.161,.074]];
    const points=outline.map(([x,z])=>point(x-rail*.008,surface(x-rail*.008,z)+.005,z));
    pipe(f,points,.0026,rail?C.moss:C.mossDark,5);
    for(let i=1;i<points.length;i++)f.leaf(points[i],2.1+i*.55+rail,.022,.0065,-.007,i%2?C.moss:C.mossLight);
  }
  for(const s of [-1,1]){
    const edge=[[-.104,.343,-.130],[-.162,.314,-.124],[-.194,.274,-.100],[-.217,.219,-.053]];
    pipe(f,edge.map(([x,y,z])=>point(s*x,y,z)),.0024,C.sage,5);
  }
  pipe(f,[point(-.125,.352,.043),point(-.141,.340,.077),point(-.144,.323,.093),point(-.155,.307,.106),point(-.161,.289,.117)],.0029,C.mossDark,5);
  for(let i=0;i<3;i++)f.leaf(point(-.143-i*.006,.328-i*.014,.090+i*.011),-2.4,.017-i*.002,.005,-.011,C.moss);
}

export function capSprout(f){
  f.stem(point(-.095,.351,-.024),point(-.081,.413,-.037),.0076,.0037,C.mossDark,7);
  f.leaf(point(-.087,.385,-.032),-2.62,.101,.027,.041,C.moss,{arch:.32,curl:.015});
  f.leaf(point(-.081,.405,-.037),.38,.093,.032,.037,'#99ac69',{arch:.29,curl:-.011});
}

export function eyeGlass(f){
  for(const s of [-1,1]){
    const outer=[[s*.045,.004],[s*.067,.011],[s*.126,.013],[s*.123,-.007],[s*.070,-.012],[s*.046,-.011]];
    plate(f,outer,-.002,.001,C.iron,{rim:C.gasket,bevel:.07});
    const slit=[[s*.052,.003],[s*.071,.007],[s*.119,.008],[s*.117,-.004],[s*.070,-.009],[s*.053,-.007]];
    plate(f,slit,.001,.003,'#d7dfaf',{rim:'#bcceab',bevel:.04});
    f.stem(point(s*.068,.005,.0035),point(s*.107,.007,.0035),.0015,.0011,'#fff0a4',5);
  }
}
