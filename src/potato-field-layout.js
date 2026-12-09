// The working strip follows the east edge of the pot yard. Each ridge has its
// own approach on the grass lane, outside both the crop and the potting bench.
export const POTATO_PLOTS = [
  {id:'potatoHome', name:'씨감자밭 첫이랑', x:13.15, z:8.10, width:3.8, depth:1.75, pin:{x:10.73,z:8.10}},
  {id:'potatoAnnex', name:'씨감자밭 곁이랑', x:13.15, z:12.05, width:3.8, depth:1.75, pin:{x:10.73,z:12.05}},
];
export const POTATO_PATH = [[8.7,.7],[10.38,2.88],[10.53,5.40],[10.73,8.10],[10.73,12.05]];
export function potatoPlotAt(x,z,margin=0){
  return POTATO_PLOTS.find(p=>Math.abs(x-p.x)<=p.width/2+margin && Math.abs(z-p.z)<=p.depth/2+margin);
}
