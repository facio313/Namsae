import {gardenDaylight} from './sky-orbit.js';
import * as THREE from 'three';
import {Form,point,randomSource} from './model-form.js';
import {PADDY_MUD_TOP,PADDY_PLOTS} from './rice-paddy-layout.js';
import {markBank,paddyBankMaterial} from './paddy-banks.js';
import {paddyWater} from './paddy-water.js';
import {paddyStraw} from './paddy-straw.js';
import {riceHills} from './rice-paddy-plants.js';
import {PADDY_WATER,RICE_VARIETIES} from './rice-paddy.js';

const lerp=THREE.MathUtils.lerp,clamp=THREE.MathUtils.clamp;
function quad(f,a,b,c,d,tint){f.triangle(a,b,c,tint);f.triangle(a,c,d,tint);}

function buriedCobble(f,center,rx,ry,rz,r,tint){
  const angle=(r()-.5)*.50,cs=Math.cos(angle),sn=Math.sin(angle),rings=[[],[]],surface=[[],[]];
  const top=point(center.x+(r()-.5)*rx*.26,center.y+ry,center.z+(r()-.5)*rz*.25);
  const n=7;
  for(let k=0;k<n;k++){
    const a=(k+(r()-.5)*.36)*Math.PI*2/n,c=Math.cos(a),s=Math.sin(a),radius=.84+r()*.15;
    for(const [j,ring] of rings.entries()){
      const shrink=j?.66+r()*.12:1,dx=c*rx*shrink*radius,dz=s*rz*shrink*radius;
      ring.push(point(center.x+dx*cs-dz*sn,center.y+ry*(j?.56+r()*.17:-.57-r()*.14),center.z+dx*sn+dz*cs));
      const a=c/rx,b=s/rz;
      surface[j].push(point(a*cs-b*sn,(j?.69:.12)/ry,a*sn+b*cs).normalize());
    }
  }
  const up=point(0,1,0);
  for(let k=0;k<n;k++){
    const h=(k+1)%n,a=rings[0][k],b=rings[0][h],c=rings[1][k],d=rings[1][h],lo=surface[0],hi=surface[1];
    f.triangle(a,c,b,tint,[lo[k],hi[k],lo[h]]);f.triangle(b,c,d,tint,[lo[h],hi[k],hi[h]]);
    f.triangle(c,top,d,tint,[hi[k],up,hi[h]]);
  }
}

