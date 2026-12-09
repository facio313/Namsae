import {validSpecimens} from './plant-organ-state.js';
import {CARE_ENCODING,packCareState,unpackCareState} from './plant-care-storage.js';
import {validPlantCare} from './plant-care-state.js';
import {MIN_WALK_PITCH,MAX_WALK_PITCH} from './view-elevation.js';
import { CROPS, REGIONS, restoreFarm } from './farm.js';
import { restoreJournal } from './journal.js';
import { restoreFieldwork } from './fieldwork.js';

export const SAVE_KEY = 'namsae.garden.v1';
export const MAX_SAVE_BYTES = 1024 * 1024;
const BACKUP = SAVE_KEY + '.backup';
const DEPARTURE = SAVE_KEY + '.departure.';
const DEPARTURE_OWNER = SAVE_KEY + '.departure-owner';
const BEFORE_IMPORT = SAVE_KEY + '.before-import';
const DAMAGED = SAVE_KEY + '.damaged';
const DAMAGED_REFS = DAMAGED + '.photo-refs';
const FORMAT = 'namsae.garden';
const VERSION = 2;
const versions = new Set([1, VERSION]);
const envelopeKeys = new Set(['version', 'format', 'revision', 'savedAt', 'farm', 'journal', 'prefs', 'fieldwork', 'positions', 'extensions']);
const defaults = { cropId:'carrot', varietyId:'standard', tool:'plant' };
const messages = {
  empty:'이 브라우저에 저장된 정원이 없어요.',
  loaded:'정원을 불러왔어요.',
  saved:'이 브라우저에 정원을 저장했어요.',
  recovered:'마지막 저장을 읽을 수 없어 직전 백업의 정원을 열었어요.',
  imported:'가져온 정원을 저장했어요.',
  exported:'내보낼 정원 파일을 준비했어요.',
  conflict:'다른 탭에서 정원 저장이 바뀌었어요. 현재 플레이를 파일로 내보낸 뒤 저장된 정원을 다시 열어 주세요.',
  unsupported:'이 게임에서 읽을 수 없는 형식이나 버전이에요. 원본 저장은 보존했어요.',
  invalid:'정원 파일의 내용이 누락되었거나 손상되었어요.',
  unavailable:'브라우저 저장소를 사용할 수 없어요. 현재 정원은 파일로 내보낼 수 있어요.',
  'too-large':'정원 파일은 1 MiB까지 열 수 있어요.',
};
const successful = new Set(['empty','loaded','saved','recovered','imported','exported']);
const reply = (status, extra = {}) => ({ ok:successful.has(status), status, message:messages[status], data:null, revision:0, ...extra });
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);
const encoder = new TextEncoder();

function validSize(text) {
  return text.length <= MAX_SAVE_BYTES && encoder.encode(text).byteLength <= MAX_SAVE_BYTES;
}

// The existing state restorers return fresh objects on invalid input. Compare the
// restored shape to the submitted facts so a damaged file cannot import as a new game.
function compareSnapshot(source, restored) {
  if (source === restored) return null;
  if (!source || !restored || typeof source !== 'object' || typeof restored !== 'object' ||
      Array.isArray(source) !== Array.isArray(restored)) return 'invalid';
  if (Array.isArray(source) && source.length !== restored.length) return 'invalid';
  for (const key of Object.keys(source)) {
    if (!Object.hasOwn(restored, key)) return 'unsupported';
    const error = compareSnapshot(source[key], restored[key]);
    if (error) return error;
  }
  for (const key of Object.keys(restored)) {
    if (Object.hasOwn(source, key)) continue;
    // Before named cultivars and soil treatments, these fields were implicit.
    if (key === 'varietyId' && Object.hasOwn(source, 'cropId')) continue;
    if (key === 'care' && Array.isArray(source.beds)) continue;
    if (key === 'greenhouseBed' && Array.isArray(source.beds) && restored.greenhouseBed === null) continue;
    if (key === 'supplies' && record(source.places)) continue;
    if (['springNursery','tidePool','alpineTerrace','orchard','keeper','riceLower','riceUpper','riceAnnex','potatoHome','potatoAnnex','oxField','oliveTerrace','rainGarden','potYard','gardenGate'].includes(key) && record(source.cottage) && record(source.bridge)) continue;
    return 'invalid';
  }
  return null;
}

function safeExtra(value, depth = 0) {
  if (depth > 24) return false;
  if (value === null || typeof value !== 'object') return true;
  return Object.entries(value).every(([key, child]) =>
    key !== '__proto__' && key !== 'constructor' && key !== 'prototype' && safeExtra(child, depth + 1));
}

