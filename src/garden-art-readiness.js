// The first shaded frame discovers its terrain maps while compiling the
// material. Keep the loading screen up until those local resources settle.
const pending=new Set();
export function preparingArt(promise){
  pending.add(promise);
  promise.then(()=>pending.delete(promise),()=>pending.delete(promise));
  return promise;
}
export async function firstGardenArt(prepare){
  // Resources are decorative and the game remains playable after a failed
  // image load. A slow connection can finish the remaining art during play.
  let release,active=true;
  const limit=new Promise(resolve=>{release=window.setTimeout(resolve,1800);});
  const ready=Promise.all([Promise.allSettled([...pending]),prepare?.(()=>active)]);
  try{await Promise.race([ready,limit]);}
  finally{active=false;window.clearTimeout(release);}
}