// A narrow retaining bank with a grassy crown and a small carved channel at its western gate.
function embankment(f,p,r){
  const w=p.width/2,d=p.depth/2,y=p.bedY,h=p.bankY;
  const soil=['#685544','#665341','#6c5844','#715a43'],grass=['#89905c','#89915c','#869059','#8b925b'];
  const sides=[[[-w,-d],[w,-d],0,-1],[[w,-d],[w,d],1,0],[[w,d],[-w,d],0,1],[[-w,d],[-w,-d],-1,0]];
  for(const [[x0,z0],[x1,z1],nx,nz] of sides){
    const pieces=Math.ceil(Math.hypot(x1-x0,z1-z0)/.36),rings=[];
    for(let j=0;j<=pieces;j++){
      const t=j/pieces,x=p.x+lerp(x0,x1,t),z=p.z+lerp(z0,z1,t);
      const tx=j===0?x0/w:j===pieces?x1/w:0,tz=j===0?z0/d:j===pieces?z1/d:0;
      const vx=nx||tx,vz=nz||tz,degree=j===0||j===pieces?0:r()-.5;
      const pos=(shift,dy)=>point(x+vx*shift,dy,z+vz*shift);
      rings.push([pos(-.238+degree*.08,y-.013),pos(-.071+degree*.056,h-.138+degree*.045),pos(.090+degree*.033,h+degree*.029),pos(.238+degree*.032,h-.023+degree*.038),pos(.377+degree*.036,h-.20)]);
      if(!j)continue;
      const a=rings[j-1],b=rings[j],cut=nx===-1&&Math.abs((a[0].z+b[0].z)*.5-p.z)<.36;
      if(cut){
        // The water channel has exposed, solid bank ends on both sides.
        const front=[a,b].filter(ring=>Math.abs(ring[0].z-p.z)>.19);
        for(const ring of front){
          const toe=point(ring[4].x,y-.005,ring[4].z);
          f.triangle(ring[0],ring[1],toe,'#766247');
          quad(f,ring[1],ring[2],ring[3],toe,'#766247');f.triangle(ring[3],ring[4],toe,'#766247');
        }
        continue;
      }
      for(let k=0;k<4;k++)quad(f,a[k],a[k+1],b[k+1],b[k],(k===2?grass:soil)[Math.floor(r()*4)]);
      // Stones cluster where the bank turns or was repaired. Their lower
      // halves are buried in the slope, leaving the uneven upper face exposed.
      const patch=Math.sin(j*.81+nx*2.7+nz*4.31)>-.02;
      if(patch&&r()>.34){
        const mid=a[1].clone().lerp(b[1],.23+r()*.53);
        mid.x+=nx*.036;mid.z+=nz*.036;mid.y-=.026;
        const long=.088+.105*r(),thick=.064+.039*r(),h=.052+r()*.039;
        buriedCobble(f,mid,nx?thick:long,h,nz?thick:long,r,r()<.53?'#87826b':'#797965');
      }
      if(r()<.43){
        const root=a[2].clone().lerp(b[3],.30+r()*.43);root.y+=.004;
        const turf=r()>.52?'#829263':'#6e8559';
        for(let n=0;n<5;n++){
          const angle=r()*Math.PI*2,h=.036+.064*r(),len=.019+.048*r(),c=Math.cos(angle),s=Math.sin(angle),w=.0028+r()*.0036;
          const turn=point(root.x+c*len*.35,root.y+h*.67,root.z+s*len*.35),tip=point(root.x+c*len,root.y+h,root.z+s*len);
          const left=point(root.x-s*w,root.y,root.z+c*w),right=point(root.x+s*w,root.y,root.z-c*w);
          f.triangle(left,right,turn,turf);f.triangle(turn,right,tip,turf);
        }
      }
    }
  }
  // Rough, hand-puddled mud covered by the real rising surface.
  f.box(point(p.x,y+PADDY_MUD_TOP-.070,p.z),point(p.width+.11,.14,p.depth+.10),'#635440');
  for(let i=0;i<104;i++){
    const a=point(p.x+(r()-.5)*(p.width-.18),y+.0015,p.z+(r()-.5)*(p.depth-.16)),s=.014+r()*.039;
    f.triangle(a,a.clone().add(point(s*.68,.0004,-s*.47)),a.clone().add(point(s*1.45,.0005,s*.22)),r()<.55?'#7e6b50':'#544934');
  }
}

