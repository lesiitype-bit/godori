import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation,distance} from '../lib/simulation.ts';
test('across quiet shared afternoons Bidori seeks more company without neglecting daily needs',()=>{
  const total={godori:0,bidori:0};for(const seed of [1,5,9]){const s=new Simulation(undefined,seed);s.sit();for(let i=0;i<18000;i++){s.tick(.1);for(const c of Object.values(s.cats)){if(distance(c.position,s.player.position)<3)total[c.id]++;if(c.id==='godori')assert.equal(c.lap,false);}}
    for(const c of Object.values(s.cats)){assert.ok(c.meals>=1);assert.ok(c.drinks>=1);assert.ok(s.memory.count(c.id)>20);}}
  assert.ok(total.bidori>total.godori*1.5,JSON.stringify(total));
});
