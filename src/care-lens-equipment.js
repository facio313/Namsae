import {
  Box3,BoxGeometry,BufferGeometry,Color,CylinderGeometry,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,
  Matrix4,MeshStandardMaterial,Quaternion,Raycaster,Vector3
} from 'three';
import {careAddress,careSiteKey,careSitePosition,resolveCareSite} from './care-sites.js';
import {carePlantSource,careSourceBounds} from './care-lens-specimen.js';
import {RICE_HILLS} from './rice-paddy-layout.js';
import {WIND_SIDES,careWindBearing} from './garden-wind.js';
import {randomSource} from './random-source.js';
import {scannedMaterial} from './surface-maps.js';
import {careSampleWindow} from './care-lens-window.js';

const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),p=(x=0,y=0,z=0)=>new Vector3(x,y,z),up=p(0,1,0);
const ids=['mulch','shade','screen','vent'];
const fit={
  cover:[.12,.21,.81],border:[.055,.075,.38],bed:[.36,.55,1.95],pot:[.21,.29,1.25],runner:[.075,.095,.23],tray:[.108,.135,.31],case:[.15,.185,.40],
  hall:[.33,.53,1.57],rice:[.245,.27,1.36],tree:[.65,.98,2.78],graft:[.65,.98,2.78],island:[.39,.83,2.27],mist:[.39,.68,1.65],
};
function inWorld(ctx,a){
  if(ctx.trip||!a)return false;
  const room=ctx.room?.kind;
  if(room==='island'||room==='mist')return a.kind===room;
  if(a.regionId!==ctx.region)return false;
  if(room==='cottage')return a.kind==='case'||a.kind==='tray';
  if(room==='conservatory')return a.kind==='hall';
  return !room&&!['case','tray','hall','mist','island'].includes(a.kind);
}

// A graft grows on the same stock and uses the stock's installation.
const equipmentSite=site=>site.kind==='graft'?{...site,kind:'tree'}:site;

// One old terrace setting can be inherited by all physical hills. Local
// overrides stay independent even when their level was explicitly set to zero.
export function equippedCareSites(ctx){
  const soils=ctx.farm?.plantCare?.soils;if(!soils||ctx.trip)return [];
  const rows=new Map();
  for(const [key,soil] of Object.entries(soils)){
    const a=careAddress(key);if(!inWorld(ctx,a)||a.kind==='graft'||!ids.some(id=>soil.settings?.[id]>0))continue;
    if(a.kind==='rice'&&a.hill===undefined){
      for(let hill=0;hill<RICE_HILLS;hill++){
        const site={...a,hill},localKey=careSiteKey(site),own=soils[localKey],settings={...soil.settings};
        if(own)for(let i=0;i<ids.length;i++)if((own.gearMask??15)&(1<<i))settings[ids[i]]=own.settings[ids[i]];
        const facing=own&&((own.gearMask??15)&4)?own.screenFacing??'auto':soil.screenFacing??'auto';
        if(ids.some(id=>settings[id]>0))rows.set(localKey,{site,key:localKey,settings,facing});
      }
    }else if(a.kind!=='rice'||!soils['rice/'+a.regionId+'/'+a.slot]||a.hill===undefined){
      rows.set(key,{site:a,key,settings:soil.settings,facing:soil.screenFacing??'auto'});
    }else if(a.kind==='rice'&&a.hill!==undefined){
      const whole=soils['rice/'+a.regionId+'/'+a.slot];
      if(!ids.some(id=>whole.settings?.[id]>0))rows.set(key,{site:a,key,settings:soil.settings,facing:soil.screenFacing??'auto'});
    }
  }
  return [...rows.values()];
}

function strawBlade(){
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute([-.44,0,-.50,.43,.14,-.46,-.55,.41,0,.44,.55,.03,-.12,.04,.55],3));
  geo.setAttribute('uv',new Float32BufferAttribute([0,0,1,0,0,.48,1,.5,.50,1],2));geo.setIndex([0,1,2,1,3,2,2,3,4]);geo.computeVertexNormals();return geo;
}

