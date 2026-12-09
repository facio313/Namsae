import {hull,washer} from './gardener-surface.js';
import {P,cord,line,profile,fittedPlate} from './keeper-form.js';

const rubber='#34463e',wood='#947453',woodEdge='#b5996e',iron='#66766b';

function axle(f,side,radius){
  f.oval(P(0,0,0),P(radius,radius*.87,radius*.91),rubber);
  f.coat(2,()=>washer(f,P(side*radius*.52,0,0),P(side,0,0),radius*.53,radius*.53));
}
function woodenLink(f,length,radius,side){
  line(f,P(0,-.015,0),P(side*.004,-length,0),radius,wood,radius*.67,10);
  line(f,P(-side*radius*.65,-.03,radius*.52),P(-side*radius*.49,-length+.012,radius*.40),radius*.12,woodEdge,radius*.08,5);
}

function shoe(f,c,side,region){
  const w=region==='coast'?.079:region==='highland'?.096:.088;
  const front=region==='highland'?.168:.154,heel=.080,h=c.sole;
  const tread='#424d43',welting=region==='coast'?'#799889':'#a1926a';
  hull(f,[[-h,w*.96,front*.97,heel*.97],[-h+.010,w,front,heel],[-h+.023,w,front,heel]],[tread,'#536051']);
  f.coat(4,()=>hull(f,[[-h+.022,w*.99,front,heel],[-h+.031,w,front,heel],[-h+.040,w*.96,front*.98,heel*.94],
    [-h+.064,w*.84,front*.88,heel*.84],[-h+.095,w*.65,front*.33,heel*.64]], [welting,c.boot,c.boot,c.boot]));
  if(region==='coast'){
    f.coat(1,()=>hull(f,[[-h+.032,w*.93,front*.98,.010,0,.001],[-h+.051,w*.87,front*.96,.004],
      [-h+.065,w*.73,front*.85,.001]], ['#5c7c71','#749789']));
    for(let j=0;j<3;j++)cord(f,[[-w*.69,-h+.065,.069+j*.012],[0,-h+.073,.077+j*.012],[w*.69,-h+.065,.069+j*.012]],.0026,'#859e8e',5);
  }else{
    const warm=region==='meadow'?'#b59d70':'#928775';
    cord(f,[[-w*.81,-h+.048,.084],[-w*.49,-h+.065,.105],[0,-h+.070,.110],[w*.49,-h+.065,.105],[w*.81,-h+.048,.084]],.0042,warm);
    for(let j=0;j<3;j++){
      const z=.035+j*.013;
      cord(f,[[-.044,-h+.071,z],[.002,-h+.085,z+.009],[.042,-h+.070,z]],.0031,'#b8a783',5);
    }
  }
  const latchX=side*(w*.84);
  line(f,P(latchX,-h+.044,-.018),P(latchX,-h+.068,.007),.0049,iron);
}

function glove(f,c,side,region,loaded){
  const color=region==='coast'?'#71988a':region==='meadow'?'#aa895d':'#947253';
  const trim=region==='coast'?'#53796d':'#79634e';
  f.coat(4,()=>hull(f,[[-.041,.042,.034,.032,0,.006],[-.020,.050,.043,.039],[.008,.046,.040,.035],
    [.026,.034,.032,.026]],[trim,color,color]));
  // The handle passes across the closed grip. On the greeting hand the
  // articulated phalanges are open; their silhouette separates at the tips.
  for(let k=0;k<3;k++){
    const x=(k-1)*.027,sag=k===1?.010:0;
    const a=P(x,-.028,.012),b=P(x*1.06,-.062-sag,.027),d=P(x*.91,-.076-sag,loaded?.050:.030);
    line(f,a,b,.014,color,.012,7);f.rock(b,P(.012,.013,.012),trim,true);
    line(f,b,d,.012,color,.009,7);
    if(loaded)line(f,d,P(x*.84,-.064-sag,.059),.009,trim,.007,6);
  }
  const a=P(-side*.036,-.012,.013),b=P(-side*.058,-.033,.031);
  line(f,a,b,.018,color,.014,7);
  line(f,b,P(-side*(loaded?.032:.049),-.052,.057),.014,trim,.010,7);
}

