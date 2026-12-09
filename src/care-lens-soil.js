import {BufferGeometry,Color,Float32BufferAttribute,Mesh,Vector3} from 'three';
import {metricValue} from './care-lens-specimen.js';
import {soilBand,soilCoreDepth,soilCoreHeight} from './care-lens-anchors.js';
import {scannedMaterial} from './surface-maps.js';
import {careMarkedMaterial} from './care-lens-optics.js';
import {createCoreFlow} from './care-lens-flow.js';

const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const p=(x,y,z)=>new Vector3(x,y,z);
const random=seed=>()=>{seed=Math.imul(seed,1664525)+1013904223>>>0;return seed/4294967296;};
const smooth=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
function noise(x,y,s){
  const hash=(a,b)=>{const n=Math.sin(a*127.13+b*311.71+s*17.48)*43758.16;return n-Math.floor(n);};
  const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
  return mix(mix(hash(a,b),hash(a+1,b),u),mix(hash(a,b+1),hash(a+1,b+1),u),v);
}
function heightAt(x,t,s){return soilCoreHeight(1-t)+.011*Math.sin(x*4.1+s+t*1.8)+.008*(noise(x*3,t*9,s)-.5);}
function faceAt(x,t,s){return .029+.023*(noise(x*3.5,t*13,s)-.5)+.012*(noise(x*7,t*21,s+1)-.5);}
function widthAt(t,s){return .225*(.97+.07*noise(1,t*11,s)-.085*(1-t)**4);}

export function soilHabitat(entry){
  const {kind,regionId,wing}=entry.site;
  if(['tray','runner','pot','case','border'].includes(kind))return 'container';
  if(kind==='rice'||kind==='mist'||kind==='island')return kind;
  return (kind==='hall'?wing:regionId)??'meadow';
}
const profiles={
  meadow:{texture:'soil',hue:[1.10,1.04,.93],radius:1,gravel:.14,roots:5},
  coast:{texture:'sand',hue:[.77,.73,.63],radius:.83,gravel:.23,roots:4},
  highland:{texture:'exposed-earth',hue:[.95,.91,.88],radius:1.25,gravel:.40,roots:4},
  container:{texture:'soil',hue:[.79,.75,.72],radius:.87,gravel:.14,roots:3},
  mist:{texture:'wet-forest',hue:[.94,.92,.80],radius:1.03,gravel:.11,roots:6},
  island:{texture:'dark-shore',hue:[1.05,.86,.76],radius:1.38,gravel:.47,roots:4},
  rice:{texture:'exposed-earth',hue:[.77,.81,.78],radius:.71,gravel:.04,roots:8},
};
export function createSoilMaterial(entry){
  const material=scannedMaterial(profiles[soilHabitat(entry)].texture,{vertexColors:true,relief:.62,roughness:.91});
  return careMarkedMaterial(material,{owned:true});
}
// A root path belongs to the planting and its sampling point. Only the end
// currently being grown advances; completed root segments keep their shape.
function addRoots(b,entry,place,seed,habitat,profile){
  const species=entry.cropId,woody=['tree','graft'].includes(entry.site.kind);
  // Scions can be attached only to mature trees. Their own shoot growth
  // does not restart fine root development beneath the shared rootstock.
  const growth=entry.site.kind==='graft'?1:clamp(entry.growth??.55);
  const spread=species==='cactus'?1.6:species==='carrot'?.75:1;
  const depth=species==='cactus'?.49:species==='carrot'?1.10:1;
  const length=.20+.80*Math.sqrt(growth);
  const response=habitat==='mist'?clamp(metricValue(entry.metrics,'rootGrowth',100)/100):1;
  const tipTint=habitat==='mist'?new Color('#927e60').lerp(new Color('#c2b38c'),response):'#b9aa83';
  const count=profile.roots+(species==='taro'?1:0);
  const seeds=random(seed+5651);
  for(let k=0;k<count;k++){
    const rnd=random(Math.floor(seeds()*4294967296));
    let x=(rnd()-.5)*1.28,t=.97-rnd()*.14,z=.003+rnd()*.009;
    const thickness=woody&&k===0?2.6:habitat==='rice'?.58:habitat==='container'||species==='taro'?.74:1;
    const segments=5+Math.floor(rnd()*5),grown=length*segments;
    let last=place(x,t,z);
    for(let j=0;j<grown;j++){
      x=clamp(x+(rnd()-.50)*.30*spread,-.93,.93);
      t=Math.max(.051,t-(.036+rnd()*.065)*depth);
      z=mix(z,(rnd()-.18)*.021,.6);
      const next=place(x,t,z),r=(.0064-.0038*j/segments)*(.85+rnd()*.23)*thickness;
      const reached=clamp(grown-j);
      b.rod(last,reached<1?last.clone().lerp(next,reached):next,r,k%2?'#a38a63':'#a59472');
      if(reached===1&&j>0&&rnd()<.68){
        const sign=rnd()<.5?-1:1,len=.08+rnd()*.19,lt=Math.max(.019,t-.025-rnd()*.043);
        const a=place(clamp(x+sign*len*.55,-.98,.98),t-.011,z+.002);
        const end=place(clamp(x+sign*len,-.98,.98),lt,z-.004);
        b.rod(next,a,r*.57,'#ab9670');b.rod(a,end,r*.35,'#9a8667');
        if(rnd()<.45)b.rod(a,place(clamp(x+sign*.09,-.98,.98),Math.max(.01,lt-.022),z-.002),.0015,tipTint);
        if(habitat==='mist'&&response>0){
          // Today's moisture changes the face and its water films. The
          // extending pale tips follow the forest bed's cumulative response.
          const fullTip=place(clamp(x+sign*(len+.11),-.98,.98),Math.max(.015,lt-.052),z+.006);
          b.rod(end,end.clone().lerp(fullTip,response),.0032,tipTint);
          for(const threshold of [.45,.79]){
            if(response<=threshold)continue;
            const fork=end.clone().lerp(fullTip,threshold);
            const side=fork.clone().add(p(-sign*.018,-.026,.003).multiplyScalar((response-threshold)/(1-threshold)));
            b.rod(fork,side,.0019,tipTint);
          }
        }
      }
      last=next;
    }
  }
}

