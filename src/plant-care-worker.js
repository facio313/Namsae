import {forecastPlantCare} from './plant-care.js';

self.addEventListener('message',event=>{
  const {world,selection,action,dose,options}=event.data;
  self.postMessage(forecastPlantCare(world,selection,action,dose,options));
});