export function dressLimbs(parts,c,region){
  for(let k=0;k<2;k++){
    const side=k?1:-1,{thigh,shin,foot}=parts.legs[k],{upper,lower,hand}=parts.arms[k];
    const loaded=region==='coast'?k===0:k===1;
    axle(thigh,side,.073);woodenLink(thigh,c.thigh,.059,side);
    const limbColor=region==='coast'?'#a8baad':c.clay;
    thigh.coat(1,()=>hull(thigh,[[-c.thigh+.038,.049,.054,.047],[-c.thigh+.064,.073,.072,.057],
      [-.061,.083,.074,.065],[-.024,.065,.060,.050]], [c.shade,limbColor,c.shade]));
    axle(shin,side,.061);woodenLink(shin,c.shin,.046,side);
    if(region==='coast'){
      shin.coat(4,()=>profile(shin,P(0,0,0),[[-c.shin+.011,.056,.060],[-c.shin+.066,.065,.066],
        [-.092,.078,.074],[-.067,.084,.077],[-.053,.084,.077],[-.040,.074,.069]],
        [c.boot,'#567a70',c.boot,c.trim,'#92a996','#799187'],16));
      for(let n=0;n<3;n++)cord(shin,[[side*.059,-.119-n*.030,-.036],[side*.071,-.126-n*.028,-.005],
        [side*.065,-.125-n*.025,.026]],.0034,'#78958a',5);
    }else{
      shin.coat(1,()=>hull(shin,[[-c.shin+.026,.049,.046,.041,0,.003],[-c.shin+.054,.060,.067,.044,0,.005],
        [-c.shin*.36,.066,.073,.048,0,.004],[-.041,.053,.047,.037]], [c.boot,c.shade,c.clay]));
      for(let j=0;j<2;j++)profile(shin,P(0,0,0),[[-c.shin*(.69-.32*j),.061+j*.003,.064+j*.005],
        [-c.shin*(.69-.32*j)+.015,.062+j*.003,.067+j*.005]],region==='highland'?'#89795d':'#a58d64',15);
    }
    shoe(foot,c,side,region);
    axle(upper,side,.066);woodenLink(upper,c.upper,.047,side);
    const shoulder=region==='coast'?c.cloth:region==='highland'?'#868a74':c.clay;
    if(region==='meadow'){
      upper.coat(1,()=>{
        const shell=hull(upper,[[-.142,.056,.058,.051,side*.006],[-.108,.079,.078,.064,side*.010],
          [-.035,.093,.091,.079,side*.007],[.021,.080,.078,.065],[.046,.063,.061,.054],[.070,.036,.035,.032,-side*.008]],
          [c.trim,shoulder,shoulder,'#dfcba2',c.shade]);
        fittedPlate(upper,shell,[[side*.006,.013],[side*.053,-.004],[side*.064,-.059],[side*.041,-.091],
          [-side*.014,-.079],[-side*.039,-.038]],'#dcc69c',{rim:'#e9d5ae',thickness:.0055});
      });
    }else{
      const outer=region==='coast'?'#64948a':'#959380',inner=region==='coast'?'#42766e':'#6e7762';
      upper.coat(4,()=>{
        profile(upper,P(0,0,0),[[-.145,.047,.052],[-.129,.067,.065],[-.108,.078,.074],
          [-.072,.088,.079],[-.026,.091,.082],[.010,.084,.076],[.039,.066,.061],[.063,.042,.042],[.071,.004,.004]],
          [inner,outer,shoulder,shoulder,outer,shoulder,shoulder,outer,outer],18,(p,a,j)=>{
            p.x+=side*(j<6?.011:0);p.y+=.006*Math.cos(a+.66)*Math.sin(Math.PI*j/8);
          });
        profile(upper,P(side*.008,0,0),[[-.143,.056,.058],[-.133,.069,.067],[-.122,.074,.071],[-.112,.076,.072]],
          region==='coast'?['#77998b','#9aaf98','#8ca998','#6e9487']:['#767d65','#beb898','#aeaa8c','#838770'],18);
        for(let j=0;j<4;j++){
          const z=(j-1.5)*.020;
          line(upper,P(side*.082,-.092,z),P(side*.087,-.064,z+.004),.0022,outer,.0017,4);
        }
      });
    }
    axle(lower,side,.052);woodenLink(lower,c.lower,.042,side);
    lower.coat(region==='coast'?4:1,()=>hull(lower,[[-c.lower+.024,.041,.041,.039],[-c.lower+.057,.058,.057,.047],
      [-.065,.061,.065,.052],[-.040,.048,.050,.044]],[c.trim,region==='coast'?c.cloth:c.shade,c.clay]));
    glove(hand,c,side,region,loaded);
  }
}
