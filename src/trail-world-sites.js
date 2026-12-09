import { pick, seeded, TAU, Triangles } from './world-geometry.js';

const rock=['#8c9992','#9ba39a','#a4ab9c','#adb09d'];
const openings={estuary:[[-5.5,-4.8,4.1],[7.2,-21.6,3.0],[7.4,-28.2,3.1]],pass:[[7.8,2.2,4.1],[-5.5,7.5,2.1],[12.7,-16.9,2.9],[3.8,-26.1,2.74]],headland:[[1.45,-9.6,3.8],[-5.9,13.6,2.3]]};
export function scenicClearing(id,x,z){return openings[id].some(([u,v,r])=>(u-x)**2+(v-z)**2<r*r);}

function skiff(root,s,f,x,z){
  const tri=new Triangles(),y=f.water(x)+.055,a=-.46,co=Math.cos(a),si=Math.sin(a);
  const at=(u,h,v)=>[x+u*co+v*si,y+h,z-u*si+v*co];
  const stations=[
    [-1.62,.015,.34],[-1.32,.32,.235],[-.70,.46,.17],[.21,.48,.165],[1.05,.40,.21],[1.50,.18,.29],[1.61,.022,.32],
  ];
  for(let i=1;i<stations.length;i++){
    const [v,w,h]=stations[i-1],[v1,w1,h1]=stations[i];
    for(const side of[-1,1]){
      const a=at(w*side,h,v),b=at(w1*side,h1,v1),c=at(w1*.66*side,-.10,v1),d=at(w*.66*side,-.10,v);
      tri.tri(a,b,c,'#9b7859','#9f8060','#6d5c49');tri.tri(a,c,d,'#9e7b5c','#715d48','#76614e');
      const inA=at(w*.72*side,.035,v),inB=at(w1*.72*side,.035,v1);
      tri.tri(a,inA,inB,'#a68c68','#75634c','#75634c');tri.tri(a,inB,b,'#a68c68','#77654c','#a68c68');
      s.beam(...a,...b,.033,'#b99c73'); 
    }
    tri.tri(at(-w*.7,.04,v),at(w*.7,.04,v),at(w1*.7,.04,v1),'#807057');
    tri.tri(at(-w*.7,.04,v),at(w1*.7,.04,v1),at(-w1*.7,.04,v1),'#807057');
  }
  s.frame(x,y,z,a,()=>{
    for(const v of[-.72,.48])s.part('box',0,.15,v,.73,.055,.17,'#a28a63');
    s.beam(-.40,.25,-.77,.34,.32,1.03,.026,'#8e795b');
    s.part('leaf',.32,.31,.97,.09,.03,.26,'#a78f6e',0,.45);
  });
  tri.mesh(root,{name:'salt-marsh-skiff'});
}
function eelPot(s,x,y,z,a,size){
  s.frame(x,y,z,a,()=>{
    const rings=[[-.42,.08],[-.28,.17],[-.08,.21],[.20,.20],[.36,.15],[.40,.13]];
    for(let j=0;j<rings.length;j++){
      const [u,rad]=rings[j],cx=u*size,r=rad*size;
      for(let k=0;k<12;k++){
        const b=k*TAU/12,c=(k+1)*TAU/12;
        s.beam(cx,r*Math.cos(b),r*Math.sin(b),cx,r*Math.cos(c),r*Math.sin(c),.012*size,'#b39d76');
        if(j) {
          const [v,rr]=rings[j-1],phase=b+.07;
          s.beam(v*size,rr*size*Math.cos(phase),rr*size*Math.sin(phase),cx,r*Math.cos(b),r*Math.sin(b),.009*size,'#9b8461');
        }
      }
    }
  });
}
function saltbank(root,s,f,r,block){
  const x=-5.35,z=f.creekZ(x)-.44;
  skiff(root,s,f,x,z);
  const nearZ=f.creekZ(-5)-f.creekWidth(-5)-1.03,bankX=-5.2,y=f.land(bankX,nearZ);
  s.beam(bankX,y-.10,nearZ,bankX+.07,y+.75,nearZ,.072,'#978164');block(bankX,nearZ,.17);
  const tri=new Triangles();
  s.beam(x-.64,f.water(x)+.26,z+1.22,bankX,y+.52,nearZ,.020,'#b5a07c');
  const rx=-6.72,rz=-6.55,a=.20,ground=f.land(rx,rz);
  // A mended seine hangs between two posts. The open mesh lays real shadows.
  s.frame(rx,ground,rz,a,()=>{
    for(const u of[-.96,.96])s.beam(u,-.33,0,u+.035,1.46,0,.070,'#968063');
    s.beam(-1,1.35,0,1,1.35,0,.046,'#a48e6e');
    const knot=(i,j)=>[-.96+i*.16,1.26-j*.137-.16*Math.sin(Math.PI*i/12),.031*Math.sin(i*.78+j*.49)];
    for(let i=0;i<12;i++)for(let j=0;j<6;j++){
      const p=knot(i,j),q=knot(i+1,j+1);
      s.beam(...p,...q,.006,'#939882');
      s.beam(...knot(i+1,j),...knot(i,j+1),.006,'#9ca28d');
      if(j===0 && i%3===0)s.part('round',p[0]+.06,p[1]+.009,p[2],.039,.13,.039,'#bbac86',Math.PI*.5);
    }
    for(let k=0;k<4;k++)s.part('rock',-.73+k*.42,.32-.07*Math.sin(k),0,.043,.061,.04,'#858b7b');
  });block(rx,rz,.94);
  eelPot(s,-4.37,f.land(-4.37,-6.70)+.20,-6.70,-.39,1);
  eelPot(s,-4.63,f.land(-4.63,-7.10)+.15,-7.10,.44,.78);
  const qx=7.4,qz=-21.7;
  for(let j=0;j<3;j++){
    const z=qz+j*.77,y=f.land(qx,z);
    for(const side of[-1,1])s.beam(qx+side*.96,y-.14,z,qx+side*.96,y+.55,z,.038,'#9c8b69');
    s.beam(qx-1.12,y+.46,z,qx+1.12,y+.46,z,.044,'#af9974');
    for(let k=0;k<10;k++){
      const x=qx-.86+k*.18,yy=y+.47;
      tri.tri([x-.049,yy,z],[x+.076,yy,z],[x+.048,yy-.33-r()*.08,z+.065],'#6f7d54','#80865a','#5d714d');
    }
    block(qx,z,.83);
  }
  // Tall ebb-tide daymark and a coil of mooring rope stand above the beach.
  const mx=7.19,mz=-28.26,my=f.land(mx,mz);
  s.beam(mx,my-.18,mz,mx+.025,my+2.27,mz,.097,'#918572');
  for(let k=0;k<4;k++)s.part('round',mx+.014,my+.57+k*.34,mz,.102,.21,.102,k%2?'#a65e4d':'#ded2ac');
  s.frame(mx+.025,my+2.09,mz,.23,()=>{
    s.part('box',0,.12,0,.58,.43,.088,'#bc7556',0,0,Math.PI*.25);
    s.part('box',0,.12,.049,.35,.25,.014,'#d9c498',0,0,Math.PI*.25);
  });block(mx,mz,.23);
  for(let k=0;k<4;k++)for(let j=0;j<13;j++){
    const a=j*TAU/13,b=(j+1)*TAU/13,rr=.20+.018*k,y=my+.038+k*.034;
    s.beam(mx-.48+Math.cos(a)*rr,y,mz+.34+Math.sin(a)*rr*.72,mx-.48+Math.cos(b)*rr,y,mz+.34+Math.sin(b)*rr*.72,.021,'#ae9875');
  }
  tri.mesh(root,{name:'seaweed-drying-ribbons'});
}

