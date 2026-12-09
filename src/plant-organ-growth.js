import {randomSource} from './random-source.js';
import {DAY_SECONDS} from './garden-weather.js';
import {specimenFor} from './plant-organ-state.js';

const clamp = n => Math.min(1, Math.max(0, n));
const tau = 2 * Math.PI;
const spiral = Math.PI * (3 - Math.sqrt(5));

// Lengths are fractions of a mature specimen's height. Width is the full
// blade breadth relative to its length. Rosettes insert petioles at the crown,
// grasses produce tillers, and orchard scaffolds carry a second order of twigs.
function profile(habit, axes, leaves, blade, breadth) {
  return {habit, axes, leaves, blade, breadth};
}
const forms = {
  monstera:profile('vine', 8, 1, .58, .69), basil:profile('herb', 4, 4, .31, .52),
  rosemary:profile('herb', 6, 9, .12, .13), olive:profile('tree', 5, 4, .18, .24),
  apple:profile('tree', 6, 5, .23, .54), plum:profile('tree', 6, 5, .21, .45),
  satsuma:profile('tree', 7, 5, .20, .46), grape:profile('vine', 5, 5, .33, .81),
  pumpkin:profile('vine', 4, 4, .44, .92), pea:profile('vine', 4, 4, .32, .59),
  taro:profile('rosette', 6, 1, .53, .70), lettuce:profile('rosette', 14, 1, .61, .58),
  carrot:profile('rosette', 8, 1, .57, .47), strawberry:profile('rosette', 8, 1, .43, .83),
  clover:profile('rosette', 7, 1, .29, .94), corn:profile('grass', 1, 10, .75, .12),
  rice:profile('grass', 6, 5, .53, .055), rye:profile('grass', 5, 5, .51, .068),
  ginger:profile('herb', 4, 6, .44, .19), tomato:profile('herb', 5, 4, .43, .59),
  eggplant:profile('herb', 5, 4, .42, .57), lavender:profile('herb', 8, 6, .18, .13),
  buckwheat:profile('herb', 4, 4, .34, .63), daisy:profile('herb', 4, 5, .31, .54),
  gentian:profile('herb', 4, 5, .29, .27), pink:profile('herb', 5, 5, .25, .12),
  cactus:profile('succulent', 4, 2, .44, .61),
};

function structure(form, seed, cropId, graft) {
  const rng = randomSource(seed), unit = (a,b) => a + (b-a)*rng();
  let axes = Math.max(1, Math.round(form.axes * unit(.80,1.16)));
  if (graft) axes = Math.max(2, Math.ceil(axes * .56));
  const {habit} = form, tree = habit === 'tree', rosette = habit === 'rosette', grass = habit === 'grass';
  const vine = habit === 'vine', corn = cropId === 'corn', pad = habit === 'succulent';
  const paired = ['basil','rosemary','olive','lavender','pink','gentian'].includes(cropId);
  const climber = cropId==='monstera';
  const baseAngle = unit(0,tau), handedness = rng() < .5 ? -1 : 1;
  const stemLength = rosette ? .10 : grass && !corn ? .09 : vine ? .68 : tree ? .92 : .67;
  const buds = [];
  let branches = 0, leaves = 0;
  function bud(kind, parentId, attach, angle, inclination, born, length, width) {
    const branch = kind === 'branch', number = branch ? ++branches : ++leaves;
    const id = (branch ? 'b' : 'l') + number;
    buds.push({id, number, kind, parentId, attach, angle, inclination,
      born, duration:unit(.12,.33)*(branch ? 1.6 : 1),
      length:length*unit(.87,1.16), width:width*unit(.79,1.16),
      bend:branch ? unit(-.10,.23) : unit(.09,.63), twist:unit(-.37,.37),
      seed:1 + Math.floor(rng()*0xfffffffe), susceptibility:rng(), senescence:rng()});
    return id;
  }
  const stem = bud('branch', null, 0, baseAngle, unit(.025,.16) + (vine && cropId!=='pea' && !climber ? .93 : 0),
    -.20, stemLength, tree ? .066 : pad ? .065 : .029);
  function lamina(axis, attach, angle, inclination, born, size=1) {
    const length = form.blade * size;
    return bud('leaf', axis, attach, angle, inclination, born, length, length * form.breadth);
  }
  // The first pair appears before the later shoot modules unfurl.
  if (!tree && !pad && !climber) for (let i=0; i<2; i++) {
    lamina(stem, rosette ? .42 : .19, baseAngle + i*Math.PI, .95, -.035 + .015*i, .36);
  }
  for (let i=0; i<axes; i++) {
    const t = (i + unit(.20,.78))/axes;
    const angle = baseAngle + i*spiral*handedness + unit(-.19,.19);
    const born = i===0 ? (tree ? -.06 : -.035) : unit(.02,.09) + t*.58;
    const basal = rosette || grass || pad;
    const attach = basal ? unit(.12,.88) : tree ? .24 + .64*t : .12 + .78*t;
    const slope = grass ? unit(.08,.37) : rosette ? unit(.45,1.29) : tree ? unit(.58,1.14) : vine ? unit(.86,1.54) : unit(.39,1.11);
    const axisLength = rosette ? (cropId==='lettuce' ? .09 : cropId==='taro' ? .55 : .29) :
      grass ? (corn ? .79 : unit(.62,.91)) : tree ? .54 - .16*t : pad ? .43 : .44;
    const axis = corn ? stem : bud('branch', stem, attach, angle, slope, born, axisLength,
      tree ? .034*(1-.35*t) : pad ? .057 : grass ? .018 : .016);
    const count = Math.max(1, Math.round(form.leaves*unit(.80,1.17)));
    for (let j=0; j<count; j++) {
      const order = (j + unit(.20,.75))/count;
      const joint = rosette || climber ? .98 : .16 + .82*order;
      const turn = rosette || climber ? angle : angle + j*(paired ? Math.PI/2 : grass ? Math.PI : spiral)*handedness + unit(-.23,.23);
      const at = born + (rosette ? .017 : .024 + order*unit(.12,.26));
      const leafSlope = rosette ? slope + unit(.04,.48) : pad ? unit(.31,.87) : grass ? unit(.57,1.14) : unit(.80,1.67);
      // Woody leaf clusters grow on distinctly angled twigs.
      if (tree && j%2===0) {
        const twig = bud('branch', axis, joint, turn, unit(.6,1.04), at, unit(.12,.22), .011);
        for (let k=0; k<3; k++) {
          const facing=turn + k*(paired ? Math.PI/2 : spiral), insertion=.35 + k*.29;
          lamina(twig, insertion, facing, leafSlope, at + .018 + k*.025, unit(.78,1.09));
          if (paired) lamina(twig, insertion, facing + Math.PI, leafSlope, at + .020 + k*.025, unit(.78,1.09));
        }
      } else {
        lamina(axis, joint, turn, leafSlope, at, unit(.82,1.09));
        if (paired) lamina(axis, joint, turn + Math.PI, leafSlope, at + .004, unit(.82,1.09));
      }
    }
  }
  return buds;
}

