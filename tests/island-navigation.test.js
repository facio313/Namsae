import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ISLAND_PITS,ISLAND_NET,ISLAND_SPAWN,ISLAND_STATIONS,ISLAND_DOCK,islandCanWalk,islandFooting,nearestIslandStation} from '../src/island-layout.js';
import {findPath,clearSegment} from '../src/navigation.js';

test('all six working stations have traversable two-way routes, including the landing on dry land',()=>{
  for(const from of [ISLAND_SPAWN,...ISLAND_STATIONS])for(const to of ISLAND_STATIONS){
    assert.equal(nearestIslandStation(to.x,to.z)?.id,to.id);
    const points=findPath(from,to,islandCanWalk);
    assert.ok(points.length,from.id+' → '+to.id);
    let previous=from;
    for(const point of points){assert.ok(clearSegment(previous,point,islandCanWalk));previous=point;}
    assert.equal(points.at(-1),to);
  }
});
test('footing excludes the open sea, stone pits, fog net posts and the survey tower',()=>{
  for(const [x,z] of [[0,40],[-30,2],[-14.65,-13.75],[ISLAND_NET.x,ISLAND_NET.z],...ISLAND_PITS.map(p=>[p.x,p.z])])assert.equal(islandCanWalk(x,z),false);
  for(let z=19;z<29.5;z+=.12)assert.ok(islandCanWalk(ISLAND_DOCK.x,z));
  assert.equal(islandFooting(ISLAND_SPAWN.x,ISLAND_SPAWN.z),ISLAND_DOCK.y);
});

test('the dock route uses the shore landing in both directions',()=>{
  const side={x:ISLAND_DOCK.x-.82,z:21.65},sand={x:ISLAND_DOCK.x-1.32,z:21.65};
  assert.ok(islandFooting(side.x,side.z)-islandFooting(sand.x,sand.z)>.7);
  assert.equal(clearSegment(side,sand,islandCanWalk),false);
  const net=ISLAND_STATIONS.find(s=>s.id==='isle-net');
  for(const [from,to] of [[ISLAND_SPAWN,net],[net,ISLAND_SPAWN]]){
    const route=findPath(from,to,islandCanWalk);assert.ok(route.length);
    let here=from;
    for(const point of route){
      const dx=point.x-here.x,dz=point.z-here.z,n=Math.ceil(Math.hypot(dx,dz)/.035);
      let y=islandFooting(here.x,here.z);
      for(let i=1;i<=n;i++){
        const height=islandFooting(here.x+dx*i/n,here.z+dz*i/n);
        assert.ok(Math.abs(height-y)<.17);y=height;
      }
      here=point;
    }
  }
});
