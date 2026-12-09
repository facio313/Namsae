export const careSounds={
  water:'care-pour',sprinkle:'care-sprinkle',rinse:'care-pour',mist:'care-spray',
  drain:'care-rake',loosen:'care-rake',clean:'care-rake',mulch:'care-straw',
  compost:'care-grains',lime:'care-grains',acidify:'care-grains',feedN:'care-grains',feedP:'care-grains',feedK:'care-grains',
  shade:'care-cloth',screen:'care-cloth',vent:'care-vent',removePests:'leaves',pruneSick:'snip',
};

// A larger dose changes the length and number of contacts. Keep a group at
// the same listening level as a single plant, even when all six receive water.
export function playCareSound(kind,t,stroke,{rustle,note,warm,between}){
  const dose=Number.isInteger(stroke?.dose)?Math.max(0,Math.min(3,stroke.dose)):2;
  const pan=Number.isFinite(stroke?.pan)?Math.max(-.55,Math.min(.55,stroke.pan)):0;
  const wet=Number.isFinite(stroke?.moisture)?Math.max(0,Math.min(1,stroke.moisture)):.5;
  const sweep=dose*.055,grains=2+dose;
  if(kind==='care-pour'||kind==='care-sprinkle'){
    const spray=kind==='care-sprinkle',length=.19+.085*dose;
    rustle(t,length,spray?.13:.21,spray?3070:1660,{pan,attack:.045,q:.70,endHz:spray?2220:930,buffer:spray?undefined:warm});
    for(let i=0;i<grains+1;i++){
      const pitch=between(600,1000)*(1-.22*wet);
      note(t+.035+i*length/(grains+1),pitch,pitch*.56,.058,.027+.013*wet,{attack:.003,pan:pan+between(-.12,.12)});
    }
  }else if(kind==='care-spray'){
    rustle(t,.11,.15,4400,{pan,attack:.010,q:.85,endHz:2900});
    rustle(t+.06,.13+sweep,.083,3280,{pan,attack:.018,q:.65,endHz:2100});
  }else if(kind==='care-rake'){
    for(let i=0;i<grains;i++){
      rustle(t+i*.052,.082,.125,1290+between(-120,150)-380*wet,
        {pan:pan-.07+i*.025,attack:.012,buffer:warm,q:1,endHz:420+160*wet});
    }
  }else if(kind==='care-grains'){
    rustle(t,.12,.103,2420,{pan,attack:.018,endHz:1910});
    for(let i=0;i<grains;i++)rustle(t+.085+i*.035,.048,.09,between(1870,3010),
      {pan:pan+between(-.14,.14),attack:.005,q:1.3,endHz:810+300*wet});
  }else if(kind==='care-straw'||kind==='care-cloth'){
    const straw=kind==='care-straw';
    rustle(t,.18+sweep,.14,straw?1960:1340,{pan:pan-.08,attack:.027,q:.85,endHz:straw?3080:710});
    rustle(t+.09+sweep,.16,.10,straw?2530:1710,{pan:pan+.1,attack:.026,buffer:warm,endHz:830});
    if(!straw)note(t+.22+sweep,251,151,.045,.028,{pan,attack:.005,type:'triangle'});
  }else if(kind==='care-vent'){
    rustle(t,.13+sweep,.127,910,{pan,attack:.023,q:1.35,endHz:dose===0?440:1470});
    note(t+.12+sweep,327,196,.054,.039,{pan,attack:.004,type:'triangle'});
  }
}
