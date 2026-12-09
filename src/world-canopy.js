import {MeshDepthMaterial,RGBADepthPacking,DoubleSide} from 'three';
import { TAU, clamp, seeded } from './world-geometry.js';
import {woodyFan} from './woodland-fans.js';
import {CurvedBoles} from './woodland-bark.js';
import { WoodlandSprigs } from './woodland-sprigs.js';
import {nearbyWoodland} from './woodland-near.js';
import {readShootTissue} from './woodland-distant.js';

export class Canopy {
  constructor(seed,palette) {
    this.random=seeded(seed);
    this.p=palette;
    this.sprigs=new WoodlandSprigs(true);this.boles=new CurvedBoles(38);
  }
  spray(x,y,z,rx,ry,rz,near,main=false,form='broad',tones=this.p.trees,join=null) {
    if(form!=='pine'){woodyFan(this,x,y,z,rx,ry,rz,near,main,form,tones,join);return;}
    const r=this.random, spin=r()*TAU;
    const n=Math.round((near?34:21)*(main?1.22:1));
    const tile=form==='willow'?2:form==='pine'?3:form==='birch'?0:form==='oak'?1:r()<.52?0:1;
    // Sample the whole crown, including its underside. Branch ends occupy
    // distinct layers, with openings that reveal wood and distant foliage.
    for(let i=0;i<n;i++){
      const ny=-.80+1.76*(i+.25+.48*r())/n;
      const a=spin+i*2.399963+(r()-.5)*.33;
      const radial=Math.sqrt(Math.max(0,1-ny*ny)),dx=Math.cos(a),dz=Math.sin(a);
      const radius=.43+.26*r(), tilt=(r()-.5)*2.25;
      const root=[x+dx*radial*radius*rx,y+ny*radius*ry,z+dz*radial*radius*rz];
      const heading=a+(r()-.5)*.75, hx=Math.cos(heading),hz=Math.sin(heading);
      const length=.59+.34*r(),rise=form==='willow'?ny*.74-.42+(r()-.5)*.55:ny*.91+.14+(r()-.5)*.64;
      const axis=[hx*(.57+.48*radial)*length*rx,rise*length*ry,hz*(.57+.48*radial)*length*rz];
      const span=(.30+.14*r())*(main?1.05:1);
      const side=[-hz*rx*span,tilt*ry*span,hx*rz*span];
      const nlen=Math.hypot(dx*.52,.76+ny*.42,dz*.52);
      const normal=[dx*.52/nlen,(.76+ny*.42)/nlen,dz*.52/nlen];
      const tone=clamp(.49+.29*ny-.12*dx+.10*dz+(r()-.5)*.31);
      const idx=Math.min(tones.length-1,Math.floor(tone*tones.length));
      if(near&&rx>.72&&form!=='pine'&&i%8===4){
        const wood=form==='willow'?'#7e7962':form==='birch'?'#918873':'#796e56';
        const base=[x-.059*rx,y-.15*ry,z+.038*rz];
        const middle=[base[0]+(root[0]-base[0])*.47+hx*rx*.088,base[1]+(root[1]-base[1])*.54+.078*ry,base[2]+(root[2]-base[2])*.47+hz*rz*.08];
        const tip=[root[0]+axis[0]*.18,root[1]+axis[1]*.18,root[2]+axis[2]*.18];
        this.boles.add([base,middle,root,tip],[.014,.010,.005,.0018].map(v=>v*rx),wood,3,3);
      }
      this.sprigs.branch(root,axis,side,normal,tones[Math.max(0,idx-1)],tones[Math.min(tones.length-1,idx+(r()<.42?1:0))],tile,form==='pine'||form==='laurel',form==='broad'?'shrub':form);
    }
  }
  innerCrown(x,y,z,rx,ry,rz,spin,tilt,near,form,tone,attachment){
    const tile=form==='willow'?2:form==='birch'?0:form==='pine'?3:1,count=near?8:5;
    // Younger shoots fill the deep shade close to each fork. Their actual
    // spaces transmit daylight and show the branching scaffold from below.
    const seed=seeded(Math.round((x+78)*917+(y+13)*2133+(z+71)*677));
    for(let i=0;i<count;i++){
      const a=spin+i*2.39996+seed()*.55,dx=Math.cos(a),dz=Math.sin(a);
      const rise=(i%3-1)*.44+.17*(seed()-.5),reach=.84+.45*seed(),span=.49+.19*seed();
      const root=attachment?.getPoint(.67+.31*i/Math.max(1,count-1)).toArray()??
        [x+dx*rx*.08,y+ry*((i%3-.8)*.23+tilt),z+dz*rz*.13];
      this.sprigs.branch(root,[dx*rx*reach,ry*(rise+(form==='willow'?-.20:.06)),dz*rz*reach],
        [-dz*rx*span,ry*(tilt+(.29+.35*seed())*Math.cos(a*1.83)),dx*rz*span],[dx*.39,.91,dz*.39],tone,tone,tile,form==='pine'||form==='laurel',form==='broad'?'shrub':form);
    }
  }
  smallTwig(x,y,z,rx,ry,rz,a,tilt,form,tone,anchor){
    const dx=Math.cos(a),dz=Math.sin(a),tile=form==='willow'?2:form==='birch'?0:1;
    const base=[x-dx*rx*.40,y-ry*.16,z-dz*rz*.40];
    if(anchor){
      const bend=anchor.map((v,i)=>v+.54*(base[i]-v));bend[1]+=.085*ry;
      const radius=.0125*(rx+rz);
      this.boles.add([anchor,bend,base],[radius,radius*.63,radius*.16],form==='birch'?'#816c54':'#73664d',2,3,false,false,form);
    }
    this.sprigs.branch(base,[dx*rx*1.36,ry*(.37+tilt),dz*rz*1.36],
      [-dz*rx*.68,ry*.55,dx*rz*.68],[dx*.39,.91,dz*.39],tone,tone,tile,form==='pine'||form==='laurel',form==='broad'?'shrub':form);
  }
  finish(group) {
    this.boles.finish(group);
    const eye={revision:0},mesh=this.sprigs.finish(group,eye);
    if(!mesh)return ()=>{};
    const uniform={value:0},winter={value:0};
    nearbyWoodland(group,this.sprigs.shoots,mesh,uniform,winter,eye);
    mesh.userData.setCanopySeason=(season,region)=>{winter.value=season==='winter'?(region==='coast'?.73:1):0;};
    const windVertex=`#include <begin_vertex>
      branchHabit=vec2(leafHabit.x,leafHabit.y/65535.);
      float bend=shootBend;
      float phase=sin(position.z*.61+position.x*.44+canopyTime*.96);
      transformed.x+=.024*bend*phase;
      transformed.z+=.009*bend*sin(position.x*.73+position.y*.31+canopyTime*1.22);
    `;
    const opacity=`${readShootTissue}
      float threshold=abs(branchHabit.x-1.)<.25?.91:.985;
      float kept=abs(branchHabit.x-3.)<.25?1.:step(threshold*canopyWinter,branchHabit.y);
      diffuseColor.a*=leafAlbedo.a*(branchHabit.x>2.5?1.48:1.)*max(kept,woody);`;
    function bind(shader,shadow,distant=false){
      shader.uniforms.canopyTime=uniform;shader.uniforms.canopyWinter=winter;
      shader.vertexShader='attribute float shootBend; attribute vec2 leafHabit; varying vec2 branchHabit; uniform float canopyTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',windVertex);
      shader.fragmentShader='varying vec2 branchHabit; uniform float canopyWinter;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          vec4 leafAlbedo=texture2D(map,vMapUv);
          ${opacity}
          ${shadow?'':`float scanLight=dot(leafAlbedo.rgb,vec3(.24,.65,.11));
              float leafShade=clamp(.50+1.48*sqrt(max(0.,scanLight)),.51,1.54);
              vec3 scanHue=clamp((leafAlbedo.rgb+.045)/(scanLight+.045),vec3(.47),vec3(1.61));
              diffuseColor.rgb*=leafShade*mix(vec3(1.),scanHue,.39);
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.158,.118,.078),canopyWinter*(1.-kept)*woody*.74);`}`);
      if(!shadow){
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.255,.145,.062)*(.57+leafShade*.43),canopyWinter*(abs(branchHabit.x-3.)>.25?1.:0.)*(1.-woody));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.148,.107,.071),woody);`)
          .replace('#include <opaque_fragment>',distant?`#if NUM_DIR_LIGHTS > 0
            float fill=(1.-woody)*(.33+.24*max(0.,-dot(normal,directionalLights[0].direction)));
            outgoingLight+=diffuseColor.rgb*vec3(.075,.090,.042)*fill;
          #endif
          #include <opaque_fragment>`:`#if NUM_DIR_LIGHTS > 0
            vec3 lightDirection=directionalLights[0].direction;
            float through=pow(max(0.,dot(-normalize(vViewPosition),lightDirection)),2.8);
            vec3 surfacePlane=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
            float litSide=.20+.80*abs(dot(surfacePlane,lightDirection));
            float edge=clamp(.41+leafAlbedo.g*1.44,0.,1.);
            float shade=clamp(dot(reflectedLight.directDiffuse,vec3(.27,.54,.19))*2.7+.24,.24,1.);
            float tender=(1.-woody)*(abs(branchHabit.x-3.)<.25?.33:1.)*edge;
            float underside=max(0.,-dot(normal,lightDirection));
            outgoingLight+=diffuseColor.rgb*(directionalLights[0].color*vec3(.98,1.14,.58)*(through*litSide*shade*.27+.17*underside)+vec3(.032,.047,.026))*tender;
          #endif
          #include <opaque_fragment>`);
      }
    }
    const depths=new Map();
    for(const tile of this.sprigs.clouds){
      const material=tile.material;
      if(!depths.has(material)){
        const distant=!material.normalMap;material.onBeforeCompile=shader=>bind(shader,false,distant);
        material.customProgramCacheKey=()=>'woodland-shoot-v5-'+(distant?'far':'middle');
        const depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking,map:material.map,alphaTest:material.alphaTest,side:DoubleSide});
        depth.onBeforeCompile=shader=>bind(shader,true);
        depth.customProgramCacheKey=()=>'woodland-layered-shoot-depth-v5';
        material.addEventListener('dispose',()=>depth.dispose());
        depths.set(material,depth);
      }
      tile.customDepthMaterial=depths.get(material);
    }
    return t=>{ uniform.value=t; };
  }
}
