import {P,cord,line,profile,quad,ring,TAU} from './keeper-form.js';

// The grip is the origin of each sample. These same little objects stay with
// the keeper when a visitor interrupts work to talk.
function inspectionComb(f){
  const x=.110,top=.044,bottom=-.095,z=0;
  f.coat(4,()=>{
    line(f,P(-.039,top,z),P(.231,top,z),.009,'#a7865a',.008,7);
    line(f,P(-.019,top,z),P(-.010,bottom,z),.0075,'#9c7950',.006,6);
    line(f,P(.216,top,z),P(.202,bottom,z),.007,'#9a7950',.0056,6);
    line(f,P(-.010,bottom,z),P(.202,bottom,z),.0056,'#8c714d',.0056,6);
    // The miniature frame has a projecting thumb-rest.
    line(f,P(-.024,-.042,.001),P(-.024,.037,.002),.010,'#866a47',.0085,7);
  });
  const topL=P(-.012,.036,-.007),topR=P(.209,.036,-.007),lowR=P(.198,-.088,-.007),lowL=P(-.005,-.088,-.007);
  quad(f,topL,topR,lowR,lowL,'#ad8141');
  const pigments=['#d5a657','#dfb768','#c39049','#e0bd76','#cca154'];
  const cellsStart=f.indices.length;
  for(let row=0;row<4;row++)for(let col=0;col<8;col++){
    const cx=.001+col*.026+(row%2)*.012,cy=.018-row*.027;
    if(cx>.194)continue;
    const rim=[],inside=[];
    const wax=(row*5+col*3)%7<3;
    for(let j=0;j<6;j++){
      const a=TAU*j/6+Math.PI/6;
      rim.push(P(cx+.014*Math.cos(a),cy+.015*Math.sin(a),.003));
      inside.push(P(cx+.0101*Math.cos(a),cy+.0111*Math.sin(a),wax?.0032:.0001));
    }
    for(let j=0;j<6;j++){
      const k=(j+1)%6;quad(f,rim[j],rim[k],inside[k],inside[j],pigments[(row+col+j)%5]);
      f.triangle(inside[j],inside[k],P(cx,cy,wax?.006:-.006),wax?pigments[(row+col)%5]:'#986f37');
    }
  }
  f.distant.push({start:cellsStart,end:f.indices.length,indices:[]});
  // A drip of sealed wax on the last two cells breaks the machine-like grid.
  line(f,P(x+.069,-.076,.0035),P(x+.070,-.089,.005),.0034,'#d8ad64',.0019,5);
}

function tideCup(f){
  f.coat(1,()=>{
    profile(f,P(0,0,0),[[-.052,.032,.033],[-.042,.038,.039],[.021,.050,.049],
      [.033,.054,.052],[.041,.052,.051]],['#95694e','#b78463','#bc9372','#d5b69a','#9d795d'],15);
    ring(f,P(0,.034,0),.052,.051,.0034,'#d4b59b',14);
  });
  f.rock(P(0,.037,0),P(.046,.010,.045),'#635643',true);
  // A rooted sprig of the local salt-tolerant kitchen garden, with three
  // plump branching shoots rather than broad temperate leaves.
  for(let stem=0;stem<3;stem++){
    const x=(stem-1)*.016,z=stem===1?.007:-.005,sign=stem===0?-1:1;
    const a=P(x,.040,z),b=P(x+sign*.004,.078+.004*stem,z+.003),c=P(x+sign*.014,.105+.007*stem,z+.011);
    line(f,a,b,.0046,'#7c926f',.0035,6);line(f,b,c,.0040,'#86a27b',.0025,6);
    for(let j=0;j<3;j++){
      const base=a.clone().lerp(c,.26+j*.22),s=j%2?1:-1;
      f.leaf(base,s<0?2.96:.34,.030-j*.005,.008,.019,'#a0b58d',{curl:s*.004});
    }
  }
}

function alpineScion(f){
  const branch=[[-.013,-.052,.002],[-.003,-.022,0],[.008,.037,.003],[.026,.108,-.002],[.043,.173,.012]];
  cord(f,branch,.0055,'#927753',7);
  const end=P(.043,.173,.012);
  line(f,end,end.clone().add(P(.001,.005,.001)),.0046,'#d8bd8a',.0030,7);
  for(let j=1;j<4;j++){
    const s=j%2?1:-1,a=P(...branch[j]),b=a.clone().add(P(s*.030,.024,-.007));
    line(f,a,b,.0032,'#94835f',.0021,6);
    f.leaf(b,s<0?3.08:.10,.049-j*.005,.016,.021,j%2?'#83a176':'#749467',{curl:s*.008});
    f.leaf(b,s<0?3.78:5.72,.035,.012,.016,'#97ab7e');
  }
  // Two turns of nursery twine identify the chosen cutting.
  for(let i=0;i<2;i++)ring(f,P(.006,.021+i*.008,.002),.008,.008,.0024,'#ba986d',8);
}

export const keeperSpecimens={meadow:inspectionComb,coast:tideCup,highland:alpineScion};
