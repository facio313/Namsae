import {hull,plate} from './gardener-surface.js';
import {P,TAU,cord,line,profile,optic,frontSurface,fittedPlate,iris,fastener,quad,strip} from './keeper-form.js';

const clay='#c8d8c7',ivory='#dce4ce',sea='#488a89',deep='#356e75';
const linen='#d0c7a6',rope='#a69571',pearl='#e9d2b9';

function tideFace(head,eyes,scarf){
  head.coat(1,()=>{
    const shell=hull(head,[[.003,.080,.098,.089],[.031,.117,.120,.105],[.088,.151,.146,.120],[.178,.168,.152,.139],
      [.244,.166,.150,.138],[.297,.136,.128,.120],[.336,.094,.088,.076]],['#93ab9c',clay,ivory,clay,'#d4dfc9','#a5bcac']);
    for(const s of[-1,1]){
      fittedPlate(head,shell,[[s*.113,.149],[s*.145,.155],[s*.151,.125],[s*.119,.104],[s*.083,.111],[s*.093,.130]],
        '#abc5b5',{rim:'#c8d8be',lift:.003,thickness:.006});
      const points=[[s*.092,.128],[s*.111,.138],[s*.128,.135],[s*.143,.131]];
      cord(head,points.map(([x,y])=>[x,y,frontSurface(shell,x,y)+.010]),.0034,'#5a9492');
      fastener(head,s*.139,.120,frontSurface(shell,s*.139,.120)+.009,.0049);
    }
    plate(head,[[-.024,.131],[.007,.143],[.025,.122],[.012,.103],[-.020,.107]],.143,.162,'#b6c6ae',{rim:ivory});
    plate(head,[[-.053,.085],[-.031,.094],[.039,.094],[.057,.079],[.035,.062],[-.033,.064]],.130,.144,'#a4b7a4',{rim:'#c6d4bc'});
    for(let i=-1;i<=1;i++)line(head,P(i*.016-.003,.084,.146),P(i*.016+.003,.072,.146),.0022,'#66897e',.0022,5);
  });
  // The tidal-garden keeper's optical range finder has its own two nested
  // barrels; her other eye sits flush in the glaze like a polished pebble.
  optic(head,-.069,.186,.138,.044,.047,'#7e9e91');
  head.coat(2,()=>{
    const a=P(.068,.180,.124),b=P(.069,.180,.158),c=P(.072,.180,.170);
    line(head,a,b,.060,'#889784',.060,20);line(head,b,c,.056,'#b5aa80',.053,20);
  });
  optic(head,.072,.180,.159,.048,.042,'#b5b086');
  iris(eyes,-.069,.007,.178,.025,.027,'#b7e7d7');
  iris(eyes,.072,.001,.198,.032,.023,'#b4e4db');
  head.coat(4,()=>{
    const cap=profile(head,P(-.004,0,0),[[.225,.170,.158],[.239,.181,.166],[.255,.185,.169],[.279,.186,.171],
      [.310,.183,.167,-.002],[.345,.164,.147,-.018],[.377,.131,.121,-.039],[.403,.088,.081,-.068],
      [.410,.042,.034,-.099],[.405,.003,.004,-.110]],['#396e75','#538e8b','#73a399','#488789',sea,'#4b8e8b',
      '#55968f','#639a94','#568c89'],26,(p,a,j)=>{
        const cu=Math.cos(a),sv=Math.sin(a),round=j<5?.68:1;
        if(Math.abs(cu)>.001)p.x*=Math.abs(cu)**(round-1)*1.04;
        if(Math.abs(sv)>.001)p.z*=Math.abs(sv)**(round-1)*1.06;
        p.y+=.012*Math.cos(a-.65)*(j<4?1:.40);
        p.z+=.004*Math.sin(a*4+j*.38)*Math.sin(Math.PI*j/9);
      });
    for(let k=0;k<3;k++){
      const y=.241+k*.015;
      const pts=[[-.154,y+.002],[-.115,y+.012],[-.055,y+.019],[.012,y+.021],[.077,y+.019],[.128,y+.011],[.154,y+.003]];
      cord(head,pts.map(([x,y])=>[x,y,frontSurface(cap,x,y)+.0014]),.0025,'#89afa4',5);
    }
    head.rock(P(-.158,.279,-.103),P(.056,.045,.047),'#4c8581',true);
  });
  // The scarf bone pivots at the knot, with the first row exactly on it.
  scarf.coat(4,()=>{
    strip(scarf,[[[-.009,.003,-.004],[.019,-.001,.005]],[[-.038,-.059,-.029],[.040,-.048,-.033]],
      [[-.059,-.139,-.015],[.012,-.141,-.048]],[[-.084,-.214,.022],[-.046,-.199,-.018]],
      [[-.078,-.219,.021],[-.083,-.216,.020]]],['#4c8380','#68a29b','#4f8b88','#679c94']);
    strip(scarf,[[[-.006,-.001,-.012],[.015,.014,-.009]],[[-.034,.004,-.033],[-.002,.018,-.069]],
      [[-.033,-.043,-.082],[-.006,-.021,-.114]],[[-.026,-.072,-.136],[-.018,-.079,-.129]]],
      ['#70a297','#5e948b','#76a59a']);
    cord(scarf,[[-.030,-.067,-.029],[-.045,-.138,-.023],[-.077,-.205,.013]],.0027,'#a6bfa9',5);
  });
}

