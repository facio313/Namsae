import {DataTexture,NearestFilter,RGBAFormat} from 'three';

const stalks=6,hills=28,diameter=.60,radiusScale=.024;

// Each texel is the intersection of one real culm with the changing water
// plane. Sharing the 28 hill transforms keeps contact, reflection and roots
// aligned even after the nearest hills switch to detailed geometry.
export function riceWaterContact(){
  const bytes=new Uint8Array(hills*stalks*4),texture=new DataTexture(bytes,hills,stalks,RGBAFormat);
  texture.name='논물과 벼줄기가 만나는 자리';texture.minFilter=NearestFilter;texture.magFilter=NearestFilter;
  texture.needsUpdate=true;
  let previous=null,previousY=NaN,previousAge;
  function sync(crop,depth,heights){
    const geometry=crop?.geometry??null,y=crop?depth/crop.scale.y:0,age=crop?.ageVersion;
    if(previous===geometry&&Math.abs(y-previousY)<.0007&&age===previousAge)return;
    previous=geometry;previousY=y;previousAge=age;bytes.fill(0);
    for(let i=0;crop&&i<hills;i++){
      const culms=(crop.geometryAt(i)??geometry)?.userData.culms;
      const localY=y/heights[i],youth=crop.traitsAt(i)?.young??0;
      for(const [j,culm] of (culms??[]).entries()){
        const {nodes,radii,young}=culm;
        function value(k,axis){
          const main=axis==='r'?radii[k]:nodes[k][axis];
          return young&&youth?main+((axis==='r'?young.radii[k]:young.nodes[k][axis])-main)*youth:main;
        }
        if(localY<value(0,'y')-.0001||localY>value(nodes.length-1,'y'))continue;
        let hi=1;while(hi<nodes.length&&value(hi,'y')<localY)hi++;
        if(hi>=nodes.length)continue;
        const lo=hi-1,low=value(lo,'y'),t=Math.max(0,(localY-low)/(value(hi,'y')-low));
        const at=axis=>value(lo,axis)+(value(hi,axis)-value(lo,axis))*t;
        const n=4*(j*hills+i);
        bytes[n]=Math.round((.5+at('x')/diameter)*255);bytes[n+1]=Math.round((.5+at('z')/diameter)*255);
        bytes[n+2]=Math.round(at('r')/radiusScale*255);bytes[n+3]=255;
      }
    }
    texture.needsUpdate=true;
  }
  return {texture,sync,dispose:()=>texture.dispose()};
}

export const stemMeniscus=`
  uniform sampler2D riceContact;
  vec3 waterAtStems(vec2 at,float distanceToEye,float footprint){
    if(riceGrowth<=0.||distanceToEye>11.||footprint>.018)return vec3(0.);
    ivec2 cell=ivec2(floor(at/spacing+vec2(3.5,2.)));
    if(cell.x<0||cell.x>=7||cell.y<0||cell.y>=4)return vec3(0.);
    int i=7*cell.y+cell.x;
    vec4 foot=riceFoot[i];
    vec2 offset=at-foot.xy;
    if(dot(offset,offset)>.0676)return vec3(0.);
    float c=cos(foot.z),s=sin(foot.z);
    vec2 localFoot=vec2(c*offset.x-s*offset.y,s*offset.x+c*offset.y)/foot.w;
    vec2 tilt=vec2(0.);float contactShade=0.;
    for(int k=0;k<6;k++){
      vec4 contact=texture2D(riceContact,vec2((float(i)+.5)/28.,(float(k)+.5)/6.));
      if(contact.a<.5)continue;
      vec2 delta=localFoot-(contact.rg-.5)*.60;
      float lengthToStem=length(delta),radius=contact.b*.024;
      float meniscus=exp(-max(0.,lengthToStem-radius)*215.)*.19;
      contactShade=max(contactShade,.21*exp(-max(0.,lengthToStem-radius)*58.));
      tilt+=delta/max(.001,lengthToStem)*meniscus;
    }
    return vec3(vec2(c*tilt.x+s*tilt.y,-s*tilt.x+c*tilt.y)*(1.-smoothstep(.003,.018,footprint)),contactShade);
  }
`;
