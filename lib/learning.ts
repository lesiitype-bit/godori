// Lightweight online reward learning plus fixed-feature attention over rated episodes.
// This is not a pretrained Transformer, nor a reconstruction of an animal's brain.
export type LearnerCat = 'godori' | 'bidori';
export type Choice = 'street' | 'neighbor' | 'roof' | 'explore' | 'rest';
export const choiceLabels: Record<Choice,string> = {street:'골목으로 산책하기',neighbor:'이웃 지붕으로 가기',roof:'옥상으로 돌아오기',explore:'주변을 더 살펴보기',rest:'잠시 쉬기'};
export const choices: Choice[]=['street','neighbor','roof','explore','rest'];
export type Context = {presence:'outside'|'inside'|'school';zone:'roof'|'street'|'neighbor'|'stairs'|'wall';near:boolean;sitting:boolean};
export type Episode = {id:number;cat:LearnerCat;action:Choice;features:number[];context:string;reward:1|-1};
export type DecisionView = {id:number;cat:LearnerCat;action:Choice;label:string;context:string;references:{context:string;label:string;reward:number;weight:number}[];rated:boolean;reason?:string};
type Decision=DecisionView & {features:number[];prior:number};
type CatModel={weights:Record<Choice,number[]>;episodes:Episode[];count:number};
export type LearningData={version:1;nextId:number;models:Record<LearnerCat,CatModel>};
const dimensions=11,limit=256;
const fresh=():CatModel=>({weights:Object.fromEntries(choices.map(a=>[a,Array(dimensions).fill(0)])) as Record<Choice,number[]>,episodes:[],count:0});
export function features(c:Context){return [1,+(c.presence==='outside'),+(c.presence==='inside'),+(c.presence==='school'),+(c.zone==='roof'),+(c.zone==='street'),+(c.zone==='neighbor'),+(c.zone==='stairs'),+(c.zone==='wall'),+c.near,+c.sitting];}
const describe=(c:Context)=>`${c.presence==='school'?'당신이 학교에 있을 때':c.presence==='inside'?'당신이 집 안에 있을 때':'당신이 밖에 있을 때'} · ${c.zone==='roof'?'옥상':c.zone==='street'?'골목':c.zone==='neighbor'?'이웃 지붕':c.zone==='wall'?'담장':'계단'}${c.near?' · 당신 가까이':''}`;
const dot=(a:number[],b:number[])=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const sigmoid=(x:number)=>1/(1+Math.exp(-x));
function similarity(a:number[],b:number[]){return dot(a.slice(1),b.slice(1))/Math.max(.001,Math.sqrt(dot(a.slice(1),a.slice(1))*dot(b.slice(1),b.slice(1))));}

