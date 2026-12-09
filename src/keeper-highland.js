import {hull,plate} from './gardener-surface.js';
import {P,TAU,cord,line,profile,ring,quad,radialStitch} from './keeper-form.js';

const pine='#576e55',wool='#878772',oat='#c3bda0',oak='#907759';

function alpineFace(head,eyes){
  head.coat(1,()=>hull(head,[[0,.096,.096,.089],[.026,.148,.122,.115],[.085,.173,.147,.136],
    [.155,.192,.155,.148],[.223,.191,.156,.149],[.291,.169,.144,.133],[.330,.094,.086,.082]],
    ['#9f957e','#b9ab91','#c9bda0','#c1b59b','#b7ad92','#9d967e']));
  for(const s of[-1,1]){
    const panel=(w,h,z,color,chip=.2)=>{
      const x=s*.077,y=.168;
      plate(head,[[x-w,y+h*.48],[x-w*.73,y+h],[x+w*.77,y+h],[x+w,y+h*.42],[x+w,y-h*.67],
        [x+w*.73,y-h],[x-w*.65,y-h],[x-w,y-h*.52]],z-.017,z,color,{rim:color,bevel:chip});
    };
    head.coat(2,()=>panel(.060,.049,.163,'#a18a61',.11));
    head.coat(3,()=>panel(.049,.039,.171,'#31443b',.05));
    eyes.coat(5,()=>plate(eyes,[[s*.077-.027,-.009],[s*.077-.025,.013],[s*.077+.023,.014],
      [s*.077+.029,-.005],[s*.077+.013,-.013]],.172,.178,'#e7c887',{rim:'#ecd39c'}));
    head.coat(1,()=>plate(head,[[s*.030,.213],[s*.063,.237],[s*.154,.223,-.017],[s*.147,.207,-.013],
      [s*.078,.217],[s*.038,.206]],.142,.170,'#a4977a',{rim:'#c1b091'}));
    head.coat(1,()=>plate(head,[[s*.033,.102],[s*.097,.119],[s*.154,.119,-.012],[s*.145,.088,-.010],
      [s*.100,.069],[s*.064,.074]],.138,.152,'#ab9e85',{rim:'#c5b595'}));
    for(let j=0;j<2;j++)cord(head,[[s*(.092+.018*j),.106-j*.008,.153],[s*(.112+.017*j),.102-j*.008,.151]],.0025,'#99866c');
  }
  head.coat(1,()=>plate(head,[[-.024,.169],[.005,.185],[.021,.161],[.025,.130],[-.002,.119],[-.024,.136]],
    .148,.180,'#af9c7d',{rim:'#c3ad88'}));
  plate(head,[[-.071,.055],[-.037,.069],[.004,.064],[.039,.072],[.069,.061],[.044,.048],[0,.042],[-.046,.045]],
    .127,.140,'#9f947c',{rim:'#afa185'});
  for(let k=0;k<4;k++)line(head,P(-.026+k*.017,.058,.142),P(-.023+k*.017,.050,.142),.0020,'#766f5b',.0020,4);
}
function alpineCap(head){
  head.coat(4,()=>{
    profile(head,P(0,0,0),[[.237,.186,.151],[.249,.204,.168],[.263,.211,.175],[.304,.209,.175],[.321,.199,.168],
      [.351,.190,.162,.004,-.004],[.397,.161,.138,.013,-.011],[.434,.128,.111,.034,-.018],
      [.459,.082,.071,.058,-.030],[.478,.038,.033,.081,-.038],[.477,.003,.004,.099,-.042]],
      ['#465c4c','#536b53','#688062','#6d8264','#586f55',pine,'#60785b','#6a8061','#708467','#75866b'],
      26,(p,a,j)=>{p.y+=.010*Math.cos(a+.43)*(j<5?1:.3);});
    for(let k=0;k<45;k++){
      const a=k*TAU/45,n=a+.021,b=a-.020,y=.260+.010*Math.cos(a+.43);
      const p=P(.210*Math.cos(b),y,.176*Math.sin(b)),q=P(.213*Math.cos(n),y+.017,.177*Math.sin(n));
      const r=P(.208*Math.cos(b+.018),y+.040,.175*Math.sin(b+.018)),tint=k%3?'#8b997d':'#748a6e';
      radialStitch(head,p,q,.0027,tint);radialStitch(head,q,r,.0027,tint);
    }
    for(let k=0;k<6;k++){
      const a=k*TAU/6+.2;
      cord(head,[[.188*Math.cos(a),.331,.163*Math.sin(a)],[.010+.167*Math.cos(a),.390,.143*Math.sin(a)-.007],
        [.032+.132*Math.cos(a),.429,.115*Math.sin(a)-.018],[.062+.075*Math.cos(a),.461,.068*Math.sin(a)-.027]],
        .0027,'#87957b',5);
    }
    head.rock(P(.091,.477,-.038),P(.038,.025,.033),'#899278',true);
  });
  // A hand-cut brass fir pin tucks into the fold above the right temple.
  head.coat(2,()=>{
    const p=P(-.108,.289,.149);
    line(head,p,p.clone().add(P(.013,.051,-.006)),.003,'#bcaa74',.002);
    for(let j=0;j<3;j++)for(const s of[-1,1]){
      const b=p.clone().add(P(.004+j*.003,.014+j*.011,-j*.002));
      line(head,b,b.clone().add(P(s*(.014-j*.003),.008,-.001)),.0024,'#baad80',.0015,5);
    }
  });
}