function sluice(f,p){
  const x=p.x-p.width/2-.12,z=p.z,h=p.bankY,y=p.bedY;
  const wood='#84644a',sunwood='#b2966d',metal='#6b705b',stone='#9a9b81';
  // A real channel, bounded by two cheek walls and projecting to the walkway.
  for(const side of [-1,1]){
    f.box(point(x-.08,y+.13,z+side*.29),point(.78,.32,.13),'#817e66',[0,.015*side,0]);
    f.box(point(x-.11,h-.052,z+side*.29),point(.80,.084,.168),stone);
    f.box(point(x,h+.125,z+side*.265),point(.117,.90,.114),wood,[.013*side,0,0]);
    f.box(point(x,h+.589,z+side*.265),point(.13,.043,.127),sunwood);
    f.box(point(x-.065,h+.30,z+side*.265),point(.018,.072,.13),metal);
    for(const off of [-1,1])f.rock(point(x-.078,h+.30,z+side*.265+off*.034),point(.011,.012,.012),'#bcad84');
  }
  f.box(point(x,h+.41,z),point(.158,.108,.70),'#987456');
  f.box(point(x-.012,h+.468,z),point(.18,.022,.71),sunwood);
  f.box(point(x,h+.44,z),point(.130,.13,.145),metal);
  f.stem(point(x,h+.469,z),point(x,h+.507,z),.064,.059,'#878274',6);
  f.box(point(x-.30,y+.014,z),point(.71,.04,.51),'#665b45');
  // Number of dark lines on the staff also makes the two levels readable at a glance.
  const gx=x-.02,gz=z+.425;
  f.box(point(gx,h+.14,gz),point(.043,.74,.061),'#c8b995');
  for(let j=0;j<6;j++)f.box(point(gx-.023,h-.146+j*.09,gz),point(.007,.012,j%2?.023:.047),'#665f4d');
}
function gate(material,p){
  const f=new Form(),x=p.x-p.width/2-.12;
  for(let j=0;j<3;j++)f.box(point(0,j*.097,0),point(.071,.094,.466),j%2?'#967857':'#9e805b');
  for(const side of [-1,1])f.box(point(-.048,.096,side*.163),point(.031,.265,.044),'#70705a');
  f.stem(point(0,.20,0),point(0,.89,0),.019,.016,'#80775a',8);
  f.box(point(0,.875,0),point(.043,.036,.174),'#b09a69');f.stem(point(0,.874,-.08),point(0,.923,-.08),.015,.014,'#725e48',6);
  f.stem(point(0,.854,0),point(0,.887,0),.028,.029,'#5f6558',8);
  const g=markBank(f.mesh(material,p.name+' 나무 수문판'));g.position.set(x,p.bedY+.052,p.z);return g;
}

