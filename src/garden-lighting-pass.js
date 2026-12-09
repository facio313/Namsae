import * as THREE from 'three';
import {careOpticsGLSL} from './care-lens-optics.js';
import {airAlongView,sunlightInAir,outdoorSuns} from './garden-air.js';

const fullscreen=`
  varying vec2 sampleUV;
  void main(){sampleUV=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const visibility=airAlongView+`
  varying vec2 sampleUV;
  uniform sampler2D fieldDepth;
  uniform mat4 inverseLens;
  uniform vec2 pixel,focal;
  vec3 viewAt(vec2 uv){
    float d=texture2D(fieldDepth,uv).x;
    vec4 h=inverseLens*vec4(uv*2.-1.,d*2.-1.,1.);
    return h.xyz/h.w;
  }
  void main(){
    vec2 centre=(floor(sampleUV/pixel)+.5)*pixel;
    vec3 p=viewAt(centre);
    vec2 air=scatteredAir(p);
    if(-p.z>48.){gl_FragColor=vec4(1.,1.,air);return;}
    vec3 xp=viewAt(centre+vec2(pixel.x,0.))-p,xm=p-viewAt(centre-vec2(pixel.x,0.));
    vec3 yp=viewAt(centre+vec2(0.,pixel.y))-p,ym=p-viewAt(centre-vec2(0.,pixel.y));
    vec3 n=cross(abs(xp.z)<abs(xm.z)?xp:xm,abs(yp.z)<abs(ym.z)?yp:ym);
    n*=inversesqrt(max(dot(n,n),1.e-14));if(dot(n,-p)<0.)n=-n;
    float radius=mix(.31,.73,smoothstep(3.,13.,-p.z));
    vec2 reach=min(focal*radius/max(.28,-p.z),vec2(.105));
    float spin=6.2831853*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
    float occ=0.;
    for(int i=0;i<12;i++){
      float k=float(i),angle=spin+k*2.3999632,t=sqrt((k+.58)/12.);
      vec2 q=clamp(sampleUV+vec2(cos(angle),sin(angle))*reach*t,pixel,vec2(1.)-pixel);
      vec3 delta=viewAt(q)-p;
      float length2=dot(delta,delta),len=sqrt(max(length2,1.e-9));
      float horizon=max(0.,dot(delta,n)-(.009+.007*t))/len;
      occ+=horizon*(1.-smoothstep(radius*.22,radius*1.25,len));
    }
    // Store foreground depth beside visibility for edge-aware upsampling.
    gl_FragColor=vec4(1.-min(.48,occ*.155),min(1.,-p.z/48.),air);
  }
`;
const compose=`
  varying vec2 sampleUV;
  uniform sampler2D radiance,fieldDepth,visibilityImage;
  uniform vec2 featurePixel,clipPlanes,outputPixel,fogRange;
  uniform float focusDistance,careInspection,careSurvey,careContact;
  uniform vec3 airColor,airSky;
  float viewDepth(vec2 uv){
    float depth=texture2D(fieldDepth,uv).x;
    return clipPlanes.x*clipPlanes.y/(clipPlanes.y-(clipPlanes.y-clipPlanes.x)*depth);
  }
  ${careOpticsGLSL}
  void main(){
    float depth=texture2D(fieldDepth,sampleUV).x;
    float z=clipPlanes.x*clipPlanes.y/(clipPlanes.y-(clipPlanes.y-clipPlanes.x)*depth);
    vec3 color=texture2D(radiance,sampleUV).rgb;
    if(careInspection>.5)color=careOptics(sampleUV,color,z,focusDistance);
    else if(focusDistance>.01){
      // A small optical circle of confusion keeps the selected plant sharp.
      // Depth rejection prevents bright sky from bleeding through leaf edges.
      float blur=clamp(max(0.,abs(z-focusDistance)-focusDistance*.11)/max(.1,z)*.0058/max(.32,focusDistance),0.,.010);
      if(blur>outputPixel.y*.64){
        vec3 total=color;float weights=1.;
        for(int j=0;j<12;j++){
          float i=float(j),a=i*2.3999632+.51,r=sqrt((i+.75)/12.);
          vec2 q=clamp(sampleUV+vec2(cos(a)*outputPixel.x/outputPixel.y,sin(a))*blur*r,outputPixel,1.-outputPixel);
          float sampleZ=viewDepth(q),inFront=smoothstep(z*.14,z*.70,z-sampleZ);
          float w=1.-inFront;
          if(z<focusDistance)w*=1.-smoothstep(.10+z*.04,.34+z*.17,sampleZ-z);
          total+=texture2D(radiance,q).rgb*w;weights+=w;
        }
        color=total/weights;
      }
    }
    vec2 air=vec2(0.);
    if(careInspection<1.5)air=texture2D(visibilityImage,sampleUV).ba;
    if(careInspection<1.5&&z<48.&&depth<.99998){
      float sum=0.,weight=0.;vec2 airSum=vec2(0.);
      for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
        vec2 o=vec2(float(x),float(y)),uv=sampleUV+o*featurePixel*.83;
        vec4 v=texture2D(visibilityImage,uv);
        float w=exp(-abs(v.g*48.-z)/(.042+.012*z))/(1.+dot(o,o));
        sum+=v.r*w;airSum+=v.ba*w;weight+=w;
      }
      float ao=weight>.001?sum/weight:1.;
      if(weight>.001)air=airSum/weight;
      float bright=max(color.r,max(color.g,color.b));
      color*=mix(ao,1.,smoothstep(1.0,3.0,bright)*.62);
    }
    if(depth<.999995)color=mix(color,airSky,air.y*.42)+air.x*airColor;
    gl_FragColor=vec4(color,1.);
    if(depth<.999995){
      #include <tonemapping_fragment>
      // Fog and the sky dome use the same display-referred horizon colour.
      // Fade the exposure transform as distant objects disappear into the air.
      gl_FragColor.rgb=mix(gl_FragColor.rgb,color,smoothstep(fogRange.x,fogRange.y,z));
    }
    #include <colorspace_fragment>
  }