function buildEquipment(row,batch){
  const {key,root,settings,height:h,radius:r,bearing}=row;
  let seed=7;for(const c of key)seed=Math.imul(seed,31)+c.charCodeAt(0)|0;
  const rnd=randomSource(seed),rad=bearing*Math.PI/180,wind=p(Math.sin(rad),0,-Math.cos(rad)),side=p(-wind.z,0,wind.x);
  const oak=['#afa388','#b9a488','#af977d'],reed=['#c5b88d','#ab9d71','#c9b68b','#ae9b76'];
  const local=(u,y,w)=>root.clone().add(p(u,y,w));
  const windward=(u,y,w)=>root.clone().addScaledVector(side,u).addScaledVector(wind,w).addScaledVector(up,y);
  const roofAxis=p(0,0,1);
  const q=new Quaternion(),m=new Matrix4();
  function put(type,at,scale,color,rotation,move){
    const matrices=batch.get(type)??[];if(!batch.has(type))batch.set(type,matrices);
    matrices.push({m:m.compose(at,rotation??q.identity(),scale).clone(),color:new Color(color),site:key,move});
  }
  function rod(a,b,w,color,move){
    const delta=b.clone().sub(a),length=delta.length();if(length<1e-6)return;
    put('reed',a.clone().lerp(b,.5),p(w,length,w),color,new Quaternion().setFromUnitVectors(up,delta.multiplyScalar(1/length)),move);
  }
  const shade=settings.shade,screen=settings.screen,vent=settings.vent,mulch=settings.mulch;
  if(shade){
    const roof=h+r*.25,post=r*.028,depth=.19+.22*shade;
    for(const u of [-1,1])for(const w of [-1,1])rod(local(u*r,0,w*r*.83),local(u*r,roof,w*r*.83),post,oak[(u+w+2)%3]);
    for(const u of [-1,1])rod(local(u*r,roof,-r*.88),local(u*r,roof,r*.88),r*.025,oak[1]);
    rod(local(-r*1.06,roof,r*.83),local(r*1.06,roof,r*.83),r*.034,reed[1]);
    const far=.83-depth*1.66;
    for(let i=0;i<3+shade*3;i++){
      const u=-.94+1.88*i/(2+shade*3),width=r*(.64/(3+shade*3));
      const a=local(u*r,roof,r*.82),b=local(u*r,roof-r*.075,(.82+far)*.5*r),c=local(u*r,roof,far*r);
      // Each strip is woven and open on either side. The canopy therefore
      // casts bands of real afternoon shadow across the leaves below it.
      const roll=root.clone().addScaledVector(roofAxis,.80*r);
      for(const [lo,hi] of [[a,b],[b,c]]){
        const delta=hi.clone().sub(lo),length=delta.length(),ux=p(1,0,0),uz=delta.clone().normalize(),uy=uz.clone().cross(ux).normalize();
        q.setFromRotationMatrix(new Matrix4().makeBasis(ux,uy,uz));
        put('weave',lo.clone().lerp(hi,.5),p(width*1.75,r*.014,length),i%2?'#aeb099':'#a4a789',q,{roll,wind:roofAxis,r});
      }
    }
    rod(local(-r*1.02,roof,far*r),local(r*1.02,roof,far*r),r*.021,reed[2],{roll:root.clone().addScaledVector(roofAxis,.8*r),wind:roofAxis,r});
  }
  if(row.rolled)for(let i=0;i<5;i++){
    const w=r*(.82+i*.045),y=r*(.034+.02*(i%2));
    rod(windward(-r*.89,y,w),windward(r*.89,y,w),r*.035,reed[i%4]);
  }
  if(screen||vent){
    const level=screen||1,screenH=(h+r*.15)*(.32+.19*level),back=r*.86,across=r*.92;
    for(const u of [-1,1])rod(windward(u*across,0,back),windward(u*across,screenH+r*.07,back),r*.034,oak[u+1]);
    for(const y of [.22,.78])rod(windward(-across,screenH*y,back),windward(across,screenH*y,back),r*.022,'#968b68');
    const n=5+level*3,open=vent/3;
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,u=(2*t-1)*across;
      if(open&&Math.abs(t-.5)<open*.20)continue;
      const lean=(rnd()-.5)*r*.035;
      rod(windward(u,.008,back),windward(u+lean,screenH*(.93+rnd()*.07),back),r*(.035+.008*level),reed[i%4]);
    }
    if(vent){
      const gateW=across*(.14+.22*open),pivot=windward(-gateW,screenH*.12,back);
      const gateDir=side.clone().multiplyScalar(Math.cos(open*1.15)).addScaledVector(wind,-Math.sin(open*1.15));
      for(let i=0;i<4;i++){
        const a=pivot.clone().addScaledVector(gateDir,gateW*.52*i);
        rod(a,a.clone().addScaledVector(up,screenH*.72),r*.033,reed[(i+1)%4]);
      }
      rod(pivot,pivot.clone().addScaledVector(gateDir,gateW*1.75),r*.018,oak[0]);
    }
  }
  if(mulch){
    const n=16+mulch*15;
    for(let i=0;i<n;i++){
      const radius=r*Math.sqrt(.045+rnd()*.91),angle=rnd()*Math.PI*2;
      const u=Math.cos(angle)*radius,w=Math.sin(angle)*radius*.84;
      q.setFromAxisAngle(up,rnd()*Math.PI*2);
      put('straw',local(u,r*(.015+rnd()*.023),w),p(r*(.014+rnd()*.018),r*.025,r*(.15+rnd()*.32)),reed[i%4],q);
    }
  }
}

