import {Color} from 'three';
import {detailGrid,gridNormals} from './botanical-detail.js';

const ink=new Color();
const five=[-1,-.47,0,.47,1],seven=[-1,-.78,-.35,0,.35,.78,1],nine=[-1,-.82,-.52,-.19,0,.19,.52,.82,1];

// The same transverse stations recur on every row of each leaf.
function bladeColumns(sides){
  return sides.map(s=>{
    const edge=Math.abs(s);
    return {s,edge,hand:s<0?-1:1,outer:edge**2,curl:edge**2.2,
      spine:Math.exp(-36*s*s),quilt:Math.sin(Math.PI*edge*.94),shade:Math.exp(-24*edge)};
  });
}
const narrow=bladeColumns(five),medium=bladeColumns(seven),broad=bladeColumns(nine);

function smoothProfile(profile,t){
  const x=t*(profile.length-1),i=Math.min(profile.length-2,Math.floor(x)),r=x-i;
  const a=profile[i],b=profile[i+1],m=.5*(b-(profile[i-1]??a)),n=.5*((profile[i+2]??b)-a);
  return Math.max(.008,a*(2*r**3-3*r**2+1)+m*r*(1-r)**2+b*r*r*(3-2*r)+n*r*r*(r-1));
}

export function cropBlade(f,kind,base,angle,length,width,rise,tint,options,profile){
  const berry=kind==='strawberry',aubergine=kind==='eggplant',pea=kind==='pea';
  const rows=length<.061?12:berry?(length>.115?27:21):aubergine?25:pea?16:length>.115?22:15;
  const sides=aubergine&&width>.048?broad:width>.045?medium:narrow;
  const serration=berry?.108:aubergine?.026:pea?0:.046;
  const cols=sides.length,start=f.positions.length/3,uv=[],study=[];
  const ca=Math.cos(angle),sa=Math.sin(angle),phase=angle*2.14+base.y*11;
  const phaseSine=Math.sin(phase);
  const arch=options.arch??.17,drift=options.curl??0,twist=options.twist??phaseSine*.29;
  const flute=t=>berry?.5-.5*Math.cos(2*Math.PI*t):.5+.5*Math.sin(t*2*Math.PI);
  ink.set(f.palette?.[tint]??tint);
  for(let j=0;j<=rows;j++){
    const theta=Math.PI*j/rows,t=(1-Math.cos(theta))*.5,line=Math.sin(theta);
    const archAlong=rise*t+arch*length*Math.sin(Math.PI*t);
    const nominal=berry?.016+.984*line**.83*(.68+.40*t):pea?.013+.987*line**.80*(.81+.30*t):smoothProfile(profile.width,t);
    const asymmetric=.038*phaseSine+.056*Math.sin(3.6*t+phase);
    const rim=.12+.10*Math.sin(phase+3.4*t);
    const leftWave=.084*Math.sin(6.0*t+phase-.58)+.029*Math.sin(14*t+phase+.76);
    const rightWave=.084*Math.sin(6.0*t+phase+.58)+.029*Math.sin(14*t+phase-.76);
    const toothRow=berry?0:j/3+.19*Math.sin(phase+2*t);
    const leftTooth=berry?(j+.19)%3/3:(toothRow-.11)%1;
    const rightTooth=berry?(j-.13)%3/3:(toothRow+.11)%1;
    const leftFlute=flute(leftTooth),rightFlute=flute(rightTooth);
    for(const column of sides){
      const {s,edge,hand,outer}=column;
      // Each strawberry secondary runs into a forward-pointing tooth. The
      // shallow notch behind that tooth is made by the margin, not by paint.
      const fluted=s<0?leftFlute:rightFlute;
      const tooth=serration*(fluted-.38)*line*outer;
      const asymmetry=1+s*asymmetric;
      const half=width*nominal*asymmetry;
      const across=s*half*(1+tooth)+drift*t*t+length*.031*phaseSine*t*(1-t);
      const along=length*t+width*line*outer*(berry?.084:.038)*(fluted-.18);
      const ribT=t*(berry?8.3:aubergine?5.1:5.7)-edge*(.51+.23*t)+hand*.080*phaseSine;
      const bulge=.5-.5*Math.cos(2*Math.PI*ribT);
      // Sunken upper midrib, low domes between lateral veins, and a twisted
      // free margin. Both sides stop moving as they enter the leaf stalk.
      const rimCurl=half*column.curl*rim;
      const spine=-half*.036*column.spine;
      const quilt=half*(berry?.16:aubergine?.11:pea?.064:.087)*column.quilt*bulge;
      const edgeWave=half*outer*(s<0?leftWave:rightWave);
      const y=archAlong+rimCurl+quilt+spine+edgeWave+half*s*twist*(.24+.71*t);
      f.positions.push(base.x+ca*along-sa*across,base.y+y,base.z+sa*along+ca*across);
      const shade=.97+.040*bulge*line+.049*column.shade*(1-t)+.024*line*s*phaseSine;
      f.colors.push(ink.r*shade,ink.g*shade,ink.b*shade);
      uv.push(.5+s*nominal*.47,t);study.push(.5+s*.50,t);
    }
  }
  gridNormals(f,start,rows,cols);
  for(let j=0;j<rows;j++)for(let i=0;i<cols-1;i++){
    const a=start+j*cols+i;f.indices.push(a,a+1,a+cols,a+1,a+cols+1,a+cols);
  }
  // At garden distance the midrib and the silhouette still shade a whole
  // leaf. A second row of transverse folds is smaller than a screen pixel.
  detailGrid(f,start,rows,cols,false,berry?5:aubergine?4:5,cols-1);
  f.surface?.(start,profile.ribs,uv);f.studySurface?.(start,kind,study,angle);
}

