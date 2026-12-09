import {hull,plate} from './gardener-surface.js';
import {P,TAU,cord,line,profile,ring,optic,iris,fastener,quad,strip,radialStitch} from './keeper-form.js';

const ivory='#ddc9a2',butter='#eadab5',hemp='#a58b64';
const copper='#aa8058',metal='#909788',seam='#e0bd7e';

function veilPoint(u,t){
  // The working veil is tied back at the temples. Its open front leaves a
  // clear aperture to the eyes at real playing distance.
  const edge=.68+.18*t,a=Math.PI/2+edge+u*(TAU-2*edge);
  const r=.337-.065*t-.012*Math.sin(t*Math.PI);
  const y=.320-t*(.297+.017*Math.cos(a*2+.6))+.008*Math.sin(a*3);
  return P(Math.cos(a)*r-.006,y,Math.sin(a)*r*.93-.004);
}
function workHat(f){
  const brimWave=(a)=>.013*Math.sin(a*2+.62)+.006*Math.cos(a*3-.22);
  f.coat(6,()=>{
    const hat=profile(f,P(-.006,0,0),[[.278,.146,.139],[.299,.241,.222],[.313,.330,.306],[.326,.353,.326],
      [.339,.350,.323],[.349,.310,.286],[.353,.238,.220],[.363,.214,.194],[.392,.200,.181],
      [.445,.183,.164],[.477,.151,.135],[.490,.093,.081],[.487,.035,.038],[.484,.003,.004]],
      ['#a38252','#bd995d','#d2b06c','#ab8c57','#dbb97b','#d9b77b','#d0aa6d','#b99863',
        '#ceb07a','#d6b984','#cdb284','#c1a56f','#b79969'],36,(p,a,j)=>{
        const brimWeight=[0,.5,1,1,1,.9,.35,.15][j]??0;
        p.y+=brimWave(a)*brimWeight+(j>=8?.005*Math.cos(a):0);
        if(j>=9)p.x-=.010*(j-8);
      });
    // Straw braids are laid onto the curved brim and crown. Sampling the
    // same sections as the hat keeps every reed attached as the brim bends.
    const bands=[[4,.32,.43],[5,.18,.24],[5,.40,.46],[5,.63,.69],[5,.86,.92],[6,.50,.57],
      [8,.38,.43],[9,.22,.27],[9,.56,.61],[9,.82,.87],[10,.44,.52],[11,.40,.47]];
    for(let j=0;j<bands.length;j++){
      const [row,lo,hi]=bands[j],n=hat[row].length;
      const at=(k,t)=>{
        const p=hat[row][k].clone().lerp(hat[row+1][k],t);
        const tangent=hat[row][(k+1)%n].clone().sub(hat[row][(k+n-1)%n]);
        const normal=hat[row+1][k].clone().sub(hat[row][k]).cross(tangent).normalize();
        return p.addScaledVector(normal,.0012);
      };
      for(let k=0;k<n;k++){
        const next=(k+1)%n;
        quad(f,at(k,lo),at(next,lo),at(next,hi),at(k,hi),(k+j)%7?'#ba995e':'#caaa70');
      }
    }
    profile(f,P(-.006,0,0),[[.358,.217,.200],[.369,.220,.200],[.382,.210,.190],[.388,.205,.186]],
      ['#8c7555','#785f44','#9d815b','#b19467'],28,(p,a)=>{p.y+=.006*Math.sin(a+.52);});
  });
  const cols=19,rows=5;
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const u=i/cols,v=(i+1)/cols,lo=j/rows,hi=(j+1)/rows;
    radialStitch(f,veilPoint(u,lo),veilPoint(v,hi),.00165,'#978f73');
    radialStitch(f,veilPoint(v,lo),veilPoint(u,hi),.00165,'#c4b797');
  }
  for(let k=0;k<cols;k++)line(f,veilPoint(k/cols,1),veilPoint((k+1)/cols,1),.0065,'#927b58',.0065,5);
  for(const s of [0,1])for(let j=0;j<rows;j++)line(f,veilPoint(s,j/rows),veilPoint(s,(j+1)/rows),.0054,hemp,.0054,5);
  for(const s of [-1,1]){
    cord(f,[[s*.245,.322,.186],[s*.225,.283,.192],[s*.223,.241,.172]],.007,'#ae9067');
    f.rock(P(s*.238,.309,.193),P(.018,.015,.011),'#a47c50',true);
  }
}

