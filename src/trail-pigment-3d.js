import {Form,makeMaterial,point} from './model-form.js';
import {PIGMENTS} from './field-signs.js';

// A small field box attached to the outside of the bridge railing keeps the
// walking line open. Its three swatches share the color of the field placard.
export function createPigmentBox(group,field,spec){
  const form=new Form(),color=PIGMENTS[spec.id].sample;
  const wood='#80694a',rim='#b2966c',brass='#b5a170';
  form.box(point(0,.05,0),point(.36,.09,.55),wood,undefined,true);
  for(const x of [-.17,.17])form.box(point(x,.11,0),point(.027,.12,.55),rim);
  for(const z of [-.26,.26])form.box(point(0,.11,z),point(.32,.12,.026),rim);
  form.box(point(.166,.29,0),point(.035,.36,.55),wood,[0,0,-.13]);
  form.box(point(.14,.30,0),point(.018,.27,.40),'#cfbe93',[0,0,-.13]);
  for(const z of [-.135,0,.135]){
    form.rock(point(-.01,.14,z),point(.09,.045,.05),color,true);
    form.stem(point(.16,.14,z),point(.16,.15,z+.035),.019,.019,brass,7);
  }
  form.stem(point(0,-.82,0),point(0,.06,0),.05,.05,wood,7);
  const mesh=form.mesh(makeMaterial(),'Wayside pigment box');
  mesh.position.set(spec.bridge.x+spec.bridge.width*.5+.043,field.deck(0)+.87,0);
  group.add(mesh);
}
