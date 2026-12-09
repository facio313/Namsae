import {CylinderGeometry, ExtrudeGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Shape, TorusGeometry} from 'three';

function metalBlade(hand) {
  const shape=new Shape();
  shape.moveTo(-.40,hand*.057);shape.lineTo(-.39,hand*-.041);shape.lineTo(.06,hand*-.032);
  shape.quadraticCurveTo(.57,hand*-.019,1.06,0);
  shape.quadraticCurveTo(.81,hand*.115,.25,hand*.15);shape.lineTo(-.03,hand*.082);shape.closePath();
  return new ExtrudeGeometry(shape,{depth:.022,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.009,bevelThickness:.006,curveSegments:12});
}

export function makeOrganShears() {
  const tool=new Group(),halves=[];
  const steel=new MeshStandardMaterial({color:0xbac4c0,metalness:.85,roughness:.27});
  const dark=new MeshStandardMaterial({color:0x385145,roughness:.64});
  const screw=new MeshStandardMaterial({color:0xbb9d66,metalness:.68,roughness:.32});
  for(const hand of [-1,1]){
    const arm=new Group(), blade=new Mesh(metalBlade(hand),steel);arm.position.z=hand*.018;
    const handle=new Mesh(new TorusGeometry(.224,.049,12,40),dark);
    handle.scale.set(1.42,.79,.81);handle.position.set(-.66,hand*.104,0);
    handle.rotation.z=-hand*.19;arm.add(blade,handle);tool.add(arm);halves.push(arm);
  }
  const rivet=new Mesh(new CylinderGeometry(.068,.071,.107,20),screw);
  rivet.rotation.x=Math.PI/2;tool.add(rivet);tool.visible=false;
  function closure(value){halves[0].rotation.z=-.28*value;halves[1].rotation.z=.28*value;}
  function place(edge,forward,normal,scale) {
    const x=forward.clone().normalize(),z=normal.clone().projectOnPlane(x).normalize(),y=z.clone().cross(x);
    tool.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x,y,z));
    tool.position.copy(edge).addScaledVector(x,-.78*scale).addScaledVector(z,.085*scale);
    tool.scale.setScalar(scale);tool.visible=true;closure(1);
  }
  function dispose(){
    tool.traverse(n=>n.geometry?.dispose());steel.dispose();dark.dispose();screw.dispose();tool.removeFromParent();
  }
  return {tool,place,closure,dispose};
}
