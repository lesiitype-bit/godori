import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation,graph} from '../lib/simulation.ts';
import {loadSession,saveSession,sessionStorageKey} from '../lib/session-storage.ts';
test('old mid-edge replans are repaired through the anchor instead of rejecting a valid living cat',()=>{
  const s=new Simulation(),data=s.exportSession();const c=data.cats.bidori;c.node='r22';c.position={x:0,y:15,z:.7};c.route=['r32'];const before=JSON.stringify(data);assert.equal(s.restoreSession(data),true);assert.deepEqual(s.cats.bidori.route,['r22','r32']);assert.equal(JSON.stringify(data),before);assert.deepEqual(s.cats.bidori.position,c.position);
});
test('reload preserves current routes, needs, interactions and subsequent motion',()=>{
  const s=new Simulation(undefined,176);s.leave('school');for(let i=0;i<11500;i++)s.tick(.05);
  const restored=new Simulation(undefined,1);assert.equal(restored.restoreSession(JSON.parse(JSON.stringify(s.exportSession()))),true);
  restored.memory.restore(JSON.parse(JSON.stringify(s.memory.export())),id=>Object.hasOwn(graph,id));
  assert.deepEqual(restored.exportSession(),s.exportSession());
  for(let i=0;i<200;i++){s.tick(.05);restored.tick(.05);}assert.deepEqual(restored.exportSession(),s.exportSession());
});
test('mid-stair and seated sessions remain resumable',()=>{
  for(const mode of ['stairs','lap']){const s=new Simulation();if(mode==='stairs'){s.reset('street');s.home();for(let i=0;i<150;i++)s.tick(.05);}else{s.call('bidori');s.sit();for(let i=0;i<150;i++)s.tick(.05);}
    const restored=new Simulation();assert.equal(restored.restoreSession(s.exportSession()),true);assert.deepEqual(restored.exportSession(),s.exportSession());}
});
test('malformed or incompatible session rejects atomically and does not overwrite storage',()=>{
  const s=new Simulation(),before=s.exportSession();
  for(const mutate of [v=>v.cats.bidori.energy=NaN,v=>v.player.route=['t0-ridge'],v=>v.cats.godori.position.x=900,v=>v.version=99,v=>v.cats.godori.resource='missing']){const bad=s.exportSession();mutate(bad);assert.equal(s.restoreSession(bad),false);assert.deepEqual(s.exportSession(),before);}
  const memory=new Map([[sessionStorageKey,'{bad']]);const storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};assert.equal(loadSession(s,storage),'invalid');assert.equal(memory.get(sessionStorageKey),'{bad');assert.equal(saveSession(s,{setItem(){throw Error('full');}}),false);
});
