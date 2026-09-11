import {advance,distance,graph,routeTo,type Simulation,type CatState,type CatId} from './simulation.ts';

type Mode='none'|'rub-approach'|'rub'|'play-approach'|'wrestle'|'warm'|'window'|'enter'|'indoors'|'exit-request'|'exit';
type Memory={mode:Mode;until:number;next:number};
export type RememberedLife={cold:boolean;cats:Record<CatId,Memory>};
export const newMemories=():RememberedLife=>({cold:false,cats:{godori:{mode:'none',until:0,next:20},bidori:{mode:'none',until:0,next:30}}});
export function validMemories(v:RememberedLife){return !!v&&typeof v.cold==='boolean'&&!!v.cats&&(['godori','bidori'] as const).every(id=>{const m=v.cats[id];return !!m&&['none','rub-approach','rub','play-approach','wrestle','warm','window','enter','indoors','exit-request','exit'].includes(m.mode)&&[m.until,m.next].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<1e12);});}
function finish(s:Simulation,c:CatState){const m=s.memories.cats[c.id];m.mode='none';m.next=s.time+35+s.random()*65;c.micro='none';c.nextMicro=s.time+5;c.wait=2;c.restInBox=false;c.status='잠시 숨을 고르는 중';}
function begin(s:Simulation,c:CatState,mode:Mode,seconds:number){const m=s.memories.cats[c.id];m.mode=mode;m.until=s.time+seconds;s.outcomes.cancel(c.id);c.follow=false;c.lap=false;c.micro='none';c.restInBox=false;c.nextMicro=m.until+5;}
export function openDoor(s:Simulation){
  if(s.presence==='school'){s.message='집에 돌아온 뒤 문을 열어줄 수 있어요.';return;}
  let count=0;
  for(const c of Object.values(s.cats)){const m=s.memories.cats[c.id];
    if(m.mode==='window'&&!c.route.length){begin(s,c,'enter',30);routeTo(c,'room-inside');c.status='열린 문으로 들어오는 중';count++;}
    else if(m.mode==='exit-request'){begin(s,c,'exit',30);routeTo(c,'room-door');c.status='문이 열려 다시 옥상으로 나가는 중';count++;}
  }
  s.message=count?'고양이가 지나가도록 문을 열어줍니다. 지나간 뒤에는 다시 닫습니다.':'아직 문 앞에서 기다리는 아이는 없어요.';
}
export function rememberedStep(s:Simulation,c:CatState,dt:number):boolean{
  const m=s.memories.cats[c.id],other=s.cats[c.id==='godori'?'bidori':'godori'];
  if(m.mode==='none'){
    if(s.time<m.next||c.resource||s.homeward||c.lap||c.micro!=='none')return false;
    m.next=s.time+6+s.random()*9;
    const stationary=!c.route.length&&graph[c.node].zone==='roof'&&!c.restInBox;
    if(s.memories.cold&&Math.max(c.hunger,c.thirst)<.6){begin(s,c,'warm',60+s.random()*35);c.restInBox=true;routeTo(c,`bed-${c.id}`);c.status='찬 바람을 피해 스티로폼 집으로 가는 중';}
    else if(s.presence==='inside'&&graph[c.node].zone==='roof'&&s.random()<.5){begin(s,c,'window',120+s.random()*60);routeTo(c,`window-${c.id}`);c.status='창가로 다가가 들여보내 달라는 중';}
    else if(c.id==='godori'&&stationary&&s.presence==='outside'&&!s.sitting&&!s.player.route.length&&s.canSeeOwner(c)&&distance(c.position,s.player.position)<4&&s.random()<.5){begin(s,c,'rub-approach',15);routeTo(c,s.player.node);c.status='다리에 몸을 비비려고 다가오는 중';}
    else if(stationary&&graph[other.node].zone==='roof'&&!other.resource&&!other.lap&&!other.restInBox&&other.micro==='none'&&s.memories.cats[other.id].mode==='none'&&c.energy>.5&&other.energy>.5&&Math.max(c.hunger,c.thirst,other.hunger,other.thirst)<.6&&distance(c.position,other.position)<6&&s.random()<.3){
      const duration=20;for(const cat of [c,other]){begin(s,cat,'play-approach',duration);routeTo(cat,c.node);cat.facing=Math.atan2((cat===c?other:c).position.x-cat.position.x,(cat===c?other:c).position.z-cat.position.z);cat.status='서로 장난치려고 가까이 다가가는 중';}
    }else return false;
  }
  c.hunger=Math.min(1,c.hunger+dt*.0008);c.thirst=Math.min(1,c.thirst+dt*.0009);
  c.energy=Math.max(0,Math.min(1,c.energy+dt*(c.route.length?-.006:.001)));if(c.route.length)c.gait+=dt*c.speed*2.7;
  c.micro='none';c.lap=false;c.follow=false;c.moving=false;c.nextMicro=s.time+10;
  if(m.mode==='rub-approach'||m.mode==='rub'){
    if(s.presence!=='outside'||s.player.route.length||s.sitting||(m.mode==='rub-approach'&&s.time>=m.until)){finish(s,c);return true;}
    if(m.mode==='rub-approach'){advance(c,dt);if(!c.route.length){m.mode='rub';m.until=s.time+3.5;c.status='다리에 몸을 슬쩍 비비는 중';s.record(c.id,'스스로 다가와 다리에 몸을 비볐습니다.');}}
    else if(s.time>=m.until){finish(s,c);const dest=Object.values(graph).filter(n=>n.zone==='roof'&&!n.id.startsWith('room-')&&distance(n,s.player.position)>1.8&&distance(n,s.player.position)<3).sort((a,b)=>distance(a,c.position)-distance(b,c.position))[0];if(dest)routeTo(c,dest.id);c.status='몸을 비빈 뒤 조금 떨어지는 중';}
  }else if(m.mode==='play-approach'){
    if(s.memories.cats[other.id].mode!=='play-approach'||s.time>=m.until){finish(s,c);return true;}
    advance(c,dt);
    if(!c.route.length&&!other.route.length){const until=s.time+5+s.random()*5;for(const cat of [c,other]){s.memories.cats[cat.id].mode='wrestle';s.memories.cats[cat.id].until=until;cat.status='서로 몸을 맞대고 거칠게 뒹굴며 노는 중';s.record(cat.id,'둘이 싸우는 듯 뒹굴며 장난쳤습니다.');}}
  }else if(m.mode==='wrestle'){
    c.energy=Math.max(0,c.energy-dt*.012);c.curiosity=Math.max(0,c.curiosity-dt*.015);
    if(s.time>=m.until||s.memories.cats[other.id].mode!=='wrestle'){finish(s,c);c.micro='groom';c.microEnd=s.time+3;c.resumeStatus='놀이를 마치고 쉬는 중';c.status='장난을 마치고 털을 고르는 중';}
  }else if(m.mode==='warm'){
    advance(c,dt);c.restInBox=true;
    if(!c.route.length){c.energy=Math.min(1,c.energy+dt*.01);c.status=s.memories.cats[other.id].mode==='warm'&&!other.route.length?'둘이 작은 박스에서 몸을 녹이는 중':'박스 안에서 몸을 녹이는 중';}
    if(!s.memories.cold||Math.max(c.hunger,c.thirst)>.65||(s.time>=m.until&&!c.route.length)){s.record(c.id,'작은 스티로폼 집에서 몸을 녹였습니다.');finish(s,c);}
  }else if(m.mode==='window'){
    advance(c,dt);if(!c.route.length){c.facing=Math.PI;c.status=Math.floor(s.time)%7<2?'창가에서 야옹, 들여보내 달라는 중':'창가에서 주인이 문을 열어주길 기다리는 중';s.message=c.id==='godori'?'고도리가 창가에서 들여보내 달라고 합니다.':'비도리가 창가에서 들여보내 달라고 합니다.';}
    if(s.presence!=='inside'||s.time>=m.until||Math.max(c.hunger,c.thirst)>.7)finish(s,c);
  }else if(m.mode==='enter'||m.mode==='exit'){
    advance(c,dt);if(!c.route.length){if(m.mode==='enter'){m.mode='indoors';m.until=s.time+30+s.random()*60;c.status='문이 닫힌 집 안에서 잠시 머무는 중';s.record(c.id,'문을 열어주자 집 안으로 들어왔습니다.');}else{finish(s,c);c.status='다시 옥상으로 나온 중';s.message='고양이가 밖으로 나왔습니다. 문을 다시 닫았습니다.';s.record(c.id,'문을 열어주자 다시 밖으로 나왔습니다.');}}
  }else if(m.mode==='indoors'||m.mode==='exit-request'){
    c.status=m.mode==='indoors'?'문이 닫힌 집 안에서 잠시 머무는 중':'집 안에서 야옹, 다시 나가고 싶어 하는 중';
    // Indoor food and water are assumed available; the interior itself is not modeled.
    c.hunger=Math.max(0,c.hunger-dt*.002);c.thirst=Math.max(0,c.thirst-dt*.002);c.energy=Math.min(1,c.energy+dt*.005);
    if(s.time>=m.until){m.mode='exit-request';c.status='집 안에서 야옹, 다시 나가고 싶어 하는 중';s.message='집 안의 고양이가 다시 내보내 달라고 합니다.';}
  }
  return true;
}
