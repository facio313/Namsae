export const POT_YARD={x:6.3,z:12.15,width:6.1,depth:4.9};
export const YARD_PIN={id:'potYard',name:'내 화분 마당',x:2.45,z:12.15};
export const YARD_PATH=[[.9,11],[1.51,11.79],[YARD_PIN.x,YARD_PIN.z]];

export function yardEdge(x,z){
  return Math.max(Math.abs(x-POT_YARD.x)-POT_YARD.width/2,Math.abs(z-POT_YARD.z)-POT_YARD.depth/2);
}

/** A pot must fit completely inside the yard and leave room between rims. */
export function potSpot(rows,x,z,ignoreId=null){
  if(!Number.isFinite(x)||!Number.isFinite(z)||yardEdge(x,z)>0)return null;
  x=Math.round(x*4)/4;z=Math.round(z*4)/4;
  if(yardEdge(x,z)>-.43)return null;
  if(rows.some(p=>p&&p.id!==ignoreId&&Math.hypot(p.x-x,p.z-z)<1.22))return null;
  return {x,z};
}

export function defaultPotSpot(rows,ignoreId=null){
  if(ignoreId!==null){
    const from=rows.find(p=>p?.id===ignoreId);
    if(from)return {x:from.x,z:from.z};
  }
  for(const z of [12,10.75,13.75])for(const x of [4.5,6.25,8]){
    const spot=potSpot(rows,x,z);
    if(spot)return spot;
  }
  return null;
}