function preferences(raw) {
  if (!record(raw) || !safeExtra(raw)) return null;
  const prefs = { ...defaults, ...raw };
  return own(CROPS, prefs.cropId) && own(CROPS[prefs.cropId].varieties, prefs.varietyId) &&
    ['plant','water','harvest','inspect'].includes(prefs.tool) ? prefs : null;
}

function positions(raw) {
  if (!record(raw) || !safeExtra(raw)) return null;
  for (const [regionId, p] of Object.entries(raw)) {
    if (!own(REGIONS, regionId) || !record(p) || !Number.isFinite(p.x) || !Number.isFinite(p.z) ||
        Math.abs(p.x) > 24.01 || Math.abs(p.z) > 24.01) return null;
    if (['angle','yaw','pitch','distance'].some(key => Object.hasOwn(p,key) && !Number.isFinite(p[key]))) return null;
    if ((p.pitch !== undefined && (p.pitch < MIN_WALK_PITCH || p.pitch > MAX_WALK_PITCH)) ||
        (p.distance !== undefined && (p.distance < 5.5 || p.distance > 21))) return null;
  }
  return raw;
}

const discoverySpecies = ['lettuce','eggplant','corn'];

// Six-species files predate both the discovery flags and these inventory and
// journal slots. Only fill a complete old layout; partially missing modern
// records still go through exact validation and can recover from the backup.
function migrateSixSpecies(raw) {
  if (Object.hasOwn(raw.farm,'discoveries')) return;
  const regionalLedgers = Object.keys(REGIONS).map(id => raw.journal.harvests?.[id]);
  const rows = [raw.farm.seeds,raw.farm.harvests,...regionalLedgers];
  if (rows.some(row => !record(row) || discoverySpecies.some(id => Object.hasOwn(row,id)))) return;
  if (discoverySpecies.includes(raw.prefs?.cropId)) return;
  for (const region of Object.values(raw.farm.regions ?? {})) {
    if (!Array.isArray(region?.beds)) return;
    if (region.beds.some(bed => !Array.isArray(bed) || bed.some(cell => discoverySpecies.includes(cell?.cropId)))) return;
  }
  raw.farm.discoveries = Object.fromEntries(discoverySpecies.map(id => [id,false]));
  for (const id of discoverySpecies) {
    raw.farm.seeds[id] = 0;
    raw.farm.harvests[id] = 0;
    for (const ledger of regionalLedgers) ledger[id] = {standard:0,early:0};
  }
}

function decode(raw) {
  if (!record(raw) || !Object.hasOwn(raw,'version')) return reply('invalid');
  if (!versions.has(raw.version) || Object.keys(raw).some(key => !envelopeKeys.has(key)) ||
      (raw.format !== undefined && raw.format !== FORMAT)) return reply('unsupported');
  if (raw.version === VERSION && (raw.format !== FORMAT || !Number.isSafeInteger(raw.revision) ||
      raw.revision < 0 || !Number.isSafeInteger(raw.savedAt) || raw.savedAt < 0 ||
      !record(raw.fieldwork) || !record(raw.prefs) || !record(raw.positions))) return reply('invalid');
  if (!record(raw.farm) || !record(raw.journal)) return reply('invalid');
  if (raw.farm.version !== 1 || raw.journal.version !== 1) {
    return reply(raw.farm.version === undefined || raw.journal.version === undefined ? 'invalid' : 'unsupported');
  }
  for(const key of ['plantCare','specimens']){
    const packed=raw.farm[key];
    if(packed?.encoding===undefined)continue;
    if(packed.version!==1||packed.encoding!==CARE_ENCODING)return reply('unsupported');
    const table=unpackCareState(packed);
    if(!table)return reply('invalid');
    raw={...raw,farm:{...raw.farm,[key]:table}};
  }
  if(raw.farm.plantCare?.version!==undefined&&raw.farm.plantCare.version!==1)return reply('unsupported');
  if (raw.fieldwork?.version !== undefined) return reply('unsupported');
  migrateSixSpecies(raw);
  const farm = restoreFarm(raw.farm);
  const journal = restoreJournal(raw.journal);
  const fieldwork = restoreFieldwork(raw.fieldwork);
  // restoreFarm validates every care field and clones that table losslessly.
  // A rejected table returns a new garden without care. Compare the remaining
  // migrated fields separately rather than validating the entire table twice.
  const {plantCare:submittedCare,...submittedFarm}=raw.farm;
  const {plantCare:restoredCare,...restoredFarm}=farm;
  if(submittedCare!==undefined&&restoredCare===undefined||raw.farm.specimens!==undefined&&farm.specimens===undefined)return reply('invalid');
  const error = compareSnapshot(submittedFarm,restoredFarm) || compareSnapshot(raw.journal, journal) ||
    (raw.fieldwork === undefined ? null : compareSnapshot(raw.fieldwork, fieldwork));
  if (error) return reply(error);
  const prefs = preferences(raw.prefs === undefined ? defaults : raw.prefs);
  const restoredPositions = positions(raw.positions === undefined ? {} : raw.positions);
  if (!prefs || !restoredPositions || (raw.extensions !== undefined && (!record(raw.extensions) || !safeExtra(raw.extensions)))) {
    return reply('invalid');
  }
  const data = { farm, journal, fieldwork, prefs, positions:restoredPositions };
  if (raw.extensions) data.extensions = raw.extensions;
  return reply('loaded', { data, revision:raw.version === VERSION ? raw.revision : 0 });
}

