import test from 'node:test';
import assert from 'node:assert/strict';
import {Color,Group,Matrix4,PerspectiveCamera,Vector3} from 'three';
import {createCoverWorkProps} from '../src/cover-work-props.js';

const at=new Vector3(-3,.36,.83),player=new Vector3(-3,0,1.53),hand=new Vector3(-3.18,.84,1.32),basket=new Vector3(-2.82,.59,1.40);
function rig(){
  const group=new Group(),work=createCoverWorkProps(group);
  return {group,work,node:name=>group.getObjectByName(name)};
}
const positions=mesh=>{
  const m=new Matrix4();
  return Array.from({length:mesh.count},(_,i)=>{mesh.getMatrixAt(i,m);return new Vector3().setFromMatrixPosition(m);});
};
test('all three seed types travel from the gardener’s grip to the soil and stay inside the wooden rim',()=>{
  const {work,node}=rig(),colors=new Set(),edge=new Vector3(-1.09,.36,.83);
  try{
    assert.equal(work.start('cover-sow','unknown',edge,player),false);
    assert.equal(work.start('cover-sow','rye',new Vector3(0,.39,1.9),player),false);
    for(const id of ['clover','rye','buckwheat']){
      assert.ok(work.start('cover-sow',id,edge,player));work.update(.14,hand,basket);
      const grains=node('풋거름 씨앗과 흙 부스러기'),start=positions(grains);
      assert.equal(start.length,1);assert.ok(start[0].distanceTo(hand)<.024);
      const color=new Color();grains.getColorAt(0,color);colors.add(color.getHex());
      let landed=0;
      for(let t=.40;t<=.89;t+=.015){work.update(t,hand,basket);
        for(const p of positions(grains)){if(p.y>edge.y+.020)continue;
          landed++;assert.ok(Math.abs(p.x+3)<1.892&&Math.abs(p.z)<.873);}}
      assert.ok(landed>20);work.clear();assert.equal(grains.count,0);
    }
    assert.equal(colors.size,3);
  }finally{work.dispose();}
});
test('the three tines penetrate the selected soil, then a species-shaped clump lifts and turns back into the same bed',()=>{
  const {work,node}=rig(),geometries=new Set();
  try{for(const id of ['clover','rye','buckwheat']){
    assert.ok(work.start('cover-turn',id,at,player));work.update(.38,hand,basket);
    const fork=node('세 갈래 손쇠스랑'),root=node('걷어 올린 풋거름과 뿌리'),leaf=node('갈아넣는 포기');
    geometries.add(leaf.geometry);const points=fork.geometry.attributes.position,v=new Vector3();let deep=0;
    for(let i=0;i<points.count;i++){fork.localToWorld(v.fromBufferAttribute(points,i));if(v.y<.36&&v.distanceTo(at)<.25)deep++;}
    assert.ok(deep>6,'tines crossed the surface');
    work.update(.61,hand,basket);assert.ok(root.visible&&root.position.y>at.y+.15);
    assert.ok(node('풋거름 씨앗과 흙 부스러기').count>0);
    work.update(.84,hand,basket);assert.ok(root.scale.x<.46&&root.position.y<at.y+.15);
    work.update(.91,hand,basket);assert.equal(root.visible,false);
    work.start('cover-clear',id,at,player);work.update(.84,hand,basket);
    assert.ok(root.visible&&root.position.distanceTo(basket)<.13);
  }assert.equal(geometries.size,3);}finally{work.dispose();}
});
test('portrait work framing includes hand and selected bed and repeated jobs release shared geometry once',()=>{
  const {group,work,node}=rig();work.start('cover-turn','rye',at,player);work.update(.5,hand,basket);
  const geometry=node('갈아넣는 포기').geometry;let releases=0;geometry.addEventListener('dispose',()=>releases++);
  for(const aspect of [320/780,1120/710]){
    const cam=new PerspectiveCamera(48,aspect,.1,120);
    assert.ok(work.frameCamera(cam,player));const head=player.clone();head.y+=1.62;
    for(const p of [at.clone(),head,hand.clone(),player.clone()]){p.project(cam);assert.ok(Math.abs(p.x)<.94&&Math.abs(p.y)<.96);}
  }
  work.clear();assert.equal(work.frameCamera(new PerspectiveCamera(),player),false);
  work.start('cover-turn','rye',at,player);assert.equal(node('갈아넣는 포기').geometry,geometry);
  work.start('cover-water','rye',at,player);assert.equal(node('세 갈래 손쇠스랑').visible,false);
  work.dispose();assert.equal(releases,1);assert.equal(group.children.length,0);
});
