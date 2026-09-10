import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation,graph,resources,distance} from '../lib/simulation.ts';
test('hungry cats choose separate bowls and only eat after physically arriving',()=>{
  const s=new Simulation();s.leave('school');for(const c of Object.values(s.cats)){c.hunger=.9;c.thirst=.1;c.wait=0;c.nextMicro=1000;}
  s.tick(.05);assert.ok(s.cats.godori.resource);assert.ok(s.cats.bidori.resource);assert.notEqual(s.cats.godori.resource,s.cats.bidori.resource);
  for(let i=0;i<2000;i++){s.tick(.05);for(const c of Object.values(s.cats))if(c.consuming){const resource=resources.find(r=>r.id===c.resource);assert.ok(resource);assert.ok(distance(c.position,graph[resource.node])<.12);}}
  for(const c of Object.values(s.cats)){assert.ok(c.meals>=1);assert.ok(c.hunger<.3);}
});
test('calling interrupts a resource trip without moving the cat instantly',()=>{
  const s=new Simulation();s.cats.godori.hunger=.9;s.cats.godori.wait=0;s.tick(.05);assert.ok(s.cats.godori.resource);const p={...s.cats.godori.position};s.call('godori');s.tick(.05);assert.equal(s.cats.godori.resource,null);assert.ok(distance(p,s.cats.godori.position)<.2);
});
test('both outdoor cats autonomously eat and drink during a simulated hour',()=>{
  const s=new Simulation(undefined,176);s.leave('school');for(let i=0;i<72000;i++)s.tick(.05);
  for(const c of Object.values(s.cats)){assert.ok(c.meals>=2,`${c.id} meals=${c.meals}`);assert.ok(c.drinks>=2,`${c.id} drinks=${c.drinks}`);assert.ok(s.memory.count(c.id)>50);}
});