function oilskin(body){
  body.coat(4,()=>{
    const shell=profile(body,P(0,0,0),[[-.069,.147,.124],[-.051,.160,.134],[.033,.172,.143],[.125,.170,.145],
      [.258,.174,.147],[.363,.186,.148],[.433,.165,.132],[.483,.120,.105],[.515,.082,.076]],
      [deep,'#59887f','#6d9a8e','#64968e','#669b93','#78a39b','#84aea0','#a4bfae','#819f92'],
      24,(p,a,j)=>{const fold=.004*Math.cos(a*6+.6)*Math.sin(Math.PI*j/8);p.x+=fold*Math.cos(a);p.z+=fold*Math.sin(a);});
    const flap=[[-.074,.455],[-.037,.443],[-.044,.357],[-.027,.245],[-.006,.093],[.008,-.036],[-.136,-.038],
      [-.150,.105],[-.151,.238],[-.146,.370]];
    fittedPlate(body,shell,flap,'#79a397',{lift:.002,thickness:.004,rim:'#8eaea0',bevel:.012});
    const edge=[[-.037,.443],[-.044,.357],[-.027,.245],[-.006,.093],[.008,-.036]];
    cord(body,edge.map(([x,y])=>[x,y,frontSurface(shell,x,y)+.008]),.0028,'#acbeac');
    for(let j=0;j<3;j++){
      const x=-.038+j*.009,y=.320-j*.118;
      fastener(body,x,y,frontSurface(shell,x,y)+.008,.0075,'#a4ad90');
    }
    for(const s of[-1,1]){
      const collar=[[s*.044,.478],[s*.088,.462],[s*.140,.414],[s*.135,.388],[s*.083,.397],[s*.044,.370],[s*.044,.437]];
      fittedPlate(body,shell,collar,'#a7c1ae',{rim:'#b6cbb5',lift:.003,thickness:.007,bevel:.04});
    }
    for(const s of[-1,1]){
      cord(body,[[s*.086,.207,.135],[s*.101,.217,.127],[s*.112,.212,.120],[s*.133,.216,.106]],.0032,'#d4d6b5',5);
    }
  });
  body.coat(4,()=>{
    const path=[[-.108,.447,.087],[-.083,.385,.143],[-.033,.300,.165],[.033,.204,.164],[.103,.104,.134],[.161,.054,.079]];
    strip(body,path.map(([x,y,z])=>[[x-.020,y+.003,z+.002],[x+.019,y-.015,z+.008]]),'#92785c');
    cord(body,[[-.121,.444,.090],[-.102,.383,.145],[-.053,.302,.166],[.015,.210,.167],[.085,.109,.138]],.0023,'#c8ac85',5);
    strip(body,[[[-.127,.456,.080],[-.093,.444,.098]],[[-.133,.483,-.014],[-.101,.481,-.004]],
      [[-.089,.403,-.127],[-.055,.415,-.146]],[[.051,.218,-.153],[.089,.232,-.139]],[[.157,.058,-.083],[.170,.086,-.060]]],'#8d775c');
  });
}

