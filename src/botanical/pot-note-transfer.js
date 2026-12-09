import {potNotePrefix,readPotNotes,validPotEntry} from './pot-note-store.js';

export const POT_NOTES_MAX_BYTES=1024*1024;
const maxNotes=5000;
const format='namsae.pot-notes';
const encoder=new TextEncoder();

function checkSize(text){
  if(text.length>POT_NOTES_MAX_BYTES||encoder.encode(text).length>POT_NOTES_MAX_BYTES)
    throw new Error('관찰 파일은 1 MiB까지 가져오거나 내보낼 수 있어요.');
}
function checkCount(length){
  if(length>maxNotes)throw new Error('관찰 파일 하나에는 5,000건까지 담을 수 있어요.');
}
function validId(id,at){
  const start=String(at)+'.';
  if(typeof id!=='string'||id.length>40||!id.startsWith(start))return false;
  const random=id.slice(start.length).split('-');
  return random.length===2&&random.every(n=>/^(0|[1-9]\d{0,9})$/.test(n)&&Number(n)<=0xffffffff);
}
function noteBody({at,pot,soil,poured,drained}){
  return {at,pot,soil,poured,drained};
}

export function exportPotNotes(storage,species){
  const prefix=potNotePrefix(species),notes=[];
  let entries;
  try{({entries}=readPotNotes(storage,species));}
  catch{throw new Error('브라우저 저장공간에서 화분 관찰을 읽을 수 없어요.');}
  for(const entry of entries){
    const id=entry.key.slice(prefix.length);
    if(validId(id,entry.at))notes.push({id,...noteBody(entry)});
  }
  checkCount(notes.length);
  const text=JSON.stringify({format,version:1,species,notes});
  checkSize(text);return text;
}

function incomingNotes(species,text){
  if(typeof text!=='string')throw new Error('지원하지 않는 화분 관찰 파일이에요.');
  checkSize(text);
  let file;
  try{file=JSON.parse(text);}
  catch{throw new Error('화분 관찰 파일을 읽을 수 없어요. JSON 형식을 확인해 주세요.');}
  if(file?.format!==format||file.version!==1)throw new Error('지원하지 않는 화분 관찰 파일 또는 버전이에요.');
  if(typeof file.species!=='string'||!file.species||!Array.isArray(file.notes))
    throw new Error('화분 관찰 파일의 식물 또는 기록 목록이 손상됐어요.');
  if(file.species!==species)throw new Error('다른 식물의 관찰 파일이에요. 해당 식물의 화분 수첩에서 열어 주세요.');
  checkCount(file.notes.length);
  const groups=new Map();
  for(const [index,note] of file.notes.entries()){
    if(!validPotEntry(note)||!validId(note.id,note.at)||Object.keys(note).length!==6)
      throw new Error((index+1)+'번째 화분 관찰 기록이 손상됐어요.');
    const body=JSON.stringify(noteBody(note));
    if(!groups.has(note.id))groups.set(note.id,[]);
    groups.get(note.id).push(body);
  }
  return {groups,count:file.notes.length};
}

function storedBody(raw){
  try{
    const note=JSON.parse(raw);
    if(validPotEntry(note))return JSON.stringify(noteBody(note));
  }catch{ /* A damaged local record still owns its original key. */ }
  return null;
}

export function mergePotNotes(storage,species,text){
  const {groups,count}=incomingNotes(species,text),prefix=potNotePrefix(species);
  const result={added:0,duplicate:0,conflicts:0,remaining:count};
  for(const [id,bodies] of groups){
    const key=prefix+id;
    try{
      const raw=storage.getItem(key);
      if(raw!==null){
        const existing=storedBody(raw),matches=bodies.filter(body=>body===existing).length;
        result.duplicate+=matches;result.conflicts+=bodies.length-matches;
      }else if(bodies.every(body=>body===bodies[0])){
        storage.setItem(key,bodies[0]);
        result.added++;result.duplicate+=bodies.length-1;
      }else{
        // Two incoming versions with no local original have equal standing.
        result.conflicts+=bodies.length;
      }
    }catch{break;}
    result.remaining-=bodies.length;
  }
  return result;
}
