import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {framePotYard} from '../src/pot-yard-scene.js';
import {POT_YARD} from '../src/pot-yard-layout.js';

const rect=(x,y,width,height)=>({left:x,top:y,right:x+width,bottom:y+height,width,height});

test('the north-up pot yard stays tappable beside its card when the screen rotates',t=>{
  let view,card;
  const original=globalThis.document;
  globalThis.document={
    getElementById:()=>({getBoundingClientRect:()=>view}),
    querySelector:()=>({getBoundingClientRect:()=>card}),
  };
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const layouts=[
    [320,568,8,348,304,212], [568,320,321,75,242,240],
    [834,1194,465,911,350,260], [1194,834,815,507,350,298],
  ];
  const camera=new PerspectiveCamera(44,1,.1,200);
  const ground=(x,z)=>.018*x-.008*z;
  const {x,z,width,depth}=POT_YARD;
  for(const [w,h,cx,cy,cw,ch] of layouts){
    view=rect(0,0,w,h);card=rect(cx,cy,cw,ch);camera.aspect=w/h;camera.updateProjectionMatrix();
    framePotYard(camera,ground);
    let west=Infinity,east=0;
    for(const dx of [-width*.5,width*.5]){
      for(const dz of [-depth*.5,depth*.5]){
        const p=new Vector3(x+dx,ground(x+dx,z+dz),z+dz).project(camera);
        const screenX=(p.x+1)*w/2,screenY=(1-p.y)*h/2;
        assert.ok(screenX>=3&&screenX<=w-3&&screenY>=3&&screenY<=h-3);
        assert.ok(screenX<card.left-3||screenX>card.right+3||screenY<card.top-3||screenY>card.bottom+3);
        west=Math.min(west,screenX);east=Math.max(east,screenX);
      }
    }
    assert.ok(east-west>Math.min(w,h)*.50,'whole yard occupies a meaningful tappable area');
    const north=new Vector3(x,ground(x,z-1),z-1).project(camera);
    const south=new Vector3(x,ground(x,z+1),z+1).project(camera);
    assert.ok(north.y>south.y);
  }
});
