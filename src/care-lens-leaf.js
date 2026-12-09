import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,MathUtils,Matrix4,Mesh,MeshStandardMaterial,Quaternion,Vector3} from 'three';
import {randomSource} from './random-source.js';
import {carePruningLeaf,metricValue} from './care-lens-specimen.js';

const up=new Vector3(0,1,0),one=new Vector3(1,1,1);
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);

// Move each detail with the exact triangle it was attached to. A single
// transform is shared by its body, legs and pigment in different draw calls.
function leafBinding(leaf){
  if(!leaf.follow)return null;
  const pivot=v(),normal=v(),offset=v(),rotation=new Quaternion(),matrix=new Matrix4();
  let previous=-1;
  return frame=>{
    if(frame!==previous){
      leaf.follow(pivot,normal);rotation.setFromUnitVectors(leaf.normal,normal);
      offset.copy(leaf.point).applyQuaternion(rotation).negate().add(pivot);
      matrix.compose(offset,rotation,one);previous=frame;
    }
    return matrix;
  };
}

function aphid(bugs,at,n,q,size,tint){
  const along=v(0,0,1).applyQuaternion(q),side=v(1,0,0).applyQuaternion(q);
  const seat=at.clone().addScaledVector(n,size*.37),head=seat.clone().addScaledVector(along,size*.80);
  bugs.add('bead',seat,v(size*.60,size*.41,size),tint,q);
  bugs.add('bead',head,v(size*.36,size*.31,size*.36),'#494d32',q);
  for(const sign of [-1,1]){
    for(const j of [-1,0,1])bugs.rod(seat.clone().addScaledVector(along,j*size*.39),
      seat.clone().addScaledVector(side,sign*size*.92).addScaledVector(along,j*size*.71).addScaledVector(n,-size*.29),size*.065,'#535139');
    bugs.rod(head,head.clone().addScaledVector(along,size*.65).addScaledVector(side,sign*size*.45).addScaledVector(n,size*.14),size*.049,'#524e36');
  }
}

function tissueFrame(leaf,turn){
  const n=leaf.normal.clone().normalize(),q=new Quaternion().setFromUnitVectors(up,n);
  q.premultiply(new Quaternion().setFromAxisAngle(n,turn));
  return {n,q,along:v(0,0,1).applyQuaternion(q),side:v(1,0,0).applyQuaternion(q),
    clearance:leaf.clearRadius??.004,at:leaf.point,follow:leafBinding(leaf)};
}

function blotch(spots,frame,lesion,noise){
  const {at,n,q,side,along,clearance}=frame,radius=MathUtils.clamp(clearance*.49,.00032,.0055);
  const spot=at.clone().addScaledVector(side,-Math.min(clearance*.42,.008)).addScaledVector(n,Math.max(.00008,radius*.055));
  spots.add('bead',spot,v(radius,radius*.036,radius*.71),lesion?'#baa767':'#c1b96a',q);
  if(lesion)for(let j=0;j<3;j++){
    const center=spot.clone().addScaledVector(along,(noise()-.5)*radius*.48).addScaledVector(side,(noise()-.5)*radius*.6).addScaledVector(n,radius*.031);
    spots.add('stone',center,v(radius*(.39+noise()*.22),radius*.025,radius*.36),j%2?'#826b45':'#71583d',q);
  }
}