function face(head,eyes){
  head.coat(1,()=>hull(head,[[-.010,.105,.094,.098],[.012,.139,.121,.132],[.080,.174,.149,.154],
    [.165,.191,.158,.170],[.238,.184,.158,.163],[.303,.146,.125,.130],[.317,.079,.067,.080]],
    ['#a99474',ivory,butter,ivory,'#dac69d','#b59e77']));
  head.coat(1,()=>plate(head,[[-.141,.211],[-.108,.249],[-.029,.258],[.011,.244],[.133,.228],[.144,.200],
    [.092,.206],[.019,.218],[-.041,.213],[-.106,.200]],.144,.168,ivory,{rim:butter}));
  optic(head,-.073,.164,.145,.062,.060,copper);
  optic(head,.074,.167,.144,.051,.048,'#887958');
  iris(eyes,-.073,-.002,.184,.034,.030,'#efcb7a');
  iris(eyes,.074,.001,.183,.026,.025,'#f3d491');
  for(const s of[-1,1]){
    head.coat(1,()=>plate(head,[[s*.136,.151,-.010],[s*.166,.133,-.027],[s*.156,.086,-.025],
      [s*.082,.057],[s*.061,.087],[s*.104,.123]],.132,.153,'#c9ad86',{rim:'#dcc7a3'}));
    fastener(head,s*.126,.106,.142,.008,'#aa946c');
  }
  plate(head,[[-.045,.088],[0,.096],[.043,.088],[.034,.057],[0,.048],[-.035,.058]],.148,.159,'#9d8e6b',{rim:'#b59e75'});
  for(let i=-1;i<=1;i++)cord(head,[[i*.017-.002,.080,.161],[i*.017,.062+Math.abs(i)*.003,.161]],.0023,'#625f4f',5);
  workHat(head);
}

