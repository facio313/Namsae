import {CARE_SITE_LIMIT, careSiteKey} from './care-address.js';

const carries = new Set(['carry/scion', 'carry/travel', 'carry/transplant']);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fraction = n => Number.isFinite(n) && n >= 0 && n <= 1;
const name = s => typeof s === 'string' && /^[a-z][A-Za-z0-9]{0,36}$/.test(s);
const ownKeys = (o, keys) => Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));

export function validSpecimenRecord(row, elapsed) {
  if (!record(row) || !ownKeys(row, ['seed', 'cropId', 'varietyId', 'identity', ...(row.cuts ? ['cuts'] : [])]) ||
      !Number.isInteger(row.seed) || row.seed <= 0 || row.seed > 0xffffffff ||
      !name(row.cropId) || !name(row.varietyId) || typeof row.identity !== 'string' || row.identity.length > 96) return false;
  if (!row.cuts) return true;
  return record(row.cuts) && Object.keys(row.cuts).length <= 400 && Object.entries(row.cuts).every(([id, cut]) =>
    /^[bl](?:[1-9]\d{0,2})(?:r[0-4]-[a-z0-9]{1,7})?$/.test(id) && record(cut) &&
    ownKeys(cut, ['at', 'time', 'maturity', ...(cut.bud ? ['bud'] : [])]) &&
    (!cut.bud || (id.startsWith('b') && !id.includes('r') && record(cut.bud) && ownKeys(cut.bud,['attach','time']) &&
      fraction(cut.bud.attach) && cut.bud.attach < cut.at && Number.isSafeInteger(cut.bud.time) && cut.bud.time>=0 && cut.bud.time<=cut.time)) &&
    fraction(cut.at) && cut.at < 1 && fraction(cut.maturity) &&
    Number.isSafeInteger(cut.time) && cut.time >= 0 && cut.time <= elapsed);
}

export function validSpecimens(table, elapsed) {
  if (!record(table) || Object.keys(table).length > CARE_SITE_LIMIT + carries.size) return false;
  return Object.entries(table).every(([key,row]) =>
    (carries.has(key) || careSiteKey(key)===key) && validSpecimenRecord(row,elapsed));
}

export function specimenFor(farm, site) {
  const table = farm.specimens ??= {};
  let row = table[site.key];
  const identity = String(site.plantIdentity ?? '');
  if (row?.cropId === site.cropId && row.varietyId === site.varietyId && row.identity === identity) return row;
  // Only the individual seed and its actual cuts are saved. All bud locations,
  // geometry and stages can be reconstructed without storing meshes or an RNG cursor.
  const seed = Math.floor(Math.random() * 0xffffffff) + 1;
  row = {seed, cropId:site.cropId, varietyId:site.varietyId, identity};
  table[site.key] = row;
  return row;
}

export function forgetSpecimen(farm, key, group) {
  const table = farm?.specimens;
  if (!table) return;
  if (group) for (const k of Object.keys(table)) {
    if (k.startsWith(key + '/')) delete table[k];
  }
  delete table[key];
}

export function moveSpecimen(farm, from, to, plant, options) {
  const table = farm?.specimens;
  if (!table || from === to) return;
  const row = table[from];
  delete table[from];
  delete table[to];
  if (row && row.cropId === (plant?.cropId ?? plant?.fruitId) && row.varietyId === plant?.varietyId &&
      (options.sourceIdentity == null || row.identity === String(options.sourceIdentity))) {
    table[to] = {...row, identity:String(options.targetIdentity ?? '')};
  }
}
