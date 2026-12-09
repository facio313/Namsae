import * as THREE from 'three';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {createSky} from './sky.js';
import {disposeGroup} from './world-geometry.js';
import {createFerryHull} from './volcanic-buildings.js';
import {addFerryChannel} from './ferry-channel.js';

const duration=3.9,quietDuration=.26;
const clamp=THREE.MathUtils.clamp;

function passenger(source){
  if(!source.visible)return null;
  // Hull and passenger move together. The copy owns its joints and borrows
  // the original gardener's geometry, materials, tools and carried plant meshes.
  const figure=cloneRig(source),hidden=[];
  figure.traverse(node=>{if(node.isLight||!node.visible)hidden.push(node);});
  for(const node of hidden)node.removeFromParent();
  figure.name='배에 오른 정원사';figure.position.set(0,.316,.90);figure.rotation.set(0,-2.72,0);
  return figure;
}

function passageControls(host,from,to,skip){
  if(!host)return {poll(){},dispose(){}};
  const doc=host.ownerDocument,win=doc.defaultView,nav=win.navigator;
  const panel=doc.createElement('section'),caption=doc.createElement('p'),button=doc.createElement('button');
  panel.className='ferry-caption';panel.setAttribute('aria-label','도선 항해');
  const ticket=doc.createElement('div'),origin=doc.createElement('span'),arrival=doc.createElement('strong');
  const arrow=doc.createElement('span');arrow.textContent='→';arrow.setAttribute('aria-hidden','true');
  ticket.className='ferry-ticket';origin.textContent=from;arrival.textContent=to;
  caption.setAttribute('aria-label',from+'에서 '+to+'으로 가는 도선');caption.setAttribute('role','status');
  caption.append(origin,arrow,arrival);
  button.type='button';button.textContent='건너뛰기';button.setAttribute('aria-label','항해 건너뛰고 '+to+' 도착');
  ticket.append(caption,button);panel.append(ticket);host.append(panel);host.classList.add('ferry-sailing');
  const previous=doc.activeElement,events=new win.AbortController(),opts={signal:events.signal};
  button.focus({preventScroll:true});
  let touched=false,elapsed=0,padDown=null,padUnavailable=false;
  button.addEventListener('pointerdown',()=>{touched=true;},opts);
  button.addEventListener('pointercancel',()=>{touched=false;},opts);
  button.addEventListener('click',e=>{
    // A pointer held on a departure button must be lifted and pressed again.
    if(touched||(e.detail===0&&elapsed>.24))skip();
    touched=false;
  },opts);
  doc.addEventListener('keydown',e=>{
    if(e.code==='Tab'){e.preventDefault();button.focus();return;}
    if(!['Enter','NumpadEnter','Escape','Space'].includes(e.code))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat&&!e.isComposing)skip();
  },{...opts,capture:true});
  return {poll(dt){
    elapsed+=dt;
    if(padUnavailable||!nav.getGamepads)return;
    let pads;
    try{pads=nav.getGamepads();}catch{padUnavailable=true;return;}
    const connected=Array.from(pads??[]).filter(p=>p?.connected!==false&&p?.buttons);
    if(!connected.length){padDown=null;return;}
    const down=connected.some(p=>[0,1,9].some(i=>p.buttons[i]?.pressed||p.buttons[i]?.value>.5));
    if(padDown===false&&down)skip();
    padDown=down;
  },dispose(){
    events.abort();panel.remove();host.classList.remove('ferry-sailing');
    if(previous?.isConnected&&previous!==doc.body&&previous.getClientRects().length)previous.focus({preventScroll:true});
    else host.querySelector('canvas[tabindex]')?.focus({preventScroll:true});
  }};
}

/** A transient scene rendered by the garden renderer, using gameplay-neutral real seconds.
 * The caller owns the garden clock, persistence, original avatar and the final location switch.
 */
