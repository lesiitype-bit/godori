import test from 'node:test';
import assert from 'node:assert/strict';
import {graph,path,distance} from '../lib/simulation.ts';
function referenceDistance(from,to){const costs={[from]:0},open=new Set([from]);while(open.size){let current;for(const id of open)if(current===undefined||costs[id]<costs[current])current=id;open.delete(current);if(current===to)return costs[current];for(const next of graph[current].links){const value=costs[current]+distance(graph[current],graph[next]);if(value<(costs[next]??Infinity)){costs[next]=value;open.add(next);}}}return Infinity;}
test('heap A* matches independent Dijkstra distances across the neighborhood',()=>{
  const ids=Object.keys(graph);for(let i=0;i<120;i++){const from=ids[(i*37)%ids.length],to=ids[(i*131+83)%ids.length],route=path(from,to);let last=from,total=0;for(const next of route){assert.ok(graph[last].links.includes(next));total+=distance(graph[last],graph[next]);last=next;}assert.equal(last,to);assert.ok(Math.abs(total-referenceDistance(from,to))<1e-7);}
});
test('invalid, prototype, and identical endpoints return no route',()=>{assert.deepEqual(path('missing','g1'),[]);assert.deepEqual(path('__proto__','g1'),[]);assert.deepEqual(path('g1','g1'),[]);});
