import {roomPart} from './cottage-shell.js';

const brass='#bb9459',paper='#dfd3ad',soil='#624b38';
function legs(m,x,z,w,d,h,p){
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const px=x+sx*w/2,pz=z+sz*d/2;
    m.stem([px,.035,pz],[px,h,pz],.060,.074,p.dark,8);
    m.stem([px,.036,pz],[px,.10,pz],.069,.069,p.wood,8);
  }
}
function book(m,x,y,z,w,d,col,angle=0){
  m.box(x,y,z,w,.074,d,col,[0,angle,0]);m.box(x,y-.003,z+.008,w-.032,.045,d-.028,paper,[0,angle,0]);
  m.box(x,y+.036,z,w,.014,d,col,[0,angle,0]);
}
function jar(m,x,y,z,r,h,col){
  m.stem([x,y,z],[x,y+h*.76,z],r*.78,r,col,12);
  m.stem([x,y+h*.76,z],[x,y+h*.91,z],r,r*.68,col,12);
  m.stem([x,y+h*.90,z],[x,y+h,z],r*.71,r*.70,'#ba9a70',12);
  m.box(x,y+h*.48,z+r*.88,r*.88,h*.29,.018,paper);
}

export function cottageBed(material,p){
  const mesh=roomPart(material,'Quilted timber bed',m=>{
    legs(m,0,0,1.52,2.47,.40,p);
    m.round(0,.37,0,1.76,.22,2.72,p.wood);
    m.round(0,.53,0,1.61,.25,2.58,'#ded2ac');
    for(const s of [-1,1]){
      m.stem([s*.80,.35,-1.30],[s*.80,1.13,-1.30],.078,.073,p.dark);
      m.ball(s*.80,1.16,-1.30,.09,.074,.09,p.wood);
      m.stem([s*.80,.35,1.30],[s*.80,.68,1.30],.071,.065,p.dark);
      m.ball(s*.80,.72,1.30,.075,.062,.075,p.wood);
    }
    m.round(0,.85,-1.29,1.55,.45,.13,p.wood);m.round(0,1.06,-1.28,1.59,.094,.16,p.dark);
    m.round(0,.61,1.26,1.59,.19,.105,p.wood);
  });
  mesh.position.set(-3.23,0,-1.47);return mesh;
}
export function cottageShelf(material,p){
  // Above the propagation bench the cabinet can block the gardener's face.
  // The lower drawers, their worktop and the seedlings stay in the room.
  const base=roomPart(material,'Seed drawers and propagation bench',m=>{
    for(const x of [-1.03,1.03])m.box(x,.358,0,.12,.676,.68,p.dark);
    m.box(0,.07,.02,2.20,.13,.76,p.wood);m.box(0,.393,-.288,1.99,.606,.07,p.accent);
    for(const x of [-.66,-.32,.01,.34,.67])m.box(x,.533,-.241,.018,.326,.018,p.wood);
    m.box(0,.63,.016,2.14,.072,.71,p.wood);
    for(const x of [-.51,.51])for(const y of [.224,.463]){
      m.round(x,y,.306,.95,.204,.088,p.wood);m.box(x,y+.007,.354,.24,.077,.013,brass);
      m.box(x,y+.009,.362,.17,.040,.013,paper);m.ball(x,y-.041,.381,.036,.028,.031,p.dark);
    }
    m.round(0,.706,.55,1.85,.098,.47,p.wood);
    for(const x of [-.68,.68])m.stem([x,.49,.32],[x,.654,.71],.028,.028,p.dark,6);
  });
  const shelf=roomPart(material,'Seed drawers and display shelves',m=>{
    for(const x of [-1.03,1.03])m.box(x,1.398,0,.12,1.404,.68,p.dark);
    m.box(0,1.363,-.288,1.99,1.334,.07,p.accent);
    for(const x of [-.66,-.32,.01,.34,.67])m.box(x,1.363,-.241,.018,1.334,.018,p.wood);
    for(const y of [1.23,1.84,2.10])m.box(0,y,.016,2.14,.072,.71,p.wood);
    for(const x of [-.36,.36])m.box(x,1.23,-.035,.037,1.15,.57,p.dark);
    m.box(0,2.161,0,2.28,.105,.79,p.dark);
    for(let i=0;i<3;i++)book(m,-.70+i*.28,1.935,-.02,.25,.28,i%2?p.accent:p.linen,i*.09);
    jar(m,.65,1.878,0,.112,.18,'#b8936c');jar(m,.90,1.878,-.02,.095,.16,p.lower);
  });
  shelf.position.set(-.36,0,-2.87);base.position.copy(shelf.position);return {shelf,base};
}
export function cottageDesk(material,p){
  const mesh=roomPart(material,'Open garden journal and writing desk',m=>{
    legs(m,0,0,2.01,.84,.74,p);
    m.box(0,.60,0,2.13,.25,.80,p.wood);m.round(0,.777,0,2.30,.146,1.03,p.wood);
    for(const x of [-.53,.53]){
      m.box(x,.61,.412,.96,.17,.061,p.dark);m.ball(x,.615,.472,.032,.032,.038,brass);
    }
    // Two cream leaves slope into the centre binding, with hand-ruled entries.
    m.box(-.22,.87,.085,.96,.038,.57,p.accent,[0,-.060,0]);
    for(const side of [-1,1]){
      m.box(-.22+side*.22,.904,.085,.43,.049,.53,paper,[0,-.055,side*-.085]);
      for(let i=0;i<5;i++)m.box(-.22+side*.22,.937,-.082+i*.070,.24-(i%3)*.034,.007,.008,'#9b9575',[0,-.055,side*-.085]);
    }
    m.box(-.141,.916,.34,.038,.008,.20,p.linen,[0,-.15,0]);
    book(m,-.79,.887,-.18,.42,.28,p.dark,-.13);book(m,-.78,.966,-.17,.38,.26,p.linen,-.065);
    jar(m,.62,.85,-.18,.086,.15,p.accent);m.stem([.64,.94,-.18],[.76,1.28,-.23],.014,.008,p.dark);
    m.leaf(.72,1.16,-.215,1.4,.09,.041,.19,p.linen);
    m.stem([.63,.85,.20],[.63,1.015,.20],.080,.087,'#d2b99a');m.stem([.63,1.016,.20],[.63,1.018,.20],.071,.071,'#785940',12);
    m.ball(.716,.945,.20,.033,.032,.023,'#d2b99a');
    m.stem([-.80,.85,.36],[-.80,.883,.36],.100,.133,p.linen,12);
  });
  mesh.position.set(2.72,0,-2.45);return mesh;
}
export function cottageExhibition(material,p,id){
  const mesh=roomPart(material,'Regional specimen stand',m=>{
    legs(m,0,0,.64,1.41,.78,p);
    m.box(0,.641,0,.77,.22,1.53,p.dark);m.round(0,.807,0,.90,.115,1.72,p.wood);
    m.box(0,.882,0,.76,.030,1.56,p.linen);
    m.box(.08,.926,-.32,.32,.115,.74,p.dark);m.box(.08,.989,-.32,.285,.015,.70,soil);
    if(id==='meadow'){
      m.box(.012,1.153,.321,.32,.49,.084,p.wood,[.13,-.28,0]);
      for(let j=0;j<4;j++)for(let i=0;i<3;i++)m.stem([-.102+i*.086+(j%2)*.026,.997+j*.085,.380],[ -.102+i*.086+(j%2)*.026,.997+j*.085,.408],.051,.047,(i+j)%2?'#cc9f4e':'#dbb75d',6);
    }else if(id==='coast'){
      for(let j=0;j<3;j++){
        const x=-.13+j*.13,z=.24+j*.085,r=.12-j*.012;
        for(let i=0;i<8;i++){
          const a=.09+i*.31,b=a+.31;
          m.tri([x,.907,z],[x+r*Math.cos(a),.922+.031*Math.sin(a),z+r*Math.sin(a)],
            [x+r*Math.cos(b),.922+.031*Math.sin(b),z+r*Math.sin(b)],i%2?'#e1c6ae':'#d5aa90');
        }
      }
      m.ball(.15,1.04,.62,.10,.12,.10,'#64968b');m.stem([.15,1.12,.62],[.14,1.18,.62],.031,.030,brass);
      for(let i=0;i<2;i++)m.stem([.09+i*.10,.94,.62],[.12+i*.065,1.142,.62],.008,.008,'#bdab82');
    }else{
      m.stem([-.08,.907,.33],[-.08,.984,.33],.135,.13,brass,16);
      m.stem([-.08,.984,.33],[-.08,.992,.33],.113,.113,'#e2d7b4',16);
      m.tri([-.10,.997,.34],[-.02,.997,.41],[-.071,.997,.31],'#a45e47');
      m.tri([-.10,.997,.34],[-.071,.997,.31],[-.143,.997,.25],p.dark);
      for(let i=0;i<3;i++)m.stone(.12-i*.05,.933+i*.045,.61,.10-i*.012,.049-i*.007,.075-i*.009,['#94978a','#7c8179','#a1a597'][i]);
    }
    m.box(-.387,.933,.02,.05,.135,.24,p.dark,[0,0,-.23]);
    m.box(-.408,.944,.02,.016,.082,.19,paper,[0,0,-.23]);
  });
  mesh.position.set(3.75,0,.84);return mesh;
}