export function parseGameFile(text) {
  if (typeof text !== 'string') return reply('invalid');
  if (!validSize(text)) return reply('too-large');
  try {
    return decode(JSON.parse(text));
  } catch {
    return reply('invalid');
  }
}

function envelope(data, revision, savedAt) {
  return {
    format:FORMAT, version:VERSION, revision, savedAt,
    farm:data.farm, journal:data.journal, prefs:data.prefs ?? defaults,
    fieldwork:data.fieldwork ?? restoreFieldwork(), positions:data.positions ?? {},
    ...(data.extensions ? { extensions:data.extensions } : {}),
  };
}

function sizedEnvelope(raw,text=JSON.stringify(raw)){
  for(const [key,valid] of [['plantCare',validPlantCare],['specimens',validSpecimens]]){
    if(validSize(text))break;
    const table=raw.farm?.[key];
    if(!table||!valid(table,raw.farm.elapsed))continue;
    const packed=packCareState(table);
    if(packed){
      raw={...raw,farm:{...raw.farm,[key]:packed}};
      text=JSON.stringify(raw);
    }
  }
  return {raw,text};
}
function pack(data, revision, savedAt) {
  if (!record(data)) return reply('invalid');
  try {
    return checkedSnapshot(JSON.stringify(envelope(data,revision,savedAt)),false);
  } catch {
    return reply('invalid');
  }
}

/** Create a portable UTF-8 JSON document, including when browser storage is unavailable. */
export function exportGame(data) {
  const file = pack(data, 0, Date.now());
  return file.ok ? reply('exported', { text:file.text }) : file;
}

// The main thread captures the envelope before save() returns. The worker validates
// that exact garden and sends back the compact farm used by the local writer.
export function prepareSaveSnapshot(snapshot) {
  return checkedSnapshot(snapshot,true);
}
function checkedSnapshot(snapshot,local) {
  try {
    const submitted=JSON.parse(snapshot);
    const {raw,text}=sizedEnvelope(submitted,snapshot);
    if(!validSize(text))return reply('too-large');
    // Validate the captured data directly. Newly packed tables came from these
    // same fields. A table already encoded in the input still goes through decode().
    const checked=decode(submitted);
    if(checked.ok){
      if(!local)return {...checked,text};
      for(const key of ['plantCare','specimens']){
        if(raw.farm[key]?.encoding===CARE_ENCODING)checked.data.farm[key]=raw.farm[key];
      }
    }
    return checked;
  }catch{return reply('invalid');}
}

function createSavePreparer(makeWorker){
  let worker=null, sequence=0;
  const pending=new Map();
  function finishOnPage(knownSnapshot,knownResult){
    worker?.terminate();worker=null;
    for(const {snapshot,resolve} of pending.values())resolve(snapshot===knownSnapshot?knownResult:prepareSaveSnapshot(snapshot));
    pending.clear();
  }
  function failed(){
    makeWorker=null;
    finishOnPage();
  }
  function openWorker(){
    if(worker||!makeWorker)return worker;
    try{
      const current=makeWorker();worker=current;
      current.onmessage=({data})=>{
        if(worker!==current)return;
        const task=pending.get(data.id);
        if(task){pending.delete(data.id);task.resolve(data.result);}
      };
      current.onerror=current.onmessageerror=()=>{if(worker===current)failed();};
    }catch{failed();}
    return worker;
  }
  function warm(){
    if(worker)return;
    try{openWorker()?.postMessage({type:'warm'});}catch{failed();}
  }
  function prepare(snapshot,immediate){
    if(immediate)finishOnPage();
    if(immediate||!openWorker())return prepareSaveSnapshot(snapshot);
    return new Promise(resolve=>{
      const id=++sequence;
      pending.set(id,{snapshot,resolve});
      try{worker.postMessage({id,snapshot});}catch{failed();}
    });
  }
  return {warm,prepare,finishOnPage};
}

function browserValue(read) {
  try { return read(); } catch { return undefined; }
}

