export function footprintSurface(surface,conditions={},isIsland=false){
  const c=conditions??{};
  if(c.indoor||surface==='water')return null;
  if(surface==='sand')return isIsland?'basalt':'sand';
  if(surface==='snow')return 'snow';
  if(surface!=='earth'&&surface!=='grass')return null;
  if(c.weatherId==='snow'||c.snow===true||c.snowCover>.2||c.snow>.2)return 'snow';
  if(surface==='earth'&&(c.weatherId==='rain'||c.rain===true||c.wetness>=.32))return 'mud';
  return null;
}
