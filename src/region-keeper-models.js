import {P,profile} from './keeper-form.js';
import {dressLimbs} from './keeper-limbs.js';
import {dressMeadow} from './keeper-meadow.js';
import {dressCoast} from './keeper-coast.js';
import {dressHighland} from './keeper-highland.js';

export const KEEPERS={
  meadow:{name:'단비',hip:.52,thigh:.208,shin:.212,sole:.10,spread:.13,body:.52,shoulder:.255,upper:.201,lower:.193,
    clay:'#e3cd9e',shade:'#bbac81',cloth:'#c99444',trim:'#956838',boot:'#847150',stride:.91},
  coast:{name:'소라',hip:.637,thigh:.246,shin:.279,sole:.112,spread:.117,body:.53,shoulder:.222,upper:.223,lower:.219,
    clay:'#d4e0ca',shade:'#9eafa0',cloth:'#468a8a',trim:'#366b73',boot:'#476968',stride:1.10},
  highland:{name:'마루',hip:.545,thigh:.223,shin:.219,sole:.103,spread:.145,body:.565,shoulder:.275,upper:.218,lower:.208,
    clay:'#c2b497',shade:'#998c75',cloth:'#73795a',trim:'#455c49',boot:'#786b59',stride:.87},
};
const outfits={meadow:dressMeadow,coast:dressCoast,highland:dressHighland};

export function dressKeeper(region,c,parts){
  const {body,hips}=parts;
  profile(hips,P(0,0,0),[[-.044,.128,.096],[-.026,.162,.116],[.010,.172,.123],[.061,.144,.108]],
    ['#6c6b57',c.boot,'#8c7a5e','#735f49'],16);
  body.coat(2,()=>profile(body,P(0,c.body,0),[[-.025,.085,.081],[.012,.082,.078],[.020,.070,.066],
    [.055,.068,.063],[.064,.082,.075],[.078,.068,.060]],
    ['#8c8267','#6a7562','#465548','#677463','#9b9374','#776c55'],16));
  dressLimbs(parts,c,region);
  outfits[region](parts);
}
