import * as THREE from 'three';
import {TissueForm,indexGrid} from './tissue-form.js';
import {point,randomSource} from './model-form.js';
import {gridNormals} from './botanical-detail.js';
import {landscapeAtlas} from './landscape-atlas.js';
import {plantedBatch} from './habitat-plant-batch.js';

const atlas=landscapeAtlas(new URL('./art/rockery-flower-tissues.webp',import.meta.url),'범의귀 잎 가장자리와 바위정원 꽃잎의 실제 표면',4);
const tau=2*Math.PI,up=point(0,1,0),colour=new THREE.Color();
function blade(f,base,dir,cross,{length,width,rise,arch,sections,tint,edge,slot=-1,shape}){
  const first=f.positions.length/3,uv=[],tone=colour.set(tint).clone(),margin=colour.set(edge??tint).clone();
  const columns=edge?5:3;
  for(let j=0;j<=sections;j++){
    const t=j/sections,span=shape(t),crossRoll=width*span*.42*(t*t-.38*t);
    const center=base.clone().addScaledVector(dir,t*length).addScaledVector(up,rise*t+arch*Math.sin(t*Math.PI));
    for(let k=0;k<columns;k++){
      const s=edge?[-1,-.84,0,.84,1][k]:k-1,bend=width*Math.abs(s)*(.21-.38*t)*span;
      const v=center.clone().addScaledVector(cross,s*span*width).addScaledVector(up,bend+crossRoll*s);
      f.positions.push(...v.toArray());
      const border=edge&&Math.abs(s)>.92&&t>.17&&t<.99,light=.77+.24*t+.10*(1-Math.abs(s));
      const col=border?margin:tone;f.colors.push(col.r*light,col.g*light,col.b*light);uv.push(.5+.48*s,t);
    }
  }
  gridNormals(f,first,sections,columns);indexGrid(f,first,sections,columns);if(slot>=0)f.tissue(first,slot,uv);
}
const linear=t=>.94*(1.-t**2.2)+.022;
const club=t=>.09+.91*(Math.sin(Math.PI*t)**.61)*(.53+.61*t);
const broad=t=>.075+Math.sin(t*Math.PI)**.63;
function floret(f,at,axis,rotation,radius,palette,detail,slot){
  const ref=axis.clone().cross(Math.abs(axis.y)>.85?point(0,0,1):up).normalize(),other=axis.clone().cross(ref).normalize();
  for(let j=0;j<5;j++){
    const a=rotation+j*tau/5,front=ref.clone().multiplyScalar(Math.cos(a)).addScaledVector(other,Math.sin(a)).addScaledVector(axis,.30+.08*Math.cos(a*3));
    const across=axis.clone().cross(front).normalize();
    blade(f,at,front,across,{length:radius*(.94+.06*Math.sin(j*2.)),width:radius*.39,rise:0,arch:radius*.055,sections:detail?4:2,tint:palette[j%palette.length],slot,shape:broad});
  }
  if(detail){
    // A tiny ring of anthers breaks the uninterrupted colour of an open flower.
    for(let j=0;j<3;j++){
      const a=rotation+j*tau/3,dir=ref.clone().multiplyScalar(Math.cos(a)).addScaledVector(other,Math.sin(a)),base=at.clone().addScaledVector(dir,radius*.12),end=base.clone().addScaledVector(dir,radius*.18).addScaledVector(axis,radius*.39);
      f.stem(base,end,radius*.031,radius*.028,'#c8b483',3);f.rock(end,point(radius*.082,radius*.062,radius*.082),'#c6a653');
    }
  }
}
// At path distance individual 2–3 mm petals cover less than one pixel.
// The same head keeps its volume, with its photographed florets on the dome.
function smallThriftHead(f,top,radius,az){
  const first=f.positions.length/3,uv=[],sides=10,latitude=[-.72,-.28,.22,.69,.99];
  for(let j=0;j<latitude.length;j++)for(let k=0;k<=sides;k++){
    const y=latitude[j],a=k/sides*tau+az,r=Math.sqrt(1-y*y)*(.98+.045*Math.sin(a*5+.4*j));
    const dx=Math.cos(a)*r,dz=Math.sin(a)*r;
    f.positions.push(top.x+radius*dx,top.y+radius*(.49+y),top.z+radius*dz);
    const normal=point(dx,y,dz).normalize();f.normals.push(...normal.toArray());
    colour.set(j===0?'#a98583':j===1?'#c394a1':k%3?'#daa6b8':'#e5b9c4');
    f.colors.push(colour.r,colour.g,colour.b);uv.push(.50+.46*dx,.50+.46*dz);
  }
  indexGrid(f,first,latitude.length-1,sides+1);f.tissue(first,4,uv);
}
function thrift(seed,detail,bloom){
  const f=new TissueForm(),r=randomSource(seed);
  const starts=[];
  for(let t=0;t<6;t++){
    const a=t*2.399+.3*r(),rad=t===0?0:.017+.055*r();starts.push(point(rad*Math.cos(a),.004,rad*Math.sin(a)));
  }
  for(let t=0;t<starts.length;t++){
    const basal=starts[t],layout=randomSource(seed+t*3761+70),spin=layout()*tau,number=17;
    for(let i=0;i<number;i++){
      const a=spin+i*2.399,radius=.035+.069*layout(),tall=.043+.077*layout(),w=.0018+.0018*layout(),arch=.014+.023*layout();
      if(!bloom&&(detail||i%2===0))blade(f,basal,point(Math.cos(a),0,Math.sin(a)),point(-Math.sin(a),0,Math.cos(a)),{
        length:radius,width:w,rise:tall*(.42+.61*(1-i/number)),arch,sections:detail?5:2,tint:i%5===0?'#89884d':i%2?'#616e43':'#738653',shape:linear});
    }
    const az=spin+.8*t,level=.145+.115*layout(),root=basal.clone().addScaledVector(up,.012);
    const mid=root.clone().add(point(.014*Math.cos(az),level*.54,.014*Math.sin(az)));
    const top=root.clone().add(point(.027*Math.cos(az),level,.027*Math.sin(az)));
    if(!bloom||t>=4)continue;
    f.stem(root,mid,.0020,.00150,'#807c50',detail?6:4);f.stem(mid,top,.0015,.00135,'#8c7b58',detail?6:4);
    const rad=.018+.008*layout(),count=detail?18:10;
    for(let j=0;j<(detail?12:7);j++){
      const b=j*2.399+az,tip=point(Math.cos(b),0,Math.sin(b)),side=point(-tip.z,0,tip.x);
      blade(f,top,tip,side,{length:rad*.87,width:rad*.22,rise:rad*(.49+.18*Math.sin(b)),arch:.0009,sections:detail?3:2,tint:['#b1938d','#b8a095','#a88382'][j%3],shape:club});
    }
    if(!detail){smallThriftHead(f,top,rad,az);continue;}
    for(let j=0;j<count;j++){
      const yy=-.23+1.23*(j+.4)/count,radial=Math.sqrt(1-yy*yy),a=az+j*2.4;
      const axis=point(radial*Math.cos(a),yy,radial*Math.sin(a)),anchor=top.clone().addScaledVector(axis,rad*.79).addScaledVector(up,rad*.47);
      floret(f,anchor,axis,a,rad*(detail?.34:.44),['#dca8b9','#cc8fa9','#e7bcc4'],false,3);
    }
  }
  return f.geometry();
}
function purpleCushion(seed,detail,bloom){
  const f=new TissueForm(),shoots=24;
  function shoot(base,heading,length,lift,r,flower){
    const forward=point(Math.cos(heading),0,Math.sin(heading)),side=point(-forward.z,0,forward.x);
    const lean=(r()-.5)*.018,final=base.clone().addScaledVector(forward,length).addScaledVector(side,lean).addScaledVector(up,lift);
    // Opposite scales overlap along creeping stems. Only the growing tip and
    // the flowers stand clear of the scree. The reddish old stem stays underneath.
    const stemAt=t=>base.clone().addScaledVector(forward,length*t).addScaledVector(side,lean*t*t)
      .addScaledVector(up,lift*t+.008*Math.sin(Math.PI*t));
    if(!bloom){
      const count=Math.max(5,Math.round(length/.0057));
      if(!detail){
        // From above the clustered nodes form four continuous overlapping ranks.
        // The coarse hull retains their ridges without drawing subpixel leaf backs.
        const n=Math.max(3,Math.ceil(count/2)),radial=6,first=f.positions.length/3,uv=[];
        for(let k=0;k<=n;k++)for(let j=0;j<=radial;j++){
          const t=k/n,a=j/radial*tau,rr=.0064*(.64+.40*Math.sin(t*Math.PI))*(.91+.16*Math.cos(2*a+k*Math.PI));
          const at=stemAt(t),normal=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a)).normalize();
          const v=at.addScaledVector(normal,rr);f.positions.push(...v.toArray());f.normals.push(...normal.toArray());
          colour.set(t<.10?'#746c50':k%3?'#557957':'#698763');
          const light=.79+.20*Math.sin(a);f.colors.push(colour.r*light,colour.g*light,colour.b*light);uv.push(j/radial,t);
        }
        indexGrid(f,first,n,radial+1);f.tissue(first,5,uv);
      }else{
        const mid=stemAt(.55);f.stem(base,mid,.0019,.0016,'#78634f',5);f.stem(mid,final,.0016,.0011,'#78594d',5);
        for(let k=0;k<count;k++){
          const t=(k+.33)/count,at=stemAt(t);
          const leafLen=.0098+.0023*Math.sin(k*2.77+heading),y=.0036+.0028*t;
          for(const hand of [-1,1]){
            const b=heading+hand*(k%2===0?1.07:.48),dir=point(Math.cos(b),0,Math.sin(b)),cross=point(-dir.z,0,dir.x);
            const pad=at.clone().addScaledVector(side,hand*(k%2?.0001:.0011));
            const tint=t<.17?'#806d52':k%3===0?'#67845f':hand>0?'#537450':'#5e805b';
            blade(f,pad,dir,cross,{length:leafLen,width:leafLen*.48,rise:y+(k%2?.0032:0),arch:.0017,sections:3,tint,slot:5,shape:club});
          }
        }
      }
      // Four fleshy scales close around the apical bud.
      for(let k=0;k<4;k++){
        const b=heading+.43+k*Math.PI*.5,len=.008-.0006*k;
        blade(f,final,point(Math.cos(b),0,Math.sin(b)),point(-Math.sin(b),0,Math.cos(b)),{
          length:len*.78,width:len*.51,rise:len*.78,arch:.0010,sections:detail?3:2,tint:k%2?'#719474':'#5f805d',slot:5,shape:club});
      }
    }else if(flower){
      const open=final.clone().addScaledVector(up,.0105);
      f.stem(final,open,.00125,.0011,'#875d58',4);
      floret(f,open,point(forward.x*.50,.82,forward.z*.50).normalize(),heading,.0118+.0043*r(),['#ae70a3','#c087b6','#c292ba'],detail,1);
    }
  }
  const layout=randomSource(seed+871),axes=Array.from({length:5},(_,i)=>({a:i*tau/5+(layout()-.5)*.81,l:.068+.046*layout()}));
  for(let i=0;i<shoots;i++){
    const r=randomSource(seed+i*389),axis=axes[i%axes.length],row=Math.floor(i/axes.length),fraction=(row+.29*r())/5;
    const a=axis.a+(row?((row%2?1:-1)*(.39+.59*r())):(r()-.5)*.64);
    const reach=(.041+.057*r())*(1.-.18*fraction),start=fraction*axis.l;
    const base=point(start*Math.cos(axis.a),-.004+r()*.003,start*Math.sin(axis.a));
    const h=.014+.010*r()+.012*(1-i/shoots);
    shoot(base,a,reach,h,r,i%5===0);
    if(i%3===1){
      const b=a+(i%2?-.64:.64),sideRoot=base.clone().add(point(reach*.38*Math.cos(a),h*.42,reach*.38*Math.sin(a)));
      shoot(sideRoot,b,reach*.37,h*.32,r,false);
    }
  }
  return f.geometry();
}
function silverRosette(seed,detail,bloom){
  const f=new TissueForm(),n=7;
  for(let i=0;i<n;i++){
    const r=randomSource(seed+i*467+71),a=i*2.399+.36*r(),spread=(i===0?.06:Math.sqrt(i/n))*.098;
    const root=point(Math.cos(a)*spread,-.002+.003*r(),Math.sin(a)*spread);
      const count=17;
      for(let k=0;k<count;k++){
        const b=a+k*2.399,outer=1.-k/count,len=(.018+.029*outer)*(.85+.27*r()),w=len*(.24+.084*r());
        if(!bloom&&(detail||k%3!==1))blade(f,root,point(Math.cos(b),0,Math.sin(b)),point(-Math.sin(b),0,Math.cos(b)),{
          length:len*(.48+.46*outer),width:w,rise:len*(.33+.80*(1-outer)),arch:len*.15,sections:detail?7:3,
          tint:k%2?'#798c74':'#657e6f',edge:'#c4c6ae',slot:0,shape:t=>club(t)*(1+.04*Math.sin(t*34))});
      }
      if(bloom&&i%3===0){
        const top=root.clone().add(point(.022*Math.cos(a),.139+.091*r(),.026*Math.sin(a)));
        f.stem(root,top,.0022,.0013,'#846751',detail?6:4);
        for(let k=0;k<(detail?7:4);k++){
          const b=a+k*2.4,t=.58+.053*k,at=root.clone().lerp(top,t),x=.012+.022*(1-t);
          const end=at.clone().add(point(x*Math.cos(b),.015+.026*r(),x*Math.sin(b)));
          f.stem(at,end,.0010,.00065,'#a58772',4);
          floret(f,end,point(.28*Math.cos(b),.62,.28*Math.sin(b)).normalize(),b,.008+.004*r(),['#e9e5cf','#e3ddc8','#f4eee0'],detail,2);
        }
      }
  }
  return f.geometry();
}
function rockeryMaterial(bloom){
  const map=atlas();map.colorSpace=THREE.NoColorSpace;
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.80}),depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  const air={value:new THREE.Vector2()},rain={value:0},age={value:0};
  function weather(shader){
    Object.assign(shader.uniforms,{tuftAir:air});
    shader.vertexShader='uniform vec2 tuftAir;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float h=max(position.y-.009,0.),phase=dot(instanceMatrix[3].xz,vec2(1.17,.70));
      transformed.xz+=h*h*tuftAir.y*(sin(tuftAir.x*1.55+phase)+.24*sin(tuftAir.x*2.77+position.z*5.))*vec2(.16,.080);`);
  }
  depth.onBeforeCompile=weather;depth.customProgramCacheKey=()=>'rock-garden-wind-shadow';mat.addEventListener('dispose',()=>depth.dispose());
  mat.onBeforeCompile=shader=>{
    weather(shader);Object.assign(shader.uniforms,{flowerPhoto:{value:map},rockeryRain:rain,rockeryAge:age});
    shader.vertexShader='attribute vec3 organTissue;varying vec3 tuftOrgan;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntuftOrgan=organTissue;');
    shader.fragmentShader='varying vec3 tuftOrgan;uniform sampler2D flowerPhoto;uniform float rockeryRain,rockeryAge;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float tile=floor(tuftOrgan.z-.5),cut=0.;
      if(tile>=0.){
        vec2 at=vec2(mod(tile,3.),1.-floor(tile/3.));
        vec3 study=texture2D(flowerPhoto,(at+.03125+.9375*vec2(tuftOrgan.x,1.-tuftOrgan.y))/vec2(3.,2.)).rgb-.5;
        diffuseColor.rgb*=exp2(study.r*1.58)*vec3(1.+.30*study.b,1.-.12*study.b,1.-.10*study.b);cut=study.g;
      }
      float lum=dot(diffuseColor.rgb,vec3(.28,.59,.13));
      diffuseColor.rgb=mix(diffuseColor.rgb,lum*vec3(1.25,.95,.63),rockeryAge*${bloom?'.95':'.22'});
      diffuseColor.rgb*=1.-.13*rockeryRain;`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+cut*.16-.15*rockeryRain,.44,.95);');
  };
  mat.customProgramCacheKey=()=>'rockery-surface-'+Number(bloom);
  return {mat,depth,air,rain,age};
}
export function habitatFlowers(h,species,sites){
  if(!sites.length)return;
  const group=new THREE.Group();h.local.add(group);
  group.name={thrift:'갯바위 아르메리아 군락',silver:'은빛 범의귀 로제트',purple:'자주범의귀 낮은 포기'}[species];
  const sections=[];
  for(const bloom of [false,true]){
    const surface=rockeryMaterial(bloom),make=(seed,detail)=>species==='thrift'?thrift(seed,detail,bloom):species==='silver'?silverRosette(seed,detail,bloom):purpleCushion(seed,detail,bloom);
    const parts=[];
    for(let variant=0;variant<2;variant++){
      const chosen=sites.filter((_,i)=>i%2===variant),seed=(species==='thrift'?11561:3817)+variant*579;
      if(chosen.length)parts.push(plantedBatch(group,chosen,()=>make(seed,true),make(seed,false),surface.mat,{
        name:group.name+(bloom?' 꽃대':' 잎'),depth:surface.depth,range:species==='thrift'?1.36:species==='purple'?1.23:1.58}));
    }
    sections.push({bloom,surface,parts});
  }
  let season='spring',day=1;
  function phenology(){
    for(const {bloom,surface,parts} of sections){
      const show=!bloom||(species==='silver'?season==='summer'||season==='autumn'&&day<3:
        species==='purple'?season==='spring'||season==='summer'&&day<6:season!=='winter');
      for(const batch of parts)batch.show(show);
      surface.age.value=season==='winter'?1:season==='autumn'?Math.min(1,.55+.09*day):0;
    }
  }
  group.userData.setSeason=id=>{season=id;phenology();};
  group.userData.setSceneryLight=on=>{for(const {parts} of sections)for(const batch of parts)batch.light(on);};
  h.timers.push((t,c,reduced)=>{
    if(c?.seasonDay&&day!==c.seasonDay){day=c.seasonDay;phenology();}
    for(const {surface} of sections){
      surface.air.value.set(t,reduced?0:c?.weatherId==='rain'?1.05:.58);
      surface.rain.value=c?.wetness??0;
    }
  });
  h.cameraViews.push(camera=>{for(const {parts} of sections)for(const batch of parts)batch.frame(camera);});phenology();
}
