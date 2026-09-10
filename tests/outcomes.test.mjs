import test from 'node:test';
import assert from 'node:assert/strict';
import {OutcomeMemory} from '../lib/outcomes.ts';
import {Simulation} from '../lib/simulation.ts';
test('completed restorative experience changes only its cat and action preference',()=>{
  const m=new OutcomeMemory();m.begin('godori','rest',{energy:.2,curiosity:.5},0);m.finish('godori',{energy:.6,curiosity:.5},20);assert.ok(m.bias('godori','rest')>0);assert.equal(m.bias('bidori','rest'),0);assert.equal(m.bias('godori','street'),0);assert.equal(m.count('godori'),1);
  m.begin('godori','street',{energy:.6,curiosity:.5},20);m.cancel('godori');m.finish('godori',{energy:.9,curiosity:.5},40);assert.equal(m.count('godori'),1);
});
test('real autonomous living learns outcomes without manufacturing owner ratings',()=>{
  const s=new Simulation(undefined,176);s.leave('school');for(let i=0;i<9000;i++)s.tick(.1);for(const c of Object.values(s.cats)){assert.ok(s.outcomes.count(c.id)>5);assert.equal(s.learning.count(c.id),0);}
  const restored=new Simulation();assert.equal(restored.restoreSession(s.exportSession()),true);assert.deepEqual(restored.outcomes.export(),s.outcomes.export());const count=s.outcomes.count('godori');s.reset('roof');assert.equal(s.outcomes.count('godori'),count);assert.deepEqual(s.outcomes.pending,{});
});
