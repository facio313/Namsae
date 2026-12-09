// The portable edition provides these small illustrations inside the game file.
export function specimenImage(cropId,varietyId) {
  if(cropId==='basil'||cropId==='basil-standard'){
    if(typeof namsaePortable!=='undefined')return namsaePortable.botanical['./art/basil-light.webp'];
    return new URL('./botanical/art/basil-light.webp',import.meta.url).href;
  }
  if(varietyId==='early'||varietyId==='heirloom')cropId+='-'+varietyId;
  if (typeof __NAMSAE_SPECIMENS__ !== 'undefined') return __NAMSAE_SPECIMENS__[cropId];
  return '/specimens/'+cropId+'.webp';
}
