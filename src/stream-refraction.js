// The apparent depth of a submerged point changes with the observer's angle.
// Project each visible bed vertex through the flat mean water surface. Shadow
// maps, lighting positions and walking geometry retain the real coordinates.
const projectBed=`
  vec3 bedPosition=cameraPosition+transpose(mat3(viewMatrix))*mvPosition.xyz;
  float bedDepth=-.70-bedPosition.y,eyeHeight=cameraPosition.y+.70;
  if(bedDepth>0.&&eyeHeight>.012&&abs(bedPosition.x)<40.&&projectionMatrix[2][3]<0.){
    float channel=-10.+1.55*sin(bedPosition.x*.145+.4)+.45*sin(bedPosition.x*.35);
    float extent=2.50+.28*sin(bedPosition.x*.26+1.1);
    if(abs(bedPosition.z-channel)<extent){
      vec2 distanceXZ=bedPosition.xz-cameraPosition.xz;
      float range2=dot(distanceXZ,distanceXZ),apparent=.7502*bedDepth;
      // Snell's law gives apparent/real = cos(air) / (n * cos(water)).
      for(int k=0;k<4;k++){
        float vertical=eyeHeight+apparent;
        float cosine2=vertical*vertical/(range2+vertical*vertical);
        apparent=bedDepth*sqrt(cosine2/(.776889+cosine2));
      }
      vec3 apparentEye=mvPosition.xyz+viewMatrix[1].xyz*(bedDepth-apparent);
      gl_Position=projectionMatrix*vec4(apparentEye,1.);
    }
  }
`;

const submerged=new Set(['valley-ground','streambed-gravel','scenery-bankstone','floating-brookweed','개울물 속에 뿌리내린 줄기','wild-tree-boles','다리의 홍예석·천장 돌·포장']);

export function refractStreambed(group){
  const materials=new Set();
  group.traverse(obj=>{if(submerged.has(obj.name))materials.add(obj.material);});
  for(const material of materials){
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+projectBed);
    };
    material.customProgramCacheKey=()=>key+'-stream-bed-optics-1';
  }
}
