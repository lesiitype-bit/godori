import { rememberedStep, newMemories, validMemories, openDoor, type RememberedLife } from './remembered-life.ts';
import { ExperienceLearner, type Choice } from './learning.ts';
import {streets,tiledBuildings,worldBounds,groundClear,visibleBetween,obstacles} from './neighborhood.ts';
import {SpatialMemory} from './spatial-memory.ts';
import {OutcomeMemory} from './outcomes.ts';
export type Point = { x: number; y: number; z: number };
export type Node = Point & { id: string; zone: 'roof' | 'street' | 'stairs' | 'neighbor' | 'wall'; links: string[] };
export type CatId = 'godori' | 'bidori';
export type Actor = { position: Point; node: string; route: string[]; speed: number; facing: number; moving: boolean };
export type MicroAction='none'|'sniff'|'look'|'groom'|'stretch'|'doze'|'play';
export type CatMood='content'|'curious'|'hungry'|'thirsty'|'sleepy'|'playful'|'affectionate'|'alert'|'chilly';
export const catMoods:CatMood[]=['content','curious','hungry','thirsty','sleepy','playful','affectionate','alert','chilly'];
export const moodLabels:Record<CatMood,string>={content:'편안함',curious:'호기심',hungry:'출출함',thirsty:'목마름',sleepy:'나른함',playful:'신남',affectionate:'다정함',alert:'살핌',chilly:'추위'};
export const resources=[{id:'food-west',kind:'food',node:'r01'},{id:'food-east',kind:'food',node:'r41'},{id:'water-west',kind:'water',node:'r03'},{id:'water-east',kind:'water',node:'r43'}] as const;
export type ResourceId=typeof resources[number]['id'];
export const stimuli=[{id:'roof-shoes',node:'r11',kind:'scent',label:'구두 냄새를 살펴보는 중'},{id:'roof-paper',node:'r21',kind:'play',label:'종이 뭉치에 앞발을 뻗는 중'},{id:'alley-leaves',node:'g1',kind:'play',label:'골목의 마른 잎에 장난치는 중'},{id:'tile-pot',node:'t0-ground',kind:'scent',label:'화분 주변 냄새를 맡는 중'},{id:'west-crate',node:'t1-ground',kind:'scent',label:'나무 상자 냄새를 살펴보는 중'},{id:'south-paper',node:'t2-ground',kind:'play',label:'바람에 흔들리는 종이를 살피는 중'}] as const;
type StimulusMemory=Record<CatId,Record<string,{count:number;last:number}>>;
type OwnerMemory={node:string;last:number;source:'seen'|'heard';searchUntil:number};
export type LifeEvent={time:number;cat:CatId;text:string};
export type CatState = Actor & { id: CatId; follow: boolean; wait: number; status: string; lap: boolean; restInBox:boolean;
  energy:number;curiosity:number;social:number;hunger:number;thirst:number;resource:ResourceId|null;consuming:boolean;meals:number;drinks:number;micro:MicroAction;microEnd:number;nextMicro:number;resumeStatus:string;attentionYaw:number;gait:number;followUntil:number;recent:string[];mood:CatMood;reason:string };
