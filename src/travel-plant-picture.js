import {specimenImage} from './specimen-image.js';

// The images show the corresponding in-world mother plant and its harvest.
export function travelPlantPicture(cropId,varietyId,large=false){
  const src=specimenImage(cropId+'-'+varietyId);
  return '<img class="'+(large?'case-specimen':'case-thumbnail')+'" src="'+src+'" alt="" width="'+(large?126:52)+'" height="'+(large?95:39)+'" decoding="async">';
}
