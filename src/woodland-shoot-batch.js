import * as THREE from 'three';
import {woodlandShoot} from './woodland-shoot-geometry.js';

// The same species, variant and detail always generate the same shoot. Keep
// the 57 possible CPU templates (4.84 MiB in total) out of the scene. Each
// BatchedMesh copies their attributes into its own regional GPU buffers.
const shootForms=new Map();
function shootForm(kind,variant,detail){
  const key=kind+'/'+variant+'/'+detail;
  if(!shootForms.has(key))shootForms.set(key,woodlandShoot(kind,variant,detail==='middle',detail==='needles'));
  return shootForms.get(key);
}

function mark(mesh){
  mesh.name='outer-canopy-leaves';mesh.userData.specimenShoots=true;
  mesh.userData.lightCanopy=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
}

// A camera can see different species and both levels of true foliage in one
// frame. Submit their original, separate shapes in one native multi-draw.
export function liveShootBatch(parent,records,material,limit){
  // WebKit exposes multi-draw on Metal, but walking through a thicket and
  // starting its photo lens are both faster with a handful of instanced draws.
  // Avoid constructing and uploading the unused combined geometry there.
  const browser=globalThis.navigator;
  const webkit=browser?.vendor==='Apple Computer, Inc.'||
    /AppleWebKit.*Mobile/.test(browser?.userAgent??'')&&!/Android/.test(browser?.userAgent??'');
  const forms=[],species=new Map();let vertices=0,indices=0;
  for(const r of records){
    const variant=Math.min(2,Math.floor(r.choice*3));
    let variants=species.get(r.kind);
    if(!variants){variants=[];species.set(r.kind,variants);}
    let layout=variants[variant];
    if(!layout){
      const conifer=r.kind==='pine'||r.kind==='fir'||r.kind==='larch';
      layout=variants[variant]={middle:forms.length,fine:forms.length+1,needles:conifer?forms.length+2:null};
      for(const detail of conifer?['middle','fine','needles']:['middle','fine']){
        const form={kind:r.kind,variant,detail,id:forms.length};
        forms.push(form);
        if(!webkit){
          form.geometry=shootForm(r.kind,variant,detail);
          vertices+=form.geometry.attributes.position.count;indices+=form.geometry.index.count;
        }
      }
    }
    r.middleForm=layout.middle;r.fineForm=layout.fine;
    if(layout.needles!==null)r.needlesForm=layout.needles;
  }
  let batch=null,fallback=webkit,switchBackend=false,used=0,previous=0;
  const placements=[],ids=[],groups=new Map(),tint=new THREE.Vector4();
  if(!fallback){
    batch=new THREE.BatchedMesh(limit,vertices,indices,material);
    mark(batch);batch.perObjectFrustumCulled=false;batch.sortObjects=false;parent.add(batch);
    for(const form of forms){
      form.id=batch.addGeometry(form.geometry);delete form.geometry;
    }
    const prepare=batch.onBeforeRender.bind(batch);
    batch.onBeforeRender=(renderer,...args)=>{
      switchBackend=!renderer.extensions.has('WEBGL_multi_draw');
      batch.onBeforeRender=prepare;prepare(renderer,...args);
    };
  }
  function instances(form){
    let mesh=groups.get(form.id);
    if(mesh)return mesh;
    // The instanced backend adds its own mutable shoot-habit buffer and
    // disposes the whole geometry with the garden.
    const g=shootForm(form.kind,form.variant,form.detail).clone();
    g.setAttribute('shootHabit',new THREE.InstancedBufferAttribute(new Float32Array(limit*2),2).setUsage(THREE.DynamicDrawUsage));
    mesh=new THREE.InstancedMesh(g,material,limit);mark(mesh);mesh.count=0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(limit*3),3).setUsage(THREE.DynamicDrawUsage);
    groups.set(form.id,mesh);parent.add(mesh);return mesh;
  }
  parent.userData.cameraPreviewMesh=()=>{
    if(!forms.length)return;
    if(fallback)return groups.values().next().value??instances(forms[0]);
    if(!placements.length){
      // Three chooses a different program once the first coloured instance
      // exists. Keep this slot hidden until the first shoot occupies it.
      const slot=batch.addInstance(forms[0].id);
      batch.setColorAt(slot,tint);
      batch.setVisibleAt(slot,false);
      placements.push(slot);ids.push(forms[0].id);
    }
    return batch;
  };
  return {
    get changed(){return switchBackend;},
    begin(){
      if(switchBackend){batch.removeFromParent();batch.dispose();switchBackend=false;fallback=true;}
      used=0;for(const m of groups.values())m.count=0;
    },
    add(formId,record,matrix,colour){
      const form=forms[formId];
      if(fallback){
        const mesh=instances(form),i=mesh.count++;
        mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,colour);mesh.geometry.attributes.shootHabit.setXY(i,record.habit,record.choice);return;
      }
      let slot=placements[used];
      if(slot===undefined){slot=batch.addInstance(form.id);placements.push(slot);ids.push(form.id);}
      else{
        if(ids[used]!==form.id){batch.setGeometryIdAt(slot,form.id);ids[used]=form.id;}
        if(used>=previous)batch.setVisibleAt(slot,true);
      }
      batch.setMatrixAt(slot,matrix);
      batch.setColorAt(slot,tint.set(colour.r,colour.g,colour.b,record.habit+Math.min(.99999,record.choice)));
      used++;
    },
    finish(){
      if(!fallback){
        for(let i=used;i<previous;i++)batch.setVisibleAt(placements[i],false);
        batch.visible=used>0;previous=used;return;
      }
      for(const mesh of groups.values()){
        mesh.visible=mesh.count>0;if(!mesh.count)continue;
        for(const [a,n]of [[mesh.instanceMatrix,16],[mesh.instanceColor,3],[mesh.geometry.attributes.shootHabit,2]]){
          a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*n);a.needsUpdate=true;
        }
      }
    }
  };
}
