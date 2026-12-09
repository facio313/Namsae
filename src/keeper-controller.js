import {DAY_SECONDS,getConditions} from './farm.js';
import {KEEPERS,createKeeperSchedule} from './keepers.js';

const first=getConditions({elapsed:0},'meadow');
const initialMinute=first.hour*60+first.minute;

/** Keep a real walking character in step with the same clock used by crops. */
export function controlKeeper(actor,region,world,walkable,farm) {
  actor.setGroundSampler?.(world.groundHeight);
  const person=KEEPERS[region],schedule=createKeeperSchedule(region,world.landmarks,walkable);
  let localTime=farm.elapsed+farm.fraction,invitedUntil=-1,near=false,status=null,talking=false;
  function tick(dt,player,force=false){
    const actual=farm.elapsed+farm.fraction;
    const position=actor.object.position;
    const distance=player?Math.hypot(player.x-position.x,player.z-position.z):Infinity;
    if(force||actual-localTime>110||actual<localTime){localTime=actual;invitedUntil=-1;}
    else if(!talking&&actual>invitedUntil&&!(near&&distance<1.7))localTime=Math.min(actual,localTime+dt*1.55);
    const c=getConditions({elapsed:localTime},region);
    c.minuteExact=(initialMinute+localTime*1440/DAY_SECONDS)%1440;
    const next=schedule.sample(c);
    const moved=force?0:Math.hypot(next.x-position.x,next.z-position.z);
    const speed=dt>0?moved/dt:0;
    status=next;
    actor.object.visible=next.visible;
    position.set(next.x,world.groundHeight(next.x,next.z),next.z);
    near=!!player&&next.visible&&Math.hypot(player.x-next.x,player.z-next.z)<1.7;
    if(!next.visible)return;
    actor.setClimate?.(c,{dt});
    const angle=near||talking?Math.atan2(player.x-next.x,player.z-next.z):next.angle;
    const current=actor.object.rotation.y;
    actor.object.rotation.y=force?angle:current+Math.atan2(Math.sin(angle-current),Math.cos(angle-current))*Math.min(1,dt*7);
    actor.update(dt,{moving:speed>.04,speed,talking:talking||near,working:!next.moving&&!near&&!talking});
  }
  tick(0,null,true);
  return {
    tick,
    get marker(){return {x:status.x,z:status.z,visible:status.visible,name:person.name,place:status.place};},
    get home(){return schedule.home;},
    invite(){
      if(!status.visible)return false;
      invitedUntil=farm.elapsed+42;return true;
    },
    get invited(){return farm.elapsed<=invitedUntil;},
    cancelInvite(){invitedUntil=-1;},
    beginTalk(){talking=true;invitedUntil=-1;},
    endTalk(){if(!talking)return;talking=false;if(near)invitedUntil=farm.elapsed+1;},
    get talking(){return talking;},
    animateTalk(dt){actor.update(dt,{moving:false,speed:0,talking:true,working:false});},
    dispose(){actor.dispose();}
  };
}