export class ExperienceLearner {
  private models:Record<LearnerCat,CatModel>={godori:fresh(),bidori:fresh()};
  private nextId=1;
  private pending=new Map<number,Decision>();
  latest:Partial<Record<LearnerCat,DecisionView>>={};
  // A short human-readable reason for the latest choice. It is only shown to the owner,
  // is not exported, and does not take part in scoring or stored learning data.
  annotate(cat:LearnerCat,reason:string){const d=this.latest[cat];if(d)d.reason=reason;}
  count(cat:LearnerCat){return this.models[cat].count;}
  // Q/K are situation vectors. V is the user's signed rating. No projection matrix is trained.
  attend(cat:LearnerCat,x:number[],action:Choice){
    const relevant=this.models[cat].episodes.filter(e=>e.action===action).map(e=>({e,s:similarity(x,e.features)})).sort((a,b)=>b.s-a.s||b.e.id-a.e.id).slice(0,8);
    if(!relevant.length)return {value:0,references:[]};
    const maximum=relevant[0].s*6,normalizer=relevant.reduce((sum,r)=>sum+Math.exp(r.s*6-maximum),0);
    const weighted=relevant.map(r=>({...r,weight:Math.exp(r.s*6-maximum)/normalizer}));
    const value=weighted.reduce((sum,r)=>sum+r.weight*r.e.reward,0)*Math.pow(relevant[0].s,3)*(1-Math.exp(-relevant.length/3));
    return {value,references:weighted.map(r=>({context:r.e.context,label:choiceLabels[r.e.action],reward:r.e.reward,weight:r.weight}))};
  }
  scores(cat:LearnerCat,context:Context,allowed:Choice[],preferred:Choice){
    const x=features(context);
    return allowed.map(action=>{const attention=this.attend(cat,x,action),prior=action===preferred?.8:0;return {action,prior,score:prior+dot(this.models[cat].weights[action],x)+attention.value*1.2,references:attention.references};});
  }
  choose(cat:LearnerCat,context:Context,allowed:Choice[],preferred:Choice,random:()=>number,dynamics?:{bias:Partial<Record<Choice,number>>;temperature:number}):Choice {
    if(!allowed.length)throw new Error('At least one legal action is required');
    const scores=this.scores(cat,context,allowed,preferred).map(s=>({...s,score:s.score+(dynamics?.bias[s.action]??0),prior:s.prior+(dynamics?.bias[s.action]??0)}));
    // Small exploration keeps other legal actions observable, without touching locomotion safety.
    let selected;
    if(dynamics){
      const max=Math.max(...scores.map(s=>s.score)),temperature=Math.max(.1,dynamics.temperature);
      const weights=scores.map(s=>Math.exp((s.score-max)/temperature));let draw=random()*weights.reduce((a,b)=>a+b,0);
      selected=scores[scores.length-1];for(let i=0;i<scores.length;i++){draw-=weights[i];if(draw<=0){selected=scores[i];break;}}
    }else selected=random()<.08?scores[Math.min(scores.length-1,Math.floor(random()*scores.length))]:scores.reduce((a,b)=>a.score>=b.score?a:b);
    const decision:Decision={id:this.nextId++,cat,action:selected.action,label:choiceLabels[selected.action],context:describe(context),features:features(context),prior:selected.prior,references:selected.references,rated:false};
    this.pending.set(decision.id,decision);this.latest[cat]=decision;
    if(this.pending.size>128)this.pending.delete(this.pending.keys().next().value!);
    return decision.action;
  }
  rate(cat:LearnerCat,id:number,reward:1|-1):boolean {
    const d=this.pending.get(id);if(!d||d.cat!==cat||d.rated||(reward!==1&&reward!==-1))return false;
    const model=this.models[cat],w=model.weights[d.action],x=d.features;
    // Online logistic reward regression: learn only from an explicitly rated decision.
    const prediction=sigmoid(d.prior+dot(w,x));const error=(reward===1?1:0)-prediction;
    const norm=Math.max(1,dot(x,x));
    for(let i=0;i<w.length;i++)w[i]=Math.max(-4,Math.min(4,w[i]+.9*error*x[i]/norm));
    model.episodes.push({id:d.id,cat,action:d.action,features:[...x],context:d.context,reward});if(model.episodes.length>limit)model.episodes.shift();model.count++;
    d.rated=true;return true;
  }
  export():LearningData{return JSON.parse(JSON.stringify({version:1,nextId:this.nextId,models:this.models}));}
  restore(input:unknown):boolean {
    // Validate the complete payload before applying any of it. Corrupt storage cannot poison scores.
    const d=input as LearningData;
    if(!d||d.version!==1||!Number.isSafeInteger(d.nextId)||d.nextId<1||!d.models)return false;
    for(const cat of ['godori','bidori'] as LearnerCat[]){const m=d.models[cat];if(!m||!Number.isSafeInteger(m.count)||m.count<0||!Array.isArray(m.episodes)||m.episodes.length>limit||m.count<m.episodes.length||!m.weights)return false;
      for(const a of choices){const w=m.weights[a];if(!Array.isArray(w)||w.length!==dimensions||w.some(n=>typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>4))return false;}
      for(const e of m.episodes){if(!e||e.cat!==cat||!choices.includes(e.action)||!Number.isSafeInteger(e.id)||e.id<1||e.id>=d.nextId||typeof e.context!=='string'||e.context.length>150||(e.reward!==1&&e.reward!==-1)||!Array.isArray(e.features)||e.features.length!==dimensions||e.features.some(n=>n!==0&&n!==1))return false;}
    }
    const clone=JSON.parse(JSON.stringify(d)) as LearningData;this.models=clone.models;this.nextId=clone.nextId;this.pending.clear();this.latest={};return true;
  }
  clear(){this.models={godori:fresh(),bidori:fresh()};this.pending.clear();this.latest={};/* Keep IDs monotonic so stale feedback cannot rate a new choice. */}
  clearDecisions(){this.pending.clear();this.latest={};}
}

export const learningStorageKey='godori-bidori-learning-v1';
export function loadLearning(learner:ExperienceLearner,storage:Pick<Storage,'getItem'>):'empty'|'loaded'|'invalid'|'unavailable'{
  try{const raw=storage.getItem(learningStorageKey);if(raw===null)return 'empty';try{return learner.restore(JSON.parse(raw))?'loaded':'invalid';}catch{return 'invalid';}}catch{return 'unavailable';}
}
export function saveLearning(learner:ExperienceLearner,storage:Pick<Storage,'setItem'>):boolean {try{storage.setItem(learningStorageKey,JSON.stringify(learner.export()));return true;}catch{return false;}}
