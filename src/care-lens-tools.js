import {Group,Quaternion,Vector3} from 'three';
import {careCanTool,makeCareCan} from './care-lens-watering.js';
import {careInstrument} from './care-lens-instrument.js';

const v=(x,y,z)=>new Vector3(x,y,z),axis=v(0,1,0);
const brass='#ac9872',steel='#96a6a0',oak='#a48560';
export const careWaterTool=id=>['water','sprinkle','rinse','mist'].includes(id);
export const careLeafTool=id=>['removePests','pruneSick','mist'].includes(id);
const nutrients={feedN:'#77946a',feedP:'#bd9474',feedK:'#ab8792'};
const pigment={mulch:'#aa996c',compost:'#64513c',lime:'#c4ba93',acidify:'#987957',clean:'#9c8563'};
export function careParticleColor(id){
  return careWaterTool(id)?'#abd0c9':nutrients[id]??pigment[id]??(id==='pruneSick'?'#8a854d':id==='removePests'?'#697d50':'#866849');
}

// The same object serves as the tool tip during aiming and the working tool
// after a successful simulation transaction.
export function makeCareTool(parent,assets,builder,id,item,metric){
  if(careCanTool(id))return makeCareCan(parent,assets);
  const model=new Group();parent.add(model);const tool=builder(model,assets,item);
  let jaws=null,instrument=null,tip=v(.05,.16,0);
  function along(a,b,r,color,surface='matte'){
    const delta=b.clone().sub(a),q=new Quaternion().setFromUnitVectors(axis,delta.clone().normalize());
    tool.add('bead',a.clone().lerp(b,.5),v(r,delta.length()*.5,r*.77),color,q,surface);
  }
  if(id==='measure'){
    instrument=careInstrument(model,tool,assets,builder,item,metric);tip=instrument.tip;
  }else if(id==='mist'){
    tip=v(.13,.55,0);
    tool.add('bead',v(.70,.66,0),v(.25,.34,.20),'#8b9b82',undefined,'metal');
    tool.add('disk',v(.70,1.0,0),v(.16,.11,.15),brass,undefined,'metal');
    tool.rod(v(.70,1.04,0),v(.48,1.02,0),.042,brass,'metal');
    tool.rod(v(.48,1.02,0),v(.22,.66,0),.040,steel,'metal');
    tool.rod(v(.22,.66,0),tip,.057,brass,'metal');
    tool.add('bead',v(.91,1.12,0),v(.18,.11,.105),'#697763');
  }else if(nutrients[id]){
    const axisFrom=v(.10,.17,0),axisTo=v(.78,1.13,0);tip=axisFrom;
    const at=t=>axisFrom.clone().lerp(axisTo,t);
    tool.rod(at(0),at(.31),.017,'#c8c9ae','metal');tool.rod(at(.29),at(.73),.078,'#bac9b0','metal');
    tool.rod(at(.34),at(.61),.081,nutrients[id]);tool.rod(at(.71),at(.79),.094,brass,'metal');
    along(at(.74),at(1.04),.143,'#727665');
    for(let i=0;i<4;i++)tool.rod(at(.42+i*.07).add(v(0,0,.075)),at(.42+i*.07).add(v(-.043,.032,.077)),.006,'#52614e');
  }else if(id==='removePests'||id==='pruneSick'){
    const shears=id==='pruneSick',pivot=v(.42,.55,0);jaws=[];
    for(const side of [-1,1]){
      const jaw=new Group();jaw.position.copy(pivot);model.add(jaw);const b=builder(jaw,assets,item);
      if(shears){
        b.rod(v(.36,.48,side*.12),v(.02,.04,side*.037),.052,side<0?'#818c71':'#a68862');
        b.rod(v(.02,.04,side*.035),v(-.23,-.25,side*.060),.041,steel,'metal');
        b.rod(v(-.23,-.25,side*.060),v(-.38,-.37,side*.012),.021,steel,'metal');
      }else{
        b.rod(v(.34,.43,side*.022),v(-.22,-.27,side*.072),.022,steel,'metal');
        b.rod(v(-.22,-.27,side*.072),v(-.37,-.385,side*.009),.014,brass,'metal');
      }
      b.bake();jaws.push({group:jaw,side});
    }
    tool.add('bead',pivot,v(.067,.062,.096),brass,undefined,'metal');
  }else if(id==='loosen'||id==='drain'){
    tool.rod(v(.77,.98,0),v(.43,.58,0),.073,oak);
    tool.rod(v(.44,.58,0),v(.18,.26,0),.031,steel,'metal');
    tool.rod(v(.18,.26,-.115),v(.18,.26,.115),.024,steel,'metal');
    for(const z of [-.108,0,.108]){
      tool.rod(v(.18,.26,z),v(.09,.13,z),.020,steel,'metal');
      tool.rod(v(.09,.13,z),v(.025,.045,z),.012,steel,'metal');
    }
    tip=v(.025,.045,0);
  }else if(id==='shade'||id==='screen'||id==='vent'){
    tool.rod(v(.50,.98,0),v(.15,.10,0),.045,oak);
    tool.rod(v(.53,.94,-.2),v(.53,.94,.2),.054,'#a99a77');
    for(let i=0;i<5;i++)tool.rod(v(.52,.89,-.18+i*.085),v(.48,.72,-.18+i*.085),.027,'#91a08c');
    tip=v(.15,.10,0);
  }else{
    tool.rod(v(.76,1.00,0),v(.47,.66,0),.081,oak);tool.rod(v(.47,.66,0),v(.25,.38,0),.034,steel,'metal');
    along(v(.26,.40,0),v(.05,.15,0),.123,steel,'metal');
    if(pigment[id])tool.add('stone',v(.18,.29,.038),v(.089,.061,.077),pigment[id]);
    tip=v(.05,.15,0);
  }
  tool.bake();
  return {object:model,tip,instrument,grip(t){
    if(jaws)for(const j of jaws)j.group.rotation.x=j.side*(.18-.15*t);
  }};
}
