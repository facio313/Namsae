// Unmount the playable world at the document boundary so its audio, clock,
// WebGL renderer and keyboard controls only run while the garden is open.
function gardenRoute(){return location.hash==='#/garden'||location.hash==='#harvest';}
const inGarden=gardenRoute();
window.addEventListener('hashchange',()=>{
  if(inGarden!==gardenRoute())location.reload();
});

if(inGarden){
  document.getElementById('game').hidden=false;
  document.getElementById('botanical-home').onclick=()=>{location.hash='/';};
  import('./save-ui.js').then(({openGarden})=>openGarden());
}else{
  document.getElementById('botanical').hidden=false;
  import('./botanical/portal.js');
}