export function makeCareLeaf(entry,bugs,spots,rnd,light,hidden){
  const pest=metricValue(entry.metrics,'pests'),disease=metricValue(entry.metrics,'disease');
  const nitrogen=metricValue(entry.metrics,'nitrogen',60),humidity=metricValue(entry.metrics,'humidity',55);
  const infest=Math.ceil(Math.max(0,pest-10)/12),lesions=Math.ceil(Math.max(0,disease-13)/10),pale=Math.ceil(Math.max(0,35-nitrogen)/12);
  const dew=humidity>73?2:0;
  const leaves=entry.leaves?.length?entry.leaves:[entry.leaf],placed=[],damaged=new Set();
  const count=Math.min(leaves.length,light?8:15,Math.max(infest,lesions+pale,dew));
  if(!count)return [];
  const pool=[entry.leaf,...leaves.filter(l=>l!==entry.leaf).slice(0,64)];
  for(let i=0;i<count;i++){
    let l;
    for(let t=0;t<7;t++){
      const index=i===0?0:Math.floor(rnd()*pool.length);
      const a=pool.splice(index,1)[0];if(!a)break;
      if(placed.every(p=>p.distanceToSquared(a.point)>.000027)){l=a;break;}
    }
    if(!l)continue;
    placed.push(l.point);
    // Triangle inradii on divided leaflets can be sub-millimetre. The bug's
    // middle feet lie on the lamina, even when the neighbouring face is folded.
    const turn=rnd()*Math.PI*2,frame=tissueFrame(l,turn),{n,q,along,side,clearance,at,follow}=frame;
    const size=MathUtils.clamp(clearance*.76,.0005,.0024),id=l.sampleId??i,noise=randomSource(Math.floor(rnd()*0x7fffffff));
    const pestMark={kind:'pest',id};if(l.calyx)pestMark.organ='calyx';
    bugs.bind(follow,pestMark);
    if(i<infest&&!hidden?.has('pest/'+id)){
      aphid(bugs,at.clone().addScaledVector(side,Math.min(clearance*.28,.0019)),n,q,size,i%2?'#80944a':'#667e45');
    }
    // Affected tissue and living insects can share a leaflet. Starving
    // one channel when the specimen is both infested and spotted hides
    // the reason to use the other tool on a low-geometry device.
    if(i<lesions+pale){
      const lesion=i<lesions,tissue=lesion?carePruningLeaf(entry,l,damaged):l;
      if(tissue){
        if(lesion)damaged.add(tissue);
        const markId=tissue.sampleId??i;
        if(!lesion||!hidden?.has('lesion/'+markId)){
          const surface=tissue===l?frame:tissueFrame(tissue,turn);
          spots.bind(surface.follow,lesion?{kind:'lesion',id:markId}:null);
          blotch(spots,surface,lesion,noise);
        }
      }
    }
    if(i<dew){
      spots.bind(follow);const drop=size*.51;
      spots.add('bead',at.clone().addScaledVector(along,clearance*.45).addScaledVector(n,drop*.29),v(drop,drop*.64,drop*.89),'#bfd3ca',q,'water');
    }
  }
  return [...bugs.bake(),...spots.bake()];
}


// The shears carry a clipped fragment or the forceps lift one aphid from the
// point of contact. Small close-up tools do not emit generic soil particles.
export function makeLeafPickup(parent,assets,builder,item,action,point){
  const result=new Group();parent.add(result);result.visible=false;
  const leaf=item.leaves?.reduce((a,b)=>a.point.distanceToSquared(point)<=b.point.distanceToSquared(point)?a:b,item.leaf)??item.leaf;
  const size=MathUtils.clamp((leaf.clearRadius??.003)*.93,.0005,.0024);
  result.quaternion.setFromUnitVectors(up,leaf.normal??up);
  if(action==='removePests'){
    result.name='집게로 들어 올린 해충';
    const b=builder(result,assets,item);aphid(b,v(),up,new Quaternion(),size,'#667e45');b.bake();
  }else{
    result.name='가위에 남은 병반 잎조각';
    const scale=MathUtils.clamp((leaf.width??.020)*.32,.0023,.013);
    const shape=[[0,0,0],[-.58,.08,.20],[-.72,.23,.84],[-.46,.21,1.32],[.02,.26,1.70],[.52,.16,1.12],[.66,.11,.53],[.54,.03,.09],[0,.24,.77]];
    const g=new BufferGeometry(),color=new Color(),positions=[],colors=[];
    for(let i=0;i<8;i++)for(const idx of [8,i,(i+1)%8]){
      positions.push(...shape[idx].map(c=>c*scale));color.set(idx===8?'#826744':idx===2||idx===3?'#a89a5f':'#74824c');colors.push(color.r,color.g,color.b);
    }
    g.setAttribute('position',new Float32BufferAttribute(positions,3));g.setAttribute('color',new Float32BufferAttribute(colors,3));g.computeVertexNormals();
    const mat=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.84}),m=new Mesh(g,mat);
    m.userData.careOwnedGeometry=true;m.userData.careOwnedMaterial=true;result.add(m);
  }
  return result;
}