function passSpring(root,s,f,r,block){
  const bx=f.bridge.x+6.24,z=f.creekZ(bx),foam=new Triangles();
  for(let j=0;j<52;j++){
    const x=bx+(r()-.5)*.54,zz=z+(r()-.5)*f.creekWidth(bx)*1.38;
    const up=f.water(bx+.33),low=f.water(bx-.32),dx=.025+r()*.073;
    foam.tri([x+.14,up+.018,zz],[x+.13+dx,up+.025,zz+.02],[x-.12,low+.12+r()*.17,zz+.058],'#c0d4c4','#c1d2c1','#a6c2b4');
    foam.tri([x-.43,low+.036,zz],[x-.17,low+.036,zz+.06],[x-.26,low+.038,zz+.14],'#c5d5c6');
  }
  for(const side of[-1,1])for(let j=0;j<8;j++){
    const x=bx+(r()-.5)*2.63,zz=f.creekZ(x)+side*(1.15+r()*1.72),scale=.42+r()*.88;
    s.part('rock',x,f.water(x)-.02,zz,scale,scale*(.52+.32*r()),scale*(.66+.35*r()),pick(rock,r),.091,r()*TAU);
  }
  const xx=-5.47,zz=7.15,y=f.land(xx,zz);
  s.part('rock',xx,y+.11,zz,1.26,.50,.78,'#9ba493',.11,.32);
  s.part('rock',xx-.08,y+.41,zz-.06,.88,.22,.57,'#adb39a',.03,.29);
  block(xx,zz,.95);
  // The walking staff, leather satchel and drying bunch mark a rest spot above the spring.
  s.beam(xx+.64,y+.04,zz+.39,xx+.25,y+1.58,zz-.16,.032,'#947c5a');
  s.part('box',xx-.24,y+.68,zz+.02,.44,.36,.22,'#9f7654',-.16,-.17,.038);
  s.part('box',xx-.25,y+.82,zz+.079,.46,.175,.18,'#ad8562',-.28,-.17,.018);
  s.part('round',xx-.24,y+.77,zz+.177,.036,.025,.036,'#b7a06a',Math.PI*.5);
  for(let j=0;j<8;j++){const a=r()*TAU,h=.24+r()*.13;s.beam(xx+.34,y+.55,zz+.086,xx+.34+Math.cos(a)*.095,y+.55+h,zz+.08+Math.sin(a)*.10,.009,'#8f9162');}
  for(let j=0;j<9;j++){
    const x=10.67+j*.48,z=-17.66+j*.17,y=f.land(x,z);
    for(let k=0;k<2;k++)s.part('masonry',x+(k%2)*.10,y+.16+k*.23,z,.53+r()*.07,.27,.43,pick(rock,r),.023,-.20+(r()-.5)*.15,.04);
    block(x,z,.3);
  }
  for(const [x,z,sx,h,rot] of [[3.3,-26.1,1.07,.86,.66],[4.09,-25.9,1.25,1.37,.55],[4.72,-26.55,1.3,1.23,.59],[3.7,-27.35,1.16,.85,.70],[2.91,-27.6,.61,.42,.61]]){
    const y=f.land(x,z);s.part('rock',x,y+h*.32,z,sx,h,sx*.78,pick(rock,r),.21,rot,.12);
    s.part('rock',x+.02,y+h*.81,z-.03,sx*.75,h*.36,sx*.59,'#afb1a0',.19,rot,.08);block(x,z,sx*.73);
  }
  return foam.mesh(root,{name:'spring-cascade',lit:false});
}

