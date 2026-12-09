import * as THREE from 'three';
import {dressRoomParts} from './cottage-material.js';
import {Form,point} from './model-form.js';

export function roomPart(material,name,draw) {
  const f=new Form();
  const brush={
    box:(x,y,z,w,h,d,c,rotation)=>f.box(point(x,y,z),point(w,h,d),c,rotation),
    round:(x,y,z,w,h,d,c,rotation)=>f.box(point(x,y,z),point(w,h,d),c,rotation,true),
    ball:(x,y,z,w,h,d,c)=>f.oval(point(x,y,z),point(w,h,d),c),
    stone:(x,y,z,w,h,d,c)=>f.rock(point(x,y,z),point(w,h,d),c,true),
    stem:(a,b,r,s,c,n=8)=>f.stem(point(...a),point(...b),r,s,c,n),
    tri:(a,b,c,tint)=>f.triangle(point(...a),point(...b),point(...c),tint),
    leaf:(x,y,z,angle,len,width,rise,color)=>f.leaf(point(x,y,z),angle,len,width,rise,color)
  };
  const surface=material.userData.roomPalette?dressRoomParts(f,brush,material,name):null;
  draw(surface?.brush??brush);
  const mesh=f.mesh(material,name);surface?.finish(mesh);return mesh;
}
const mixed=(a,b,f)=>new THREE.Color(a).lerp(new THREE.Color(b),f);

export function roomFloor(material,p){
  return roomPart(material,'Oak floor and woven rug',m=>{
    m.box(0,-.14,0,8.98,.26,6.80,p.dark);
    for(let i=0;i<22;i++){
      const z=-3.18+i*.302,length=8.76,join=-2.5+(i*1.79)%5.1;
      for(const [a,b] of [[-length/2,join],[join,length/2]]){
        m.box((a+b)/2,-.037,z,b-a-.009,.065,.296,mixed(p.floor,p.wood,(i%5)*.11));
      }
    }
    m.box(0,-.076,3.34,8.90,.10,.16,p.wood);m.box(0,-.076,-3.34,8.90,.10,.16,p.wood);
    m.box(-4.44,-.076,0,.16,.10,6.74,p.wood);m.box(4.44,-.076,0,.16,.10,6.74,p.wood);

  });
}

// The actual outdoor scene behind these frames is rendered by cottageOutlook.
function windowView(m,x,y,w,h,p){
  for(const side of [-1,1]){
    m.box(x+side*(w/2+.028),y,.116,.088,h+.17,.122,p.dark);
    m.box(x,y+side*(h/2+.034),.118,w+.16,.090,.14,p.dark);
  }
  m.box(x,y,.139,.044,h,.053,p.wood);m.box(x,y-.035,.142,w,.042,.053,p.wood);
  m.box(x,y-h/2-.066,.155,w+.22,.075,.24,p.wood);
  m.stem([x-w*.69,y+h*.64,.195],[x+w*.69,y+h*.64,.195],.021,.021,p.dark);

}

function regionalWallPiece(m,p,id){
  const x=.68,y=1.73,w=1.25,h=.98;
  m.box(x,y,.174,w+.14,h+.14,.09,p.dark);
  m.box(x,y,.224,w,h,.030,id==='coast'?p.accent:'#d6c99f');
  for(const side of [-1,1])m.box(x,y+side*(h*.51),.25,w+.10,.046,.060,p.wood);
  if(id==='coast'){
    // A diamond-knotted net and cork floats above the shell collection.
    for(let row=0;row<4;row++)for(let col=0;col<5;col++){
      const px=x-.46+col*.23,py=y-.34+row*.19;
      m.stem([px-.105,py,.257],[px,py+.09,.262],.009,.009,p.linen,5);
      m.stem([px,py+.09,.262],[px+.105,py,.257],.009,.009,p.linen,5);
      m.stem([px+.105,py,.257],[px,py-.09,.260],.009,.009,p.linen,5);
      m.stem([px,py-.09,.260],[px-.105,py,.257],.009,.009,p.linen,5);
    }
    for(const side of [-1,1])m.ball(x+side*.47,y+.37,.292,.061,.077,.050,'#caab76');
  }else if(id==='highland'){
    const peaks=[[x-.49,y-.18],[x-.32,y+.09],[x-.18,y-.01],[x+.04,y+.22],[x+.22,y+.05],[x+.44,y+.17]];
    for(let j=0;j<3;j++)for(let i=0;i<peaks.length-1;i++){
      const [a,b]=peaks[i],[c,d]=peaks[i+1];m.stem([a,b-j*.12,.250],[c,d-j*.12,.250],.012,.012,j===0?p.dark:p.accent,5);
    }
    m.stem([x+.34,y+.27,.252],[x+.34,y+.27,.267],.082,.082,'#c29c56',12);
    m.tri([x+.33,y+.22,.269],[x+.36,y+.32,.269],[x+.364,y+.25,.269],p.dark);
  }else{
    for(const [offset,tip] of [[-.31,-.17],[.02,.015],[.29,.18]]){
      m.stem([x+offset,y-.35,.252],[x+tip,y+.24,.265],.014,.009,'#61794f',6);
      for(let j=0;j<4;j++){
        const side=j%2?1:-1,px=x+offset+(tip-offset)*(.18+j*.185);
        m.ball(px+side*.052,y-.23+j*.107,.270,.071,.031,.012,j%2?'#708654':'#89965b');
      }
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;m.ball(x+tip+.051*Math.cos(a),y+.26+.050*Math.sin(a),.274,.031,.029,.012,'#e4d9af');
      }
      m.ball(x+tip,y+.26,.284,.035,.034,.012,'#b99952');
    }
  }
}

