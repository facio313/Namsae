import {landscapeAtlas} from './landscape-atlas.js';
import {VergePlants} from './wild-verge.js';

const bunches=landscapeAtlas(new URL('./art/wayside-grass.webp',import.meta.url),'숲 풀밭·샛길·갯잔디·마른 사초');

// Each fan starts at a small, separate crown. A basal sheath narrows at the
// roots, then opens to the wind. From above the sloping bank remains visible
// between those roots as well as through the individual leaves.
export function waysideGrass(pressure){
  const plants=new VergePlants(bunches(),false,true);
  plants.pressure=pressure;plants.fanRoots=[];
  return {
    patch(x,z,y,height,half,angle,kind,tone,ground){
      const dx=(ground(x+half,z)-ground(x-half,z))/(2*half);
      const dz=(ground(x,z+half)-ground(x,z-half))/(2*half);
      if(Math.hypot(dx,dz)>1.45)return;
      const tileX=(kind%2)*.5,tileY=kind<2?.5:0;
      for(let fan=0;fan<3;fan++){
        const a=angle+fan*2.08+.53*Math.sin(x*1.28+z*.75+fan),cs=Math.cos(a),sn=Math.sin(a);
        const offset=half*(.22+.09*Math.cos(z+fan)),cx=x+cs*offset,cz=z+sn*offset;
        const rise=height*(.81+.19*Math.sin(fan*2.1+x*.71)),width=half*(.62+.11*Math.cos(z+fan));
        const mirror=Math.sin(z*1.25-x*.83+fan)>.12;
        const base=ground(cx,cz);
        for(let row=0;row<=2;row++)for(let col=0;col<=2;col++){
          const u=col*.5,v=row*.5,edge=u*2-1;
          const halfWidth=width*(.16+.92*Math.sin(v*1.23));
          const bend=width*(.44*v*v+.10*(1-Math.abs(edge))*v);
          const wx=cx-sn*edge*halfWidth+cs*bend,wz=cz+cs*edge*halfWidth+sn*bend;
          const foot=v===0?ground(wx,wz):base+(dx*(wx-cx)+dz*(wz-cz))*(1-v);
          plants.pos.push(wx,foot-.050*(1-v)+rise*(v-.075*v*v),wz);
          plants.uv.push(tileX+.007+.486*(mirror?1-u:u),tileY+.005+.489*v);
          const shade=tone*(.73+.35*v);
          plants.shade.push(shade*(kind===0?.93:1.),shade,shade*(kind===3?.91:1.03));
          plants.normal.push(cs*.19-sn*edge*.14,.94,sn*.19+cs*edge*.14);
          plants.fanRoots.push(cx,cz,rise);
        }
      }
    },
    finish(root){return plants.finish(root);}
  };
}
