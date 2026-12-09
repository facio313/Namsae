import {prepareSaveSnapshot} from './save-game.js';

self.onmessage=({data})=>{
  if(data.type==='warm')return;
  const {id,snapshot}=data;
  self.postMessage({id,result:prepareSaveSnapshot(snapshot)});
};
