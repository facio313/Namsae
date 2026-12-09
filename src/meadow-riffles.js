// Alternating gravel bars below the mill. The deepest thalweg remains open
// along the opposite bank; the crest of each bar still lies under water.
const bars=[
  {x:15.85,z:-.48,length:2.16,width:1.02,skew:.28,height:.46},
  {x:20.29,z:.54,length:2.26,width:.97,skew:-.25,height:.53},
  {x:23.9,z:-.61,length:1.62,width:.85,skew:.23,height:.39}
];
export function depositedGravel(x,across){
  if(x<11.6||x>27.8||Math.abs(across)>1.92)return 0;
  let height=0;
  for(const b of bars){
    const run=x-b.x,offset=across-b.z-run*b.skew;
    const t=(run/b.length)**2+(offset/b.width)**2;
    if(t<4)height+=b.height*Math.exp(-t*1.29)*(1-t*.25)**2;
  }
  return height*(1-Math.max(0,Math.abs(across)-1.18)/.74);
}

// The exposed crowns sit on gravel, while the whole stone extends below it.
// Their measurements feed the same current and foam field as the other rocks.
export function lowerRiverCobbles(s,waterRocks,channel){
  const pebbles=[
    [15.12,-.84,.37,.27],[15.55,-.40,.63,.40],[16.05,-.68,.28,.21],[16.48,-.06,.48,.34],
    [17.02,.20,.25,.18],[18.87,.20,.28,.23],[19.52,.48,.52,.34],[20.15,.73,.69,.40],
    [20.81,.39,.32,.23],[21.11,.81,.40,.31],[21.64,.05,.30,.22],[22.87,-.42,.27,.21],
    [23.57,-.76,.57,.42],[24.16,-.41,.42,.30],[24.49,-.83,.27,.18],[25.0,-.18,.33,.23]
  ];
  const tones=['#c7bda9','#cac9ae','#acb1a5','#d1c8ab','#bfc2b3','#c6b8a6'];
  for(const [i,[x,side,r,h]] of pebbles.entries()){
    const z=channel.centre(x)+side,bed=channel.height(x,z),yaw=x*1.37;
    if(waterRocks.some(p=>p.y+p.h>channel.level-.07&&Math.hypot(x-p.x,z-p.z)<(p.r+r)*.65))continue;
    // The dimensions are horizontal radius and exposed half-height. A third
    // of the thickness is buried downstream of the upstream gravel crest.
    const y=bed+h*.36,rz=r*(.64+(i%4)*.08);
    s.part('bankstone',x,y,z,r,h,rz,tones[i%tones.length],.04,yaw,.09);
    waterRocks.push({x,z,y,r,rz,yaw,pitch:.04,roll:.09,h:h*.79});
  }
}
