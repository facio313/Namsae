// A walk key can be released while a previous draw is still on the main
// thread. Keep the actual edges until physics has sampled that interval.
export const WALK_STEP_SECONDS=.05;
const directionKeys=[['KeyW','ArrowUp'],['KeyS','ArrowDown'],['KeyA','ArrowLeft'],['KeyD','ArrowRight']];
const keys=[...directionKeys.flat(),'ShiftLeft','ShiftRight'];
const bits=new Map(keys.map((code,i)=>[code,1<<i]));
const directions=new Map(directionKeys.flatMap(pair=>{
  const mask=bits.get(pair[0])|bits.get(pair[1]);
  return pair.map(code=>[code,mask]);
}));

export function createWalkingKeys(){
  const other=new Set(),changes=[];
  let down=0,reading=null,last=null,released=false,generation=0;
  function change(code,pressed,at){
    const bit=bits.get(code);
    if(!bit){if(pressed)other.add(code);else other.delete(code);return;}
    if(Boolean(down&bit)===pressed)return;
    const before=down,mask=directions.get(code)??0;
    down=pressed?down|bit:down&~bit;
    const direction=Boolean(before&mask)!==Boolean(down&mask)?mask:0;
    changes.push({at,before,released:!pressed,direction});released||=!pressed;
  }
  function resetHistory(at=performance.now()){
    generation++;changes.length=0;released=false;reading=null;last=at;
  }
  function sample(at,dt,advance){
    const start=last??at-dt*1000;
    last=Math.max(at,start);
    if(!changes.length){advance(dt);return;}
    // A delayed RAF can still carry a timestamp from before a blocking
    // draw. Leave later key edges for the frame that advances through them.
    let count=0,hadRelease=false,unseen=0,tapped=false;
    while(count<changes.length&&changes[count].at<=at){
      const edge=changes[count++];
      if(edge.released){
        hadRelease=true;
        if(unseen&edge.direction)tapped=true;
        unseen&=~edge.direction;
      }else if(!edge.shown)unseen|=edge.direction;
    }
    const current=count===changes.length?down:changes[count].before;
    const place=generation;
    try{
      if(!released){
        // Held input responds immediately, even on a stale RAF. It is no
        // longer an unseen tap if released before the next short frame.
        for(let i=count;i<changes.length;i++)changes[i].shown=true;
        advance(dt);return;
      }
      if(!hadRelease||at<=start||(!tapped&&at-start<=WALK_STEP_SECONDS*1000)){
        reading=current;advance(dt);return;
      }
      let cursor=start;
      const scale=dt/(at-start);
      for(let i=0;i<count;i++){
        const edge=changes[i],end=Math.max(cursor,edge.at);
        if(end>cursor){
          reading=edge.before;advance((end-cursor)*scale);
          if(place!==generation)return;
        }
        cursor=end;
      }
      reading=current;
      if(at>cursor)advance((at-cursor)*scale);
    }finally{
      reading=null;
      if(place===generation){
        changes.splice(0,count);released=changes.some(edge=>edge.released);
      }
    }
  }
  return {
    has(code){const bit=bits.get(code);return bit?!!((reading??down)&bit):other.has(code);},
    add(code,at){change(code,true,at);},delete(code,at){change(code,false,at);},
    clear(){other.clear();down=0;resetHistory(null);},resetHistory,sample
  };
}
