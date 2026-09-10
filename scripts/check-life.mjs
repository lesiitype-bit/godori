import {Simulation,graph,distance} from '../lib/simulation.ts';
import assert from 'node:assert/strict';
const destinations=Object.values(graph).filter(n=>n.zone==='roof'||n.zone==='street').filter(n=>!n.id.startsWith('bed-')&&n.id!=='shelter-door');
const results=[];
for(const seed of [71,203,991]){
  const s=new Simulation(undefined,seed),validator=new Simulation();let rng=seed,checks=0,maxJump=0;
  const random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};
  for(let i=0;i<36000;i++){
    if(i%300===0){const action=Math.floor(random()*7);if(s.presence!=='outside')s.returnOutside(random()<.5?'roof':'street');
      else if(action===0)s.leave('school');else if(action===1)s.leave('inside');else if(action===2)s.home();else if(action===3)s.call(random()<.5?'godori':'bidori');else if(action===4)s.offerHand();else if(action===5)s.sit();else s.move(destinations[Math.floor(random()*destinations.length)].id);
    }
    const before=Object.fromEntries(Object.values(s.cats).map(c=>[c.id,{...c.position}]));s.tick(.1);
    for(const c of Object.values(s.cats)){const jump=distance(c.position,before[c.id]);maxJump=Math.max(maxJump,jump);if(!Number.isFinite(jump)||jump>c.speed*.1+.001)throw Error(`motion ${seed}:${i}:${c.id}`);}
    if(i%100===0){assert.equal(validator.restoreSession(s.exportSession()),true,`restore ${seed}:${i}`);assert.deepEqual(validator.exportSession(),s.exportSession(),`unexpected repair ${seed}:${i}`);checks++;}
  }
  results.push({seed,simulatedSeconds:s.time,restorableCheckpoints:checks,maxStep:maxJump,cats:Object.values(s.cats).map(c=>({id:c.id,visits:s.memory.count(c.id),meals:c.meals,drinks:c.drinks,outcomes:s.outcomes.count(c.id)}))});
}
console.log(JSON.stringify(results,null,2));