function headlandRest(root,s,f,r,block){
  const x=1.51,z=-9.58,y=f.land(x,z),a=-.43;
  const ochre=['#a28f68','#b19b72','#938165'];
  s.frame(x,y,z,a,()=>{
    // A low windbreak of dry-laid basalt with a timber seat under one pitched slab roof.
    for(let row=0;row<4;row++)for(let j=0;j<5;j++){
      const u=(j-2)*.39+(row%2)*.11;
      s.part('masonry',u,row*.21+.12,-.58,.405,.22,.30,pick(rock,r),0,(r()-.5)*.11,(r()-.5)*.048);
    }
    for(const side of[-1,1]){
      s.beam(side*.86,-.29,-.41,side*.86,1.64,-.41,.075,pick(ochre,r));
      s.beam(side*.86,-.29,.42,side*.86,1.91,.42,.072,pick(ochre,r));
      s.beam(side*.86,1.28,-.41,side*.86,1.74,.36,.049,'#87775f');
    }
    for(let j=0;j<5;j++)s.part('shingle',(j-2)*.46,1.79+(r()-.5)*.035,0,.48,.118,1.49,pick(['#7b8580','#8b9185','#92958b'],r),-.31,0,(r()-.5)*.027);
    s.part('box',0,.63,-.096,1.69,.11,.52,'#ae9673');
    for(const side of[-1,1])s.part('masonry',side*.63,.31,-.09,.30,.59,.42,'#979d8c');
    s.beam(.44,1.64,.32,.44,1.28,.32,.013,'#9a8667');
    s.part('cone',.44,1.22,.32,.121,.18,.12,'#b6a168');
    s.part('round',.44,1.14,.32,.12,.021,.12,'#897e56');
  });block(x,z,1.26);
  const xx=-5.6,zz=14,y1=f.land(xx,zz);
  for(let j=0;j<4;j++)s.part('rock',xx+j*.034,y1+j*.27+.09,zz,.48-j*.082,.18-j*.015,.38-j*.056,pick(rock,r),.07,r()*TAU,.04);
  block(xx,zz,.40);
  const stackFace=new Triangles();
  // Wave-worn columns off the cape form a recognisable silhouette from both arms of the bend.
  for(const [cx,cz,baseHeight,width] of [[-15.2,18.8,2.75,1.11],[-15.9,18.5,2.27,1.14],[-17.3,17.8,1.46,.85],[-18.4,15.9,3.37,.98],[-16.5,14.8,.78,.80]]){
    for(let n=0;n<5;n++){
      const px=cx+(r()-.5)*width*1.17,pz=cz+(r()-.5)*width*.91,rad=width*(.38+r()*.29),top=baseHeight*(.63+.41*r());
      const rings=[[],[],[]],spin=r()*TAU;
      for(let j=0;j<6;j++){
        const a=j*TAU/6+spin,xx=rad*Math.cos(a),zz=rad*Math.sin(a),h=top+(r()-.5)*.18;
        rings[0].push([px+xx*1.16,f.seaY-.23,pz+zz*1.16]);
        rings[1].push([px+xx,f.seaY+top*.69,pz+zz]);
        rings[2].push([px+xx*.90+.083,f.seaY+h,pz+zz*.90]);
      }
      for(let j=0;j<6;j++){
        const k=(j+1)%6;
        for(let lev=0;lev<2;lev++){
          const a=rings[lev][j],b=rings[lev][k],c=rings[lev+1][k],d=rings[lev+1][j];
          const tint=pick(['#5e7676','#697f7c','#7a8782','#718584'],r);
          stackFace.tri(a,b,c,tint,tint,'#8f9a8d');stackFace.tri(a,c,d,tint,'#8a958a','#89968b');
        }
        stackFace.tri(rings[2][j],rings[2][k],[px+.08,f.seaY+top+.04,pz],pick(['#a2a68c','#949d88','#a9a58b'],r));
      }
    }
  }
  stackFace.mesh(root,{name:'basalt-sea-stacks'});
  const flags=new Triangles();
  const flagX=x-1.89,flagZ=z+.25,yy=f.land(flagX,flagZ);
  s.beam(flagX,yy-.16,flagZ,flagX+.034,yy+2.31,flagZ,.049,'#8a7c62');block(flagX,flagZ,.17);
  for(let k=0;k<9;k++){
    const u=k/9,v=(k+1)/9;
    const p=(t,h)=>[flagX+.035+1.05*t,yy+2.19-.18*t+.035*Math.sin(t*4)+h*(.26-.11*t),flagZ+.12*Math.sin(6*t)];
    const c=k%3===1?'#c39474':'#d5c19c';flags.tri(p(u,0),p(v,0),p(u,1),c);flags.tri(p(u,1),p(v,0),p(v,1),c);
  }
  const flag=flags.mesh(root,{name:'ridge-wind-ribbon'}),time={value:0};
  flag.material.onBeforeCompile=shader=>{
    shader.uniforms.ridgeClock=time;shader.uniforms.ridgeOrigin={value:flagX+.035};
    shader.vertexShader='uniform float ridgeClock;uniform float ridgeOrigin;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float span=clamp(position.x-ridgeOrigin,0.,1.);
      transformed.z+=span*(.086*sin(7.*span-ridgeClock*3.4)+.033*sin(13.*span-ridgeClock*4.1));
    `);
  };flag.material.customProgramCacheKey=()=>'ridge-wind-ribbon-v1';return t=>{time.value=t;};
}

export function addTrailSites(root,s,f,block){
  const r=seeded(f.spec.seed+302);
  if(f.spec.id==='estuary'){saltbank(root,s,f,r,block);return ()=>{};}
  if(f.spec.id==='headland')return headlandRest(root,s,f,r,block);
  const foam=passSpring(root,s,f,r,block);return t=>{foam.position.x=Math.sin(t*2.1)*.018;};
}
