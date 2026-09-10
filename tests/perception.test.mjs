import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation,graph} from '../lib/simulation.ts';
function place(a,node){a.node=node;a.position={...graph[node]};a.route=[];}
test('owner vision has a distance limit and buildings occlude it',()=>{
  const s=new Simulation();place(s.cats.godori,'g2');place(s.player,'r22');assert.equal(s.canSeeOwner(s.cats.godori),false);
  place(s.player,'g3');assert.equal(s.canSeeOwner(s.cats.godori),true);
  const far=Object.values(graph).find(n=>n.zone==='street'&&Math.hypot(n.x-graph.g2.x,n.z-graph.g2.z)>60);place(s.player,far.id);assert.equal(s.canSeeOwner(s.cats.godori),false);
});
test('heard position remains fixed when the unseen owner moves and search eventually ends',()=>{
  const s=new Simulation();place(s.cats.godori,'g1');place(s.player,'g2');s.call('godori');const remembered=s.ownerMemory.godori.node;
  const far=Object.values(graph).find(n=>n.zone==='street'&&Math.hypot(n.x-graph.g2.x,n.z-graph.g2.z)>80);place(s.player,far.id);s.cats.godori.nextMicro=1000;
  for(let i=0;i<500;i++)s.tick(.05);
  assert.equal(s.ownerMemory.godori.node,remembered);assert.equal(s.cats.godori.follow,false);assert.notEqual(s.cats.godori.node,far.id);
});
test('old saves migrate owner memory and visible reunion updates the remembered location',()=>{
  const s=new Simulation();place(s.cats.godori,'g1');place(s.player,'g2');s.tick(.05);assert.equal(s.ownerMemory.godori.source,'seen');
  const old=s.exportSession();delete old.ownerMemory;const restored=new Simulation();assert.equal(restored.restoreSession(old),true);assert.deepEqual(restored.ownerMemory,{});
});
