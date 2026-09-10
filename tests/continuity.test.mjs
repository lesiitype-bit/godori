import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation,graph} from '../lib/simulation.ts';
import {SpatialMemory} from '../lib/spatial-memory.ts';
test('reloading while stationary never manufactures another visit to the same place',()=>{
  const m=new SpatialMemory();m.arrive('godori','r22');const copy=new SpatialMemory();assert.equal(copy.restore(m.export(),id=>Object.hasOwn(graph,id)),true);copy.arrive('godori','r22');assert.equal(copy.visits.godori.r22.count,1);
  copy.arrive('godori','r21');copy.arrive('godori','r22');assert.equal(copy.visits.godori.r22.count,2);
});
test('repeated reloads preserve the same living day and learned outcomes',()=>{
  const uninterrupted=new Simulation(undefined,284);uninterrupted.leave('school');let resumed=new Simulation(undefined,284);resumed.leave('school');
  for(let i=0;i<6000;i++){uninterrupted.tick(.1);resumed.tick(.1);if(i%200===0){const next=new Simulation();assert.equal(next.memory.restore(resumed.memory.export(),id=>Object.hasOwn(graph,id)),true);assert.equal(next.restoreSession(resumed.exportSession()),true);resumed=next;}}
  assert.deepEqual(resumed.exportSession(),uninterrupted.exportSession());assert.deepEqual(resumed.memory.export(),uninterrupted.memory.export());
});
test('older spatial saves remain readable and exported memory is an independent snapshot',()=>{
  const m=new SpatialMemory();m.arrive('godori','r22');const snapshot=m.export();m.arrive('godori','r21');assert.equal(snapshot.visits.godori.r21,undefined);delete snapshot.last;const restored=new SpatialMemory();assert.equal(restored.restore(snapshot,id=>Object.hasOwn(graph,id)),true);assert.equal(restored.count('godori'),1);
});