export function roomWall(material,p,id,face){
  const back=face==='north',front=face==='south',long=back||front,w=long?8.86:6.63,h=2.87;
  return roomPart(material,face+' timber wall',m=>{
    const holes=back?[[-3.72,-1.89,1.18,2.40],[1.91,3.56,1.19,2.38]]:front?[[-.79,.79,0,2.20]]:[];
    const plaster=(a,b,bottom,top)=>{
      if(b<=a||top<=bottom)return;
      m.box((a+b)/2,(bottom+top)/2,0,b-a,top-bottom,.16,p.wall);
    };
    let at=-w/2;
    for(const [a,b,bottom,top] of holes){plaster(at,a,0,h);plaster(a,b,0,bottom);plaster(a,b,top,h);at=b;}
    plaster(at,w/2,0,h);
    const sections=front?[[-w/2,-.80],[.80,w/2]]:[[-w/2,w/2]];
    for(const [a,b] of sections){
      m.box((a+b)/2,.405,.084,b-a,.81,.064,p.lower);
      for(let x=a+.15;x<b-.02;x+=.34)m.box(x,.40,.122,.014,.72,.015,mixed(p.lower,p.dark,.26));
      m.box((a+b)/2,.79,.139,b-a,.079,.072,p.wood);
      m.box((a+b)/2,.098,.135,b-a,.19,.092,p.dark);
    }
    for(const x of [-w/2+.07,w/2-.07,...(back?[-1.64,1.53]:front?[-.85,.85]:[-.77,1.62])]){
      m.box(x,1.445,.087,.143,2.89,.196,p.dark);
      m.box(x-.019,1.45,.189,.021,2.76,.009,p.wood);
    }
    m.box(0,2.80,.13,w,.15,.215,p.dark);
    for(const side of [-1,1])m.box(side*(w/2-.39),2.54,.14,.10,.70,.125,p.wood,[0,0,side*-.79]);
    if(back)for(const [a,b,bot,top] of holes)windowView(m,(a+b)/2,(top+bot)/2,b-a,top-bot,p);
    if(front){
      m.box(0,2.20,.13,1.80,.15,.22,p.wood);
      for(const side of [-1,1])m.box(side*.778,1.08,.14,.13,2.16,.22,p.wood);
      m.box(2.36,1.69,.184,.62,.08,.12,p.wood);
      m.stem([2.31,1.67,.23],[2.33,1.29,.32],.020,.016,p.dark,6);
      m.round(2.33,1.16,.31,.32,.37,.14,p.accent,[0,0,-.10]);
      m.box(2.36,1.24,.392,.22,.085,.024,p.linen,[0,0,-.10]);
    }
    if(face==='east')regionalWallPiece(m,p,id);
    if(face==='west'){
      for(const x of [-.17,.20,.57]){
        m.stem([x,1.69,.16],[x,1.65,.28],.025,.023,p.wood);
        m.stem([x,1.65,.28],[x,1.42,.32],.014,.012,'#b19564');
        m.ball(x,1.37,.33,.045,.078,.024,mixed(p.accent,p.wood,.35));
      }
    }
  });
}