function life(random:()=>number){return {energy:.65+random()*.3,curiosity:.3+random()*.6,social:.4+random()*.4,hunger:.15,thirst:.12,resource:null as ResourceId|null,consuming:false,meals:0,drinks:0,micro:'none' as MicroAction,microEnd:0,nextMicro:2+random()*6,resumeStatus:'',attentionYaw:0,gait:random()*6,followUntil:45+random()*35,recent:[] as string[],mood:'content' as CatMood,reason:''};}
export const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const graph: Record<string, Node> = {};
export const jumpEdges:Record<string,number>={};
export const tiledHomes=tiledBuildings;
export const worldSize=worldBounds;
export const shelter={x:2.2,y:15,z:-4.05,width:1.45,depth:1.7,height:.95};
function add(id: string,x: number,y: number,z: number,zone: Node['zone']) { graph[id]={id,x,y,z,zone,links:[]}; return id; }
function link(a:string,b:string) { if(a===b)return;if(!graph[a].links.includes(b))graph[a].links.push(b);if(!graph[b].links.includes(a))graph[b].links.push(a); }
// Only the remembered floor count and use of stairs are factual. All geometry is an interpretation.
for(let x=0;x<5;x++) for(let z=0;z<4;z++) {
  const id=add(`r${x}${z}`,-4+x*2,15,-2+z*1.65,'roof');
  if(x>0) link(id,`r${x-1}${z}`); if(z>0) link(id,`r${x}${z-1}`);
}
add('window-godori',-3.9,15,-2.7,'roof');link('r00','window-godori');
add('window-bidori',-3.1,15,-2.7,'roof');link('r10','window-bidori');
add('room-door',-1.4,15,-2.85,'roof');link('r10','room-door');
add('room-inside',-1.4,15,-3.7,'roof');link('room-door','room-inside');
add('shelter-door',shelter.x,15,-2.9,'roof');link('r30','shelter-door');
for(const [id,offset] of [['godori',-.31],['bidori',.31]] as const){add(`bed-${id}`,shelter.x+offset,15.08,shelter.z,'roof');link('shelter-door',`bed-${id}`);}
for(let x=0;x<8;x++) { const id=add(`g${x}`,-13+x*3.2,0,7,'street'); if(x)link(id,`g${x-1}`); }
add('entry',7,0,-3,'street'); link('entry','g6');
let previous='entry';
for(let flight=0;flight<10;flight++) {
  const x=flight%2===0?7:9;
  const startZ=flight%2===0?-3:3;
  const endZ=-startZ;
  const landing=add(`l${flight}`,x,flight*1.5,startZ,'stairs');link(previous,landing);previous=landing;
  for(let step=1;step<=12;step++) {
    const id=add(`s${flight}_${step}`,x,flight*1.5+step*.125,startZ+(endZ-startZ)*step/12,'stairs');
    link(previous,id);previous=id;
  }
}
add('roofentry',5.3,15,-3,'roof');link(previous,'roofentry');link('roofentry','r40');
for(let i=0;i<4;i++){add(`n${i}`,-13+(i%2)*2,6,-2+Math.floor(i/2)*2,'neighbor');if(i)link(`n${i-1}`,`n${i}`);}
previous='n0';
for(let step=1;step<=24;step++) {
  const id=add(`ns${step}`,-14,6-step*.25,-2+step*.375,'stairs');link(previous,id);previous=id;
} link(previous,'g0');
// Remembered route type: ground -> low wall -> tiled roof. Dimensions are inferred.
// Sample the traced lanes and join nearby samples at intersections. Buildings are shared with rendering.
for(const street of streets){let last='';for(let i=1;i<street.points.length;i++){
  const a=street.points[i-1],b=street.points[i],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/1.8);
  for(let j=0;j<=steps;j++){const t=j/steps,p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};if(!groundClear(p,p)){last='';continue;}
    const id=add(`lane-${street.id}-${i}-${j}`,p.x,0,p.z,'street');if(last&&groundClear(graph[last],graph[id]))link(last,id);last=id;
  }
}}
const streetNodes=Object.values(graph).filter(n=>n.zone==='street');
for(let i=0;i<streetNodes.length;i++)for(let j=i+1;j<streetNodes.length;j++){const a=streetNodes[i],b=streetNodes[j];if(distance(a,b)<3&&groundClear(a,b))link(a.id,b.id);}
// The cutaway entrance and older front lane are connected to the reference-map streets.
function attachGround(id:string){const p=graph[id],near=streetNodes.filter(n=>n.id!==id&&groundClear(p,n)).sort((a,b)=>distance(p,a)-distance(p,b));for(const n of near.slice(0,2))link(id,n.id);}
for(let i=0;i<8;i++)attachGround(`g${i}`);
function jump(a:string,b:string,height:number){link(a,b);jumpEdges[`${a}>${b}`]=height;jumpEdges[`${b}>${a}`]=height;}
tiledHomes.forEach((home,i)=>{
  const {x,z,depth,height}=home,front=z+depth/2;
  const ground=add(`t${i}-ground`,x,0,front+2.4,'street');
  attachGround(ground);
  const wallA=add(`t${i}-wall-a`,x,1.1,front+1.3,'wall');
  const wallB=add(`t${i}-wall-b`,x+1.5,1.1,front+1.3,'wall');
  jump(ground,wallA,.42);link(wallA,wallB);
  const eave=add(`t${i}-eave`,x+1.5,height,front-.1,'neighbor');jump(wallB,eave,.58);
  const ridge=add(`t${i}-ridge`,x+1.5,height+.8,z,'neighbor');link(eave,ridge);
  const ridgeOther=add(`t${i}-ridge-other`,x-1.5,height+.8,z,'neighbor');link(ridge,ridgeOther);
});
// Cats can travel along the sheltered edges of buildings and walls.
const edgeNodes:Node[]=[];
for(const [index,o] of obstacles.entries()){
  const x0=o.x-o.width/2-.48,x1=o.x+o.width/2+.48,z0=o.z-o.depth/2-.48,z1=o.z+o.depth/2+.48;
  const corners=[{x:x0,z:z0},{x:x1,z:z0},{x:x1,z:z1},{x:x0,z:z1},{x:x0,z:z0}];
  for(let side=0;side<4;side++){const a=corners[side],b=corners[side+1],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/1.8);
    for(let j=0;j<steps;j++){const p={x:a.x+(b.x-a.x)*j/steps,z:a.z+(b.z-a.z)*j/steps};if(!groundClear(p,p))continue;const id=add(`edge-${index}-${side}-${j}`,p.x,0,p.z,'street');edgeNodes.push(graph[id]);}}
}
const groundNodes=Object.values(graph).filter(n=>n.zone==='street');
for(const a of edgeNodes){const near=groundNodes.filter(b=>a!==b&&distance(a,b)<5&&groundClear(a,b)).sort((a1,b1)=>distance(a,a1)-distance(a,b1));for(const b of near.slice(0,6))link(a.id,b.id);}
const reachable=new Set<string>(['r22']),queue=['r22'];for(let i=0;i<queue.length;i++)for(const id of graph[queue[i]].links)if(!reachable.has(id)){reachable.add(id);queue.push(id);}
for(const n of edgeNodes)if(!reachable.has(n.id))delete graph[n.id];
for(const n of Object.values(graph))n.links=n.links.filter(id=>!!graph[id]);
export function nearest(p:Point,zone?:Node['zone']):string {
  let best='',d=Infinity;for(const n of Object.values(graph)){if(zone && n.zone!==zone)continue;const dd=distance(p,n);if(dd<d){best=n.id;d=dd;}}return best;
}
export function path(from:string,to:string,catRoute=false):string[] {
  if(!Object.hasOwn(graph,from)||!Object.hasOwn(graph,to)||from===to)return [];
  // A* with a binary heap: Euclidean distance is admissible for these geometric edges.
  type Entry={id:string;cost:number;priority:number};
  const heap:Entry[]=[],cost:Record<string,number>={[from]:0},parent:Record<string,string>={};
  const push=(entry:Entry)=>{let i=heap.length;heap.push(entry);while(i>0){const p=(i-1)>>1;if(heap[p].priority<=entry.priority)break;heap[i]=heap[p];i=p;}heap[i]=entry;};
  const pop=()=>{const first=heap[0],last=heap.pop()!;if(heap.length){let i=0;while(i*2+1<heap.length){let child=i*2+1;if(child+1<heap.length&&heap[child+1].priority<heap[child].priority)child++;if(heap[child].priority>=last.priority)break;heap[i]=heap[child];i=child;}heap[i]=last;}return first;};
  push({id:from,cost:0,priority:distance(graph[from],graph[to])});
  while(heap.length){const entry=pop(),current=entry.id;if(entry.cost!==cost[current])continue;if(current===to)break;
    for(const next of graph[current].links){const c=entry.cost+distance(graph[current],graph[next]);if(c<(cost[next]??Infinity)){cost[next]=c;parent[next]=current;push({id:next,cost:c,priority:c+distance(graph[next],graph[to])});}}
  }
  if(to!==from&&!parent[to])return [];
  const result=[];let current=to;while(current!==from){result.push(current);current=parent[current];}return result.reverse();
}
function actor(node:string,speed:number):Actor{return {position:{...graph[node]},node,route:[],speed,facing:0,moving:false};}
export function routeTo(a:Actor,to:string){
  // Finish the current edge first, preserving the stair route when targets move.
  const next=a.route[0];a.route=next?[next,...path(next,to,'id' in a)]:[...(distance(a.position,graph[a.node])>.001?[a.node]:[]),...path(a.node,to,'id' in a)];
}
function stopOnEdge(a:Actor){const next=a.route[0];if(next&&distance(a.position,graph[next])<distance(a.position,graph[a.node]))a.node=next;a.route=[];}
export function advance(a:Actor,dt:number){
  a.moving=false;let remaining=a.speed*dt;
  while(a.route.length&&remaining>0){const target=graph[a.route[0]],d=distance(a.position,target);a.moving=true;
    if(d>.001)a.facing=Math.atan2(target.x-a.position.x,target.z-a.position.z);
    if(d<=remaining){a.position={...target};a.node=a.route.shift()!;remaining-=d;}
    else{const t=remaining/d;a.position={x:a.position.x+(target.x-a.position.x)*t,y:a.position.y+(target.y-a.position.y)*t,z:a.position.z+(target.z-a.position.z)*t};remaining=0;}
  }
}
export class Simulation {
  memories:RememberedLife=newMemories();
  openDoor(){openDoor(this);}
  setCold(cold:boolean){this.memories.cold=cold;this.message=cold?'찬 바람이 붑니다. 두 아이가 작은 집에서 온기를 찾습니다.':'포근한 날씨로 돌아왔습니다.';}
  learning:ExperienceLearner;
  memory=new SpatialMemory();
  outcomes=new OutcomeMemory();
  stimulusMemory:StimulusMemory={godori:{},bidori:{}};
  ownerMemory:Partial<Record<CatId,OwnerMemory>>={};
  journal:LifeEvent[]=[];
  record(cat:CatId,text:string){this.journal.push({time:this.time,cat,text});if(this.journal.length>80)this.journal.shift();}
  player:Actor=actor('r22',2.8);
  cats:Record<CatId,CatState>={} as Record<CatId,CatState>;
  sitting=false;time=0;message='옥상 바닥을 눌러 걷거나, 두 아이의 이름을 불러보세요.';homeward=false;
  presence:'outside'|'inside'|'school'='outside';
  private thought=0;private seed=42;private initialSeed=42;
  constructor(learning=new ExperienceLearner(),seed=42){this.learning=learning;this.initialSeed=seed>>>0;this.reset('roof');}
  random(){this.seed=(1664525*this.seed+1013904223)>>>0;return this.seed/4294967296;}
  // Emotion is derived from lived state each tick, never from the owner's ratings.
  refreshMood(c:CatState){
    const m=this.memories.cats[c.id];let mood:CatMood;
    if(m.mode==='warm'||m.mode==='rub'||m.mode==='rub-approach'||m.mode==='greet'||m.mode==='cuddle')mood='affectionate';
    else if(m.mode==='wrestle'||m.mode==='play-approach')mood='playful';
    else if(m.mode==='window'||m.mode==='exit-request')mood='alert';
    else if(this.memories.cold)mood='chilly';
    else if(c.lap)mood='affectionate';
    else if(c.micro==='play')mood='playful';
    else if(c.thirst>.62)mood='thirsty';
    else if(c.hunger>.62)mood='hungry';
    else if(c.micro==='doze'||c.energy<.28)mood='sleepy';
    else if(c.micro==='sniff'||c.micro==='look'||c.curiosity>.62)mood='curious';
    else if(c.micro==='groom'||c.micro==='stretch')mood='content';
    else mood='content';
    c.mood=mood;
  }
  explainChoice(c:CatState,action:Choice,d:number){
    if(action==='rest')return c.energy<.35?'눈꺼풀이 무거워 푹 쉬고 싶습니다':'조용히 몸을 추스르고 싶습니다';
    if(action==='explore')return c.curiosity>.55?'새로운 냄새가 궁금해 주변을 더 살펴봅니다':'근처를 천천히 둘러봅니다';
    if(action==='street')return c.curiosity>.5?'골목의 낯선 냄새가 궁금합니다':'오랜만에 골목 산책이 생각납니다';
    if(action==='neighbor')return '이웃 지붕 너머가 궁금합니다';
    if(action==='roof')return c.energy<.5?'익숙한 옥상에서 쉬고 싶습니다':'옥상에 두고 온 것이 마음에 걸립니다';
    if(d<4&&c.social>.5)return '다른 아이 곁이 그리워 발길이 돌아갑니다';
    return '그냥 발길이 이쪽으로 향합니다';
  }
  exportSession(){return structuredClone({version:1,memories:this.memories,time:this.time,thought:this.thought,seed:this.seed,initialSeed:this.initialSeed,player:this.player,cats:this.cats,presence:this.presence,sitting:this.sitting,homeward:this.homeward,message:this.message,stimulusMemory:this.stimulusMemory,ownerMemory:this.ownerMemory,journal:this.journal,outcomes:this.outcomes.export()});}
  restoreSession(data:unknown):boolean{
    // Validate a complete candidate before touching live state. Old/invalid records remain recoverable.
    if(!data||typeof data!=='object')return false;
    const s=structuredClone(data) as ReturnType<Simulation['exportSession']>;
    const finite=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<1e12;
    const validActor=(a:Actor)=>{
      if(!a||!Object.hasOwn(graph,a.node)||!a.position||!['x','y','z'].every(k=>finite(a.position[k as keyof Point]))||!finite(a.speed)||a.speed<=0||a.speed>20||!finite(a.facing)||typeof a.moving!=='boolean'||!Array.isArray(a.route)||a.route.length>5000)return false;
      let previous=a.node;for(let i=0;i<a.route.length;i++){const id=a.route[i];if(!Object.hasOwn(graph,id)||!(i===0&&id===a.node)&&!graph[previous].links.includes(id))return false;previous=id;}
      const start=graph[a.node],end=graph[a.route[0]]??start,ab={x:end.x-start.x,y:end.y-start.y,z:end.z-start.z},length=distance(start,end)**2;
      const t=length?Math.max(0,Math.min(1,((a.position.x-start.x)*ab.x+(a.position.y-start.y)*ab.y+(a.position.z-start.z)*ab.z)/length)):0;
      if(a.route.length&&a.route[0]!==a.node&&distance(a.position,{x:start.x+t*ab.x,y:start.y+t*ab.y,z:start.z+t*ab.z})>=.2&&distance(a.position,start)<3){
        // Recover older saves made just after a mid-edge stop/replan, only on a real adjacent edge.
        const onOldEdge=start.links.some(id=>{const n=graph[id],len=distance(start,n);return Math.abs(distance(start,a.position)+distance(a.position,n)-len)<.001;});
        if(onOldEdge){a.route.unshift(a.node);return true;}
      }
      return distance(a.position,{x:start.x+t*ab.x,y:start.y+t*ab.y,z:start.z+t*ab.z})<(a.route.length&&a.route[0]!==a.node?.2:3);
    };
    if(s.version!==1||!finite(s.time)||s.time<0||!finite(s.thought)||![s.seed,s.initialSeed].every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff)||!['outside','inside','school'].includes(s.presence)||typeof s.sitting!=='boolean'||typeof s.homeward!=='boolean'||typeof s.message!=='string'||s.message.length>500||!validActor(s.player)||!s.cats)return false;
    for(const id of ['godori','bidori'] as const){const c=s.cats[id];if(!validActor(c)||c.id!==id)return false;
      if(!['energy','curiosity','social','hunger','thirst'].every(k=>finite(c[k as keyof CatState])&&Number(c[k as keyof CatState])>=0&&Number(c[k as keyof CatState])<=1))return false;
      if(!['wait','microEnd','nextMicro','attentionYaw','gait','followUntil','meals','drinks'].every(k=>finite(c[k as keyof CatState])))return false;
      if(!['follow','lap','restInBox','consuming'].every(k=>typeof c[k as keyof CatState]==='boolean'))return false;
      if(!['none','sniff','look','groom','stretch','doze','play'].includes(c.micro)||![c.status,c.resumeStatus].every(v=>typeof v==='string'&&v.length<500)||!Array.isArray(c.recent)||c.recent.length>4||!c.recent.every(n=>Object.hasOwn(graph,n)))return false;
      const mood:unknown=(c as unknown as {mood?:unknown}).mood,reason:unknown=(c as unknown as {reason?:unknown}).reason;
      if(mood!==undefined&&(typeof mood!=='string'||!catMoods.includes(mood as CatMood)))return false;
      if(reason!==undefined&&(typeof reason!=='string'||reason.length>160))return false;
      if(c.resource!==null&&!resources.some(r=>r.id===c.resource))return false;
    }
    if(s.cats.godori.resource&&s.cats.godori.resource===s.cats.bidori.resource)return false;
    if(s.stimulusMemory){for(const id of ['godori','bidori'] as const){const entries=s.stimulusMemory[id];if(!entries||typeof entries!=='object'||Object.keys(entries).length>stimuli.length)return false;for(const [key,v] of Object.entries(entries))if(!stimuli.some(o=>o.id===key)||!v||!Number.isInteger(v.count)||v.count<1||v.count>100000||!finite(v.last)||v.last<0||v.last>s.time)return false;}}
    if(s.ownerMemory){if(typeof s.ownerMemory!=='object')return false;for(const [id,m] of Object.entries(s.ownerMemory)){if(!['godori','bidori'].includes(id)||!m||!Object.hasOwn(graph,m.node)||!finite(m.last)||m.last<0||m.last>s.time||!['seen','heard'].includes(m.source)||!finite(m.searchUntil)||m.searchUntil<0)return false;}}
    if(s.journal!==undefined&&(!Array.isArray(s.journal)||s.journal.length>80||s.journal.some(e=>!e||!finite(e.time)||e.time<0||e.time>s.time||!['godori','bidori'].includes(e.cat)||typeof e.text!=='string'||e.text.length>120)))return false;
    if(s.memories!==undefined&&!validMemories(s.memories))return false;
    const outcomes=new OutcomeMemory();if(s.outcomes!==undefined&&!outcomes.restore(s.outcomes,s.time))return false;this.outcomes=outcomes;
    this.memories=structuredClone(s.memories??newMemories());
    this.journal=structuredClone(s.journal??[]);this.ownerMemory=structuredClone(s.ownerMemory??{});this.stimulusMemory=structuredClone(s.stimulusMemory??{godori:{},bidori:{}});
    const clean=structuredClone(s);
    // Older saves predate mood/reason; fill calm defaults without rejecting the living record.
    for(const id of ['godori','bidori'] as const){const c=clean.cats[id] as unknown as {mood?:CatMood;reason?:string};if(c.mood===undefined)c.mood='content';if(c.reason===undefined)c.reason='';}
    this.time=clean.time;this.thought=clean.thought;this.seed=clean.seed;this.initialSeed=clean.initialSeed;this.player=clean.player;this.cats=clean.cats;this.presence=clean.presence;this.sitting=clean.sitting;this.homeward=clean.homeward;this.message=clean.message;this.learning.clearDecisions();return true;
  }
  reset(mode:'roof'|'street'){
    this.memories=newMemories();
    this.outcomes.pending={};
    this.seed=this.initialSeed;this.time=0;this.thought=0;this.sitting=false;this.homeward=false;this.presence='outside';this.learning.clearDecisions();this.stimulusMemory={godori:{},bidori:{}};this.ownerMemory={};this.journal=[];
    this.player=actor(mode==='roof'?'r22':'g5',2.8);
    this.cats={godori:{...actor(mode==='roof'?'r02':'n1',3.2),...life(()=>this.random()),id:'godori',follow:false,wait:3,status:'주변을 살피는 중',lap:false,restInBox:false,reason:'옥상 구석구석이 궁금합니다'},bidori:{...actor(mode==='roof'?'r32':'n3',3.4),...life(()=>this.random()),id:'bidori',follow:mode==='roof',wait:1,status:'곁에 머무는 중',lap:false,restInBox:false,reason:'당신 곁이 편안합니다'}};
    this.message=mode==='roof'?'옥상 바닥을 눌러 걷거나, 두 아이의 이름을 불러보세요.':'학교에서 돌아오는 길. 옆집 지붕에 두 아이가 있습니다.';
  }
  leave(where:'inside'|'school'){
    this.presence=where;this.sitting=false;this.homeward=false;
    routeTo(this.player,where==='inside'?'r10':'g7');
    for(const c of Object.values(this.cats)){this.outcomes.cancel(c.id);c.follow=false;c.lap=false;if(this.memories.cats[c.id].mode!=='none')continue;if(!c.restInBox){c.wait=0;c.status='동네를 둘러보러 가는 중';}}
    this.message=where==='inside'?'당신은 집 안으로. 두 아이는 각자 동네를 돌아다닙니다.':'당신은 학교로. 두 아이의 하루는 동네에서 이어집니다.';
  }
  returnOutside(where:'roof'|'street'){
    // Only the absent person changes location. Preserve both cats' ongoing walks.
    if(this.presence==='outside'&&where==='roof')return;
    this.presence='outside';this.sitting=false;this.homeward=false;
    this.player=actor(where==='roof'?'r10':'g5',2.8);
    this.message=where==='roof'?'옥상으로 나왔습니다. 동네 어딘가에 있는 두 아이를 불러보세요.':'학교에서 돌아왔습니다. 두 아이는 각자 있던 곳에 있어요.';
  }
  canSeeOwner(c:CatState){return this.presence==='outside'&&distance(c.position,this.player.position)<24&&visibleBetween({...c.position,y:c.position.y+.7},{...this.player.position,y:this.player.position.y+1.5});}
  rememberOwner(id:CatId,source:'seen'|'heard'){this.ownerMemory[id]={node:this.player.route[0]??this.player.node,last:this.time,source,searchUntil:0};}
  call(id:CatId){if(this.presence!=='outside'){this.message='밖으로 나온 뒤 두 아이를 불러보세요.';return;}const cat=this.cats[id];if(['indoors','exit-request','enter'].includes(this.memories.cats[id].mode)){this.message='문을 열어주면 밖으로 나올 수 있어요.';return;}this.memories.cats[id].mode='none';this.outcomes.cancel(id);this.rememberOwner(id,'heard');cat.follow=true;cat.lap=false;cat.restInBox=false;cat.micro='none';cat.nextMicro=this.time+4+this.random()*5;cat.followUntil=this.time+55+this.random()*45;cat.wait=.25+this.random()*.8;cat.status='부르는 소리에 귀 기울이는 중';cat.reason='부르는 목소리가 들려 달려갑니다';this.message=`${id==='godori'?'고도리':'비도리'}야, 여기 있어.`;}
  move(to:string){if(this.presence!=='outside'||!graph[to]||graph[to].zone==='neighbor'||graph[to].zone==='wall')return;this.sitting=false;this.homeward=false;routeTo(this.player,to);this.message='천천히 걸어갑니다. 이름을 부르면 두 아이가 따라옵니다.';}
  home(){if(this.presence!=='outside')return;this.sitting=false;this.homeward=true;this.call('godori');this.call('bidori');routeTo(this.player,'r22');this.message='두 아이를 부르고, 계단으로 함께 집에 돌아갑니다.';}
  sit(){if(this.presence!=='outside'||this.player.route.length||graph[this.player.node].zone!=='roof'){this.message='옥상에 도착한 뒤, 멈춰서 앉을 수 있어요.';return;}this.sitting=!this.sitting;this.message=this.sitting?'가만히 앉아 두 아이를 기다립니다.':'자리에서 일어났습니다.';}
  offerHand(){
    if(this.presence!=='outside'||this.player.route.length||graph[this.player.node].zone==='stairs'){this.message='밖에서 안전한 곳에 멈춘 뒤 손을 내밀어 주세요.';return false;}
    let responses=0;
    for(const c of Object.values(this.cats)){
      if(distance(c.position,this.player.position)>5||!this.canSeeOwner(c)||c.resource||graph[c.node].zone==='stairs'||graph[c.node].zone==='wall'||(c.route[0]&&jumpEdges[`${c.node}>${c.route[0]}`]))continue;
      responses++;this.outcomes.cancel(c.id);this.player.facing=Math.atan2(c.position.x-this.player.position.x,c.position.z-this.player.position.z);
      if(c.id==='bidori'){this.call(c.id);c.reason='내민 손이 반가워 다가갑니다';this.record(c.id,'내민 손을 보고 주인 곁으로 다가오기 시작했습니다.');}
      else{c.micro='look';c.microEnd=this.time+3;c.nextMicro=this.time+8;c.resumeStatus=c.status;c.status='조금 떨어져 내민 손을 바라보는 중';c.reason='내민 손이 궁금하지만 거리를 둡니다';c.facing=Math.atan2(this.player.position.x-c.position.x,this.player.position.z-c.position.z);c.attentionYaw=0;this.record(c.id,'조금 떨어진 자리에서 내민 손을 바라봤습니다.');}
    }
    this.message=responses?'조용히 손을 내밉니다. 두 아이가 편한 거리에서 반응하도록 기다립니다.':'손을 내밀고 기다립니다. 가까이에서 보고 있는 아이는 아직 없어요.';return true;
  }
  updateLife(c:CatState,dt:number){
    const clamp=(v:number)=>Math.max(0,Math.min(1,v));
    c.hunger=clamp(c.hunger+dt*.0008);c.thirst=clamp(c.thirst+dt*(c.moving?.0012:.0009));
    if(c.resource){const resource=resources.find(r=>r.id===c.resource)!;
      if(!c.route.length&&distance(c.position,graph[resource.node])<.12){
        c.consuming=true;c.facing=0;c.moving=false;c.status=resource.kind==='food'?'밥그릇 앞에서 먹는 중':'고개를 숙여 물을 마시는 중';c.reason=resource.kind==='food'?'익숙한 밥그릇이라 마음이 놓입니다':'시원한 물이 목을 적십니다';
        const need=resource.kind==='food'?'hunger':'thirst';c[need]=clamp(c[need]-dt*.045);
        if(c[need]<=.12){this.record(c.id,resource.kind==='food'?'옥상에서 밥을 먹었습니다.':'옥상에서 물을 마셨습니다.');if(resource.kind==='food'){c.meals++;c.energy=clamp(c.energy+.08);}else c.drinks++;c.resource=null;c.consuming=false;c.wait=3;c.nextMicro=this.time+2;c.status='배를 채우고 잠시 쉬는 중';c.reason=resource.kind==='food'?'배가 불러 기분이 좋습니다':'목이 시원해졌습니다';}
      }
    }
    const resting=c.restInBox&&!c.route.length||c.micro==='doze'||c.lap;
    c.energy=clamp(c.energy+dt*(resting?.018:c.moving?-.006:.001));
    c.curiosity=clamp(c.curiosity+dt*(c.moving?-.003:.005));
    // Bidori stays content in company without immediately losing the wish to remain nearby.
    c.social=clamp(c.social+dt*(c.lap?-.0025:c.follow&&!c.moving&&distance(c.position,this.player.position)<3?-.0015:this.presence==='outside'?.003:.001));
    const targetSpeed=(c.id==='godori'?3.2:3.4)*(.58+.35*c.energy+.16*c.curiosity);
    c.speed+=(targetSpeed-c.speed)*Math.min(1,dt*2);c.gait+=c.moving?dt*c.speed*2.7:0;
    this.refreshMood(c);
    if(c.micro!=='none'&&this.time>=c.microEnd){c.micro='none';c.status=c.resumeStatus;}
    if(c.follow&&!this.homeward&&!this.player.moving&&this.time>c.followUntil){c.follow=false;c.lap=false;c.wait=.5;c.nextMicro=this.time+1;c.status='다시 주변에 관심을 갖는 중';c.reason='당신 곁에 있다 보니 다시 주변이 궁금해집니다';}
    const freshNearby=stimuli.some(o=>distance(c.position,graph[o.node])<1.2&&this.stimulusInterest(c.id,o.id)>.85);
    if(c.resource||c.micro!=='none'||this.time<c.nextMicro&&!freshNearby)return;
    c.nextMicro=this.time+4+this.random()*10;
    const zone=graph[c.node].zone,d=distance(c.position,this.player.position);
    if(this.homeward||c.restInBox||zone==='stairs'||zone==='wall'||(c.route[0]&&jumpEdges[`${c.node}>${c.route[0]}`])||(c.follow&&(this.player.moving||d>2.8))||c.lap)return;
    const nearby=stimuli.filter(o=>distance(c.position,graph[o.node])<1.2&&visibleBetween({...c.position,y:c.position.y+.6},{...graph[o.node],y:graph[o.node].y+.6}));
    const target=nearby.sort((a,b)=>this.stimulusInterest(c.id,b.id)-this.stimulusInterest(c.id,a.id))[0];
    if(target&&c.energy>.25&&this.random()<this.stimulusInterest(c.id,target.id)*(.5+c.curiosity*.4)){
      const previous=this.stimulusMemory[c.id][target.id];this.stimulusMemory[c.id][target.id]={count:Math.min(100000,(previous?.count??0)+1),last:this.time};
      c.micro=target.kind==='play'?'play':'sniff';c.microEnd=this.time+2+this.random()*3;c.resumeStatus=c.status;c.status=target.label;c.reason=target.kind==='play'?'바람에 흔들리는 움직임이 눈에 밟힙니다':'코끝에 궁금한 냄새가 스칩니다';this.record(c.id,target.label);c.facing=Math.atan2(graph[target.node].x+.5-c.position.x,graph[target.node].z+.35-c.position.z);c.curiosity=Math.max(0,c.curiosity-.07);return;
    }
    const other=this.cats[c.id==='godori'?'bidori':'godori'];
    const options:MicroAction[]=c.energy<.28?['doze','stretch','groom']:['sniff','look','groom','stretch',c.id==='godori'?'sniff':'look'];
    const otherNear=distance(c.position,other.position)<2.5;
    // On the rooftop cats also pounce at butterflies and drifting leaves; the 3D scene steers a butterfly over to them.
    if(zone==='roof'&&c.energy>.45)options.push('play');
    if(zone==='roof'&&c.energy>.45&&c.curiosity>.4)options.push('play');
    if(otherNear&&zone==='roof'&&c.energy>.45)options.push('play');
    c.micro=options[Math.floor(this.random()*options.length)];c.microEnd=this.time+(c.micro==='groom'?3+this.random()*3:c.micro==='doze'?8+this.random()*8:1.2+this.random()*2);
    c.resumeStatus=c.status;c.attentionYaw=(this.random()-.5)*1.6;
    const playingWithOther=c.micro==='play'&&otherNear;
    c.status={sniff:'멈춰서 냄새를 맡는 중',look:'귀를 기울이며 둘러보는 중',groom:'앞발과 털을 고르는 중',stretch:'기지개를 켜는 중',doze:'잠깐 졸고 있는 중',play:playingWithOther?'다른 아이에게 장난을 거는 중':'나비를 쫓아 앞발을 뻗는 중',none:''}[c.micro];
    c.reason={sniff:'어딘가 궁금한 냄새가 납니다',look:'무슨 소리인지 귀를 세웁니다',groom:'털이 조금 헝클어졌습니다',stretch:'몸이 뻣뻣해 기지개를 켭니다',doze:'나른해서 잠깐 눈을 붙입니다',play:playingWithOther?'다른 아이와 한바탕 놀고 싶습니다':'나풀거리는 나비가 눈에 밟힙니다',none:c.reason}[c.micro];
    if(c.micro==='play')c.facing=Math.atan2(other.position.x-c.position.x,other.position.z-c.position.z);
  }
  stimulusInterest(cat:CatId,id:string){const m=this.stimulusMemory[cat][id];return m?Math.min(1,1/(1+m.count*.9)+Math.max(0,this.time-m.last)/600):1;}
  tick(dt:number){
    this.time+=dt;this.memory.clock+=dt;advance(this.player,dt);this.thought-=dt;
    for(const c of Object.values(this.cats)){
      if(c.follow&&c.resource){c.resource=null;c.consuming=false;}
      if(rememberedStep(this,c,dt)){this.refreshMood(c);continue;}
      this.updateLife(c,dt);
      c.wait-=dt;
      const close=c.id==='godori'?2.1:.65;
      if(c.follow&&(this.homeward||this.canSeeOwner(c))&&!this.player.moving&&graph[c.node].zone!=='stairs'&&Math.abs(c.position.y-this.player.position.y)<.05&&distance(c.position,this.player.position)<=close){stopOnEdge(c);}
      const wasTravelling=c.route.length>0;
      if(c.micro==='none')advance(c,dt);else c.moving=false;
      if(distance(c.position,graph[c.node])<.08&&graph[c.node].zone!=='stairs')this.memory.arrive(c.id,c.node);
      if(wasTravelling&&!c.route.length&&!c.follow){c.wait=c.restInBox?12+this.random()*6:2+this.random()*4;if(c.restInBox){c.status='스티로폼 집 안에서 쉬는 중';c.reason='작은 집 안이 가장 포근합니다';this.record(c.id,'스티로폼 집에 들어가 쉬기 시작했습니다.');}}
      this.refreshMood(c);
    }
    if(this.thought>0)return;this.thought=.35;
    for(const c of Object.values(this.cats)){
      const seesOwner=this.canSeeOwner(c);if(seesOwner)this.rememberOwner(c.id,'seen');
      if(this.memories.cats[c.id].mode!=='none'||c.micro!=='none')continue;
      c.lap=false;if(c.wait>0)continue;
      const d=distance(c.position,this.player.position);
      if(c.resource)continue;
      if(!c.follow&&!this.homeward&&Math.max(c.hunger,c.thirst)>.62){
        const kind=c.thirst>c.hunger?'water':'food';
        const available=resources.filter(r=>r.kind===kind&&!Object.values(this.cats).some(other=>other.id!==c.id&&other.resource===r.id));
        available.sort((a,b)=>distance(c.position,graph[a.node])-distance(c.position,graph[b.node]));
        if(available.length){this.outcomes.cancel(c.id);c.resource=available[0].id;c.restInBox=false;c.micro='none';routeTo(c,available[0].node);c.wait=0;c.status=kind==='food'?'익숙한 밥그릇을 찾아 집으로 가는 중':'물그릇을 찾아 집으로 가는 중';c.reason=kind==='food'?'배가 고파 익숙한 밥그릇이 그립습니다':'목이 말라 물그릇을 찾습니다';continue;}
      }
      if(c.follow){
        if(!this.homeward&&!seesOwner){
          const memory=this.ownerMemory[c.id];
          if(!memory||this.time-memory.last>120){c.follow=false;c.wait=1;c.status='주변을 둘러보며 다시 산책하는 중';c.reason='당신의 기척이 멀어져 다시 주변을 봅니다';continue;}
          if(distance(c.position,graph[memory.node])>.2){routeTo(c,memory.node);c.status=memory.source==='heard'?'목소리가 들렸던 곳으로 가는 중':'마지막으로 보았던 곳을 찾는 중';c.reason='방금까지 그곳에 당신이 있었습니다';}
          else{c.route=[];if(!memory.searchUntil)memory.searchUntil=this.time+6;c.status='주인이 있던 곳에서 둘러보는 중';c.reason='분명 이 근처에 있었는데 하고 둘러봅니다';c.facing+=.35;if(this.time>=memory.searchUntil){c.follow=false;c.wait=1;c.status='주변을 둘러보며 다시 산책하는 중';c.reason='찾지 못해 발길을 돌립니다';}}
          continue;
        }
        const close=c.id==='godori'?2.1:.65;
        if(d>close){const dest=this.player.route[0]??this.player.node;routeTo(c,dest);c.status=graph[c.node].zone==='stairs'?'계단을 따라오는 중':'당신을 따라오는 중';c.reason='당신 곁에 있고 싶어 뒤따라갑니다';}
        else if(!this.player.moving){stopOnEdge(c);
          // A stopped actor remains attached to its current traversable edge endpoint.
          // stopOnEdge retains the endpoint of the actual traversed edge.
          if(c.id==='bidori'&&this.sitting){c.lap=true;c.status='무릎 위에서 쉬는 중';c.reason='무릎이 세상에서 제일 포근합니다';this.message='비도리는 무릎에, 고도리는 가까운 곳에 머뭅니다.';}
          else{const reasons=c.id==='godori'?'곁에 있되 팔 길이만큼은 떨어져 있습니다':'당신 곁이 편안합니다';c.status=c.id==='godori'?'조금 떨어져 함께 쉬는 중':'당신 곁에 머무는 중';c.reason=reasons;}
        }
      }else if(!c.route.length){
        this.outcomes.finish(c.id,c,this.time);
        const zone=graph[c.node].zone;
        c.restInBox=false;
        const preferred:Choice=c.energy<.35?'rest':this.presence==='outside'?(zone==='stairs'||zone==='wall'?'neighbor':'explore'):zone==='roof'?'street':zone==='street'?(this.random()<.5?'neighbor':'roof'):'roof';
        if(seesOwner&&d<(c.id==='bidori'?12:4)&&c.social>(c.id==='bidori'?.35:.7)&&this.random()<(c.id==='bidori'?.75:.2)){c.follow=true;c.followUntil=this.time+(c.id==='bidori'?90+this.random()*90:30+this.random()*30);c.status='스스로 당신에게 다가오는 중';c.reason=c.id==='bidori'?'당신이 보이면 곁에 가고 싶어집니다':'당신 곁에서 조용히 있고 싶습니다';continue;}
        const allowed:Choice[]=['rest','explore',...(['street','neighbor','roof'] as Choice[]).filter(a=>a!==zone)];
        const action=this.learning.choose(c.id,{presence:this.presence,zone,near:d<3&&this.presence==='outside',sitting:this.sitting},allowed,preferred,()=>this.random(),{temperature:.5+.35*c.curiosity,bias:{rest:(.55-c.energy)*3+this.outcomes.bias(c.id,'rest'),explore:c.curiosity*.65+this.outcomes.bias(c.id,'explore'),street:(this.presence==='outside'?.05:.65)+this.outcomes.bias(c.id,'street'),neighbor:c.curiosity*.35+this.outcomes.bias(c.id,'neighbor'),roof:(c.energy<.3?.6:0)+this.outcomes.bias(c.id,'roof')}});
        const why=this.explainChoice(c,action,d);this.learning.annotate(c.id,why);c.reason=why;
        this.outcomes.begin(c.id,action,c,this.time);
        if(action==='rest'){if(zone==='roof'){c.restInBox=true;routeTo(c,`bed-${c.id}`);c.wait=c.route.length?0:12;c.status=c.route.length?'스티로폼 집으로 가는 중':'스티로폼 집 안에서 쉬는 중';c.reason=c.route.length?'작은 스티로폼 집이 그립습니다':why;}else{c.wait=7+this.random()*5;c.status='잠시 쉬는 중';c.reason=why;}continue;}
        const destinationZone=action==='explore'?zone:action;
        const candidates=Object.values(graph).filter(n=>n.zone===destinationZone&&n.id!==c.node&&!n.id.startsWith('bed-')&&n.id!=='shelter-door'&&!n.id.startsWith('window-')&&!n.id.startsWith('room-'));
        const fresh=candidates.filter(n=>!c.recent.includes(n.id));const pool=fresh.length?fresh:candidates;
        if(pool.length){
          // Curious cats favor new places; tired cats take shorter, familiar outings.
          const weights=pool.map(n=>{
            const novelty=this.memory.novelty(c.id,n.id),familiar=this.memory.visits[c.id][n.id]?1:0;
            return (n.id.startsWith('edge-')?3:1)*(.25+novelty*(.5+c.curiosity)+(1-c.energy)*familiar)/Math.pow(1+distance(c.position,n)/12,.7+(1-c.energy));
          });
          let pick=this.random()*weights.reduce((sum,w)=>sum+w,0),index=0;while(index<weights.length-1&&pick>=weights[index])pick-=weights[index++];
          const target=pool[index].id;c.recent.push(target);if(c.recent.length>4)c.recent.shift();routeTo(c,target);c.wait=0;c.status=destinationZone==='street'?'골목으로 산책하는 중':destinationZone==='neighbor'?'담장을 거쳐 지붕으로 가는 중':c.id==='godori'?'궁금한 곳을 살펴보는 중':'옥상으로 돌아오는 중';
        }
      }
    }
    if(this.homeward&&!this.player.route.length&&Object.values(this.cats).every(c=>c.position.y>14.9&&distance(c.position,this.player.position)<3)){this.homeward=false;for(const c of Object.values(this.cats))c.followUntil=this.time+35+this.random()*35;this.message='다섯 층의 계단을 올라, 셋이 함께 집에 돌아왔습니다.';}
  }
}