function apron(f){
  f.coat(4,()=>{
    const levels=[
      [-.092,.198,.169],[-.058,.210,.189],[.055,.217,.206],[.192,.199,.216],[.292,.159,.210],[.418,.126,.178]
    ];
    const at=(u,j)=>{
      const [h,w,z]=levels[j],fold=Math.cos(u*8.4+.50);
      return P(u*w,h+(j<2?.011*Math.sin(u*4+.7):0),z-.049*u*u+fold*(.004+.005*(1-j/5)));
    };
    for(let i=0;i<14;i++)for(let j=1;j<levels.length;j++){
      const l=i/7-1,r=(i+1)/7-1;
      quad(f,at(l,j-1),at(r,j-1),at(r,j),at(l,j),['#c09752','#cb9d56','#c79a55','#cea25d'][i%4]);
    }
    for(let j=0;j<14;j++){
      const a=at(j/7-1,0),b=at((j+.62)/7-1,0);
      a.y+=.010;b.y+=.010;a.z+=.0015;b.z+=.0015;line(f,a,b,.0018,seam);
    }
    strip(f,[
      [[-.142,.203,.196],[.023,.210,.226]], [[-.143,.173,.207],[.029,.182,.236]],
      [[-.132,.103,.204],[.021,.113,.230]], [[-.105,.090,.204],[-.002,.098,.224]]
    ],['#977145','#b78c4e','#ad8248']);
    cord(f,[[-.143,.178,.209],[-.090,.170,.220],[-.028,.176,.234],[.029,.184,.237]],.0043,seam);
    for(const side of[-1,1]){
      cord(f,[[side*.099,.400,.184],[side*.136,.459,.102],[side*.139,.483,.019],[side*.140,.450,-.133],[side*.045,.231,-.172]],.014,'#987647');
      fastener(f,side*.098,.383,.190,.012);
    }
    cord(f,[[-.185,.176,-.053],[-.161,.172,-.112],[-.090,.174,-.170],[.073,.174,-.173],[.163,.176,-.112],[.191,.183,-.025]],.012,'#997b53');
    strip(f,[[[-.032,.178,-.175],[.000,.181,-.177]],[[-.069,.113,-.174],[-.030,.115,-.183]],
      [[-.094,.070,-.158],[-.076,.067,-.161]]],'#b28f61');
  });
  // A hive brush, bristles up, and the keeper's hand-embroidered honeycomb.
  line(f,P(-.09,.150,.217),P(-.116,.251,.212),.008,'#9a7749',.009);
  hull(f,[[.225,.029,.014,.011,-.111,.216],[.259,.037,.014,.011,-.116,.217],[.267,.032,.012,.012,-.118,.218]],['#bd9765','#d9be82']);
  for(let j=0;j<8;j++)line(f,P(-.147+j*.008,.258,.220),P(-.150+j*.009,.286+.005*Math.sin(j*1.2),.219),.0028,'#d7c898',.0021,4);
  for(let i=0;i<6;i++){
    const a=i*TAU/6,b=(i+1)*TAU/6;
    line(f,P(.041+Math.cos(a)*.031,.315+Math.sin(a)*.031,.205),P(.041+Math.cos(b)*.031,.315+Math.sin(b)*.031,.205),.0037,seam);
  }
}
function smoker(f){
  const x=.011,y=-.104,z=.085;
  f.coat(2,()=>{
    profile(f,P(x,y,z),[[0,.037,.037],[.007,.051,.051],[.020,.058,.058],[.111,.061,.061],[.132,.054,.054],
      [.142,.053,.053],[.165,.025,.023,.004,.015],[.177,.016,.013,.010,.038]],
      ['#786e59','#8f7961','#b09b77','#b5ac91','#929a84','#bbab87','#a5a28b','#666e62'],18);
    for(const h of [.022,.113])ring(f,P(x,y+h,z),.066,.066,.0042,'#918e77',14);
    for(let k=0;k<7;k++){
      const a=k*TAU/7,sx=.064*Math.cos(a),sz=.064*Math.sin(a);
      line(f,P(x+sx,y+.021,z+sz),P(x+sx*1.03,y+.115,z+sz*1.03),.0028,'#c7bda0',.0027);
    }
    const a=P(x+.010,y+.172,z+.033),b=P(x+.017,y+.187,z+.064);
    line(f,a,b,.016,metal,.014,12);line(f,b,b.clone().add(P(.001,.001,.0028)),.010,'#4e574c',.010,12);
  });
  cord(f,[[x-.050,y+.123,z-.031],[x-.055,y+.103,z-.068],[x-.055,y+.057,z-.068],[x-.050,y+.039,z-.034]],.006,copper);
}

export function smokerBellows(f){
  // The front board is riveted to the drum. A second board and its folded
  // leather move towards it from the hand side when the keeper pumps.
  const outline=[[-.025,-.034],[.025,-.034],[.034,-.014],[.027,.033],[.011,.044],[-.017,.040],[-.034,.014]];
  const rings=[];
  for(let j=0;j<8;j++){
    const z=-.006-j*.008,scale=j===0||j===7?.93:j%2?.95:.82;
    rings.push(outline.map(([x,y])=>P(x*scale,y*scale,z)));
  }
  f.coat(4,()=>{
    for(let j=1;j<rings.length;j++)for(let k=0;k<outline.length;k++){
      const n=(k+1)%outline.length;
      const a=rings[j-1][k],b=rings[j-1][n],c=rings[j][n],d=rings[j][k];
      const color=j%2?'#98794f':'#756047';f.triangle(a,b,c,color);f.triangle(a,c,d,color);
    }
    for(const row of [0,7]){
      const z=-.006-row*.008;
      plate(f,outline,z-.003,z+.003,'#a08459',{rim:'#a89268',bevel:.11});
    }
  });
}

export function dressMeadow({body,head,eyes,arms}){
  body.coat(1,()=>profile(body,P(0,0,0),[[0,.149,.132],[.065,.199,.154],[.204,.217,.175],[.351,.211,.166],
    [.423,.186,.139],[.478,.154,.120],[.514,.081,.075]],['#a39478','#c7b590',ivory,butter,ivory,'#c3b38c','#9e9074'],20));
  face(head,eyes);apron(body);smoker(arms[1].hand);
}