// A readwrite IndexedDB transaction serializes same-origin writers in browsers
// lacking Web Locks. All localStorage operations run synchronously in its request callback.
function indexedLock(database) {
  let connection;
  function open() {
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const request = database.open('namsae-save-coordination', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('writers');
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Database is blocked'));
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => { db.close(); connection = null; };
          resolve(db);
        };
      }).catch(error => { connection = null; throw error; });
    }
    return connection;
  }
  return async work => {
    const db = await open();
    return new Promise((resolve, reject) => {
      let outcome;
      const tx = db.transaction('writers','readwrite');
      const get = tx.objectStore('writers').get(SAVE_KEY);
      get.onsuccess = () => {
        try { outcome = work(); }
        catch (error) { reject(error); tx.abort(); }
      };
      tx.oncomplete = () => resolve(outcome);
      tx.onabort = () => reject(tx.error ?? new Error('Save transaction interrupted'));
    });
  };
}

function defaultLock() {
  const locks = browserValue(() => globalThis.navigator?.locks);
  if (locks?.request) return work => locks.request(SAVE_KEY, { mode:'exclusive' }, work);
  const database = browserValue(() => globalThis.indexedDB);
  return database ? indexedLock(database) : null;
}

// A page cannot wait for a new Web Lock while it is being discarded. Reserve
// the normal writer lock opportunistically during a pending photo's validation.
function reservePhotoWriter(locks){
  let ended=false,release,timer;
  function end(){
    ended=true;clearTimeout(timer);
    release?.();release=undefined;
  }
  void locks.request(SAVE_KEY,{mode:'exclusive',ifAvailable:true},lock=>{
    if(!lock||ended)return;
    return new Promise(resolve=>{
      release=resolve;
      // Stalled photo workers must let another tab proceed with its normal save.
      timer=setTimeout(end,1000);
    });
  }).catch(end);
  return {get held(){return Boolean(release);},end};
}

// Portable files stay self-contained. Only local heads use immutable image records.
// The distinct envelope also makes earlier builds leave a split local slot untouched.
const LOCAL_FORMAT='namsae.garden.local', LOCAL_VERSION=3;
const PHOTO_KEY=SAVE_KEY+'.photo.', MIRROR_KEY=SAVE_KEY+'.photo-copy.';
const reference=/^[0-9a-z]+-[0-9a-z]+-[0-9a-z]+(?:\.[1-9]\d*)?$/;
const photoImage=s=>typeof s==='string'&&s.length>=120&&s.length<=24040&&/^data:image\/(?:jpeg|webp);base64,/.test(s);

