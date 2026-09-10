import test from 'node:test';
import assert from 'node:assert/strict';
import {graph,path,Simulation,distance} from '../lib/simulation.ts';
import {groundClear,streets,buildings} from '../lib/neighborhood.ts';
import {SpatialMemory} from '../lib/spatial-memory.ts';

test('reference-map lanes connect to home without traversing solid buildings or low walls',()=>{
  assert.ok(streets.length>=18);assert.ok(buildings.length>=35);
  for(const n of Object.values(graph)){
    if(n.id!=='r22')assert.ok(path('r22',n.id).length,`unreachable ${n.id}`);
    if(n.zone==='street')for(const id of n.links)if(graph[id].zone==='street')assert.ok(groundClear(n,graph[id]),`${n.id} crosses an obstacle on the way to ${id}`);
  }
});
test('visiting places creates individual familiarity without owner ratings',()=>{
  const s=new Simulation(undefined,176);s.leave('school');
  for(let i=0;i<12000;i++)s.tick(.05);
  for(const id of ['godori','bidori']){assert.ok(s.memory.count(id)>20);assert.equal(s.learning.count(id),0);}
  assert.notDeepEqual(s.memory.visits.godori,s.memory.visits.bidori);
  const counts=[s.memory.count('godori'),s.memory.count('bidori')];s.reset('roof');assert.deepEqual([s.memory.count('godori'),s.memory.count('bidori')],counts);
});
test('spatial memory changes novelty, survives reload, rejects corrupt data atomically',()=>{
  const m=new SpatialMemory();const unseen=m.novelty('godori','g2');m.arrive('godori','g2');assert.ok(m.novelty('godori','g2')<unseen);assert.equal(m.novelty('bidori','g2'),unseen);
  m.arrive('godori','g2');assert.equal(m.visits.godori.g2.count,1);
  const restored=new SpatialMemory();assert.equal(restored.restore(JSON.parse(JSON.stringify(m.export())),id=>!!graph[id]),true);assert.deepEqual(restored.export(),m.export());
  const before=JSON.stringify(restored.export()),bad=JSON.parse(before);bad.visits.bidori.g2={count:-1,last:0};assert.equal(restored.restore(bad,id=>!!graph[id]),false);assert.equal(JSON.stringify(restored.export()),before);
});
test('extended autonomous outings remain finite and continuous',()=>{
  const s=new Simulation(undefined,2026);s.leave('school');let previous=Object.fromEntries(Object.entries(s.cats).map(([id,c])=>[id,{...c.position}]));
  for(let i=0;i<18000;i++){s.tick(.05);for(const c of Object.values(s.cats)){assert.ok(Number.isFinite(c.position.x+c.position.y+c.position.z));assert.ok(distance(c.position,previous[c.id])<=c.speed*.05+.001);previous[c.id]={...c.position};}}
});
