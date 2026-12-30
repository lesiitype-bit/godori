import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation,graph,catMoods,moodLabels} from '../lib/simulation.ts';
import {ExperienceLearner} from '../lib/learning.ts';
import {advanceWhileAway} from '../lib/session-storage.ts';

test('cats carry a derived mood and a short reason that persist and migrate from older saves',()=>{
  const s=new Simulation(undefined,176);
  for(const c of Object.values(s.cats)){assert.ok(catMoods.includes(c.mood));assert.ok(moodLabels[c.mood]);assert.ok(c.reason.length>0);}
  s.leave('school');advanceWhileAway(s,600);
  const data=s.exportSession();
  for(const id of ['godori','bidori']){assert.ok(catMoods.includes(data.cats[id].mood));assert.equal(typeof data.cats[id].reason,'string');assert.ok(data.cats[id].reason.length<=160);}
  const restored=new Simulation();assert.equal(restored.restoreSession(data),true);assert.deepEqual(restored.cats,s.cats);
  const old=JSON.parse(JSON.stringify(data));for(const id of ['godori','bidori']){delete old.cats[id].mood;delete old.cats[id].reason;}
  const migrated=new Simulation();assert.equal(migrated.restoreSession(old),true);assert.equal(migrated.cats.godori.mood,'content');assert.equal(migrated.cats.bidori.reason,'');
  const badMood=s.exportSession();badMood.cats.godori.mood='furious';assert.equal(new Simulation().restoreSession(badMood),false);
  const badReason=s.exportSession();badReason.cats.bidori.reason=42;assert.equal(new Simulation().restoreSession(badReason),false);
});

test('autonomous decisions attach a reason without changing the stored learning format',()=>{
  const s=new Simulation(undefined,176);s.leave('school');
  let annotated=false;
  for(let i=0;i<4000&&!annotated;i++){s.tick(.1);for(const id of ['godori','bidori']){const d=s.learning.latest[id];if(d){assert.equal(typeof d.reason,'string');assert.ok(d.reason.length>0);annotated=true;}}}
  assert.ok(annotated);
  const exported=JSON.stringify(s.learning.export());assert.ok(!exported.includes('reason'));assert.ok(!exported.includes('궁금'));
  const b=new ExperienceLearner();b.choose('godori',{presence:'school',zone:'roof',near:false,sitting:false},['rest'],'rest',()=>.5);b.annotate('godori','눈꺼풀이 무거워 쉽니다');
  assert.equal(b.latest.godori.reason,'눈꺼풀이 무거워 쉽니다');assert.ok(!JSON.stringify(b.export()).includes('눈꺼풀'));
});

test('two stationary rooftop cats greet nose to nose and both finish together',()=>{
  const s=new Simulation();s.player.node='g5';s.player.position={...graph.g5};s.player.route=[];
  for(const id of ['godori','bidori']){const c=s.cats[id];c.route=[];c.follow=false;c.wait=100;c.micro='none';c.nextMicro=1e6;c.energy=.5;c.curiosity=.5;c.social=.2;c.hunger=.2;c.thirst=.2;c.restInBox=false;c.lap=false;s.memories.cats[id]={mode:'none',until:0,next:0};}
  s.cats.godori.node='r22';s.cats.godori.position={...graph.r22};s.cats.bidori.node='r32';s.cats.bidori.position={...graph.r32};
  s.random=()=>.1;
  let greeted=false;
  for(let i=0;i<200&&!greeted;i++){s.tick(.05);if(s.memories.cats.godori.mode==='greet'&&s.memories.cats.bidori.mode==='greet'){greeted=true;for(const c of Object.values(s.cats)){assert.match(c.status,/코를 맞대고/);assert.ok(c.reason.length>0);assert.equal(c.mood,'affectionate');}}}
  assert.ok(greeted);
  for(let i=0;i<200;i++)s.tick(.05);
  for(const c of Object.values(s.cats))assert.equal(s.memories.cats[c.id].mode,'none');
});

test('a paired resting interaction brings both cats together and restores from a save',()=>{
  const s=new Simulation();
  for(const [id,node] of [['godori','r22'],['bidori','r32']]){const c=s.cats[id];c.node=node;c.position={...graph[node]};c.route=[];c.follow=false;c.wait=100;c.micro='none';c.nextMicro=1e6;c.restInBox=false;s.memories.cats[id]={mode:'cuddle-approach',until:15,next:0};}
  const r=new Simulation();assert.equal(r.restoreSession(s.exportSession()),true);
  for(let i=0;i<80;i++){s.tick(.1);r.tick(.1);}
  for(const id of ['godori','bidori']){assert.equal(s.memories.cats[id].mode,'cuddle');assert.match(s.cats[id].status,/함께 쉬는 중/);assert.equal(r.memories.cats[id].mode,'cuddle');}
  for(let i=0;i<260;i++)s.tick(.1);
  for(const id of ['godori','bidori'])assert.equal(s.memories.cats[id].mode,'none');
});
