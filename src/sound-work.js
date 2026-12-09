import {careSounds,playCareSound} from './care-work-sound.js';

// UI transactions pass their physical operation only after it succeeds. Ordinary
// save notifications (reading the book, shopping, or setting options) stay silent.
const common={plant:'plant',sow:'plant',transplant:'plant',water:'water',harvest:'harvest',lift:'soil'};
const fields={
  care:careSounds,
  bed:{train:'binding',pollinate:'leaves',install:'timber',fold:'timber',raise:'timber'},
  pot:{},orchard:{prune:'snip','graft-harvest':'harvest'},
  graft:{cut:'snip',attach:'binding',undo:'binding'},
  runner:{pin:'pin',lift:'separate',clear:'leaves'},
  paddy:{fill:'gate-fill',drain:'gate-drain',hold:'gate-hold',straw:'leaves'},
  mist:{harvest:'soil',shade:'leaves','soft-drain':'gate-drain',hold:'gate-hold'},
  island:{collect:'water'},cover:{turn:'soil','clear-yes':'soil'},
  display:{finish:'soil'},tray:{},border:{},transplant:{},case:{lid:'glass'}
};
const owns=(table,id)=>Object.hasOwn(table,id);

export function workSoundKind(action,field){
  if(field===undefined)return owns(common,action)?common[action]:null;
  if(!owns(fields,field))return null;
  const special=fields[field];
  return owns(special,action)?special[action]:owns(common,action)?common[action]:null;
}

export function createWorkSounds({note,rustle,warm,between}){
  const voices={note,rustle,warm,between};
  function snip(t){
    // Steel blades meet; a shorter woody snap follows at the cut.
    rustle(t,.052,.16,3520,{attack:.0035,q:1.4,endHz:1780});
    note(t+.014,1046.5,784,.035,.048,{type:'triangle',attack:.003});
    rustle(t+.043,.062,.13,1280,{attack:.004,q:1.1,endHz:540,buffer:warm});
  }
  function soil(t){
    rustle(t,.23,.30,760,{attack:.027,q:.64,endHz:320,buffer:warm});
    rustle(t+.095,.14,.14,1680,{attack:.018,q:.78,endHz:770});
    note(t+.13,146.83,98,.065,.045,{type:'triangle',attack:.008});
  }
  function timber(t){
    rustle(t,.14,.20,594,{attack:.023,q:1.65,endHz:880,buffer:warm});
    note(t+.072,196,130.81,.104,.11,{type:'triangle',attack:.006});
    note(t+.083,392,261.63,.061,.034,{attack:.005});
  }
  function gate(t,kind){
    timber(t);
    if(kind==='gate-hold'){
      note(t+.165,146.83,98,.09,.085,{type:'triangle',attack:.004});
      rustle(t+.095,.155,.15,1370,{attack:.01,endHz:610});
    }else{
      const fill=kind==='gate-fill';
      rustle(t+.115,fill?.43:.34,fill?.26:.22,fill?1190:2010,
        {pan:.09,attack:fill?.065:.023,q:.72,endHz:fill?2190:820});
      note(t+.20,fill?587.33:440,fill?392:261.63,.08,.037,{pan:.06,attack:.005});
    }
  }
  return function action(kind,t,stroke){
    if(kind?.startsWith('care-')){playCareSound(kind,t,stroke,voices);return;}
    if(kind==='water'){
      rustle(t,.47,.26,2370,{pan:.08,attack:.09,q:.65,endHz:1210});
      for(let i=0;i<6;i++){
        const pitch=between(560,1080);
        note(t+.055+i*.065,pitch,pitch*.54,between(.059,.096),between(.035,.065),{pan:between(-.14,.21),attack:.004});
      }
    }else if(kind==='plant'){
      rustle(t,.17,.23,880,{pan:-.07,attack:.013,buffer:warm});
      rustle(t+.057,.102,.19,1930,{pan:.03,q:1.2});
      note(t+.093,390,205,.051,.058,{type:'triangle',pan:.1,attack:.005});
    }else if(kind==='harvest'){
      rustle(t,.18,.2,1750,{pan:-.03,attack:.028});
      note(t+.055,534,513,.16,.105,{pan:-.05,attack:.009});
      note(t+.134,743,729,.22,.08,{pan:.1,attack:.013});
    }else if(kind==='snip')snip(t);
    else if(kind==='soil')soil(t);
    else if(kind==='timber')timber(t);
    else if(kind==='separate'){snip(t);soil(t+.092);}
    else if(kind==='pin'){
      rustle(t,.12,.14,2140,{attack:.022,endHz:1180});
      soil(t+.041);
      note(t+.105,523.25,392,.062,.048,{type:'triangle',attack:.004});
    }else if(kind==='binding'){
      rustle(t,.13,.19,2070,{attack:.019,q:1.38,endHz:1450});
      rustle(t+.112,.112,.16,2590,{attack:.015,q:1.15,endHz:1200});
      note(t+.196,392,261.63,.05,.039,{type:'triangle',attack:.005});
    }else if(kind==='leaves'){
      rustle(t,.16,.17,2460,{attack:.035,endHz:1360});
      rustle(t+.09,.18,.14,1700,{attack:.035,endHz:890,buffer:warm});
    }else if(kind==='glass'){
      note(t,784,778,.13,.052,{attack:.006});
      note(t+.019,1174.66,1167,.09,.023,{attack:.004});
    }else if(kind==='gate-fill'||kind==='gate-hold'||kind==='gate-drain')gate(t,kind);
  };
}
