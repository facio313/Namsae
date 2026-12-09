import {Group} from 'three';
import {Form,point,makeMaterial} from './model-form.js';
import {PADDY_ANNEX as plot,PADDY_CISTERN,annexTerrain} from './rice-paddy-layout.js';

// A covered, walkable channel branches at the existing cistern and feeds the
// western sluice without moving the two original terraces' water levels.
function feeder(ground,mat){
  const cap=new Form(),wet=new Form(),start=PADDY_CISTERN;
  const turns=[[start.x+.62,start.z],[11.2,-12.96],[15.86,-13.22],[16.3,-14.22],[16.3,plot.z],[plot.x-plot.width/2-.16,plot.z]];
  for(let i=1;i<turns.length;i++){
    const [x,z]=turns[i-1],[endX,endZ]=turns[i],dx=endX-x,dz=endZ-z;
    const length=Math.hypot(dx,dz),pieces=Math.ceil(length/.47),angle=Math.atan2(dx,dz);
    for(let j=0;j<pieces;j++){
      const t=(j+.5)/pieces,xx=x+t*dx,zz=z+t*dz,y=ground(xx,zz)+.018;
      cap.box(point(xx,y,zz),point(.22,.045,length/pieces-.01),j%2?'#a49d87':'#97917f',[0,angle,0]);
    }
  }
  const x=plot.x-plot.width/2-.64,exit=plot.x-plot.width/2-.07;
  const gully=(xx,side,lift)=>point(xx,ground(xx,plot.z)+lift,plot.z+side);
  for(const side of [-.10,.10])cap.stem(gully(x,side,.07),gully(exit,side,.07),.045,.039,'#8a8270',5);
  const a=gully(x,-.08,.053),b=gully(x,.08,.053),c=gully(exit,-.08,.053),d=gully(exit,.08,.053);
  wet.triangle(a,b,c,'#8db1a4');wet.triangle(b,d,c,'#9ab7aa');
  return {cap:cap.mesh(mat,'취수정에서 곁논으로 이어지는 덮은 수로'),water:wet.mesh(mat,'곁논 물꼬로 들어오는 물')};
}

export function createPaddyAnnexSite(root,ground,terrain){
  const markers=new Group();root.add(markers);
  const mat=makeMaterial(),wood=new Form(),stakes=new Form(),pin=plot.pin;
  const x=pin.x+.33,z=pin.z+1.0,y=ground(x,z);
  wood.box(point(x,y+.31,z),point(.059,.62,.060),'#7b6249');
  wood.box(point(x,y+.54,z),point(.42,.20,.048),'#987a58');
  for(let i=0;i<3;i++)wood.box(point(x-.12+i*.11,y+.54,z+.03),point(.063,.018,.01),'#d5c299');
  markers.add(wood.mesh(mat,'동쪽 곁논 땅 표지'));
  for(const dx of [-1,1])for(const dz of [-1,1]){
    const x=plot.x+dx*plot.width*.48,z=plot.z+dz*plot.depth*.46,y=ground(x,z);
    stakes.stem(point(x,y,z),point(x,y+.35,z),.029,.021,'#977656',5);
    stakes.box(point(x,y+.29,z),point(.068,.039,.066),'#d2b08a');
  }
  const survey=stakes.mesh(mat,'매입한 땅의 네 모서리 말뚝');survey.visible=false;markers.add(survey);
  let phase='available',channel=null,heights=null;
  return (next,gate)=>{
    survey.visible=next==='owned';
    if((next==='ready')!==(phase==='ready')){
      const vertices=terrain.attributes.position;
      if(!heights){
        heights=[];
        for(let i=0;i<vertices.count;i++){
          const x=vertices.getX(i),z=vertices.getZ(i);
          if(Math.abs(x-plot.x)>plot.width/2+1.5||Math.abs(z-plot.z)>plot.depth/2+1.5)continue;
          const original=vertices.getY(i);heights.push([i,original,annexTerrain(x,z,original)]);
        }
      }
      for(const [i,original,graded] of heights)vertices.setY(i,next==='ready'?graded:original);
      vertices.needsUpdate=true;terrain.computeVertexNormals();
      if(!channel){channel=feeder(ground,mat);markers.add(channel.cap,channel.water);}
    }
    phase=next;
    if(channel){channel.cap.visible=phase==='ready';channel.water.visible=channel.cap.visible&&gate==='fill';}
  };
}
