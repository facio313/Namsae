export const gardenText='"Namsae Sans","Apple SD Gothic Neo","Malgun Gothic",sans-serif';

let pendingFont;

// Canvas textures and exported bitmaps need the bundled face before their final paint.
export function loadGardenFont(){
  if(pendingFont)return pendingFont;
  const fonts=globalThis.document?.fonts;
  if(!fonts)return null;
  const face=Array.from(fonts).find(face=>face.family.replace(/["']/g,'')==='Namsae Sans');
  if(!face||face.status==='loaded'||face.status==='error')return null;
  pendingFont=face.load().then(()=>true,()=>false).finally(()=>{pendingFont=null;});
  return pendingFont;
}

export function afterGardenFonts(redraw,texture){
  const pending=loadGardenFont();
  if(!pending)return;
  let live=true;
  const dispose=()=>{live=false;};
  texture?.addEventListener('dispose',dispose);
  pending.then(loaded=>{
    texture?.removeEventListener('dispose',dispose);
    if(live&&loaded)redraw();
  });
}

export function paintGardenTexture(texture,draw){
  const paint=()=>{draw();texture.needsUpdate=true;};
  paint();afterGardenFonts(paint,texture);
}