// One wing of a pea stipule clasps the node while its lower lobe reaches
// behind the petiole. The opposing wing opens on the other side of the stem.
export function peaStipule(f,base,angle,length,width,rise,tint,options){
  const start=f.positions.length/3,rows=length>.075?17:12,sides=length>.075?seven:five,cols=sides.length;
  const hand=options.hand??1,ca=Math.cos(angle),sa=Math.sin(angle);
  const uv=[],study=[];ink.set(f.palette?.[tint]??tint);
  for(let j=0;j<=rows;j++){
    const theta=Math.PI*j/rows,t=.5-.5*Math.cos(theta),full=Math.sin(theta)**.87;
    for(const s of sides){
      const inner=Math.max(0,-hand*s),outer=Math.max(0,hand*s),edge=Math.abs(s);
      const lobe=inner**1.42*Math.exp(-((t/.43)**2));
      const nominal=.014+.986*full*(.95-.15*t);
      const wing=width*(nominal*(1+.11*outer-.14*inner)+.41*lobe);
      const across=s*wing+hand*length*.055*t*t;
      const along=length*(t-.29*lobe+.10*outer*full*(1-t));
      const crease=width*(.19*edge**1.5+.18*lobe)*full;
      const y=rise*t+length*.20*Math.sin(Math.PI*t)+crease+wing*(options.twist??.20*hand)*s*t-.13*length*lobe;
      f.positions.push(base.x+ca*along-sa*across,base.y+y,base.z+sa*along+ca*across);
      const gain=1+.049*full+.034*(1-edge)-.055*lobe;
      f.colors.push(ink.r*gain,ink.g*gain,ink.b*gain);
      uv.push(.50+s*.46*nominal,t);study.push(.5+s*.48,t);
    }
  }
  gridNormals(f,start,rows,cols);
  for(let j=0;j<rows;j++)for(let i=0;i<cols-1;i++){
    const a=start+j*cols+i;f.indices.push(a,a+1,a+cols,a+1,a+cols+1,a+cols);
  }
  detailGrid(f,start,rows,cols,false,4,cols-1);
  f.surface?.(start,'feather',uv);f.studySurface?.(start,'stipule',study,angle);
}