// Primary shoots are emitted in phyllotactic order around the stem. If a
// crop needs more bearing sites, take one twig from each scaffold in turn.
function bearingSites(buds) {
  const stem=buds[0].id, twigs=new Map(), result=[];
  for (const bud of buds) {
    if (bud.kind!=='branch') continue;
    if (bud.parentId===stem) {
      twigs.set(bud.id,[]);
      result.push(bud.id);
    } else twigs.get(bud.parentId)?.push(bud.id);
  }
  const tiers=Math.max(0,...Array.from(twigs.values(),children=>children.length));
  for (let i=0; i<tiers; i++) {
    for (const children of twigs.values()) if (children[i]) result.push(children[i]);
  }
  return result.length ? result : [stem];
}

// A shortened branch can break an axillary bud just below the wound. Its
// emergence clock starts at pruning, even if the parent was already mature.
function recoveryBuds(bud, cut, form, elapsed) {
  const origin = cut.bud ?? {attach:cut.at*.86,time:cut.time};
  const scar = (Math.imul(Math.round(origin.attach*1e6),0x9e3779b1) ^ Math.imul(origin.time+1,0x85ebca6b)) >>> 0;
  const rng = randomSource(bud.seed ^ scar), delay = (.24 + .56*rng()) * DAY_SECONDS;
  const tag = '-'+scar.toString(36);
  const age = (elapsed - origin.time - delay)/DAY_SECONDS;
  if (age <= 0 || (!cut.bud && cut.at < .14) || form.habit==='succulent') return [];
  const id = bud.id + 'r0'+tag, angle = bud.angle + 1.14 + rng()*1.9;
  const lateral = {...bud, id, number:200+bud.number, parentId:bud.id, attach:origin.attach,
    kind:'branch', angle, inclination:Math.max(.22,bud.inclination-.19), length:bud.length*.52, width:bud.width*.52,
    born:0, duration:.8 + rng()*.55, age, seed:1 + Math.floor(rng()*0xfffffffe)};
  const leaves = Array.from({length:3}, (_,i) => ({...lateral, id:'l'+bud.number+'r'+i+tag,
    number:200+4*bud.number+i, kind:'leaf', parentId:id, attach:.28+.31*i, born:.10+.13*i,
    angle:angle+i*spiral, inclination:.81+.69*rng(), length:form.blade*(.60+.22*rng()), width:form.blade*form.breadth*.70,
    duration:.53+.29*rng(), seed:1 + Math.floor(rng()*0xfffffffe), susceptibility:rng(), senescence:rng()}));
  return [lateral,...leaves];
}