export function createSoilCore(entry,parent,assets,builder){
  let key=entry.soilKey??entry.key;
  const point=entry.coreOffsetCm;
  if(entry.site.kind==='bed'&&Number.isInteger(point?.x)&&Number.isInteger(point?.z))key+='/'+point.x+'/'+point.z;
  let seed=17;for(const k of key)seed=Math.imul(seed,31)+k.charCodeAt(0)|0;
  const salt=random(seed)()*17,wet=metricValue(entry.metrics,'moisture',50)/100;
  const compact=metricValue(entry.metrics,'compaction',42)/100,organic=metricValue(entry.metrics,'organic',51)/100;
  const salinity=metricValue(entry.metrics,'salinity',16)/100,pollution=metricValue(entry.metrics,'pollution',15)/100;
  const habitat=soilHabitat(entry),profile=profiles[habitat],hue=new Color(...profile.hue);
  const positions=[],uv=[],colors=[],idx=[],cols=22,rows=42;
  const base=new Color(),layerColor=new Color();
  function vertex(x,t,z,u,v,variation=0){
    const y=heightAt(x/.225,t,salt);
    positions.push(x,y,z);uv.push(u,v);
    const band=soilBand(soilCoreDepth(y),entry.layers);
    const veining=noise(x*12,t*8,salt),grain=noise(x*72,t*49,salt+5);
    base.setRGB(1.25,1.19,1.09);
    if(band==='root')layerColor.setRGB(.94,.86,.75);
    else if(band==='surface')layerColor.setRGB(.86-organic*.11,.79-organic*.14,.72-organic*.17);
    else layerColor.setRGB(1.22+.18*compact,1.10+.08*compact,.90);
    base.multiply(layerColor).multiply(hue).multiplyScalar(.78+.32*veining+.16*grain+variation);
    colors.push(base.r,base.g,base.b);return positions.length/3-1;
  }
  function quad(a,b,c,d){idx.push(a,b,d,a,d,c);}
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const t=j/rows,n=2*i/cols-1,x=n*widthAt(t,salt);
    const z=faceAt(n,t,salt),id=vertex(x,t,z,.13+x*2.5+salt*.03,.17+t*1.65);
    if(i&&j)quad(id-cols-2,id-cols-1,id-1,id);
  }
  // The other half of the earth core remains against the curved steel
  // sampling shoe. Continuous clay at the crown connects face and back.
  const offset=positions.length/3,around=20;
  for(let j=0;j<=rows;j++)for(let k=0;k<=around;k++){
    const t=j/rows,a=k/around*Math.PI,rad=widthAt(t,salt),x=rad*Math.cos(a);
    const z=faceAt(Math.cos(a),t,salt)-Math.sin(a)*rad;
    const id=vertex(x,t,z,.21+k/around*.97,.17+t*1.65,-.04);
    if(k&&j)quad(id-around-2,id-around-1,id-1,id);
  }
  for(let j of [0,rows]){
    const t=j/rows,mid=vertex(0,t,-.054,.14,.17);
    for(let i=0;i<cols;i++){const a=j*(cols+1)+i;idx.push(mid,j===rows?a:a+1,j===rows?a+1:a);}
    for(let i=0;i<around;i++){
      const a=offset+j*(around+1)+i;idx.push(mid,j===rows?a:a+1,j===rows?a+1:a);
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));geometry.setIndex(idx);geometry.computeVertexNormals();
  const material=assets.soils.get(habitat)??createSoilMaterial(entry);assets.soils.set(habitat,material);
  const face=new Mesh(geometry,material);face.name='흙 시료의 갈라진 단면';face.receiveShadow=true;
  face.userData.careHit={site:entry.site,part:'soil'};face.userData.careOwnedGeometry=true;parent.add(face);
  const b=builder(parent,assets,entry,'soil');
  const place=(x,t,lift)=>p(x*widthAt(t,salt),heightAt(x,t,salt),faceAt(x,t,salt)+lift);
  addRoots(b,entry,place,seed,habitat,profile);
  // Minerals, surface residues and roots have independent sequences. A
  // treatment can remove one deposit without moving the stones beneath it.
  const grains=random(seed+451);
  const n=assets.light?43:95;
  for(let i=0;i<n;i++){
    const x=grains()*1.91-.955,t=grains()*.96+.015,width=(.003+grains()**2*.019)*profile.radius;
    const kind=grains(),h=place(x,t,.0015),wide=kind<.78?1.2:1.72;
    let tint=kind<.54?['#63503a','#524736','#78624a'][i%3]:
      kind<.74?['#8b795e','#97866b','#796954'][i%3]:kind<.90?'#403930':'#a49b82';
    if(kind>1-profile.gravel)tint=(habitat==='island'?['#744c3c','#5d5349','#9b7056']:['#8a8272','#a6987e','#7e7464'])[i%3];
    if(habitat==='container'&&kind>.91)tint='#c0b899';
    if(habitat==='rice'&&t<.51)tint=i%3?'#6b685a':'#625f52';
    b.add('stone',h,p(width*wide,width*(.78+grains()*.52),width*(.34+grains()*.52)),tint);
  }
  // Each layer has its own fixed candidates and reveal thresholds. Read
  // every candidate's shape before checking whether that material is present.
  const fibre=random(seed+3061),crust=random(seed+6157),debris=random(seed+8209);
  const samples=assets.light?10:22;
  for(let i=0;i<samples;i++){
    const a=place(fibre()*1.87-.935,.75+fibre()*.23,.003);
    const end=a.clone().add(p(.018+fibre()*.034,-.004-fibre()*.011,.002));
    if(fibre()<organic*.70)b.rod(a,end,.0028,'#514536');
    const grain=place(crust()*1.87-.935,.89+crust()*.10,.006);
    if(crust()<clamp((salinity-.27)/.73)*.80)b.add('stone',grain,p(.009,.004,.006),'#cdc4a1');
    const fragment=place(debris()*1.87-.935,.68+debris()*.30,.004);
    if(debris()<clamp((pollution-.30)/.70)*.68)b.add('stone',fragment,p(.014,.005,.01),'#565b5a');
  }
  if(habitat==='container'||habitat==='mist'){
    const rnd=random(seed+3121);
    for(let i=0;i<(assets.light?7:15);i++){
      const a=place(rnd()*1.80-.90,.56+rnd()*.40,.007);
      b.rod(a,a.clone().add(p(.017+rnd()*.044,-.007-rnd()*.014,.002)),.003+rnd()*.002,'#766147');
    }
  }
  if(habitat==='mist'){
    const film=smooth(clamp((wet-.76)/.22));
    if(film>.02){
      // Water clings in fine horizontal pores of saturated soil. These
      // small lenses disappear as the bed drains, independently of old tips.
      const drops=random(seed+79);
      for(let i=0;i<(assets.light?13:25);i++){
        const x=drops()*1.87-.935,t=.10+drops()*.66,k=(.004+drops()*.008)*film;
        const at=place(x,t,.004),width=k*(1.5+drops()*2.3);
        b.add('bead',at,p(width,k*.46,k*.25),'#a4b5a9',undefined,'water');
        if(i%3===0)b.add('bead',at.clone().add(p(width*.48,k*.11,k*.22)),p(k*.48,k*.16,k*.12),'#c3ccbc',undefined,'water');
      }
    }
  }
  if(habitat==='island'){
    const rnd=random(seed+2161);
    for(let i=0;i<(assets.light?7:15);i++){
      const a=place(rnd()*1.78-.89,rnd()*.95+.02,.006),r=.009+rnd()*.012;
      b.add('stone',a,p(r,r*.70,r*.49),'#805846');
      b.add('bead',a.clone().add(p(-r*.25,r*.16,r*.41)),p(r*.22,r*.14,r*.045),'#493e32');
    }
  }
  const width=.254,h=.828;
  b.add('back',p(0,h*.50,-.006),p(width,h,width),'#69766f',undefined,'metal');
  b.add('half',p(0,.017,.011),p(.25,.030,.25),'#8c8c73',undefined,'metal');
  for(const x of [-width,width])b.rod(p(x,.027,.009),p(x,h+.005,.009),.009,'#b3aa8b','metal');
  // Millimetre divisions on the brass ruler are coarser for a tree than
  // for a nursery plug. The three longer cuts align with the observed layers.
  const maxDepth=entry.layers?.at(-1)?.depth[1]??24;
  b.add('box',p(width+.024,h*.50,.004),p(.043,h*.94,.018),'#b19e74','metal');
  const step=maxDepth>20?2:maxDepth>8?1:.5;
  for(let cm=0,j=0;cm<=maxDepth;cm+=step,j++){
    const yy=soilCoreHeight(cm/maxDepth);
    b.add('box',p(width+.025,yy,.018),p(j%5?.018:.032,.005,.006),'#53554a');
  }
  for(const layer of entry.layers?.slice(0,2)??[]){
    const y=soilCoreHeight(layer.depth[1]/maxDepth);
    b.rod(p(width+.003,y,.018),p(width+.041,y,.018),.0045,'#704e35');
  }
  b.bake();
  parent.userData.careFace=face;
  parent.userData.careContact=(depth,x=.07)=>place(x,1-clamp(depth),.006);
  parent.userData.careFlow=createCoreFlow(parent,face,assets,place,salt);
  parent.userData.careFlow.sync(entry);return parent;
}
