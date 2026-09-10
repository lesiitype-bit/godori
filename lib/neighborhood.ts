// Hand-traced from the owner's supplied aerial screenshot. Not georeferenced survey data.
export type XZ={x:number;z:number};
export const mapOrigin={x:496,y:369};
export const mapScale=.17;
export function fromMap(px:number,py:number):XZ {const dx=px-mapOrigin.x,dy=py-mapOrigin.y;return {x:(dx*.84-dy*.54)*mapScale,z:(dx*.54+dy*.84)*mapScale};}
export type Street={id:string;name:string;width:number;points:XZ[]};
function road(id:string,name:string,width:number,points:number[][]):Street{return {id,name,width,points:points.map(p=>fromMap(p[0],p[1]))};}
export const streets:Street[]=[
  road('main','지도 위쪽 큰 도로',8,[[0,311],[192,196],[387,78],[531,-10]]),
  road('west','집 옆 골목',4.4,[[328,111],[369,225],[417,335],[458,433],[519,530],[589,648]]),
  road('cross','집 앞 갈림길',4.5,[[166,589],[284,531],[458,433],[650,318],[827,205],[1060,58]]),
  road('east','동쪽 주택가 길',4.5,[[532,-12],[606,117],[689,252],[775,398],[918,638]]),
  road('far-east','동쪽 바깥길',5,[[783,-10],[858,123],[939,255],[1064,456]]),
  road('north-lane','뒤편 연결 골목',2.7,[[369,225],[451,174],[527,125],[606,117]]),
  road('north-inner','안쪽 좁은 골목',2.3,[[451,174],[492,246],[540,337],[562,370]]),
  road('mid-link','지붕 사이 골목',2.3,[[417,335],[492,290],[583,235],[660,203]]),
  road('upper-east','윗동네 연결길',2.8,[[606,117],[711,60],[793,8]]),
  road('east-cross','동쪽 연결 골목',2.8,[[583,235],[689,252],[781,195],[858,123]]),
  road('east-short','짧은 샛길',2.1,[[781,195],[827,270],[870,324],[939,255]]),
  road('south','아랫동네 골목',4,[[334,647],[424,599],[519,530],[631,461],[775,398],[967,286]]),
  road('south-east','아래쪽 연결길',3,[[631,461],[676,530],[746,639]]),
  road('south-link','아랫동네 샛길',2.4,[[589,648],[676,596],[825,508]]),
  road('green-edge','빈터 옆 골목',2.7,[[147,466],[252,405],[345,366],[417,335]]),
  road('green-south','주택과 빈터 사이',2.7,[[147,466],[237,558],[284,531]]),
  road('dead-end-a','담장 끝 막다른 골목',1.8,[[519,530],[477,462],[448,474]]),
  road('dead-end-b','집 뒤 짧은 길',1.8,[[540,337],[577,318]]),
];
// The existing five-storey model is a cutaway. Give its staircase a small clearance margin.
for(const r of streets)if(r.id==='cross')for(const p of r.points)if(p.x>-25&&p.x<25)p.z=Math.max(7,p.z);
export type Building={id:string;name:string;x:number;z:number;width:number;depth:number;height:number;tiled:boolean;color:number;reference:[number,number]};
const raw:[number,number,number,number,number,string?][]=[
  [385,187,8,7,6],[425,213,8,7,8],[464,248,7,8,6],[450,292,6,6,4],[494,297,5,7,6],
  [532,205,7,7,8],[566,188,6,7,7],[581,241,5,6,6],[550,279,5,6,3,'tile'],[563,343,5,6,7],
  [602,302,5,7,6],[638,280,7,7,8],[670,186,8,9,7],[715,231,7,6,6],[751,209,6,6,5],
  [777,154,8,8,6],[835,194,8,9,7],[866,147,7,8,8],[918,197,7,8,7],[970,236,7,9,8],
  [718,98,6,8,9],[765,62,7,8,8],[669,103,6,8,6],[592,85,7,6,7],[609,29,7,6,8],
  [818,28,6,7,6],[883,81,7,9,8],[955,112,7,8,9],[1001,169,7,8,7],
  [340,271,8,10,9],[283,290,7,9,7],[206,339,8,8,6],[321,369,7,7,5],[390,368,5,7,6],
  [314,443,6,7,3,'tile'],[393,461,6,7,3,'tile'],[441,511,9,8,8],[360,553,7,9,8],
  [291,564,6,8,5],[261,617,7,7,7],[414,618,8,7,9],[486,584,8,8,9],
  [555,432,6,7,6],[585,474,6,6,3,'tile'],[606,532,7,7,7],[552,581,7,8,8],
  [670,481,6,6,3,'tile'],[730,526,7,7,7],[749,588,8,9,9],[688,595,6,7,7],
  [821,573,7,9,7],[864,525,8,7,7],[923,486,8,8,8],[947,571,7,8,9],[1011,530,8,8,8],
  [829,412,8,8,6],[889,358,7,9,8],[986,330,7,9,8],[1018,401,8,7,9],
  [787,347,24,7,14,'apartment'],[184,45,8,7,8],[225,105,8,9,8],[151,117,7,7,7],
  [82,154,9,10,7],[39,90,7,9,6],[309,35,10,10,8],[380,15,9,8,9],
];
export function segmentHitsBox(a:XZ,b:XZ,box:{x:number;z:number;width:number;depth:number},margin=0):boolean{
  let low=0,high=1;for(const axis of ['x','z'] as const){const half=(axis==='x'?box.width:box.depth)/2+margin,min=box[axis]-half,max=box[axis]+half,d=b[axis]-a[axis];if(Math.abs(d)<1e-8){if(a[axis]<min||a[axis]>max)return false;}else{let t0=(min-a[axis])/d,t1=(max-a[axis])/d;if(t0>t1)[t0,t1]=[t1,t0];low=Math.max(low,t0);high=Math.min(high,t1);if(low>high)return false;}}return true;
}
const overlapsRoad=(b:Building)=>streets.some(r=>r.points.slice(1).some((p,i)=>segmentHitsBox(r.points[i],p,b,r.width/2+.2)));
export const buildings:Building[]=[];
for(let i=0;i<raw.length;i++){
  const [px,py,w,d,h,kind]=raw[i],p=fromMap(px,py);
  const b:Building={id:`map-building-${i}`,name:kind==='apartment'?'지도 속 긴 아파트':kind==='tile'?'기와지붕 주택':'주택',...p,width:w,depth:d,height:h,tiled:kind==='tile',color:[0xc5c0aa,0xcbbb9f,0xb9bea7,0xd1c7b5,0xbfa48e][i%5],reference:[px,py]};
  for(let tries=0;overlapsRoad(b)&&tries<12;tries++){b.width*=.9;b.depth*=.9;}
  if(b.width<2||b.depth<2||overlapsRoad(b))continue;
  if(segmentHitsBox(p,p,{x:-2,z:-.5,width:32,depth:16}))continue;
  if(buildings.some(other=>Math.abs(b.x-other.x)<(b.width+other.width)/2+.4&&Math.abs(b.z-other.z)<(b.depth+other.depth)/2+.4))continue;
  buildings.push(b);
}
export const tiledBuildings=buildings.filter(b=>b.tiled);
export const lowWalls=tiledBuildings.flatMap(b=>[
  {id:`${b.id}-front-wall`,x:b.x,z:b.z+b.depth/2+1.3,width:b.width+1.2,depth:.35,height:1.1},
  {id:`${b.id}-side-wall`,x:b.x-b.width/2-.55,z:b.z,width:.3,depth:b.depth+2.6,height:1.1},
]);
export const worldBounds={width:210,depth:190};
export const obstacles=[{id:'home',x:0,z:-.5,width:10,depth:9,height:15},{id:'old-neighbor',x:-12,z:-1,width:5,depth:6,height:6},...buildings,...lowWalls];
export function groundClear(a:XZ,b:XZ,margin=.15){return !obstacles.some(o=>segmentHitsBox(a,b,o,margin));}
export function visibleBetween(a:XZ&{y:number},b:XZ&{y:number}){
  // Conservative line-of-sight test at sampled heights. Upper roofs do not block higher rays.
  const length=Math.hypot(a.x-b.x,a.z-b.z),steps=Math.max(2,Math.ceil(length));
  for(let i=1;i<steps;i++){const t=i/steps,p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},y=a.y+(b.y-a.y)*t;if(obstacles.some(o=>y<o.height&&segmentHitsBox(p,p,o)))return false;}return true;
}
export const greenArea=[fromMap(114,342),fromMap(249,326),fromMap(309,421),fromMap(177,477)];
