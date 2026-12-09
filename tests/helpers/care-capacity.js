import {coverPlantCount} from '../../src/cover-layout.js';
import {BORDER_CROWNS} from '../../src/border-layout.js';
import {RICE_HILLS,PADDY_PLOTS} from '../../src/rice-paddy-layout.js';

export function allCareKeys(){
  const keys=[];
  for(const region of ['meadow','coast','highland']){
    for(let b=0;b<4;b++){
      for(let c=0;c<6;c++)for(const kind of ['bed','runner'])keys.push([kind,region,b,c].join('/'));
      for(let c=0;c<BORDER_CROWNS;c++)keys.push(['border',region,b,c].join('/'));
      for(let c=0;c<coverPlantCount('clover');c++)keys.push(['cover',region,b,c].join('/'));
    }
    for(const [kind,n] of [['pot',3],['tray',3],['tree',2],['graft',2]])for(let i=0;i<n;i++)keys.push([kind,region,i].join('/'));
    keys.push('case/'+region);
    for(let i=0;i<2;i++)keys.push(['hall','highland',region,i].join('/'));
  }
  for(let b=0;b<PADDY_PLOTS.length;b++){
    const k='rice/meadow/'+b;keys.push(k);
    for(let h=0;h<RICE_HILLS;h++)keys.push(k+'/'+h);
  }
  for(const region of ['mist','island'])for(let i=0;i<3;i++)keys.push([region,region,i].join('/'));
  return keys;
}
