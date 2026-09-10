import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation} from '../lib/simulation.ts';
import {advanceWhileAway} from '../lib/session-storage.ts';
test('away simulation records completed meals exactly once and records real sensory encounters',()=>{
  const s=new Simulation(undefined,176);s.leave('school');advanceWhileAway(s,900);
  for(const c of Object.values(s.cats)){assert.equal(s.journal.filter(e=>e.cat===c.id&&e.text==='옥상에서 밥을 먹었습니다.').length,c.meals);assert.equal(s.journal.filter(e=>e.cat===c.id&&e.text==='옥상에서 물을 마셨습니다.').length,c.drinks);}
  assert.ok(s.journal.some(e=>e.text.includes('냄새')||e.text.includes('장난')||e.text.includes('종이')));assert.ok(s.journal.every(e=>e.time<=s.time));
});
test('journal is bounded, persists and accepts old sessions without invented entries',()=>{
  const s=new Simulation();for(let i=0;i<100;i++)s.record('godori',`event ${i}`);assert.equal(s.journal.length,80);assert.equal(s.journal[0].text,'event 20');const r=new Simulation();assert.equal(r.restoreSession(s.exportSession()),true);assert.deepEqual(r.journal,s.journal);
  const old=s.exportSession();delete old.journal;assert.equal(r.restoreSession(old),true);assert.deepEqual(r.journal,[]);
  const bad=s.exportSession();bad.journal[0].time=Infinity;const before=r.exportSession();assert.equal(r.restoreSession(bad),false);assert.deepEqual(r.exportSession(),before);
});
