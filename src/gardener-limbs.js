import {point} from './model-form.js';
import {finish as C,chip,hull,upperSurface,frontSurface,pipe,plate,washer} from './gardener-surface.js';
import {islandMoss,mossCascade,shoulderFern} from './gardener-moss.js';

function bearing(f,x,y,z,r,s){
  washer(f,point(x,y,z),point(s,0,0),r,.014,{base:C.gasket,rim:C.ironLight,core:C.bronze});
}

export function upperArm(f,s){
  f.stem(point(0,-.042,0),point(s*.011,-.188,.003),.050,.037,C.iron,10);
  hull(f,[[-.119,.041,.044,.045,s*.017],[-.110,.064,.064,.062,s*.017],[-.089,.091,.085,.086,s*.018],
    [-.062,.108,.100,.100,s*.018],[-.042,.109,.102,.102,s*.017]],
    [C.iron,C.ironLight,C.iron,C.gasket]);
  hull(f,[[-.174,.049,.047,.046,s*.009],[-.155,.064,.062,.054,s*.008],
    [-.063,.071,.072,.058],[-.037,.059,.059,.052]], [C.sage,C.glaze,C.olive]);
  pipe(f,[point(s*.052,-.073,-.041),point(s*.057,-.127,-.049),point(s*.034,-.184,-.036)],.0065,C.bronze);
}
export function shoulderShell(f,s){
  f.stem(point(-s*.076,.005,.001),point(s*.074,.005,.001),.066,.073,C.gasket,12);
  // The overlap between the shoulder bell and its pauldron is a wide gasket,
  // not two nearly coincident painted shells.
  const bell=hull(f,[[-.086,.085,.083,.085,s*.021],[-.070,.121,.106,.110,s*.023],
    [-.041,.141,.119,.125,s*.022],[.053,.145,.123,.126,s*.022],
    [.103,.121,.102,.104,s*.018],[.121,.080,.069,.072,s*.017]],
    [C.gasket,C.iron,C.glaze,C.glaze,C.ivory]);
  const cover=hull(f,[[.095,.113,.095,.091,s*.020],[.109,.117,.102,.093,s*.020],
    [.123,.089,.073,.071,s*.018]], [C.olive,C.glaze]);
  const flank=[[s*.030,.090],[s*.088,.073],[s*.111,.046],
    [s*.103,-.012],[s*.062,-.037],[-s*.044,-.030],[-s*.067,.010],[-s*.046,.064]];
  const frontShell=plate(f,flank,.115,.141,C.glaze,{rim:C.olive,wall:C.sage,bevel:.065});
  pipe(f,[point(-s*.038,-.018,.142),point(s*.058,-.025,.142),point(s*.090,-.009,.142)],.0015,C.sage,5);
  bearing(f,s*.154,.003,-.011,.035,s);
  chip(f,s*.084,.035,.142,.013,-s*.42);
  chip(f,-s*.030,-.011,.142,.009,-s*.32);
  chip(f,s*.058,.063,.142,.005,s*.18);
  const surface=(x,z)=>upperSurface(cover,x,z,upperSurface(bell,x,z,.102));
  islandMoss(f,s*.036,.123,s<0?.013:-.006,s<0?.122:.088,s<0?.094:.062,s<0?811:473,surface);
  const depth=(x,y)=>Math.max(frontSurface(bell,x,y,.081),frontSurface(cover,x,y,.081),frontSurface(frontShell,x,y,.081));
  const size=s<0?.030:.015;
  mossCascade(f,[[s*.047,.116],[s*.062,.101],[s*.069,.090],[s*.075,.071],[s*.064,.045]],size,s<0?713:425,depth);
  mossCascade(f,[[s*.015,.118],[s*.007,.105],[s*.011,.092],[s*.002,.078]],size*.64,s<0?83:925,depth);
  if(s<0){
    shoulderFern(f,point(-.083,surface(-.083,.020)+.003,.020));
    pipe(f,[point(-.045,.129,-.061),point(-.077,.105,-.084),point(-.084,.074,-.104),point(-.107,.046,-.093)],.0025,C.mossDark,5);
    f.leaf(point(-.082,.091,-.096),-1.7,.024,.008,-.014,C.moss);
  }
}

