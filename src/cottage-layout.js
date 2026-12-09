export const COTTAGES={
  meadow:{name:'이슬골 오두막',wall:'#d9cfa8',lower:'#8a9a76',wood:'#966e49',dark:'#67523c',accent:'#657e53',linen:'#c4b77d',
    sky:'#bbd4ce',hill:'#749283',far:'#9daf92',floor:'#a98158',flower:'daisy',crop:'pea',
    exhibit:'양봉장의 밀랍틀',description:'이슬골 양봉장에서 쓰던 육각 밀랍틀입니다. 곁의 긴 화분에는 샘가 모종원에서 온 구절초가 피어 있어요.'},
  coast:{name:'파도곶 오두막',wall:'#e2ddc4',lower:'#91aba0',wood:'#a78361',dark:'#685f4f',accent:'#518389',linen:'#d5aa71',
    sky:'#b9d7dc',hill:'#689796',far:'#91b6b0',floor:'#b89772',flower:'pink',crop:'tomato',
    exhibit:'바닷가의 조개 표본',description:'조간대에서 주운 부채꼴 조개와 줄에 매단 유리 부표를 함께 두었어요. 화분의 갯패랭이는 바닷가 화단에서도 만날 수 있습니다.'},
  highland:{name:'구름재 오두막',wall:'#c8c2ac',lower:'#919284',wood:'#8c735c',dark:'#58584f',accent:'#727891',linen:'#c8aa89',
    sky:'#c9d4dd',hill:'#7b8b8e',far:'#a7b3b3',floor:'#987e63',flower:'gentian',crop:'lavender',
    exhibit:'관측밭의 나침반',description:'구름재 관측밭의 능선을 가리키던 황동 나침반입니다. 돌 표본 곁의 용담은 고원 화단에서 기르는 꽃이에요.'}
};

export const ROOM_SPAWN={x:0,z:1.40,angle:Math.PI,yaw:.25,pitch:.49,distance:8.5};
export const COTTAGE_TRAY={x:-.36,y:.755,z:-2.32,width:1.72,spacing:.557};
export const COTTAGE_CASE={x:2.25,z:2.75,pin:{x:2.25,z:1.77}};
export const ROOM_STATIONS=[
  {id:'cottage-bed',name:'침대에서 쉬기',x:-2.04,z:-1.30},
  {id:'cottage-shelf',name:'종자 보관 선반',x:-.36,z:-1.73},
  {id:'cottage-desk',name:'책상에서 정원 수첩 읽기',x:2.27,z:-1.30},
  {id:'cottage-exhibit',name:'지역 전시대 살펴보기',x:2.76,z:.84},
  {id:'cottage-door',name:'문으로 정원에 나가기',x:0,z:2.79},
  {id:'cottage-case',name:'여행 식물 유리상자 돌보기',...COTTAGE_CASE.pin},
  {id:'cottage-basil',name:'창가 바질 돌보기',x:-1.90,z:-2.46}
];

// Bounds include clearance for the keeper's legs. The shared garden pathfinder
// can reach any approach from any other on its half-metre navigation grid.
const furniture=[
  [-4.18,-2.24,-3.0,.14],[-1.58,.85,-3.2,-1.93],[1.36,4.02,-3.07,-1.77],
  [2.98,3.77,-1.89,-1.00],[3.15,4.16,-.17,1.90],[-4.20,-2.93,1.06,2.53],
  [.43,.97,2.11,3.14],[1.35,3.15,2.17,3.25]
];
export function roomCanWalk(x,z){
  return Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=4.20&&Math.abs(z)<=3.00&&
    !furniture.some(([x0,x1,z0,z1])=>x>x0&&x<x1&&z>z0&&z<z1);
}
export function nearestRoomStation(x,z){
  if(!roomCanWalk(x,z))return null;
  let nearest=null,best=1.04;
  for(const mark of ROOM_STATIONS){
    const distance=Math.hypot(x-mark.x,z-mark.z);
    if(distance<best){nearest=mark;best=distance;}
  }
  return nearest;
}
