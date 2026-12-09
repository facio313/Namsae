export const potSoilConditions={dry:'말랐어요',moist:'촉촉해요',wet:'축축해요'};
const validVolume=n=>Number.isSafeInteger(n)&&n>=0;
export const potNotePrefix=species=>'namsae.pot-note.v1.'+species+'.';

export function validPotEntry(note){
  return !!note&&Number.isSafeInteger(note.at)&&Number.isFinite(new Date(note.at).getTime())&&
    typeof note.soil==='string'&&Object.hasOwn(potSoilConditions,note.soil)&&validVolume(note.poured)&&
    (note.drained===null||validVolume(note.drained))&&typeof note.pot==='string'&&note.pot.length<=40;
}

export function potWaterBalance(poured,drained){
  // Drainage may include water already in the mix. That observation is still worth keeping.
  if(!validVolume(poured)||!validVolume(drained)||drained>poured||!poured)return null;
  return poured-drained;
}

export function readPotNotes(storage,species){
  const entries=[],start=potNotePrefix(species);
  let unreadable=0;
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(!key?.startsWith(start))continue;
    const raw=storage.getItem(key);
    if(raw===null)continue;
    let note;
    try{note=JSON.parse(raw);}catch{unreadable++;continue;}
    if(validPotEntry(note))entries.push({...note,key});
    else unreadable++;
  }
  entries.sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key));
  return {entries,unreadable};
}