export function createFerryPassage({from='coast',avatar=null,conditions,reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false,host=null}={}){
  const scene=new THREE.Scene();scene.name='파도곶과 검은모래섬 사이';scene.fog=new THREE.Fog('#bdc9bf',19,82);
  const hemi=new THREE.HemisphereLight('#e8eedd','#9f9c83',1.4),sun=new THREE.DirectionalLight('#ffe1ad',2);
  sun.castShadow=true;sun.shadow.mapSize.set(512,512);Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:40});
  sun.shadow.normalBias=.022;sun.shadow.bias=-.00025;scene.add(hemi,sun,sun.target);
  const sky=createSky(scene,hemi,sun),channel=addFerryChannel(scene,from),boat=createFerryHull(true);
  scene.add(boat);const figure=avatar?passenger(avatar):null;if(figure)boat.add(figure);
  const eye=new THREE.Vector3(),aim=new THREE.Vector3(),focus=new THREE.Vector3();
  let elapsed=0,done=false,disposed=false,climate=conditions??{hour:10,minute:0,seasonId:'spring',weatherId:'clear'};
  const controls=passageControls(host,from==='island'?'검은모래섬':'파도곶',from==='island'?'파도곶':'검은모래섬',()=>{done=true;});
  function pose(clock){
    const u=reducedMotion?.50:clamp(elapsed/duration,0,1),way=u*u*(3-2*u);
    // Broadside at departure, turning towards the receiving jetty at the end.
    const x=-.34-.46*Math.sin(way*Math.PI),z=6.11-12.36*way;
    const t=reducedMotion?0:clock,weather=climate.weatherId==='rain'?1.35:.88;
    boat.position.set(x,.025+(.034*Math.sin(t*2.04)+.016*Math.sin(t*.91))*weather,z);
    const heading=.107*Math.cos(way*Math.PI);
    boat.rotation.set(.021*weather*Math.sin(t*1.65),heading,.032*weather*Math.sin(t*1.90+.4));
    channel.wake.position.set(x,0,z);channel.wake.rotation.y=heading;
    channel.wake.visible=!reducedMotion&&u>.013&&u<.989;
    channel.wake.material.opacity=.52*Math.sin(Math.PI*u)**.55;
    eye.set(x-5.0,.37*Math.sin(Math.PI*way)+2.03,z+2.10-3.92*way);
    aim.set(x+.04,.86,z-.31);focus.copy(boat.position);
    sky.update('coast',climate,t);channel.water(t,climate,boat.position);
  }
  pose(0);
  return {scene,still:reducedMotion,update(dt,time,current){
    if(disposed||done)return true;
    const changed=!reducedMotion||current&&current!==climate;
    if(current)climate=current;
    const step=Number.isFinite(dt)?Math.max(0,dt):0;
    controls.poll(step);elapsed+=step;if(changed)pose(Number.isFinite(time)?time:elapsed);
    if(elapsed>=(reducedMotion?quietDuration:duration))done=true;
    return done;
  },camera(camera){
    if(disposed)return;
    camera.position.copy(eye);
    // Preserve the full hull and the gardener even on a tall, narrow phone.
    const halfFov=THREE.MathUtils.degToRad(camera.fov*.5);
    const range=2.44/(Math.tan(halfFov)*camera.aspect);
    if(camera.position.distanceToSquared(aim)<range*range)camera.position.sub(aim).setLength(range).add(aim);
    camera.lookAt(aim);camera.updateMatrixWorld();sky.follow(camera,focus);
  },skip(){done=true;},dispose(){
    if(disposed)return;disposed=true;done=true;controls.dispose();
    if(figure){
      figure.removeFromParent();
      figure.traverse(part=>{if(part.isSkinnedMesh)part.skeleton.dispose();if(part.isInstancedMesh)part.dispose();});
      figure.clear();
    }
    sun.shadow.dispose();disposeGroup(scene);
  }};
}