export function createRicePaddy(parent,land,farm){
  const root=new THREE.Group();root.name='이슬골 다랑논';parent.add(root);
  const form=new Form(),mat=paddyBankMaterial(),straw=paddyStraw(root);
  function createPlot(p,i,bankForm,host=root){
    embankment(bankForm,p,randomSource(411+i));sluice(bankForm,p);
    const board=gate(mat,p),water=paddyWater(p,land);host.add(board,water.mesh);
    return {p,board,water,hills:riceHills(host,p,i,farm),row:null};
  }
  const plots=PADDY_PLOTS.slice(0,2).map((p,i)=>createPlot(p,i,form));
  let annexBank,annexGroup;
  const bank=markBank(form.mesh(mat,'다랑논의 두 논둑과 수문 기둥'));root.add(bank);
  const cloud=new THREE.Color('#a1b5ae'),daySky=new THREE.Color('#aacdc7'),nightSky=new THREE.Color('#425d68');
  const dayDeep=new THREE.Color('#5f8270'),nightDeep=new THREE.Color('#2b453e'),tone=new THREE.Color();
  const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  let disposed=false;
  function sync(rows){
    if(disposed)return;root.visible=Array.isArray(rows)&&(rows.length===2||rows.length===3);
    if(!root.visible)return;
    if(rows.length===3&&!annexBank){
      const extra=new Form();annexGroup=new THREE.Group();root.add(annexGroup);
      plots.push(createPlot(PADDY_PLOTS[2],2,extra,annexGroup));
      annexBank=markBank(extra.mesh(mat,'동쪽 곁논의 새 논둑과 수문 기둥'));annexGroup.add(annexBank);
    }
    if(annexGroup){annexGroup.visible=rows.length===3;if(!annexGroup.visible)plots[2].row=null;}
    straw.sync(rows);
    rows.forEach((row,i)=>{
      const {p,water,board,hills}=plots[i];
      const level=clamp(row.water,0,1),flow=row.gate==='fill'?1:row.gate==='drain'?-1:0;
      plots[i].row=row;
      water.uniforms.depth.value=level;water.uniforms.flow.value=flow;
      water.mesh.position.y=p.bedY+.013+level*(p.bankY-p.bedY-.102);water.mesh.visible=level>.003;mat.userData.level.value.setComponent(i,water.mesh.position.y);
      board.position.y=p.bedY+.052+(flow>0?.235:flow<0?.129:0);
      hills.sync(row);water.reflection.sync(hills.reflectionMesh,row,water.mesh.position.y);
    });
  }
  function update(time,conditions={}){
    if(disposed||!root.visible)return;
    const daylight=gardenDaylight(conditions);
    const weather=conditions.weatherId,overcast=weather==='rain'?.87:weather==='mist'?.72:weather==='snow'?.59:weather==='cloudy'?.43:.03;
    const movement=reduce?0:weather==='rain'?.035:weather==='cloudy'?.028:weather==='snow'?.018:weather==='mist'?.011:.020;
    tone.copy(daySky).lerp(cloud,overcast);
    for(const {water,hills,row} of plots){
      if(!row)continue;
      const u=water.uniforms;u.clock.value=reduce?0:time;u.light.value=daylight;u.weather.value=overcast+.16;u.rainfall.value=weather==='rain'?1:0;
      u.autumnBank.value=conditions.seasonId==='autumn'?1:0;u.winterBank.value=conditions.seasonId==='winter'?1:0;
      u.sky.value.lerpColors(nightSky,tone,daylight);u.deep.value.lerpColors(nightDeep,dayDeep,daylight);
      hills.update(time,movement,conditions);
    }
  }
  root.visible=false;
  function inspectCultivar(id,hill){
    const plot=plots.find(plot=>plot.p.id===id),row=plot?.row,kind=RICE_VARIETIES[row?.varietyId];
    if(!kind||!root.visible)return null;
    const growth=row.hills?.[hill]??row.growth;
    const young=growth<.58;
    const state=row.canHarvest?'벼 베기 가능':young&&row.water<PADDY_WATER.vegetative?'논물 받기':
      !young&&row.water>PADDY_WATER.ripening?'논물 빼기':row.stageName;
    return {cropId:'rice',varietyId:kind.id,name:kind.name,type:'논벼',state,anchor:plot.hills.inspectionAnchor(hill),
      photoPart:(fine=true)=>{
        const part=plot.hills.photoPart(hill,fine!==false);if(!part)return null;
        // The sparse shoots of a transplant can be followed down to the mud
        // through the water. Their full height keeps the foot on the paper.
        const mud=plot.p.bedY+PADDY_MUD_TOP,water=plot.water.mesh;
        const surface=water.visible?Math.max(mud,water.position.y-.016):mud;
        return {...part,floor:lerp(mud-.006,surface,THREE.MathUtils.smoothstep(growth,.22,.58))};
      }};
  }
  function frameCamera(camera,height){
    if(!root.visible)return;
    const at=camera.userData.plantFocusDistance>0?camera.userData.gardenPhotoFocus:camera.position;
    let closest=null,distance=Infinity;
    for(const plot of plots){
      if(!plot.row?.varietyId)continue;
      const p=plot.p,dx=Math.max(0,Math.abs(at.x-p.x)-p.width/2),dz=Math.max(0,Math.abs(at.z-p.z)-p.depth/2);
      const d=dx*dx+dz*dz;if(d<distance){distance=d;closest=plot;}
    }
    for(const plot of plots)plot.hills.frameCamera(plot===closest&&distance<45?camera:null,height);
  }
  function rainSurface(x,z,out){
    if(!root.visible)return;
    for(const {p,water,row} of plots){
      if(!row)continue;
      if(Math.abs(x-p.x)>p.width*.5-.04||Math.abs(z-p.z)>p.depth*.5-.04)continue;
      out.water=water.mesh.visible;out.y=out.water?water.mesh.position.y:p.bedY;return;
    }
  }
  return {sync,update,frameCamera,inspectCultivar,rainSurface,dispose(){
    if(disposed)return;disposed=true;
    root.removeFromParent();straw.dispose();bank.geometry.dispose();annexBank?.geometry.dispose();mat.dispose();
    for(const {board,water,hills} of plots){board.geometry.dispose();water.mesh.geometry.dispose();water.mesh.material.dispose();water.reflection.dispose();water.horizon?.dispose();hills.dispose();}
    root.clear();
  }};
}