function photoStorage(storage){
  // Reuse immutable references within a locked writer. Reloads, failed writes,
  // cleanup and regular integrity checks invalidate that session cache.
  const hashes=new Map(),verified=new Map();
  function fingerprint(s){
    if(hashes.has(s))return hashes.get(s);
    let a=2166136261,b=5381;
    for(let i=0;i<s.length;i++){const n=s.charCodeAt(i);a=Math.imul(a^n,16777619);b=Math.imul(b,33)^n;}
    const key=s.length.toString(36)+'-'+(a>>>0).toString(36)+'-'+(b>>>0).toString(36);
    if(hashes.size>=100)hashes.clear();hashes.set(s,key);return key;
  }
  function assetsFor(image,newKeys){
    if(verified.has(image))return verified.get(image);
    const hash=fingerprint(image);
    for(let suffix=0;;suffix++){
      const ref=suffix?hash+'.'+suffix:hash;
      const ids=[PHOTO_KEY+ref,MIRROR_KEY+ref],values=ids.map(k=>storage.getItem(k));
      // Never replace another image on a checksum collision. If either copy agrees exactly, repair its bad twin.
      if(!values.includes(image)&&values.some(v=>photoImage(v)&&fingerprint(v)===hash))continue;
      for(const [i,k] of ids.entries())if(values[i]!==image){
        storage.setItem(k,image);
        if(values[i]===null)newKeys.add(k);
      }
      if(verified.size>=100)verified.clear();
      verified.set(image,ref);
      return ref;
    }
  }
  function localize(file,newKeys){
    const album=file.data?.extensions?.photoAlbum;
    if(album?.version!==1||!Array.isArray(album.entries)||album.entries.length>20||!album.entries.some(e=>photoImage(e?.image)))return file.text;
    const input=file.raw??JSON.parse(file.text),refs=[];
    const entries=input.extensions.photoAlbum.entries.map((p,index)=>{
      if(!photoImage(p?.image))return p;
      refs.push([index,assetsFor(p.image,newKeys)]);
      return {...p,image:null};
    });
    return JSON.stringify({...input,version:LOCAL_VERSION,format:LOCAL_FORMAT,photoRefs:refs,
      extensions:{...input.extensions,photoAlbum:{...input.extensions.photoAlbum,entries}}});
  }
  function read(text,includePortable=false){
    if(typeof text!=='string')return reply('invalid');
    if(!validSize(text))return reply('too-large');
    let raw;
    try{raw=JSON.parse(text);}catch{return reply('invalid');}
    if(raw?.format!==LOCAL_FORMAT){
      try{const result=decode(raw);if(includePortable&&result.ok)result.text=text;return result;}catch{return reply('invalid');}
    }
    if(raw.version!==LOCAL_VERSION)return reply('unsupported');
    const refs=raw.photoRefs,entries=raw.extensions?.photoAlbum?.entries;
    if(raw.extensions?.photoAlbum?.version!==1||!Array.isArray(entries)||!Array.isArray(refs)||!refs.length||refs.length>20||entries.length>20)return reply('invalid');
    const seen=new Set();let recovered=false;
    for(const pair of refs){
      if(!Array.isArray(pair)||pair.length!==2)return reply('invalid');
      const [i,ref]=pair;
      if(!Number.isInteger(i)||i<0||i>=entries.length||seen.has(i)||entries[i]?.image!==null||typeof ref!=='string'||ref.length>60||!reference.test(ref))return reply('invalid');
      const hash=ref.split('.')[0],matches=s=>photoImage(s)&&fingerprint(s)===hash;
      let image=storage.getItem(PHOTO_KEY+ref);
      if(!matches(image)){image=storage.getItem(MIRROR_KEY+ref);if(!matches(image))return reply('invalid');recovered=true;}
      entries[i].image=image;seen.add(i);
    }
    delete raw.photoRefs;raw.format=FORMAT;raw.version=VERSION;
    const portable=JSON.stringify(raw);
    if(!validSize(portable))return reply('too-large');
    let restored;
    try{restored=decode(raw);}catch{return reply('invalid');}
    if(recovered&&restored.ok)restored.recoveredPhoto=true;
    if(includePortable&&restored.ok)restored.text=portable;
    return restored;
  }
  function sweep(){
    if(typeof storage.key!=='function')return;
    const keep=new Set();
    for(const key of [SAVE_KEY,BACKUP,BEFORE_IMPORT,DAMAGED]){
      const text=storage.getItem(key);if(text===null)continue;
      if(key===DAMAGED){
        let pin;
        try{pin=JSON.parse(storage.getItem(DAMAGED_REFS));}catch{return;}
        if(pin?.stamp===fingerprint(text)&&Array.isArray(pin.refs)&&pin.refs.every(ref=>typeof ref==='string'&&reference.test(ref))){
          for(const ref of pin.refs)keep.add(ref);
          continue;
        }
      }
      let raw;
      try{raw=JSON.parse(text);}catch{return;} // A damaged head may still contain the only reference to an image.
      if(raw?.format===LOCAL_FORMAT){
        if(raw.version!==LOCAL_VERSION||Object.keys(raw).some(k=>k!=='photoRefs'&&!envelopeKeys.has(k))||!Array.isArray(raw.photoRefs))return;
        for(const pair of raw.photoRefs){
          if(!Array.isArray(pair)||typeof pair[1]!=='string'||!reference.test(pair[1]))return;
          keep.add(pair[1]);
        }
      }else if(!versions.has(raw?.version)||(raw.format!==undefined&&raw.format!==FORMAT))return;
    }
    for(let i=storage.length-1;i>=0;i--){
      const k=storage.key(i),prefix=k?.startsWith(PHOTO_KEY)?PHOTO_KEY:k?.startsWith(MIRROR_KEY)?MIRROR_KEY:null;
      if(prefix&&reference.test(k.slice(prefix.length))&&!keep.has(k.slice(prefix.length))){
        storage.removeItem(k);verified.clear();
      }
    }
  }
  function pinDamaged(text){
    if(typeof storage.key!=='function')return;
    const refs=new Set();
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i),prefix=key?.startsWith(PHOTO_KEY)?PHOTO_KEY:key?.startsWith(MIRROR_KEY)?MIRROR_KEY:null;
      if(prefix&&reference.test(key.slice(prefix.length)))refs.add(key.slice(prefix.length));
    }
    // A truncated manifest can lose its reference list. Retain every image it could
    // have used, without pinning unrelated photos created after the recovery.
    storage.setItem(DAMAGED_REFS,JSON.stringify({stamp:fingerprint(text),refs:[...refs]}));
  }
  return {localize,read,sweep,pinDamaged,forget(){verified.clear();}};
}