export function createCareEquipment({context,scene,soilPoint}){
  const cutaway=careSampleWindow();
  let root=null,assets=null,stamp='',world=null,rows=[],focused=new Set();
  let preview=null,previewKey='';
  const caster=new Raycaster(),rayHits=[],matrix=new Matrix4(),offset=p(),box=new Box3();
  function clear(){
    if(root){root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});root.removeFromParent();root=null;}
    world=null;stamp='';rows=[];
  }
  function release(){clear();if(assets){for(const a of Object.values(assets)){a.g.dispose();a.m.dispose();}assets=null;}}
  function fitAt(ctx,row){
    const {site}=row,position=careSitePosition(ctx,site);if(!position)return null;
    const source=carePlantSource(ctx,site),sample=soilPoint(site,position,source)??source?.soilRoot??source?.root;
    if(!sample)return null;
    const bounds=source?careSourceBounds(source):null,[min,max,top]=fit[site.kind],size=bounds?.getSize(p())??p();
    const radius=clamp(Math.max(size.x,size.z)*.36,min,max),height=clamp(size.y*.90+radius*.20,min*.77,top);
    const data=resolveCareSite(ctx,site)??{address:site,indoor:['case','tray','hall'].includes(site.kind)};
    const bearing=WIND_SIDES[row.facing]?.bearing??(ctx.conditions?careWindBearing(data,ctx.conditions):undefined);
    return {...row,root:sample,radius:Math.round(radius*60)/60,height:Math.round(height*36)/36,bearing:(row.settings.screen||row.settings.vent)&&Number.isFinite(bearing)?Math.round(bearing/5)*5:0};
  }
  function sync(){
    const ctx=context(),host=scene();
    if(world&&host!==world)clear();
    const installed=equippedCareSites(ctx);
    if(!installed.length){if(root||assets)release();return;}
    const next=installed.map(row=>fitAt(ctx,row)).filter(Boolean);
    const id=next.map(r=>[r.key,r.root.toArray().map(n=>Math.round(n*120)),r.radius,r.height,r.bearing,...ids.map(k=>r.settings[k])].join('/')).join('|');
    if(id===stamp&&host===world)return;
    clear();if(!next.length){release();return;}
    world=host;stamp=id;rows=next;root=new Group();root.name='밭에 설치한 돌봄 도구';host.add(root);
    assets??={};
    const batch=new Map();for(const row of rows)buildEquipment(row,batch);
    for(const [kind,instances] of batch){
      if(!assets[kind]){
        if(kind==='reed')assets[kind]={g:new CylinderGeometry(.84,1,1,6),m:scannedMaterial('wood',{relief:.46,roughness:.88})};
        if(kind==='weave')assets[kind]={g:new BoxGeometry(1,1,1),m:scannedMaterial('linen',{relief:.69,roughness:.92})};
        if(kind==='straw')assets[kind]={g:strawBlade(),m:new MeshStandardMaterial({roughness:.91,side:DoubleSide})};
        else cutaway.apply(assets[kind].m);
      }
      const {g,m}=assets[kind],mesh=new InstancedMesh(g,m,instances.length);mesh.userData.pieces=instances;
      mesh.name={reed:'갈대발과 대나무 받침',weave:'짜서 펼친 그늘발',straw:'흙 위에 남긴 마른 풀'}[kind];
      mesh.receiveShadow=true;mesh.castShadow=kind!=='straw';
      for(let i=0;i<instances.length;i++){mesh.setMatrixAt(i,instances[i].m);mesh.setColorAt(i,instances[i].color);}
      mesh.computeBoundingBox();mesh.computeBoundingSphere();root.add(mesh);
    }
    setFocus(focused,true);
  }
  function setFocus(sites,force=false){
    const keys=sites instanceof Set?sites:new Set(sites.map(site=>careSiteKey(equipmentSite(site))));
    if(!force&&keys.size===focused.size&&[...keys].every(k=>focused.has(k)))return;
    focused=keys;
    // The gardener rolls back only the inspected overhead blind, enough to
    // reach the foliage. Releasing the lens unrolls it to its saved setting.
    for(const mesh of root?.children??[]){
      let changed=false;
      mesh.userData.pieces.forEach(({m,move,site},i)=>{
        if(!move)return;
        matrix.copy(m);
        if(keys.has(site)){
          const at=offset.setFromMatrixPosition(matrix),along=at.clone().sub(move.roll).dot(move.wind);
          at.addScaledVector(move.wind,-along*.73);matrix.setPosition(at);
          if(mesh.name==='짜서 펼친 그늘발'){matrix.elements[8]*=.27;matrix.elements[9]*=.27;matrix.elements[10]*=.27;}
        }
        mesh.setMatrixAt(i,matrix);changed=true;
      });
      if(changed)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  function clearPreview(){
    if(!preview)return;
    preview.removeFromParent();preview.geometry.dispose();preview.material.dispose();preview.dispose();preview=null;previewKey='';
  }
  function previewScreen(cmd){
    const tapped=careAddress(cmd?.hit?.site);
    if(cmd?.actionId!=='screen'||!tapped||['release','clear'].includes(cmd.phase)){clearPreview();return false;}
    const site=equipmentSite(tapped),key=careSiteKey(site),ctx=context();
    const record=ctx.farm?.plantCare?.soils?.[key],facing=cmd.facing??record?.screenFacing??'auto';
    const dose=clamp(Math.trunc(cmd.dose??1),0,3),settings={mulch:0,shade:0,screen:dose,vent:0};
    const signature=[key,facing,dose].join('/');
    if(preview&&previewKey===signature&&preview.parent===scene())return true;
    clearPreview();
    const row=fitAt(ctx,{site,key,settings:{...settings,screen:Math.max(1,dose)},facing});if(!row)return false;
    row.settings=settings;row.rolled=!dose;
    const batch=new Map();buildEquipment(row,batch);
    const pieces=batch.get('reed');if(!pieces?.length)return false;
    const mat=new MeshStandardMaterial({color:'#c9ce9d',roughness:.85,transparent:true,opacity:.63,depthWrite:false});
    preview=new InstancedMesh(new CylinderGeometry(.84,1,1,6),mat,pieces.length);
    preview.name='방위와 높이를 맞추는 갈대발';previewKey=signature;
    for(const [i,piece] of pieces.entries()){preview.setMatrixAt(i,piece.m);preview.setColorAt(i,piece.color);}
    preview.computeBoundingSphere();scene().add(preview);return true;
  }
  function blocks(ray,at){
    if(!root)return false;
    caster.ray.copy(ray);caster.near=.018;caster.far=ray.origin.distanceTo(at)-.012;
    if(caster.far<=caster.near)return false;
    for(const mesh of root.children){
      if(mesh.name==='흙 위에 남긴 마른 풀'||!ray.intersectsBox(box.copy(mesh.boundingBox).applyMatrix4(mesh.matrixWorld)))continue;
      rayHits.length=0;mesh.raycast(caster,rayHits);if(rayHits.some(hit=>!cutaway.cleared(ray,hit.point)))return true;
    }
    return false;
  }
  return {sync,setFocus,blocks,windowFrame(box,camera){if(root||!box)cutaway.frame(box,camera);},previewScreen,dispose(){clearPreview();release();}};
}
