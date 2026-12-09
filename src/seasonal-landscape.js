import * as THREE from 'three';

const spring='spring';
const lateLeaves=[0xd8ab4d,0xbd7543,0xa99a51,0x587155,0xd8ab4d].map(tint=>new THREE.Color(tint));
const kinds={
  'valley-ground':'ground','scenery-pine':'evergreen','scenery-crown':'canopy','scenery-wildcrown':'canopy','scenery-leaf':'understory',
  'outer-canopy-leaves':'canopy','grass-and-reeds':'grass','woodland-floor':'grass','far-hills':'hills','far-woodland':'hills','wildflowers':'flowers'
};
const pigments={
  summer:{ground:0x739d50,canopy:0x4f843f,grass:0x6d9a4e,understory:0x5e8e42,hills:0x80a29a,evergreen:0x47785b,flowers:0xc4b990},
  autumn:{ground:0xa59655,canopy:0xd59b43,grass:0xb7a063,understory:0xbf853d,hills:0x999481,evergreen:0x587155,flowers:0xbe9a72},
  winter:{ground:0xc5cbc0,canopy:0x9ea797,grass:0xc2bc9e,understory:0x9a9c84,hills:0xa6b5bf,evergreen:0x9dada7,flowers:0xb9b3a3}
};
export function seasonalLandscape(group,region){
  const meshes=[],onSeason=[];
  group.traverse(mesh=>{
    if(mesh.name==='scenery-wildcrown')onSeason.push(season=>{mesh.visible=season!=='winter'||region==='coast';});
    if(mesh.userData.setSeason)onSeason.push(mesh.userData.setSeason);
    if(mesh.userData.setCanopySeason)onSeason.push(mesh.userData.setCanopySeason);
    if(mesh.userData.specimenShoots)return; // Live shoots sample their current branch pigment.
    const kind=kinds[mesh.name];
    const attr=mesh.userData.seasonalColors??mesh.instanceColor??mesh.geometry?.attributes.color;
    if(kind && attr)meshes.push({kind,attr,base:null,habit:mesh.geometry?.getAttribute('leafHabit')});
  });
  let previous=spring;
  const hue=new THREE.Color(),evergreen=new THREE.Color();
  return function recolor(season){
    if(previous===season)return;previous=season;
    for(const notify of onSeason)notify(season,region);
    if(season!==spring)evergreen.set(pigments[season].evergreen);
    for(const m of meshes){
      const {kind,attr,habit}=m;
      if(!m.base)m.base=attr.array.slice();
      const base=m.base;
      if(season===spring){attr.array.set(base);attr.needsUpdate=true;continue;}
      hue.set(pigments[season][kind]);
      const factor=season==='summer'?.26:season==='winter'?(region==='highland'?.77:region==='coast'?.32:.54):kind==='evergreen'?.13:.63;
      const ground=kind==='ground',understory=kind==='understory',autumn=season==='autumn';
      const evergreenWeight=autumn?.10:season==='winter'?.38:.20;
      for(let i=0,offset=0;i<attr.count;i++,offset+=3){
        const r=base[offset],g=base[offset+1],b=base[offset+2];
        let weight=factor,pigment=hue;
        if((ground||understory)&&!(g>r*.85&&g>b*1.12))weight=ground?factor*.23:0;
        if(habit){
          const species=habit.getX(i);
          if(species===3){pigment=evergreen;weight=evergreenWeight;}
          else if(autumn)pigment=lateLeaves[species]??hue;
        }
        const tone=.45+Math.min(.97,Math.sqrt(.28*r+.56*g+.16*b)*1.32),keep=1-weight;
        const red=keep*r+weight*(pigment.r*tone),green=keep*g+weight*(pigment.g*tone),blue=keep*b+weight*(pigment.b*tone);
        attr.setXYZ(i,red,green,blue);
      }
      attr.needsUpdate=true;
    }
  };
}

export {createPrecipitation} from './garden-precipitation.js';