function satchel(f){
  f.coat(4,()=>{
    hull(f,[[-.100,.060,.057,.064],[-.084,.089,.078,.083],[-.026,.098,.083,.091],[.060,.095,.075,.079],
      [.098,.083,.066,.067],[.111,.061,.047,.053]],['#927e60','#ac9671','#b5a079','#b8a47e','#c9b78e']);
    plate(f,[[-.085,.078],[.067,.086],[.094,.062],[.087,.018],[.040,-.006],[-.021,-.013],[-.078,.005]],
      .066,.087,'#cbbb96',{rim:linen,bevel:.045});
    for(let j=0;j<6;j++)line(f,P(-.060+j*.022,-.002+Math.abs(j-2)*.004,.088),P(-.050+j*.022,-.000+Math.abs(j-2)*.004,.088),.0018,'#8d8269',.0018,4);
    for(let j=0;j<3;j++)cord(f,[[-.087,-.004-j*.023,.042],[-.091,-.017-j*.020,.069],[-.059,-.027-j*.020,.083]],.0028,'#a49073');
    fastener(f,.018,.008,.089,.010);
  });
  // A coiled line and ceramic net gauge are reachable from the outer pocket.
  for(let j=0;j<3;j++){
    const loop=[];
    for(let i=0;i<=14;i++){const a=i*TAU/14;loop.push([.082+.027*Math.cos(a),.006+.031*j+.023*Math.sin(a),.016+.011*Math.cos(a)]);}
    cord(f,loop,.0040,rope,5);
  }
  line(f,P(-.055,.067,0),P(-.066,.163,-.010),.010,'#a9b7a4',.008);
  cord(f,[[-.076,.155,-.010],[-.066,.176,-.011],[-.054,.157,-.010]],.004,'#b5c1aa');
}

function shellScoop(hand){
  const p=P(0,-.065,.123),n=14,rows=5;
  hand.coat(4,()=>line(hand,P(-.014,-.056,-.052),p,.013,'#a88d66',.011,10));
  // A deep, fluted shell. Each strip has an inner surface, rounded rim
  // and an outer surface, so its working bowl is visible from any azimuth.
  const at=(k,j,outer)=>{
    const u=k/n,t=j/rows,a=(u-.5)*2.32;
    const l=.120*t*(.96+.033*Math.cos(k*Math.PI));
    const flute=(.0038+.0030*t)*Math.cos(k*Math.PI)*t;
    return P(p.x+l*Math.sin(a)*1.08,p.y+.046*t*t+.010*Math.abs(Math.sin(a))*t+flute-(outer?.006+.009*Math.sin(t*Math.PI):0),p.z+l*Math.cos(a));
  };
  hand.coat(1,()=>{
    for(let k=0;k<n;k++)for(let j=1;j<=rows;j++){
      const a=at(k,j-1,false),b=at(k+1,j-1,false),c=at(k+1,j,false),d=at(k,j,false);
      quad(hand,a,b,c,d,k%2?'#f0d9c4':pearl);
      quad(hand,at(k,j-1,true),at(k,j,true),at(k+1,j,true),at(k+1,j-1,true),k%2?'#cda58f':'#e0bca2');
      if(j===rows)quad(hand,d,c,at(k+1,j,true),at(k,j,true),'#d5ad98');
    }
  });
  for(let k=0;k<=n;k+=2){
    let old=at(k,1,true);for(let j=2;j<=rows;j++){const next=at(k,j,true);line(hand,old,next,.0018,'#b8917e',.0012,5);old=next;}
  }
  hand.coat(2,()=>line(hand,P(-.001,-.065,.106),P(0,-.065,.129),.018,'#a5a081',.016,10));
}

export function dressCoast({body,head,eyes,arms,gear,scarf}){
  tideFace(head,eyes,scarf);oilskin(body);satchel(gear);shellScoop(arms[0].hand);
}