function cloak(body){
  body.coat(4,()=>{
    profile(body,P(0,0,0),[[.007,.167,.135],[.074,.205,.155],[.270,.213,.169],[.413,.227,.153],
      [.503,.149,.112],[.555,.077,.073]],['#85725c','#a48b67','#b09471','#b5a38a','#bcad91','#8a8066'],19);
    // The outer halves overlap at the clasp and open at the hem. The apron,
    // three front toggles and each arm can actually be seen through the slit.
    const seg=36,rows=6;
    function at(i,j){
      const t=j/rows,u=i/seg,opening=-.026+.38*t*t+.012*Math.sin(t*Math.PI);
      const a=Math.PI*.50+opening+u*(TAU-2*opening);
      const fold=Math.cos(a*11+.70)*(.003+.010*t)+Math.cos(a*6-.20)*.006*t;
      const rx=[.141,.221,.265,.281,.287,.288,.273][j]+fold;
      const rz=[.125,.172,.207,.214,.225,.223,.223][j]+fold*.8;
      const h=[.522,.459,.399,.317,.235,.144,.080][j]+Math.pow(t,2.1)*(.052*Math.sin(a)+.026*Math.cos(a*3-.67));
      return P(Math.cos(a)*rx,h,Math.sin(a)*rz);
    }
    for(let k=0;k<seg;k++)for(let j=1;j<=rows;j++){
      const a=at(k,j-1),b=at(k+1,j-1),c=at(k+1,j),d=at(k,j);
      if(j<rows)quad(body,a,b,c,d,['#8d8d78','#878974','#838671','#8b8b75','#8f8d78','#878970'][k%6]);
      else{
        const m=d.clone().lerp(a,.48),n=c.clone().lerp(b,.48),v=d.clone().lerp(a,.25),w=c.clone().lerp(b,.25);
        quad(body,a,b,n,m,wool);quad(body,m,n,w,v,k%2?'#bdb898':'#b5b294');quad(body,v,w,c,d,'#747d66');
        if(k%2===0){
          const p=m.clone().lerp(v,.53),q=n.clone().lerp(w,.53);
          p.x*=1.004;p.z*=1.004;q.x*=1.004;q.z*=1.004;
          line(body,p,q,.0021,'#a6a78a',.0021,4);
        }
      }
    }
    for(const k of[0,seg])for(let j=1;j<=rows;j++)line(body,at(k,j-1),at(k,j),.0052,'#a9a78a');
    for(const j of[0,1,2]){
      const y=.365-.102*j,z=.175+.003*j;
      cord(body,[[-.040,y,z],[-.012,y-.006,z+.010],[.027,y+.002,z+.010]],.0035,'#826e55');
      line(body,P(-.011,y+.006,z+.012),P(.032,y-.003,z+.016),.0065,oat,.0058);
    }
    // Basket straps continue over the shoulders and join a mounted antler toggle.
    for(const s of[-1,1])cord(body,[[s*.078,.502,-.108],[s*.114,.512,-.005],[s*.118,.466,.115],
      [s*.086,.418,.170],[s*.035,.398,.205]],.011,'#876f50');
    line(body,P(-.032,.405,.204),P(.033,.406,.207),.011,'#baa474',.008);
  });
}

