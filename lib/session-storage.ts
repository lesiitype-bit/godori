import type {Simulation} from './simulation.ts';
export const sessionStorageKey='godori-bidori-life-v1';
export const maxAwaySeconds=15*60;
export function advanceWhileAway(sim:Simulation,elapsedSeconds:number){
  if(sim.presence==='outside'||!Number.isFinite(elapsedSeconds)||elapsedSeconds<=0)return 0;
  const seconds=Math.min(maxAwaySeconds,elapsedSeconds),steps=Math.ceil(seconds/.1),dt=seconds/steps;
  for(let i=0;i<steps;i++)sim.tick(dt);
  if(seconds>=10)sim.message=`자리를 비운 동안 두 아이의 생활을 ${Math.floor(seconds/60)}분 ${Math.floor(seconds%60)}초 이어갔습니다${elapsedSeconds>maxAwaySeconds?' (한 번에 최대 15분)':''}.`;
  return seconds;
}
type Storage={getItem(key:string):string|null;setItem(key:string,value:string):void};
export function loadSession(sim:Simulation,storage:Pick<Storage,'getItem'>,now=Date.now()):'loaded'|'empty'|'invalid'|'unavailable'{
  let raw:string|null;try{raw=storage.getItem(sessionStorageKey);}catch{return 'unavailable';}
  if(!raw)return 'empty';try{const data=JSON.parse(raw);if(!sim.restoreSession(data))return 'invalid';if(typeof data.savedAt==='number'&&Number.isFinite(data.savedAt)&&data.savedAt>0)advanceWhileAway(sim,(now-data.savedAt)/1000);return 'loaded';}catch{return 'invalid';}
}
export function saveSession(sim:Simulation,storage:Pick<Storage,'setItem'>,now=Date.now()){try{storage.setItem(sessionStorageKey,JSON.stringify({...sim.exportSession(),savedAt:now}));return true;}catch{return false;}}
