import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Raycaster,Vector2,Vector3} from 'three';
import {createFenceEditorView} from '../src/fence-editor-view.js';
import {createGardenFence} from '../src/garden-fence-3d.js';
import {FENCE_LINES} from '../src/garden-fence.js';

const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
const mid=(a,b,y=0)=>new Vector3((a[0]+b[0])/2,y,(a[1]+b[1])/2);
function rayTo(camera,p){const v=p.clone().project(camera),ray=new Raycaster();ray.setFromCamera(new Vector2(v.x,v.y),camera);return ray;}
function mockLayout(t,view,card){
  const old=globalThis.document;
  globalThis.document={getElementById:()=>({getBoundingClientRect:()=>view}),querySelector:()=>({getBoundingClientRect:()=>card})};
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
}
test('four sections and full-height gate stay in the uncovered canvas on portrait, short landscape and side-panel layouts',t=>{
  const viewport=rect(0,0,320,720),card=rect(6,488,308,226);mockLayout(t,viewport,card);
  const scene=new Group(),ground=(x,z)=>.016*x+.008*z,api=createFenceEditorView(scene,ground),camera=new PerspectiveCamera(44,1,.1,190);
  try{
    const cases=[[320,720,6,488,308,226],[844,390,122,261,600,126],[1120,710,510,420,600,280],[1350,800,915,30,405,740]];
    for(const [w,h,x,y,cw,ch]of cases){
      Object.assign(viewport,rect(0,0,w,h));Object.assign(card,rect(x,y,cw,ch));
      camera.aspect=w/h;camera.updateProjectionMatrix();const projection=camera.projectionMatrix.clone();api.frame(camera,0);
      const all=FENCE_LINES.flat().flatMap(([x,z])=>[new Vector3(x,ground(x,z)+.04,z),new Vector3(x,ground(x,z)+1.36,z)]);
      for(const [x,z]of [FENCE_LINES[0].at(-1),FENCE_LINES[1][0]])all.push(new Vector3(x,ground(x,z)+2.5,z),new Vector3(x,ground(x,z)+1.25,z-1.84));
      let min=Infinity,max=-Infinity;
      for(const v of all){
        const p=v.project(camera),sx=(p.x+1)*w/2,sy=(1-p.y)*h/2;
        assert.ok(sx>=5&&sx<=w-5&&sy>=5&&sy<=h-5,[w,h,sx,sy]);
        assert.ok(sx<x-4||sx>x+cw+4||sy<y-4||sy>y+ch+4,'card covers fence');
        min=Math.min(min,sx);max=Math.max(max,sx);
      }
      assert.ok(max-min>Math.min(w,.95*h)*.60,'farm remains large enough to target');
      assert.ok(camera.projectionMatrix.equals(projection));
    }
  }finally{api.dispose();}
});
test('real merged boards, each corner, gate arbor and swung door leaves are selectable; open ground stays pickable after a preview swap',()=>{
  const root=new Group(),fence=createGardenFence(root,'meadow',FENCE_LINES,()=>0),api=createFenceEditorView(root,()=>0);
  const camera=new PerspectiveCamera(44,1.3,.1,190),draft={sides:['rail','board','wattle','rail'],gate:'arbor'};
  try{
    fence.sync(draft);api.frame(camera,2);
    for(const [i,path]of FENCE_LINES.entries())for(let j=1;j<path.length;j++){
      const p=mid(path[j-1],path[j],.60);assert.equal(api.pick(rayTo(camera,p)),i);
    }
    // The nearest lintel runs 16 cm south of the centre of the open pergola.
    assert.equal(api.pick(rayTo(camera,new Vector3(-.32,2.22,-2.08))),'gate');
    draft.sides[0]='open';draft.gate='swing';fence.sync(draft);fence.update(.4,0,new Vector3(0,0,-2.30));
    for(const leaf of root.getObjectByName('정원 울타리').children.filter(m=>m.userData.fenceSelection==='gate')){
      const g=leaf.geometry;g.computeBoundingBox();const center=g.boundingBox.getCenter(new Vector3());leaf.localToWorld(center);
      assert.equal(api.pick(rayTo(camera,center)),'gate');
    }
    assert.equal(api.pick(rayTo(camera,mid(FENCE_LINES[0][0],FENCE_LINES[0][1],.06))),0);
    assert.equal(api.pick(rayTo(camera,new Vector3(0,0,1.9))),null);
    api.highlight(null);assert.equal(api.pick(rayTo(camera,mid(FENCE_LINES[0][0],FENCE_LINES[0][1]))),null);
  }finally{api.dispose();fence.dispose();}
});
test('the footprint follows both segments and the terrain and repeated selection does not rebuild it',()=>{
  const root=new Group(),ground=(x,z)=>.017*x+.025*z,api=createFenceEditorView(root,ground);api.highlight(3);
  const mark=root.getObjectByName('선택한 울타리의 바닥 테두리'),g=mark.geometry,pos=g.attributes.position;
  assert.ok(mark.visible);for(let i=0;i<pos.count;i++)assert.ok(Math.abs(pos.getY(i)-ground(pos.getX(i),pos.getZ(i))-.061)<1e-6);
  api.highlight(3);assert.equal(mark.geometry,g);let oldFreed=0;g.addEventListener('dispose',()=>oldFreed++);
  api.highlight('gate');assert.equal(oldFreed,1);api.highlight(null);assert.equal(mark.visible,false);
  api.dispose();api.dispose();assert.equal(root.children.length,0);
});
