import * as THREE from 'three';
import {cottageWindowCamera,placeWindowCamera} from './cottage-window-view.js';

// Each aperture looks into the garden the player left. Two broad views are
// refreshed on entry and when its light changes. The viewer's ray selects a
// direction inside each view, so the mullions slide over the distant landscape.
export function cottageOutlook(walls,region){
  const width=1280,cam=cottageWindowCamera(),aspect=cam.aspect;
  const tanV=Math.tan(THREE.MathUtils.degToRad(cam.fov*.5)),views=[];
  for(const [side,sign,openings] of [['north',-1,[[-2.805,1.79,1.83,1.23],[2.735,1.783,1.65,1.21]]],['south',1,[[0,1.09,1.58,2.21]]]]){
    const target=new THREE.WebGLRenderTarget(width,Math.round(width/aspect),{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:true});
    target.texture.colorSpace=THREE.LinearSRGBColorSpace;
    target.texture.name=region+' '+side+' window landscape';
    const uniforms={garden:{value:target.texture},projection:{value:new THREE.Vector2(tanV*aspect,tanV)},ready:{value:0},air:{value:new THREE.Color('#b0c6c4')}};
    const material=new THREE.ShaderMaterial({uniforms,side:THREE.FrontSide,vertexShader:`
      varying vec3 viewRay;
      void main(){
        vec4 worldPoint=modelMatrix*vec4(position,1.);
        vec3 ray=worldPoint.xyz-cameraPosition;
        viewRay=vec3(dot(ray,normalize(modelMatrix[0].xyz)),dot(ray,normalize(modelMatrix[1].xyz)),dot(ray,-normalize(modelMatrix[2].xyz)));
        gl_Position=projectionMatrix*viewMatrix*worldPoint;
      }`,fragmentShader:`
      varying vec3 viewRay;uniform sampler2D garden;uniform vec2 projection;uniform float ready;uniform vec3 air;
      void main(){
        vec2 at=.5+.5*viewRay.xy/(max(.001,viewRay.z)*projection);
        vec2 safe=clamp(at,.002,.998);float edge=min(min(at.x,1.-at.x),min(at.y,1.-at.y));
        vec3 radiance=texture2D(garden,safe).rgb;
        radiance=mix(air,radiance,(1.-smoothstep(.00,.32,-edge)*.80)*ready);
        gl_FragColor=vec4(radiance,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    for(const [x,y,w,h] of openings){
      const pane=new THREE.Mesh(new THREE.PlaneGeometry(w+.008,h+.008),material);
      pane.position.set(x,y,-.075);pane.name='실제 정원 풍경';walls[side].add(pane);
    }
    views.push({side,sign,target,uniforms,key:'',renderer:null});
  }
  // At night the lit stove can be seen in the window. Reflect the view ray
  // toward its actual position in the room; grazing angles catch more light.
  const glass=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{night:{value:0},rain:{value:0},time:{value:0}},
    vertexShader:`varying vec3 at;varying vec2 paneUV;
      void main(){at=(modelMatrix*vec4(position,1.)).xyz;paneUV=uv;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`,
    fragmentShader:`varying vec3 at;varying vec2 paneUV;uniform float night,rain,time;
      float hash(vec2 p){return fract(sin(dot(p,vec2(43.3,175.7)))*43834.123);}
      void main(){
        vec3 direction=normalize(at-cameraPosition);vec3 mirror=reflect(direction,vec3(0.,0.,1.));
        vec3 stove=normalize(vec3(-3.62,.6,2.32)-at);
        float image=smoothstep(.993,.9998,dot(mirror,stove));
        float edge=pow(1.-abs(direction.z),3.);
        vec2 cell=paneUV*vec2(37.,22.);
        float seed=hash(floor(cell));vec2 drop=fract(cell)-vec2(.18+.63*seed,.5+.25*sin(time*.53+seed*38.));
        float bead=(1.-smoothstep(.035,.127,length(drop*vec2(1.45,.60))))*step(.69,seed)*rain;
        vec3 col=mix(vec3(.33,.44,.46),vec3(1.,.49,.16),image*night);
        float alpha=.017+edge*.11+night*(.042+.14*image)+bead*.29;
        gl_FragColor=vec4(col,alpha);
        #include <colorspace_fragment>
      }`});
  for(const [x,w] of [[-2.805,1.83],[2.735,1.65]]){
    const pane=new THREE.Mesh(new THREE.PlaneGeometry(w,1.19),glass);pane.name='빛을 반사하는 창유리';
    pane.position.set(x,1.79,.097);pane.renderOrder=1;walls.north.add(pane);
  }
  return {
    update(daylight,weather,time){
      glass.opacity=1-daylight;glass.uniforms.night.value=glass.opacity;
      glass.uniforms.rain.value=weather==='rain'?1:0;glass.uniforms.time.value=time;
    },
    render(renderer,garden,conditions,prepare,light=false){
      const clock=(conditions.hour??12)*60+(conditions.minute??0);
      const key=[conditions.day,conditions.seasonId,conditions.weatherId,Math.floor(clock/20)].join('/');
      const res=light?512:width;
      const view=views.find(v=>walls[v.side].visible&&(v.key!==key||v.renderer!==renderer||v.target.width!==res));
      if(!view)return;
      const {sign}=view;
      placeWindowCamera(cam,region,sign);prepare(cam);
      if(garden.fog?.color)view.uniforms.air.value.copy(garden.fog.color);
      const prior=renderer.getRenderTarget();
      try{view.target.setSize(res,Math.round(res/aspect));renderer.setRenderTarget(view.target);renderer.render(garden,cam);}
      finally{renderer.setRenderTarget(prior);}
      view.uniforms.ready.value=1;view.key=key;view.renderer=renderer;
    },
    dispose(){
      for(const view of views){
        view.uniforms.garden.value=null;
        view.target.dispose();
      }
    }
  };
}