function backBasket(f){
  const center=P(0,-.105,0);
  f.coat(4,()=>{
    profile(f,center,[[-.060,.110,.070],[-.047,.126,.082],[.014,.137,.085],[.162,.156,.099],[.203,.163,.102],[.213,.156,.095]],
      ['#806d52','#9c8360','#ac966e','#b09b73','#baa67d','#7a6c51'],17);
    for(let j=0;j<10;j++){
      const t=j/9,rx=.124+t*.039,rz=.079+t*.024,loop=[];
      for(let k=0;k<=32;k++){
        const a=k*TAU/32,over=((k+j)%2?1:-1)*.002;
        loop.push([(rx+over)*Math.cos(a),-.147+j*.026,(rz+over)*Math.sin(a)]);
      }
      for(let k=1;k<loop.length;k++)radialStitch(f,P(...loop[k-1]),P(...loop[k]),.0042,j%3?'#b29b72':'#957f5d');
    }
    for(let j=0;j<16;j++){
      const a=j*TAU/16,curve=[];
      for(let k=0;k<=6;k++){const t=k/6;curve.push([(.123+t*.041)*Math.cos(a+.025*t),-.147+.245*t,(.080+t*.023)*Math.sin(a+.025*t)]);}
      for(let k=1;k<curve.length;k++)radialStitch(f,P(...curve[k-1]),P(...curve[k]),.0064,j%3?'#c1ac82':'#ae9770');
    }
    ring(f,P(0,.111,0),.161,.101,.0096,oak,20);
  });
  // Soil wraps, an alder cutting with alternate leaves and a nursery fir.
  f.rock(P(-.067,.101,.006),P(.071,.045,.059),'#716648',true);
  f.rock(P(.060,.100,-.002),P(.074,.047,.066),'#7e7150',true);
  const shoot=[[-.056,.103,.003],[-.065,.171,.025],[-.085,.244,.019],[-.098,.316,.008],[-.130,.387,.018],[-.143,.450,.020]];
  cord(f,shoot,.0076,'#897651',7);
  for(let j=1;j<shoot.length;j++){
    const p=P(...shoot[j]),s=j%2?1:-1,twig=p.clone().add(P(s*.030,.026,-.014));
    line(f,p,twig,.0039,'#999067',.0022,5);
    f.leaf(twig,s<0?2.86:.18,.060+(j%2)*.018,.020,.022,j%2?'#7c9b69':'#91a873',{curl:s*.010});
    f.leaf(twig,s<0?3.62:5.70,.050,.015,.010,'#819c66',{curl:-s*.008});
  }
  const base=P(.058,.102,-.007),tip=P(.111,.429,-.067);
  line(f,base,tip,.007,'#74694b',.0034,7);
  for(let level=0;level<4;level++)for(let k=0;k<5;k++){
    const a=k*TAU/5+level*1.82,b=base.clone().lerp(tip,.28+level*.155),len=.083-level*.013;
    const end=b.clone().add(P(len*Math.cos(a),.018+level*.002,len*Math.sin(a)));
    line(f,b,end,.0031,'#7b7655',.0014,5);
    for(let m=0;m<3;m++){
      const node=b.clone().lerp(end,.24+m*.29);
      for(const s of[-1,1])f.leaf(node,a+s*.78,.034-.005*m,.0055,.013,s<0?'#607f5c':'#789371',{narrow:true,arch:.15});
    }
  }
}

function graftKnife(f){
  f.coat(4,()=>{
    line(f,P(0,-.053,-.090),P(.008,-.060,.026),.018,'#95734f',.015,10);
    for(let j=0;j<3;j++)line(f,P(-.010,-.050,-.077+j*.021),P(.013,-.052,-.075+j*.021),.0029,'#bb9c6d',.0027,5);
  });
  f.coat(2,()=>{
    line(f,P(.008,-.060,.016),P(.011,-.062,.038),.017,'#b7ab86',.014,10);
    const a=P(.011,-.062,.033),b=P(.046,-.069,.088),c=P(.037,-.061,.151),d=P(.020,-.058,.125),e=P(.004,-.058,.057);
    const ridge=P(.024,-.052,.085);
    for(const [u,v] of[[a,b],[b,c],[c,d],[d,e],[e,a]])f.triangle(u,v,ridge,'#a9ada0');
    quad(f,a,e,d,c,'#829082');f.triangle(a,c,b,'#829082');
  });
}
export function dressHighland({body,head,eyes,arms,gear}){
  alpineFace(head,eyes);alpineCap(head);cloak(body);backBasket(gear);graftKnife(arms[1].hand);
}