export function lowerArm(f,s){
  f.stem(point(-s*.055,0,0),point(s*.055,0,0),.051,.053,C.gasket,12);
  bearing(f,s*.052,0,0,.039,s);
  hull(f,[[-.159,.044,.046,.042,0,.006],[-.143,.059,.064,.050,0,.007],
    [-.085,.069,.072,.061,0,.008],[-.035,.061,.065,.060,0,.004],
    [-.018,.044,.050,.049]], [C.sage,C.olive,C.glaze,C.sage]);
  const guard=[[-.042,-.139],[-.057,-.078],[-.035,-.039],[.027,-.032],[.052,-.052],[.046,-.101],[.021,-.149]];
  plate(f,guard,.052,.076,C.glaze,{rim:C.ivory,wall:C.olive,bevel:.095});
  chip(f,-s*.020,-.129,.076,.008,s*.61);
  for(let j=0;j<2;j++){
    const y=-.059-j*.022;
    f.stem(point(-s*.045,y,.0765),point(-s*.026,y-.009,.0765),.0019,.0015,C.sage,5);
  }
  for(const side of [-1,1]){
    f.stem(point(side*.033,-.137,-.027),point(side*.027,-.187,-.012),.009,.007,side===s?C.bronze:C.ironLight,8);
  }
  f.stem(point(0,-.146,.003),point(0,-.187,.011),.034,.031,C.gasket,10);
  f.stem(point(0,-.169,.005),point(0,-.180,.009),.036,.034,C.ironLight,10);
  hull(f,[[-.230,.036,.037,.026,0,.021],[-.218,.044,.040,.028,0,.022],
    [-.186,.042,.031,.027,0,.016],[-.180,.032,.023,.020,0,.012]],[C.iron,C.sage,C.ironLight]);
  // Opposed thumb pad on the inward side of the handle.
  const x=-s*.040;
  pipe(f,[point(x,-.200,.028),point(x*1.28,-.209,.046),point(x*1.18,-.224,.058),point(x*.85,-.231,.064)],.011,C.iron,7);
  f.oval(point(x*.95,-.227,.061),point(.013,.011,.012),C.olive);
}

export function fingers(f,s){
  // Coordinates are local to the knuckle line. Three unequal flexible digits
  // hook around the tool's handle; a narrow gap separates every fingertip.
  for(let i=0;i<3;i++){
    const x=s*(i-1)*.022,l=i===0?.035:i===1?.042:.033;
    const a=point(x,0,0),b=point(x,-l*.53,.003),c=point(x,-l,.013),d=point(x,-l-.003,.026);
    f.stem(a,b,.011,.0105,C.iron,8);f.oval(b,point(.010,.011,.011),C.bronze);
    f.stem(b,c,.0105,.0092,C.ironLight,8);f.stem(c,d,.0094,.0078,C.iron,8);
    f.oval(c,point(.011,.009,.010),C.sage);
  }
}

export function thigh(f,s){
  f.stem(point(-s*.057,.010,0),point(s*.077,.010,0),.066,.064,C.gasket,12);
  f.stem(point(0,-.017,0),point(0,-.184,0),.044,.044,C.iron,12);
  hull(f,[[-.171,.052,.054,.051],[-.151,.069,.068,.059],[-.061,.077,.076,.067],[-.031,.063,.067,.056]],
    [C.sage,C.olive,C.glaze]);
  const cuisse=[[-.048,-.142],[-.058,-.070],[-.035,-.052],[.047,-.047],[.061,-.069],[.046,-.138],[.017,-.156]];
  plate(f,cuisse,.052,.077,C.glaze,{rim:C.ivory,bevel:.07});
  bearing(f,s*.074,.003,0,.043,s);
  pipe(f,[point(s*.046,-.055,-.044),point(s*.052,-.124,-.054),point(s*.033,-.186,-.033)],.007,C.ironLight);
}

export function shin(f,s){
  f.stem(point(-s*.056,.003,0),point(s*.060,.003,0),.057,.056,C.gasket,12);
  bearing(f,s*.058,.003,0,.039,s);
  hull(f,[[-.188,.045,.040,.044],[-.171,.059,.053,.060],[-.061,.071,.064,.061],[-.034,.066,.054,.055]],
    [C.sage,C.olive,C.sage]);
  const greave=[[-.045,-.156],[-.060,-.072],[-.060,-.010],[-.030,.015],[.034,.012],[.061,-.016],
    [.053,-.075],[.031,-.157],[.002,-.174]];
  plate(f,greave,.044,.076,C.glaze,{rim:C.ivory,wall:C.sage,bevel:.085});
  chip(f,-s*.026,-.128,.077,.013,-s*.46);
  f.stem(point(0,-.171,.001),point(0,-.213,0),.038,.036,C.gasket,10);
  pipe(f,[point(s*.042,-.062,-.046),point(s*.046,-.132,-.054),point(s*.035,-.185,-.041)],.008,C.bronze);
}

export const sole={height:-.1325,toe:.169,heel:-.075};
export function boot(f,s){
  const bottom=sole.height;
  hull(f,[[bottom,.081,sole.toe,-sole.heel],[-.125,.091,.168,.075],[-.106,.095,.164,.073],[-.098,.092,.154,.070]],
    [C.iron,C.gasket,C.sage]);
  hull(f,[[-.098,.089,.153,.066],[-.081,.091,.147,.065],[-.063,.088,.132,.061],
    [-.018,.062,.057,.054],[-.004,.045,.044,.043]],[C.olive,C.glaze,C.glaze,C.sage]);
  hull(f,[[-.021,.063,.061,.056],[-.012,.065,.061,.057],[.002,.052,.049,.048]],
    [C.sage,C.iron]);
  const x=s*.087;
  pipe(f,[point(x,-.088,.073),point(x,-.080,.040),point(s*.080,-.065,.010)],.0032,C.ironLight,5);
  for(let i=0;i<4;i++){
    const z=.069-i*.036;
    f.stem(point(s*.093,-.115,z),point(s*.093,-.119,z-.010),.003,.003,'#697367',5);
  }
  washer(f,point(s*.056,-.015,-.008),point(s,0,0),.014,.005,{base:C.sage,rim:C.bronze,core:C.iron});
}
