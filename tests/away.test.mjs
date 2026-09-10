import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation} from '../lib/simulation.ts';
import {advanceWhileAway,loadSession,saveSession,maxAwaySeconds,sessionStorageKey} from '../lib/session-storage.ts';
test('absent cats continue actual life with bounded elapsed time',()=>{
  const s=new Simulation(undefined,176);s.leave('school');assert.equal(advanceWhileAway(s,18*3600),maxAwaySeconds);assert.ok(Math.abs(s.time-900)<1e-6);
  for(const c of Object.values(s.cats)){assert.ok(s.memory.count(c.id)>20);assert.ok(c.meals+c.drinks>0);}assert.equal(s.presence,'school');
});
test('visible-owner scenes and invalid clock intervals are never fast forwarded',()=>{
  const s=new Simulation(),before=s.exportSession();assert.equal(advanceWhileAway(s,900),0);assert.deepEqual(s.exportSession(),before);s.leave('inside');for(const elapsed of [-20,NaN,Infinity,0])assert.equal(advanceWhileAway(s,elapsed),0);assert.equal(s.time,0);
});
test('dated saves catch up once after saving the result; legacy records do not invent elapsed time',()=>{
  const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};const s=new Simulation();s.leave('inside');saveSession(s,storage,100000);
  const restored=new Simulation();assert.equal(loadSession(restored,storage,160000),'loaded');assert.ok(Math.abs(restored.time-60)<1e-7);saveSession(restored,storage,160000);
  const again=new Simulation();loadSession(again,storage,160000);assert.equal(again.time,restored.time);
  storage.setItem(sessionStorageKey,JSON.stringify(s.exportSession()));loadSession(again,storage,999999);assert.equal(again.time,0);
});
