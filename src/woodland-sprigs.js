import * as THREE from 'three';
import {shootCloud} from './woodland-shoot-cloud.js';
import {landscapeAtlas} from './landscape-atlas.js';

// The four real branch silhouettes share one mipmapped atlas throughout the
// game. Vite's inline URL also keeps the standalone HTML fully portable.
const asset = new URL('./art/woodland-sprigs.webp',import.meta.url);
const foliageTexture=landscapeAtlas(asset,'wild woodland foliage');

export class WoodlandSprigs {
  constructor(terminalDetail=false) {
    this.shoots=terminalDetail?[]:null;this.clouds=[];
    this.positions = [];
    this.colors = [];
    this.normals = [];
    this.uv = [];
    this.habit = [];
    this.color = new THREE.Color();
    this.tones=new Map();
  }
  tone(value){
    if(typeof value!=='string')return value;
    let color=this.tones.get(value);
    if(!color){color=new THREE.Color(value);this.tones.set(value,color);}
    return color;
  }
  branch(root, axis, side, outward, baseTone, tipTone, tile, evergreen = false, kind) {
    baseTone=this.tone(baseTone);tipTone=this.tone(tipTone);
    const x = (tile % 2) * .5, y = (1-Math.floor(tile / 2)) * .5;
    // Rotate a whole twig in space; its geometry never turns to face the camera.
    const variation=Math.sin(root[0]*8.17+root[1]*5.38+root[2]*3.11)*3851;
    const retention=variation-Math.floor(variation);
    if(this.shoots){
      const species=kind??(tile===0?'birch':tile===1?'oak':tile===2?(evergreen?'laurel':'willow'):(evergreen?'fir':'larch'));
      const habit=evergreen?3:tile===3?4:tile;
      const append=(base,run,splay,choice)=>{
        this.shoots.push({x:base[0]+.51*run[0],y:base[1]+.51*run[1],z:base[2]+.51*run[2],root:base,axis:run,side:splay,
          kind:species,choice,habit,baseTone,tipTone,vertex:0});
      };
      const length=Math.hypot(...axis),spread=Math.hypot(...side);
      if(species==='willow'&&Math.max(length,2.6*spread)>1.32){
        // A long overhanging bough bears several season-sized wands. Extending
        // one leaf plate across the entire breadth makes half-metre ribbons.
        const pieces=Math.max(2,Math.ceil(length/1.04)),splay=side.map(v=>v*Math.min(1,.32/spread));
        const at=t=>root.map((v,i)=>v+axis[i]*t+(i===1?.056*length*Math.sin(Math.PI*t):0));
        for(let i=0;i<pieces;i++){
          const base=at(i/pieces),tip=at((i+1)/pieces);
          append(base,tip.map((v,j)=>v-base[j]),splay,(retention+i*.381966)%1);
        }
        if(spread>.39)for(const hand of [-1,1]){
          const base=at(hand<0?.27:.49);
          const run=axis.map((v,j)=>v*.28+side[j]*hand*.67-(j===1?.16*spread:0));
          const wide=splay.map(v=>v*.76);
          append(base,run,wide,(retention+(hand<0?.31:.78))%1);
          if(spread>.57){
            const hanging=base.map((v,j)=>v+run[j]*.63);
            const tip=run.map((v,j)=>v*.47+(j===1?-.24-.22*spread:axis[j]*.10));
            append(hanging,tip,wide,(retention+(hand<0?.71:.17))%1);
          }
        }
      }else append(root,axis,side,retention);
      return;
    }
    for (const [u, v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
      const w = u * 2 - 1;
      for (let i = 0; i < 3; i++) this.positions.push(root[i] + side[i] * w + axis[i] * v);
      this.uv.push(x + .003 + .494 * u, y + .003 + .494 * v);
      this.normals.push(...outward);
      this.habit.push(evergreen?3:tile===3?4:tile,retention);
      this.color.set(v ? tipTone : baseTone);
      this.colors.push(this.color.r, this.color.g, this.color.b);
    }
  }
  finish(group,eye) {
    if(this.shoots){this.clouds=shootCloud(group,this.shoots,eye);return this.clouds[0]??null;}
    if (!this.positions.length) return null;
    const geometry = new THREE.BufferGeometry();
    for (const [name, array, size] of [['position',this.positions,3],['normal',this.normals,3],['color',this.colors,3],['uv',this.uv,2],['leafHabit',this.habit,2]]) {
      geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,size));
      array.length=0;
    }
    geometry.computeBoundingSphere();
    const material = new THREE.MeshLambertMaterial({map:foliageTexture(), vertexColors:true, side:THREE.DoubleSide, alphaTest:.25});
    const mesh = new THREE.Mesh(geometry,material);
    mesh.name='outer-canopy-leaves';
    mesh.castShadow=true;mesh.receiveShadow=true;
    mesh.userData.lightCanopy=true;
    group.add(mesh);
    return mesh;
  }
}
