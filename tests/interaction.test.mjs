import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation,graph,distance} from '../lib/simulation.ts';
test('an offered hand lets Bidori approach while Godori observes from his own distance',()=>{
  const s=new Simulation();const g=s.cats.godori;g.node='r12';g.position={...graph.r12};g.route=[];const before={...g.position};assert.equal(s.offerHand(),true);assert.equal(g.micro,'look');assert.equal(s.cats.bidori.follow,true);assert.deepEqual(g.position,before);for(let i=0;i<60;i++)s.tick(.05);assert.ok(distance(s.cats.bidori.position,s.player.position)<1);assert.ok(distance(g.position,s.player.position)>1.5);assert.equal(g.lap,false);
});
test('absent owners cannot gesture and distant cats do not react to an unseen hand',()=>{
  const s=new Simulation();s.leave('inside');assert.equal(s.offerHand(),false);s.returnOutside('street');for(const c of Object.values(s.cats))c.follow=false;s.player.route=[];assert.equal(s.offerHand(),true);assert.equal(s.cats.bidori.follow,false);assert.equal(s.journal.length,0);
});