/** A single local garden with optimistic conflict detection. load() deliberately accepts a new head. */
export function createSaveSlot(options = {}) {
  const storage = Object.hasOwn(options,'storage') ? options.storage : browserValue(() => globalThis.localStorage);
  const withLock = Object.hasOwn(options,'withLock') ? options.withLock : defaultLock();
  const photoLocks=Object.hasOwn(options,'withLock')?null:browserValue(()=>globalThis.navigator?.locks);
  const now = options.now ?? Date.now;
  const preparer=createSavePreparer(options.makeWorker);
  let head, backupHead, goodText, revision = 0, state = 'empty', generation = 0, opened = false;
  let lastPrefs = {}, extensions, backupStatus, needSweep=true, queue = Promise.resolve();
  const photos=photoStorage(storage);
  let queuedWrites=0,writeOrder=0,activePhoto,departing,departureKey,recoveredDeparture;

  // The page owns the returned garden. Keep opaque preferences and extensions
  // independently, including when quota prevents publishing a recovered page.
  function keepExtras(data) {
    lastPrefs = structuredClone(data?.prefs ?? {});
    extensions = data?.extensions ? structuredClone(data.extensions) : undefined;
  }

  function remember(file, source, status) {
    goodText = source;
    state = status;
    revision = file.revision;
    keepExtras(file.data);
    return reply(status, { data:file.data, revision });
  }

  function load() {
    activePhoto?.end();
    generation++;
    opened = true;backupStatus=undefined;needSweep=true;photos.forget();
    goodText = null; lastPrefs = {}; extensions = undefined; revision = 0; recoveredDeparture = undefined;
    try {
      head = storage.getItem(SAVE_KEY);
      backupHead = storage.getItem(BACKUP);
    } catch {
      state = 'unavailable';
      return reply(state);
    }
    let current;
    try{current=head===null?reply('empty'):photos.read(head);}catch{state='unavailable';return reply(state);}
    if (current.status === 'loaded') {
      const restored=remember(current,head,current.recoveredPhoto?'recovered':'loaded');
      if(current.recoveredPhoto)restored.message='사진 복구본을 사용해 현재 정원을 불러왔어요.';
      return restored;
    }
    // A future schema or a larger file must remain intact even if an older backup exists.
    if (current.status === 'unsupported' || current.status === 'too-large') {
      state = current.status;
      return current;
    }
    if (backupHead !== null) {
      let prior;
      try{prior=photos.read(backupHead);}catch{state='unavailable';return reply(state);}
      backupStatus=prior.status;
      if (prior.ok) return remember(prior, backupHead, 'recovered');
      if (prior.status === 'unsupported' || prior.status === 'too-large') { state = prior.status; return prior; }
    }
    state = head === null && backupHead === null ? 'empty' : 'invalid';
    return reply(state);
  }

  function departureForCurrentHead(text){
    if(!text)return null;
    let entry;
    try{entry=JSON.parse(text);}catch{return null;}
    if(!record(entry)||entry.head!==head||
      (Object.hasOwn(entry,'backup')&&entry.backup!==backupHead))return null;
    const file=parseGameFile(entry.snapshot);
    return file.ok?{...file,text:entry.snapshot}:null;
  }

  function check(reopening=false) {
    if (!opened) return load();
    try {
      if (head !== storage.getItem(SAVE_KEY) || (state === 'recovered' && backupHead !== storage.getItem(BACKUP))) return reply('conflict');
      // A departed tab has already made its newer state durable even when the
      // shared head is still the one both tabs opened. Keep stale writers out.
      const owner=storage.getItem(DEPARTURE_OWNER);
      if(!reopening&&owner?.startsWith(DEPARTURE)&&owner!==departureKey){
        const text=storage.getItem(owner);
        const recoveringSame=recoveredDeparture?.key===owner&&recoveredDeparture.text===text;
        if(!recoveringSame&&departureForCurrentHead(text))return reply('conflict');
      }
    } catch { return reply('unavailable'); }
    return reply(state, { revision });
  }

  // Retain additive preferences and opaque versioned features on ordinary saves.
  function localData(data){
    const next={...data,prefs:{...lastPrefs,...data.prefs}};
    if(extensions)next.extensions={...extensions,...data.extensions};
    return next;
  }

  function writePrepared(prepared, importing, before, expectedGeneration, reopening=false) {
    if (generation !== expectedGeneration) return reply('conflict');
    const current = check(reopening);
    if (current.status === 'conflict' || current.status === 'unsupported' || current.status === 'too-large' ||
        current.status === 'unavailable' || (current.status === 'invalid' && !importing)) return current;
    if (!Number.isSafeInteger(revision + 1)) return reply('unsupported');
    const next = importing ? prepared.data : localData(prepared.data);
    // Both ingredients were independently validated. Their merged extensions
    // may exceed the total portable size, so check the combined envelope.
    const {raw,text}=sizedEnvelope(envelope(next,revision+1,now()));
    if(!Number.isSafeInteger(raw.savedAt)||raw.savedAt<0)return reply('invalid');
    if(!validSize(text))return reply('too-large');
    const written={data:next,revision:revision+1,text,raw};
    // Copy before replacing the primary. Restore the older import undo point if a
    // quota error prevents this import from completing.
    const previousUndo = importing ? storage.getItem(BEFORE_IMPORT) : null;
    let undoChanged=false,backupChanged=false;
    const newKeys=new Set(),previousBackup=backupHead;
    let writtenHead;
    try {
      if(revision%12===0)photos.forget();
      if(needSweep)photos.sweep();
      if (head !== null && head !== goodText){photos.pinDamaged(head);storage.setItem(DAMAGED,head);}
      writtenHead=photos.localize(written,newKeys);
      if (importing) {
        const undo=before??(recoveredDeparture&&departureForCurrentHead(recoveredDeparture.text));
        const previous = undo ? photos.localize(undo,newKeys) : goodText ?? head;
        if (previous !== null && previous !== undefined && previous !== previousUndo) {
          storage.setItem(BEFORE_IMPORT, previous);
          undoChanged = true;
        }
      }
      // Keep an unreadable future backup intact if a compatible primary was restored separately.
      backupStatus ??= backupHead && backupHead !== goodText ? photos.read(backupHead).status : 'loaded';
      if (goodText !== null && head === goodText && backupStatus !== 'unsupported' && backupStatus !== 'too-large') {
        if(backupHead!==goodText){storage.setItem(BACKUP, goodText);backupChanged=true;}
        backupHead=goodText;backupStatus='loaded';
      }
      storage.setItem(SAVE_KEY, writtenHead);
    } catch (error) {
      photos.forget();
      if(backupChanged){
        if(previousBackup===null)storage.removeItem(BACKUP);else storage.setItem(BACKUP,previousBackup);
        backupHead=previousBackup;backupStatus=undefined;
      }
      if (undoChanged) {
        if (previousUndo === null) storage.removeItem(BEFORE_IMPORT);
        else storage.setItem(BEFORE_IMPORT, previousUndo);
      }
      for(const k of newKeys)storage.removeItem(k);
      throw error;
    }
    head=writtenHead;
    if(recoveredDeparture){removeDeparture(recoveredDeparture.key);recoveredDeparture=undefined;}
    // Cleanup is independent of the committed primary. Skip it if the storage device temporarily refuses reads.
    if(needSweep||importing||newKeys.size||revision%12===0){try{photos.sweep();needSweep=false;}catch{needSweep=true;}}
    const result = remember(written, writtenHead, 'loaded');
    if (importing) generation++; // Discard any pending autosaves captured from the replaced garden.
    return reply(importing ? 'imported' : 'saved', { revision, data:importing ? result.data : null });
  }

  function removeDeparture(key){
    try{storage.removeItem(key);}catch{/* A later open can retry cleanup. */}
  }

  // pagehide cannot obtain a new asynchronous lock before the document is discarded.
  // Publish a private, self-contained snapshot without changing any shared head or backup.
  function stageDeparture(data){
    if(!record(data)||departing&&departing.through===Infinity)return;
    const current=check();
    if(!['empty','loaded','recovered'].includes(current.status)||!withLock)return;
    const file=pack(localData(data),0,now());
    if(!file.ok)return;
    try{
      departureKey??=DEPARTURE+globalThis.crypto.getRandomValues(new Uint32Array(4)).join('-');
      const entry={head,backup:state==='recovered'?backupHead:undefined,snapshot:file.text};
      storage.setItem(departureKey,JSON.stringify(entry));
      storage.setItem(DEPARTURE_OWNER,departureKey);
      if(recoveredDeparture){removeDeparture(recoveredDeparture.key);recoveredDeparture=undefined;}
      departing={key:departureKey,prepared:file,generation,through:Infinity};
    }catch{/* If staging is unavailable, the normal locked hide save still runs. */}
  }

  function writeDeparture(){
    if(departing.result)return departing.result;
    const result=writePrepared(departing.prepared,false,undefined,departing.generation);
    if(result.ok||result.status==='conflict'){
      removeDeparture(departing.key);departing.result=result;
    }
    return result;
  }

  function openAfterDeparture(){
    let keys=[];
    try{
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i);
        if(key?.startsWith(DEPARTURE))keys.push(key);
      }
    }catch{return load();}
    if(!keys.length||!withLock)return load();
    return Promise.resolve().then(()=>withLock(()=>{
      const initial=load();
      if(!['empty','loaded','recovered'].includes(initial.status))return initial;
      // Only an exact predecessor may be replaced. Concurrent writers still use
      // the ordinary lock, validation, quota rollback and backup rotation.
      const preferred=storage.getItem(DEPARTURE_OWNER);
      keys.sort((a,b)=>a===preferred?-1:b===preferred?1:a.localeCompare(b));
      for(const key of keys){
        const text=storage.getItem(key),prepared=departureForCurrentHead(text);
        if(!prepared){removeDeparture(key);continue;}
        let result;
        try{result=writePrepared(prepared,false,undefined,generation,true);}
        catch{result=reply('unavailable');}
        if(result.ok)removeDeparture(key);
        else if(result.status==='unavailable'){
          // Only a tab playing this exact exit record may continue from it.
          // Another staged exit or a committed head still invalidates its next write.
          recoveredDeparture={key,text};
          keepExtras(prepared.data);
          return reply('recovered',{revision,data:prepared.data,message:'마지막 정원을 복원했어요. 저장 공간을 확보하거나 파일로 내보낼 수 있어요.'});
        }
      }
      return load();
    })).catch(()=>load());
  }

  function enqueue(ready, importing, before) {
    if (!opened) load();
    activePhoto?.end();
    const expectedGeneration=generation;
    const order=++writeOrder;
    queuedWrites++;
    const attempt = queue.then(async()=>{
      const prepared=await ready;
      if(!prepared.ok)return prepared;
      return withLock?withLock(()=>departing&&order<=departing.through&&!importing?writeDeparture():writePrepared(prepared,importing,before,expectedGeneration)):reply('unavailable');
    }).catch(() => reply('unavailable')).finally(()=>{queuedWrites--;});
    queue = attempt;
    return attempt;
  }

  function save(data,{immediate=false}={}) {
    if(!record(data))return Promise.resolve(reply('invalid'));
    let snapshot;
    try{snapshot=JSON.stringify(envelope(data,0,now()));}catch{return Promise.resolve(reply('invalid'));}
    return enqueue(preparer.prepare(snapshot,immediate),false);
  }

  // Optional changes such as an album photo enter the live garden only after
  // their complete portable file is valid. accept() can then commit that same
  // prepared snapshot, or keep an exportable change in a storage-disabled tab.
  async function stageSave(read,accept,{immediate=false}={}) {
    if(!opened)load();
    const expectedGeneration=generation,at=now();
    const capture=()=>JSON.stringify(envelope(read(),0,at));
    let first;
    try{first=capture();}catch{return reply('invalid');}
    activePhoto?.end();
    const writer=!immediate&&!queuedWrites&&photoLocks?.request?browserValue(()=>reservePhotoWriter(photoLocks)):null;
    let published;
    const end=()=>{writer?.end();if(activePhoto===pending)activePhoto=undefined;};
    function publish(prepared){
      if(!prepared.ok)return prepared;
      if(expectedGeneration!==generation)return reply('conflict');
      return accept(()=>{
        // The same lock protects snapshots written through the ordinary queue.
        if(!writer?.held)return enqueue(prepared,false);
        try{return writePrepared(prepared,false,undefined,expectedGeneration);}
        catch{return reply('unavailable');}
      });
    }
    function finish(){
      if(!writer?.held)return null;
      // Capture once more because the camera may have closed since the shutter.
      let current;
      try{current=capture();}catch{return null;}
      const prepared=prepareSaveSnapshot(current);
      try{
        published=publish(prepared);
        preparer.finishOnPage(first,current===first?prepared:prepareSaveSnapshot(first));
        return prepared.ok?published:null;
      }finally{end();}
    }
    const pending={end,finish};
    activePhoto=pending;
    try{
      let prepared=await preparer.prepare(first,immediate);
      if(published)return published;
      if(!prepared.ok)return prepared;
      if(expectedGeneration!==generation)return reply('conflict');
      let current;
      try{current=capture();}catch{return reply('invalid');}
      if(current!==first)prepared=prepareSaveSnapshot(current);
      return publish(prepared);
    }finally{end();}
  }

  function commitImport(imported,currentData) {
    if (!imported.ok) return Promise.resolve(imported);
    const before = currentData === undefined ? null : pack(currentData, 0, now());
    if (before && !before.ok) return Promise.resolve(before);
    return enqueue(imported, true, before);
  }

  function importFile(text,currentData) {
    return commitImport(parseGameFile(text),currentData);
  }

  function hasBeforeImport() {
    try { return storage.getItem(BEFORE_IMPORT)!==null; } catch { return false; }
  }

  function readBeforeImport(includePortable=true) {
    try {
      const raw = storage.getItem(BEFORE_IMPORT);
      return raw === null ? reply('empty') : photos.read(raw,includePortable);
    } catch { return reply('unavailable'); }
  }

  function restoreBeforeImport(currentData) {
    const previous=readBeforeImport(false);
    return previous.data?commitImport(previous,currentData):Promise.resolve(previous);
  }

  return { load, openAfterDeparture, stageDeparture, resumePage(){if(departing)departing.through=writeOrder;}, check, save, stageSave, finishPhoto:()=>activePhoto?.finish(), warmWriter:preparer.warm, importFile, hasBeforeImport, readBeforeImport, restoreBeforeImport };
}
