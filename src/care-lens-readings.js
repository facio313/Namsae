import {BufferGeometry,CircleGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,RingGeometry,Vector3} from 'three';
import {CARE_METRICS,idealForReading} from './plant-care-catalog.js';
import {metricValue} from './care-lens-specimen.js';

export function groupCareReadings(entries,metric){
  const spec=CARE_METRICS[metric];
  if(!spec||entries.length<2)return [];
  const result=entries.map(entry=>{
    const value=metricValue(entry.metrics,metric,NaN),ideal=idealForReading(metric,entry.careRow??entry);
    const status=value<ideal[0]?'low':value>ideal[1]?'high':'ok';
    const gap=status==='low'?ideal[0]-value:status==='high'?value-ideal[1]:0;
    return {entry,status,value,gap:gap/(spec.max-spec.min)};
  }).filter(r=>Number.isFinite(r.value));
  if(result.length<2||result.every(r=>r.status==='ok'))return [];
  const values=result.map(r=>r.value),difference=Math.max(...values)-Math.min(...values);
  return difference>(spec.max-spec.min)*.065||result.some(r=>r.status!==result[0].status)?result:[];
}
function triangle(){
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute([-.58,-.35,0,.58,-.35,0,0,.62,0],3));return g;
}
export function createCareReadingMarks(scene){
  const host=new Group();host.name='모둠 포기의 측정 표식';scene.add(host);
  const circle=new CircleGeometry(1,24),ring=new RingGeometry(.73,.85,26),arrow=triangle();
  const mat=h=>new MeshBasicMaterial({color:h,side:DoubleSide,depthWrite:false});
  const palette={background:mat('#37483c'),low:mat('#eec583'),high:mat('#b2d6d7'),ok:mat('#d5daab'),focus:mat('#e8e6cf')};
  const marks=new Map(),p=new Vector3(),projected=new Vector3(),at=new Vector3();let rows=[];
  function set(entries,id,located){
    rows=groupCareReadings(entries,id);
    const keep=new Set(rows.map(r=>r.entry.key));
    for(const [key,group] of marks)if(!keep.has(key)){group.removeFromParent();marks.delete(key);}
    for(const row of rows){
      const {entry,status}=row;let group=marks.get(entry.key);
      if(!group){
        group=new Group();const back=new Mesh(circle,palette.background),edge=new Mesh(ring,palette.ok),glyph=new Mesh(arrow,palette.low);
        edge.position.z=.009;glyph.position.z=.016;group.add(back,edge,glyph);host.add(group);marks.set(entry.key,group);
      }
      const [,edge,glyph]=group.children;edge.material=located===entry.key?palette.focus:palette[status];
      glyph.material=palette[status];glyph.geometry=status==='ok'?circle:arrow;
      glyph.scale.setScalar(status==='ok'?.26:Math.min(1.04,.77+row.gap*.83));glyph.rotation.z=status==='low'?Math.PI:0;
    }
  }
  function frame(camera,canvas,stage){
    const placed=[];
    for(const {entry} of rows){
      const group=marks.get(entry.key),b=entry.bounds;
      b.getCenter(p);p.y=b.max.y;
      projected.copy(p).project(camera);
      const x=(projected.x+1)*canvas.width*.5,y=(1-projected.y)*canvas.height*.5;
      const sx=stage?.left-canvas.left||0,sy=stage?.top-canvas.top||0,sw=stage?.width??canvas.width,sh=stage?.height??canvas.height;
      group.visible=projected.z>=-1&&projected.z<=1&&x>=sx-3&&x<=sx+sw+3&&y>=sy-14&&y<sy+sh;
      if(!group.visible)continue;
      let dx=Math.min(sx+sw-12,Math.max(sx+12,x+9)),dy=Math.max(sy+13,Math.min(sy+sh-13,y-13));
      for(const old of placed)if(Math.hypot(old.x-dx,old.y-dy)<23){
        dx=dx+24<sx+sw-12?dx+24:dx-24;
        if(Math.hypot(old.x-dx,old.y-dy)<23)dy=Math.max(sy+11,dy-20);
      }
      placed.push({x:dx,y:dy});
      at.set(dx*2/canvas.width-1,1-dy*2/canvas.height,projected.z).unproject(camera);
      const depth=-p.applyMatrix4(camera.matrixWorldInverse).z;
      group.position.copy(at);group.quaternion.copy(camera.quaternion);
      group.scale.setScalar(Math.max(.003,depth*18/(camera.projectionMatrix.elements[5]*canvas.height)));
    }
  }
  return {set,frame,dispose(){host.removeFromParent();rows=[];marks.clear();for(const g of [circle,ring,arrow])g.dispose();Object.values(palette).forEach(m=>m.dispose());}};
}
