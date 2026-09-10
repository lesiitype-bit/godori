import {choices,type Choice,type LearnerCat} from './learning.ts';
type Body={energy:number;curiosity:number};
type Result={count:number;value:number};
type Pending=Body&{action:Choice;time:number};
export class OutcomeMemory{
  values:Record<LearnerCat,Partial<Record<Choice,Result>>>={godori:{},bidori:{}};
  pending:Partial<Record<LearnerCat,Pending>>={};
  begin(cat:LearnerCat,action:Choice,body:Body,time:number){this.pending[cat]={action,energy:body.energy,curiosity:body.curiosity,time};}
  cancel(cat:LearnerCat){delete this.pending[cat];}
  finish(cat:LearnerCat,body:Body,time:number){const p=this.pending[cat];delete this.pending[cat];if(!p||time-p.time<.5||time-p.time>600)return;
    // A bounded, designed internal reward. It is not the owner's judgement of resemblance.
    const reward=Math.max(-1,Math.min(1,(body.energy-p.energy)*1.4+(p.curiosity-body.curiosity)*.8));
    const previous=this.values[cat][p.action]??{count:0,value:0},count=Math.min(100000,previous.count+1);
    this.values[cat][p.action]={count,value:previous.value+(reward-previous.value)/Math.min(20,count)};
  }
  bias(cat:LearnerCat,action:Choice){const v=this.values[cat][action];return v?.value?Math.max(-.3,Math.min(.3,v.value*.6)):0;}
  count(cat:LearnerCat){return Object.values(this.values[cat]).reduce((n,v)=>n+v.count,0);}
  export(){return structuredClone({values:this.values,pending:this.pending});}
  restore(data:unknown,time:number){if(!data||typeof data!=='object')return false;const s=data as ReturnType<OutcomeMemory['export']>;if(!s.values||!s.pending)return false;
    for(const cat of ['godori','bidori'] as const){const values=s.values[cat];if(!values||typeof values!=='object')return false;for(const [action,v] of Object.entries(values)){if(!choices.includes(action as Choice)||!v||!Number.isInteger(v.count)||v.count<1||v.count>100000||!Number.isFinite(v.value)||Math.abs(v.value)>1)return false;}
      const p=s.pending[cat];if(p&&(!choices.includes(p.action)||![p.energy,p.curiosity].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||!Number.isFinite(p.time)||p.time<0||p.time>time))return false;
    }this.values=structuredClone(s.values);this.pending=structuredClone(s.pending);return true;
  }
}