`;

// Reuse the visible scene's resolved depth. The contact pass never draws the
// forest again. The depth comparison in the final pass keeps leaf cutouts,
// railings and bright sky from acquiring dark outlines.
export function createGardenLighting(renderer){
  const supports=renderer.extensions.has('EXT_color_buffer_float');
  if(!supports)return null;
  const depth=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
  depth.minFilter=depth.magFilter=THREE.NearestFilter;
  const color=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthTexture:depth,depthBuffer:true,stencilBuffer:false});
  color.texture.name='Garden radiance';color.texture.colorSpace=THREE.LinearSRGBColorSpace;
  const feature=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false,stencilBuffer:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
  const frame=new THREE.Scene(),cam=new THREE.Camera();
  const full=new THREE.BufferGeometry();
  full.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  full.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,2,0,0,2],2));
  const uniforms={fieldDepth:{value:depth},inverseLens:{value:new THREE.Matrix4()},pixel:{value:new THREE.Vector2()},focal:{value:new THREE.Vector2()}};
  Object.assign(uniforms,{canopyShadow:{value:null},viewToShadow:{value:new THREE.Matrix4()},sunFromEye:{value:new THREE.Vector3()},
    airDensity:{value:0},airLimit:{value:22},airSun:{value:0}});
  const occlusion=new THREE.ShaderMaterial({uniforms,vertexShader:fullscreen,fragmentShader:visibility,depthTest:false,depthWrite:false,toneMapped:false});
  const finalUniforms={fieldDepth:{value:depth},radiance:{value:color.texture},visibilityImage:{value:feature.texture},featurePixel:{value:new THREE.Vector2()},clipPlanes:{value:new THREE.Vector2()},outputPixel:{value:new THREE.Vector2()},fogRange:{value:new THREE.Vector2()},focusDistance:{value:0},careInspection:{value:0},careSurvey:{value:0},careContact:{value:0}};
  Object.assign(finalUniforms,{airColor:{value:new THREE.Color()},airSky:{value:new THREE.Color()}});
  const finish=new THREE.ShaderMaterial({uniforms:finalUniforms,vertexShader:fullscreen,fragmentShader:compose,depthTest:false,depthWrite:false});
  const quad=new THREE.Mesh(full,occlusion);quad.frustumCulled=false;frame.add(quad);
  const size=new THREE.Vector2();let lastW=0,lastH=0;
  // The light-quality garden normally draws directly to the display. Its first
  // care frame needs the same visible materials compiled for the linear target.
  const preparedCarePrograms=new WeakSet(),pending=[];
  let careMeshes;
  return {
    startCare(scene,camera,targets){
      pending.length=0;
      const materials=new Set(),screenPrograms=new Set();
      for(const target of targets)target?.traverseVisible(object=>{
        const material=object.material;
        if(!material||Array.isArray(material)||!material.visible||materials.has(material))return;
        materials.add(material);pending.push({object,material});
      });
      const focused=pending.length;
      const list=renderer.renderLists.get(scene,0);
      for(const entries of [list.opaque,list.transmissive,list.transparent])for(const {object,material} of entries){
        if(!object.parent||object.material!==material||materials.has(material))continue;
        const program=renderer.properties.get(material).currentProgram;
        if(!program||preparedCarePrograms.has(program)||screenPrograms.has(program))continue;
        screenPrograms.add(program);pending.push({object,material,program});
      }
      // Submit the specimen first so the driver can work while its view is
      // measured. Finish the visible garden as a batch before the first draw.
      this.continueCare(scene,camera,Math.min(14,focused+5));
    },
    continueCare(scene,camera,count=pending.length){
      if(!pending.length)return;
      const batch=pending.splice(0,count).filter(({object,material})=>{
        if(object.material!==material||!material.visible)return false;
        for(let node=object;node;node=node.parent){if(!node.visible)return false;if(node===scene)return true;}
        return false;
      });
      if(!batch.length)return;
      if(!careMeshes){
        careMeshes=new THREE.Group();
        careMeshes.traverse=careMeshes.traverseVisible=visit=>{visit(careMeshes);for(const mesh of careMeshes.children)visit(mesh);};
      }
      for(const {object} of batch)careMeshes.children.push(object);
      try{
        this.compile(careMeshes,scene,camera,false);
        for(const {program} of batch)if(program)preparedCarePrograms.add(program);
      }catch(error){
        pending.length=0;
        console.warn('돌봄 화면 재질 준비 실패',error);
      }finally{careMeshes.children.length=0;}
    },
    cancelCare(){pending.length=0;},
    compile(objects,scene,camera,wait=true){
      const before=renderer.getRenderTarget();
      try{
        renderer.setRenderTarget(color);
        return wait?renderer.compileAsync(objects,camera,scene):renderer.compile(objects,camera,scene);
      }
      finally{renderer.setRenderTarget(before);}
    },
    render(scene,camera,afterWorldDraw,careLight=false){
      renderer.getDrawingBufferSize(size);const w=Math.max(1,size.x),h=Math.max(1,size.y);
      if(w!==lastW||h!==lastH){
        // Still photos can be 4K. Store coverage samples only at play resolution.
        const samples=w*h<=2200000?Math.min(2,renderer.capabilities.maxSamples):0;
        if(color.samples!==samples){color.dispose();color.samples=samples;}
        color.setSize(w,h);
        const scale=Math.min(.5,900/Math.max(w,h));feature.setSize(Math.max(1,Math.ceil(w*scale)),Math.max(1,Math.ceil(h*scale)));
        uniforms.pixel.value.set(1/w,1/h);finalUniforms.outputPixel.value.set(1/w,1/h);finalUniforms.featurePixel.value.set(1/feature.width,1/feature.height);
        lastW=w;lastH=h;
      }
      const viewport=renderer.getRenderTarget(),reset=renderer.info.autoReset;
      if(reset){renderer.info.autoReset=false;renderer.info.reset();}
      try{
        renderer.setRenderTarget(color);renderer.render(scene,camera);
        // Visibility queries need the same multisampled depth as the world.
        afterWorldDraw?.();
        const sky=scene.userData.gardenSky,sun=outdoorSuns.get(scene);
        const shadow=sun?.shadow.map?.depthTexture;
        uniforms.airDensity.value=shadow?sunlightInAir(sky):0;
        uniforms.canopyShadow.value=shadow??null;
        if(uniforms.airDensity.value>0){
          uniforms.viewToShadow.value.multiplyMatrices(sun.shadow.matrix,camera.matrixWorld);
          uniforms.sunFromEye.value.copy(sky.solar.value).transformDirection(camera.matrixWorldInverse);
          uniforms.airLimit.value=Math.min(scene.fog?.near??21,23)+2;
          uniforms.airSun.value=Math.min(1.45,sun.intensity*.52);
          finalUniforms.airColor.value.copy(sun.color);
          finalUniforms.airSky.value.copy(sky.horizon.value);
        }
        uniforms.inverseLens.value.copy(camera.projectionMatrixInverse);
        uniforms.focal.value.set(camera.projectionMatrix.elements[0]*.5,camera.projectionMatrix.elements[5]*.5);
        finalUniforms.clipPlanes.value.set(camera.near,camera.far);
        finalUniforms.fogRange.value.set(scene.fog?.near??camera.far+1,scene.fog?.far??camera.far+2);
        finalUniforms.focusDistance.value=camera.userData.plantFocusDistance??0;
        finalUniforms.careSurvey.value=camera.userData.careSurvey?1:0;
        finalUniforms.careContact.value=camera.userData.careContact?1:0;
        finalUniforms.careInspection.value=camera.userData.careInspection?(careLight?2:1):0;
        if(!careLight){quad.material=occlusion;renderer.setRenderTarget(feature);renderer.render(frame,cam);}
        quad.material=finish;renderer.setRenderTarget(viewport);renderer.render(frame,cam);
      }finally{renderer.setRenderTarget(viewport);renderer.info.autoReset=reset;}
    },
    dispose(){pending.length=0;color.dispose();feature.dispose();full.dispose();occlusion.dispose();finish.dispose();}
  };
}
