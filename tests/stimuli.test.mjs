import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation,graph} from '../lib/simulation.ts';
test('nearby objects trigger grounded attention and familiarity decreases repeated interest',()=>{
  const s=new Simulation();s.random=()=>0;const c=s.cats.godori;c.node='r11';c.position={...graph.r11};c.route=[];c.nextMicro=0;c.follow=false;
  s.tick(.05);assert.equal(c.status,'구두 냄새를 살펴보는 중');assert.equal(c.micro,'sniff');assert.equal(s.stimulusMemory.godori['roof-shoes'].count,1);
  assert.ok(s.stimulusInterest('godori','roof-shoes')<s.stimulusInterest('bidori','roof-shoes'));
  const familiar=s.stimulusInterest('godori','roof-shoes');s.time+=300;assert.ok(s.stimulusInterest('godori','roof-shoes')>familiar);
});
test('distant objects and objects on another floor cannot create sensory experiences',()=>{
  const s=new Simulation();s.random=()=>0;const c=s.cats.godori;c.node='g7';c.position={...graph.g7};c.route=[];c.nextMicro=0;c.follow=false;s.tick(.05);assert.deepEqual(s.stimulusMemory.godori,{});
});
test('sensory familiarity persists while older life saves migrate without losing cats',()=>{
  const s=new Simulation();s.stimulusMemory.godori['roof-shoes']={count:3,last:0};const r=new Simulation();assert.equal(r.restoreSession(s.exportSession()),true);assert.deepEqual(r.stimulusMemory,s.stimulusMemory);
  const older=s.exportSession();delete older.stimulusMemory;assert.equal(r.restoreSession(older),true);assert.deepEqual(r.cats,s.cats);assert.deepEqual(r.stimulusMemory,{godori:{},bidori:{}});
});