function tissue(bud, maturity, study, moisture, growth) {
  const signs = study?.signs ?? {}, disease = clamp(signs.spots ?? 0);
  const nitrogen = clamp(signs.pallor ?? 0), thirst = clamp((.34-moisture)/.34);
  const flooding = clamp((study?.readings?.waterlogging ?? 0)/100);
  const age = maturity * (1 - clamp(bud.born)*.80);
  const vulnerable = bud.susceptibility;
  const yellow = clamp(((nitrogen*1.04 + thirst*.56 + age*.41 + bud.senescence*.43) -
    (.46 + .38*(1-vulnerable))) * 1.90);
  const rot = clamp(((disease*1.33 + flooding*.39 + moisture*.11 + age*.20) -
    (.25 + .58*(1-vulnerable))) * 1.84);
  const bite = clamp(((signs.bite ?? 0) - .30*(1-vulnerable)) * (1.18-.4*bud.senescence));
  return {yellow:yellow*clamp(.3+growth), rot, bite,
    condition:rot >= .35 ? 'rot' : yellow*clamp(.3+growth) >= .39 ? 'yellow' : 'fresh'};
}

export function growPlantOrgans(farm, site, study, development, options={}) {
  const form = forms[site.cropId], row = specimenFor(farm,site);
  const cuts = options.uncut ? {} : row.cuts ?? {};
  const buds = structure(form,row.seed,site.cropId,site.address.kind==='graft');
  const bearingShoots = bearingSites(buds);
  const organs = [], visible = new Map(), growth = site.growth;
  const dormant = form.habit==='tree' && site.cropId!=='satsuma' && development?.stage==='dormant';
  for (const bud of buds) {
    const parent = visible.get(bud.parentId), cut = cuts[bud.id], branch = bud.kind==='branch';
    if (bud.parentId && (!parent || parent.retained <= 0 || bud.attach >= parent.retained && parent.cut)) continue;
    if (dormant && !branch && cut?.at!==0) continue;
    const age = bud.age ?? growth;
    if (age <= bud.born) continue;
    const phase = clamp((age - bud.born)/bud.duration);
    const maturity = cut?.maturity ?? phase * phase * (3 - 2*phase);
    const elongation = .03 + .97*maturity, retained = cut?.at ?? 1;
    const surface = tissue(bud,maturity,study,site.moisture,growth);
    const wilt = branch ? 0 : clamp((.35-site.moisture)/.35)*.43 + surface.rot*.26;
    const organ = {id:bud.id, number:bud.number, kind:bud.kind, parentId:bud.parentId, attach:bud.attach,
      angle:bud.angle, inclination:bud.inclination * (.70+.30*maturity) + .52*wilt,
      length:bud.length*elongation, width:bud.width*(branch ? .25+.75*Math.sqrt(maturity) : .06+.94*maturity),
      bend:bud.bend*(.38+.62*maturity) + wilt, twist:bud.twist, seed:bud.seed, maturity, ...surface,
      retained, cut:cut ? {at:cut.at,time:cut.time} : null, cuttable:Boolean(parent) && retained>0};
    organs.push(organ);
    visible.set(bud.id,organ);
    if (branch && cut && !bud.id.includes('r')) buds.push(...recoveryBuds(bud,cut,form,farm.elapsed));
  }
  return {seed:row.seed, cropId:site.cropId, varietyId:site.varietyId, growth, habit:form.habit,
    elapsed:farm.elapsed, moisture:site.moisture, signs:study?.signs, development, fruitProgress:site.fruitProgress ?? null, bearingShoots, organs};
}

export function keepOrganCut(farm, site, organ, at) {
  const row = specimenFor(farm, site);
  const cuts = row.cuts ??= {};
  const cut = {at, time:farm.elapsed, maturity:organ.maturity};
  if (organ.kind==='branch' && !organ.id.includes('r')) {
    const old = cuts[organ.id];
    const bud = old && (old.bud ?? {attach:old.at*.86,time:old.time});
    if (bud && bud.attach < at && (old.bud || old.at>=.14)) {
      // A second trim above a surviving side shoot leaves its age and scars intact.
      cut.bud = bud;
    } else {
      for (const id of Object.keys(cuts)) {
        if (id.startsWith(organ.id+'r') || id.startsWith('l'+organ.id.slice(1)+'r')) delete cuts[id];
      }
    }
  }
  cuts[organ.id] = cut;
}

export function pruneVisibleOrgan(farm, site, study, kind, at) {
  const model = growPlantOrgans(farm, site, study, study?.development);
  const visible = model.organs.filter(o => o.kind===kind && o.cuttable);
  visible.sort((a,b) => kind==='leaf' ? (b.rot-a.rot || b.yellow-a.yellow || a.number-b.number) :
    (b.width*b.retained - a.width*a.retained));
  const organ = visible.find(o => o.retained > at+.009);
  if (organ) keepOrganCut(farm,site,organ,at);
}

export function plantPartName(organ,cropId) {
  if (organ.kind==='leaf') return cropId==='cactus' ? '줄기 마디' : '잎';
  return organ.parentId ? '가지' : '원줄기';
}
