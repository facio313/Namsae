import {Color,MathUtils} from 'three';

const side=128,size=side*2;
const clamp=MathUtils.clamp,smooth=(v,l,h)=>MathUtils.smoothstep(v,l,h);
const RGB={
  butterfly:{root:'#c7c8a1',base:'#f3edc4',under:'#dadfb8',edge:'#616a5a',ink:'#656f5d',dust:'#899474',warm:'#eee0a1'},
  ringlet:{root:'#70553e',base:'#9f734e',under:'#918263',edge:'#6b5545',ink:'#464239',dust:'#756349',warm:'#c79559'},
};
function hash(x,y){const n=Math.sin(x*127.872+y*43.547+7.93)*21915.91;return n-Math.floor(n);}
function spots(ringlet,lobe){
  if(ringlet)return lobe?[[.73,.56,.048,.071],[.82,.29,.035,.053],[.61,.76,.038,.057]]:
    [[.83,.34,.070,.095],[.755,.61,.041,.057]];
  return lobe?[[.65,.34,.024,.039]]:[[.61,.54,.030,.059],[.735,.76,.027,.050]];
}
function makeScales(type){
  const albedo=Object.fromEntries(Object.entries(RGB[type]).map(([k,hex])=>[k,new Color(hex)]));
  const rgb=new Color(),pupil=new Color('#ede1bd'),data=new Uint8Array(size*size*4);
  const ring=type==='ringlet';
  for(let lobe=0;lobe<2;lobe++)for(let ventral=0;ventral<2;ventral++){
    const eyes=spots(ring,lobe);
    for(let j=0;j<side;j++)for(let i=0;i<side;i++){
      const u=clamp((i-2)/(side-5),0,1),v=clamp((j-2)/(side-5),0,1);
      const grain=hash(i+127*lobe,j+89*ventral);
      const fleck=.5*grain+.5*hash(Math.floor(i/2)+Math.floor(j/3),Math.floor(j/2));
      const ray=Math.sin((v*1.13+u*.42*Math.sin(v*4.6))*47.1)*.5+.5;
      rgb.copy(ventral?albedo.under:albedo.base);rgb.lerp(albedo.root,(1-smooth(u,.01,.42))*(ventral?.70:.94));
      if(ring){
        const band=.69+.037*Math.sin(v*7.7+lobe*.76)+.020*Math.cos(v*19);
        const ochre=Math.exp(-(((u-band)/(lobe?.18:.213))**2))*(.57+.43*ray);
        rgb.lerp(albedo.warm,ochre*(ventral?.58:.96));
        if(ventral){
          const shadow=.50+.052*Math.sin(v*9+.5)+.019*Math.sin(v*22);
          rgb.lerp(albedo.dust,.46*Math.exp(-(((u-shadow)/.044)**2)));
          rgb.lerp(pupil,.19*Math.exp(-(((u-shadow-.057)/.052)**2)));
        }
        rgb.lerp(albedo.edge,smooth(u+.022*Math.cos(v*16)+.015*(grain-.5),.81,.96));
      }else{
        const tip=.725+v*.19+.025*Math.sin(v*8)+.022*(fleck-.5);
        if(!lobe)rgb.lerp(albedo.edge,smooth(u,tip-.035,tip+.035)*(ventral?.47:.93));
        if(ventral&&lobe)rgb.lerp(albedo.dust,Math.max(0,grain-.51)*.54+(.15*(1-ray)));
        else rgb.lerp(albedo.warm,(1-smooth(u,.15,.78))*(1-v)*.26);
      }
      for(const [x,y,rx,ry] of eyes){
        const r=Math.hypot((u-x)/rx,(v-y)/ry)+.055*(grain-.5);
        if(ring){
          rgb.lerp(albedo.warm,1-smooth(r,1.04,1.25));rgb.lerp(albedo.ink,1-smooth(r,.72,.91));
          rgb.lerp(pupil,1-smooth(r,.15,.35));
        }else rgb.lerp(albedo.ink,(ventral?.58:.85)*(1-smooth(r,.78,1.18)));
      }
      const powder=(ring?.18:.113)*(fleck-.48)+.024*(ray-.5);
      rgb.multiplyScalar(1+powder);
      // Store the image as sRGB; Three converts it to linear light when sampled.
      rgb.convertLinearToSRGB();
      const index=((ventral*side+j)*size+lobe*side+i)*4;
      data[index]=Math.round(255*clamp(rgb.r,0,1));data[index+1]=Math.round(255*clamp(rgb.g,0,1));data[index+2]=Math.round(255*clamp(rgb.b,0,1));data[index+3]=255;
    }
  }
  // Unpainted geometry (the fine raised veins) samples a neutral corner.
  for(let y=0;y<5;y++)for(let x=0;x<5;x++){const i=4*(y*size+x);data[i]=data[i+1]=data[i+2]=255;}
  return data;
}
// Original wing markings. Generate a portable RGB image for a WebP encoder:
// node scripts/paint-insect-wings.mjs ringlet > ringlet.ppm
const type=process.argv[2];
if(!Object.hasOwn(RGB,type))throw new Error('Choose butterfly or ringlet.');
const image=makeScales(type),rgb=Buffer.alloc(size*size*3);
for(let i=0;i<size*size;i++){
  // WebP images conventionally start at the top; the UV atlas starts below.
  const row=Math.floor(i/size),source=4*((size-1-row)*size+i%size);
  rgb[i*3]=image[source];rgb[i*3+1]=image[source+1];rgb[i*3+2]=image[source+2];
}
process.stdout.write(Buffer.from('P6\n'+size+' '+size+'\n255\n'));process.stdout.write(rgb);
