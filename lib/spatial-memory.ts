// Spatial familiarity is learned from actual arrivals, independently of the owner's ratings.
export type MemoryCat='godori'|'bidori';
export type Visit={count:number;last:number};
export const spatialStorageKey='godori-bidori-spatial-v1';
export class SpatialMemory {
  clock=0;
  visits:Record<MemoryCat,Record<string,Visit>>={godori:{},bidori:{}};
  private last:Record<MemoryCat,string>={godori:'',bidori:''};
  arrive(cat:MemoryCat,node:string){if(this.last[cat]===node)return;this.last[cat]=node;const previous=this.visits[cat][node];this.visits[cat][node]={count:Math.min(100000,(previous?.count??0)+1),last:this.clock};}
  count(cat:MemoryCat){return Object.keys(this.visits[cat]).length;}
  novelty(cat:MemoryCat,node:string){const v=this.visits[cat][node];return v?Math.min(1,.15+1/Math.sqrt(v.count+1)+Math.min(1800,this.clock-v.last)/3600):1.5;}
  export(){return structuredClone({version:1,clock:this.clock,visits:this.visits,last:this.last});}
  restore(data:unknown,validNode:(id:string)=>boolean){
    if(!data||typeof data!=='object')return false;
    const value=data as ReturnType<SpatialMemory['export']>;
    if(value.version!==1||!Number.isFinite(value.clock)||value.clock<0||!value.visits)return false;
    const clean:typeof this.visits={godori:{},bidori:{}};
    for(const cat of ['godori','bidori'] as const){const entries=value.visits[cat];if(!entries||typeof entries!=='object'||Object.keys(entries).length>5000)return false;
      for(const [node,v] of Object.entries(entries)){if(!v||!Number.isInteger(v.count)||v.count<1||v.count>100000||!Number.isFinite(v.last)||v.last<0||v.last>value.clock)return false;if(validNode(node))clean[cat][node]={count:v.count,last:v.last};}
    }
    const last:typeof this.last={godori:'',bidori:''};
    if(value.last!==undefined){if(!value.last||typeof value.last!=='object')return false;for(const cat of ['godori','bidori'] as const){const node=value.last[cat];if(typeof node!=='string'||node.length>100)return false;if(node&&validNode(node)&&Object.hasOwn(clean[cat],node))last[cat]=node;}}
    this.clock=value.clock;this.visits=clean;this.last=last;return true;
  }
}
