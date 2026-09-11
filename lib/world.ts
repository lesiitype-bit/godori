import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Simulation, graph, nearest, jumpEdges, tiledHomes, worldSize, shelter, distance, type CatId, type Actor } from './simulation';
import {loadLearning,saveLearning,type DecisionView} from './learning';
import {streets,buildings,greenArea} from './neighborhood';
import {spatialStorageKey} from './spatial-memory';
import {resources,stimuli,type LifeEvent} from './simulation';
import {loadSession,saveSession,sessionStorageKey,advanceWhileAway} from './session-storage';
import {batchStaticBoxes} from './static-geometry';

export type WorldSnapshot={cold:boolean;doorWaiting:boolean;outcomes:Record<CatId,number>;journal:LifeEvent[];place:string;godori:string;bidori:string;message:string;sitting:boolean;presence:'outside'|'inside'|'school';lifeStorage:string;positions:Record<CatId|'player',{x:number;z:number}>;experience:Record<CatId,number>;learning:{godori:number;bidori:number;latest:Partial<Record<CatId,DecisionView>>;storage:string}};
export type WorldController={setCold(cold:boolean):void;openDoor():void;dispose():void;call(id:CatId):void;home():void;sit():void;offerHand():void;reset(mode:'roof'|'street'):void;overview():void;focus(id:CatId|'shelter'):void;leave(where:'inside'|'school'):void;returnOutside(where:'roof'|'street'):void;feedback(cat:CatId,id:number,reward:1|-1):{ok:boolean;message:string}};
const palette={wall:0xcbb7a0,trim:0xe5d9c2,roof:0x8eac98,metal:0x5e7369,room:0xf0dfba,orange:0xcf873f,black:0x293433,cream:0xf6edd7};

export function createWorld(host:HTMLDivElement,onUpdate:(s:WorldSnapshot)=>void):WorldController {
  const sim=new Simulation(undefined,crypto.getRandomValues(new Uint32Array(1))[0]),scene=new THREE.Scene();scene.background=new THREE.Color(0xdde7d5);scene.fog=new THREE.Fog(0xdde7d5,130,320);
  let storageNote='이 브라우저에 저장됩니다';
  try{const result=loadLearning(sim.learning,window.localStorage);if(result==='invalid')storageNote='이전 기록을 읽지 못해 기본 성격으로 시작했습니다';else if(result==='unavailable')storageNote='브라우저 저장을 사용할 수 없어 이번 실행에서만 학습합니다';}catch{storageNote='브라우저 저장을 사용할 수 없어 이번 실행에서만 학습합니다';}
  let memoryWritable=true;
  try{const raw=window.localStorage.getItem(spatialStorageKey);if(raw&&!sim.memory.restore(JSON.parse(raw),id=>Object.hasOwn(graph,id)))memoryWritable=false;}catch{memoryWritable=false;}
  let lifeWritable=true,lifeStorage='생활 상태를 자동 저장합니다. 다시 열면 이어집니다.';
  let hiddenAt:number|null=document.hidden?Date.now():null;
  try{const result=loadSession(sim,window.localStorage);if(result==='invalid'||result==='unavailable'){lifeWritable=false;lifeStorage=result==='invalid'?'이전 생활 상태를 읽지 못했습니다. 원본 기록은 보존하고 이번 생활은 저장하지 않습니다.':'생활 상태를 저장할 수 없어 이번 실행에서만 이어집니다.';}}catch{lifeWritable=false;lifeStorage='생활 상태를 저장할 수 없어 이번 실행에서만 이어집니다.';}
  function saveMemory(){if(memoryWritable)try{window.localStorage.setItem(spatialStorageKey,JSON.stringify(sim.memory.export()));}catch{memoryWritable=false;}if(lifeWritable)try{if(!saveSession(sim,window.localStorage,hiddenAt??Date.now())){lifeWritable=false;lifeStorage='생활 상태를 저장하지 못했습니다. 이번 실행에서만 이어집니다.';}}catch{lifeWritable=false;lifeStorage='생활 상태를 저장하지 못했습니다. 이번 실행에서만 이어집니다.';}}
  const onVisibility=()=>{if(document.hidden){hiddenAt=Date.now();saveMemory();}else if(hiddenAt!==null){advanceWhileAway(sim,(Date.now()-hiddenAt)/1000);hiddenAt=null;saveMemory();}};document.addEventListener('visibilitychange',onVisibility);window.addEventListener('pagehide',saveMemory);
  const onStorage=(event:StorageEvent)=>{if(event.key===sessionStorageKey||event.key===spatialStorageKey){lifeWritable=false;memoryWritable=false;lifeStorage='다른 탭이 생활 기록을 저장했습니다. 기록 충돌을 막기 위해 이 탭의 자동 저장을 멈췄습니다.';}};window.addEventListener('storage',onStorage);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;host.appendChild(renderer.domElement);
  const camera=new THREE.PerspectiveCamera(42,1,.1,450);camera.position.set(15,26,20);
  const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,15,0);controls.enableDamping=true;controls.dampingFactor=.08;controls.minDistance=5;controls.maxDistance=240;controls.maxPolarAngle=Math.PI*.48;controls.enablePan=true;controls.touches.ONE=THREE.TOUCH.PAN;controls.touches.TWO=THREE.TOUCH.DOLLY_ROTATE;
  controls.target.set(sim.player.position.x,sim.player.position.y,sim.player.position.z);camera.position.copy(controls.target).add(new THREE.Vector3(15,11,20));
  scene.add(new THREE.HemisphereLight(0xf5f4dc,0x809476,2.6));
  const sun=new THREE.DirectionalLight(0xffe3ab,3);sun.position.set(-18,40,15);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-32;sun.shadow.camera.right=32;sun.shadow.camera.top=32;sun.shadow.camera.bottom=-32;sun.shadow.camera.far=95;sun.shadow.normalBias=.035;scene.add(sun);
  const materials=new Map<number,THREE.MeshStandardMaterial>();
  function mat(color:number){if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.9}));return materials.get(color)!;}
  function box(parent:THREE.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,color:number){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
  function ball(parent:THREE.Object3D,x:number,y:number,z:number,sx:number,sy:number,sz:number,color:number){const m=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),mat(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
  function rod(parent:THREE.Object3D,a:THREE.Vector3,b:THREE.Vector3,r:number,color:number){const delta=b.clone().sub(a);const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,delta.length(),8),mat(color));m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());m.castShadow=true;parent.add(m);return m;}
  function label(text:string,x:number,y:number,z:number,width=2,color='#3f5545'){
    const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d')!;ctx.fillStyle='rgba(252,252,236,.94)';ctx.beginPath();ctx.roundRect(12,10,488,108,42);ctx.fill();ctx.font='600 48px "Malgun Gothic",sans-serif';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,67);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const m=new THREE.SpriteMaterial({map:tex,depthTest:true});const s=new THREE.Sprite(m);s.position.set(x,y,z);s.scale.set(width,width/4,1);scene.add(s);return s;
  }
  // A miniature, inferred neighborhood; it is not a surveyed reconstruction.
  box(scene,0,-.5,0,worldSize.width,1,worldSize.depth,0xc8cfb8).userData.walkZone='street';
  box(scene,0,.008,7,46,.018,5.7,0xb5b8a5).userData.walkZone='street';
  for(const street of streets)for(let i=1;i<street.points.length;i++){
    const a=street.points[i-1],b=street.points[i],length=Math.hypot(b.x-a.x,b.z-a.z);
    const lane=box(scene,(a.x+b.x)/2,.015,(a.z+b.z)/2,street.width,.025,length+street.width*.25,street.id==='main'?0x949e96:0xb5b8a5);lane.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);lane.userData.walkZone='street';
  }
  const greenShape=new THREE.Shape();greenArea.forEach((p,i)=>i?greenShape.lineTo(p.x,-p.z):greenShape.moveTo(p.x,-p.z));greenShape.closePath();const green=new THREE.Mesh(new THREE.ShapeGeometry(greenShape),mat(0xa3b28a));green.rotation.x=-Math.PI/2;green.position.y=.012;scene.add(green);
  for(let i=-20;i<=20;i+=4)box(scene,i,.024,7,.9,.01,.045,0xe0dfc3);
  const facade=box(scene,0,7.4,-.5,10,14.8,9,palette.wall);
  const stoneCanvas=document.createElement('canvas');stoneCanvas.width=512;stoneCanvas.height=512;const stone=stoneCanvas.getContext('2d')!;
  stone.fillStyle='#9f9b87';stone.fillRect(0,0,512,512);
  for(let row=0;row<12;row++)for(let col=-1;col<8;col++){const x=col*74+(row%2)*37,y=row*44;const shade=(row*17+col*31+90)%27;stone.fillStyle=`rgb(${192+shade},${181+shade},${159+shade})`;stone.fillRect(x+1,y+1,72,42);stone.fillStyle='#ffffff20';stone.fillRect(x+2,y+2,70,2);}
  const stoneTexture=new THREE.CanvasTexture(stoneCanvas);stoneTexture.wrapS=stoneTexture.wrapT=THREE.RepeatWrapping;stoneTexture.repeat.set(2,3);stoneTexture.colorSpace=THREE.SRGBColorSpace;
  const stoneMaterial=new THREE.MeshStandardMaterial({map:stoneTexture,roughness:1});facade.material=stoneMaterial;
  for(let floor=0;floor<5;floor++){
    const y=floor*3;
    box(scene,0,y+.06,-.5,10.15,.15,9.15,palette.trim);
    for(const x of [-3.15]){
      box(scene,x,y+1.65,4.02,1.65,1.65,.12,palette.trim);
      box(scene,x,y+1.65,4.1,1.42,1.4,.08,0x6d8d87);
      box(scene,x,y+1.65,4.17,.045,1.4,.05,palette.trim);
      box(scene,x,y+1.65,4.17,1.42,.045,.05,palette.trim);
      box(scene,x,y+.8,4.2,1.9,.13,.42,0xb3a68c);
    }
    label(`${floor+1}F`,5.08,y+1,-3.7,.65);
  }
  // Distinctive blue curved glazing and red-brown frames from the supplied building photo.
  const blueGlass=new THREE.MeshStandardMaterial({color:0x47a7b7,metalness:.48,roughness:.23});
  const glazing=new THREE.Mesh(new THREE.CylinderGeometry(.98,.98,14.05,32,1,false,-Math.PI/2,Math.PI),blueGlass);glazing.position.set(.4,7.7,4.07);glazing.castShadow=true;scene.add(glazing);
  for(const y of [.7,3.25,5.8,8.35,10.9,13.45,14.75]){
    const band=new THREE.Mesh(new THREE.TorusGeometry(1,.045,8,32,Math.PI),mat(0x79513f));band.rotation.x=Math.PI/2;band.rotation.z=Math.PI;band.position.set(.4,y,4.07);scene.add(band);
  }
  for(const x of [-.63,1.43])box(scene,x,7.7,4.12,.085,14.2,.12,0x79513f);
  box(scene,3.5,8.7,4.08,1.15,12,.08,0x684b3b);box(scene,3.5,8.7,4.14,.91,11.8,.06,0x38667b);
  for(let y=3.1;y<15;y+=1.45)box(scene,3.5,y,4.2,1.1,.09,.06,0x684b3b);
  box(scene,3.5,1.2,4.08,1.9,2.4,.16,0x7b4f39);box(scene,3.5,1.2,4.19,1.55,2.13,.08,0x5b7d74);box(scene,3.5,1.2,4.26,.07,2.2,.05,0x7b4f39);
  box(scene,3.5,.12,4.5,2.2,.24,.8,0xc9c3af);
  box(scene,0,14.88,-.5,10.4,.24,9.4,palette.roof).userData.walkZone='roof';
  box(scene,7,14.87,-3,6,.26,1.5,palette.roof).userData.walkZone='roof';
  box(scene,0,15.3,4.25,10.3,.6,.22,palette.trim);
  box(scene,-5.1,15.3,-.5,.22,.6,9.6,palette.trim);
  box(scene,0,15.3,-5.15,10.3,.6,.22,palette.trim);
  box(scene,5.1,15.3,1,.22,.6,6.7,palette.trim);
  // Rooftop room sits outside the walkable grid, keeping routes out of walls.
  box(scene,-2.6,16.3,-4.15,4.2,2.6,1.8,palette.room);
  box(scene,-2.6,17.7,-4.15,4.6,.22,2.2,0x687d73);
  box(scene,-1.4,16.05,-3.21,.95,2.1,.08,0x627e73);
  box(scene,-1.12,16.05,-3.15,.07,.07,.08,0xe4c98d);
  box(scene,-3.5,16.4,-3.2,1.4,1.2,.08,palette.trim);box(scene,-3.5,16.4,-3.14,1.2,1,.07,0x7a9f99);
  box(scene,-3.5,16.4,-3.08,.05,1,.04,palette.trim);
  // A small foam box shared by both cats, based on the owner's memory.
  const foam=0xeeeedd,edge=0xe0e2d3,{x:bx,y:by,z:bz,width:bw,depth:bd,height:bh}=shelter;
  box(scene,bx,by+.04,bz,bw,.08,bd,foam);
  box(scene,bx-bw/2+.05,by+bh/2,bz,.1,bh,bd,foam);
  box(scene,bx+bw/2-.05,by+bh/2,bz,.1,bh,bd,foam);
  box(scene,bx,by+bh/2,bz-bd/2+.05,bw,bh,.1,foam);
  box(scene,bx,by+bh-.04,bz,bw,.08,bd,foam);
  box(scene,bx,by+.075,bz+bd/2-.04,bw,.15,.08,edge);
  for(const xx of [bx-bw/2+.025,bx+bw/2-.025])for(let row=0;row<5;row++)for(let col=0;col<7;col++)ball(scene,xx,by+.18+row*.14,bz-.65+col*.2,.025,.022,.025,0xdcded0);
  label('두 아이의 집',bx,by+1.35,bz,1.65);
  // Ten switchback flights, twelve small steps per flight: five storeys.
  for(let flight=0;flight<10;flight++){
    const x=flight%2===0?7:9,start=flight%2===0?-3:3,sign=flight%2===0?1:-1;
    box(scene,8,flight*1.5-.07,start,4,.14,1,0xb9b6a2).userData.walkZone='stairs';
    for(let s=1;s<=12;s++)box(scene,x,flight*1.5+s*.125-.07,start+sign*(s*.5-.25),1.8,.14,.5,0xd7d3bc).userData.walkZone='stairs';
    const outside=x+(flight%2===0?-1:1);
    for(let s=0;s<=12;s+=3){const y=flight*1.5+s*.125,z=start+sign*s*.5;rod(scene,new THREE.Vector3(outside,y,z),new THREE.Vector3(outside,y+.8,z),.025,palette.metal);}
    rod(scene,new THREE.Vector3(outside,flight*1.5+.8,start),new THREE.Vector3(outside,flight*1.5+2.3,-start),.035,palette.metal);
  }
  // Neighbor roof and an explicitly invented descent, connected to the alley.
  box(scene,-12,2.9,-1,5,5.8,6,0xc6b899);box(scene,-12,5.9,-1,5.3,.2,6.3,0xb87d60).userData.walkZone='neighbor';
  for(let s=1;s<=24;s++)box(scene,-14,6-s*.25-.1,-2+s*.375,1.5,.2,.4,0xb1a48c).userData.walkZone='stairs';
  for(let z=-3;z<2;z+=1.2)box(scene,-9.48,3.6,z,.08,1.4,.75,0x708b83);
  tiledHomes.forEach(({x,z,width,depth,height},i)=>{
    box(scene,x,(height-.15)/2,z,width,height-.15,depth,0xd4c7ab);
    box(scene,x,.15,z,width+.3,.3,depth+.3,0xa6aa92);
    for(const wx of [-width*.3,width*.3]){box(scene,x+wx,1.4,z+depth/2+.035,1.1,1.1,.08,0x5e6d62);box(scene,x+wx,1.4,z+depth/2+.085,.045,1.1,.04,0xbfb799);}
    box(scene,x,1.05,z+depth/2+.06,.85,1.9,.1,0x81694e);
    const geometry=new THREE.BufferGeometry();const w=width/2+.3,d=depth/2;
    geometry.setAttribute('position',new THREE.Float32BufferAttribute([-w,0,d,w,0,d,w,.8,0,-w,0,d,w,.8,0,-w,.8,0,-w,.8,0,w,.8,0,w,0,-d,-w,.8,0,w,0,-d,-w,0,-d],3));geometry.computeVertexNormals();
    const roofMat=new THREE.MeshStandardMaterial({color:0x475c5a,roughness:.9,side:THREE.DoubleSide});materials.set(0xf00000+i,roofMat);const roof=new THREE.Mesh(geometry,roofMat);roof.position.set(x,height,z);roof.castShadow=true;roof.receiveShadow=true;roof.userData.walkZone='neighbor';scene.add(roof);
    // Instanced half-round clay tiles keep three tiled roofs lightweight.
    const columns=Math.floor((width+.6)/.24),rows=7;const tileGeometry=new THREE.CylinderGeometry(.105,.105,.54,7,1,true,0,Math.PI);const tiles=new THREE.InstancedMesh(tileGeometry,mat(0x546765),columns*rows*2);const matrix=new THREE.Matrix4(),quaternion=new THREE.Quaternion();let index=0;
    for(const side of [-1,1])for(let col=0;col<columns;col++)for(let row=0;row<rows;row++){
      const zz=side*(row+.5)*d/rows,yy=height+.8*(1-Math.abs(zz)/d)+.035;
      quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-.8/d*side,1).normalize());
      matrix.compose(new THREE.Vector3(x-width/2+col*.24,yy,z+zz),quaternion,new THREE.Vector3(1,1,1));tiles.setMatrixAt(index++,matrix);
    }
    tiles.castShadow=true;tiles.receiveShadow=true;scene.add(tiles);
    rod(scene,new THREE.Vector3(x-w,height+.86,z),new THREE.Vector3(x+w,height+.86,z),.14,0x465a58);
    const wallFront=z+depth/2+1.3;
    box(scene,x, .55,wallFront,width+1.2,1.1,.35,0xb2b29a);
    box(scene,x,1.12,wallFront,width+1.35,.08,.45,0x797f6d);
    box(scene,x-width/2-.55,.55,z,.3,1.1,depth+2.6,0xb2b29a);
    label('기와집',x,height+1.4,z,1.7);
  });
  buildings.filter(b=>!b.tiled).forEach(({x,z,width:w,depth:d,height:h,color},i)=>{
    box(scene,x,h/2,z,w,h,d,color);box(scene,x,h,z,w+.25,.2,d+.25,[0x819a86,0x879b92,0xa5a592][i%3]);
    for(let yy=1.7;yy<h;yy+=2.5)for(let xx=x-w/2+.8;xx<x+w/2-.3;xx+=1.8){box(scene,xx,yy,z+d/2+.035,.65,1,.05,0x708882);box(scene,xx,yy,z-d/2-.035,.65,1,.05,0x708882);}
    box(scene,x-w*.28,h+.5,z-d*.2,w*.32,1,d*.3,0xb9b7a2);
    if(i%3===0)box(scene,x,h+.25,z+d/2,w,.5,.12,0xb9bea6);
  });
  function plant(x:number,z:number,size=1){const pot=new THREE.Mesh(new THREE.CylinderGeometry(.27*size,.2*size,.5*size,12),mat(0xb67551));pot.position.set(x,15+.25*size,z);scene.add(pot);for(let i=0;i<5;i++){const a=i*2.4;ball(scene,x+Math.sin(a)*.15*size,15+(.65+i*.08)*size,z+Math.cos(a)*.15*size,.18*size,.26*size,.17*size,[0x66805b,0x829660,0x536f55][i%3]);}}
  plant(-4.5,2.8,1.3);plant(-4.5,1.7,.9);plant(3.8,-4.6,1.1);plant(4.5,-4.5,.7);
  for(let i=0;i<3;i++){const jar=new THREE.Mesh(new THREE.SphereGeometry(.34,12,10),mat(0x655b48));jar.scale.set(1,1.1,1);jar.position.set(-4.4+i*.8,15.34,-2.8);scene.add(jar);box(scene,-4.4+i*.8,15.66,-2.8,.55,.08,.55,0x514e3d);}
  box(scene,2.5,15.03,1.1,2.4,.06,2.8,0xc0a576);
  for(let z=0;z<2.4;z+=.25)box(scene,2.5,15.066,z,2.3,.015,.02,0x927d5b);
  for(const x of [-.2,3.2])rod(scene,new THREE.Vector3(x,15,-4.7),new THREE.Vector3(x,17.6,-4.7),.035,palette.metal);
  rod(scene,new THREE.Vector3(-.2,17.55,-4.7),new THREE.Vector3(3.2,17.55,-4.7),.012,palette.metal);
  const laundry:THREE.Mesh[]=[];
  for(let i=0;i<3;i++)laundry.push(box(scene,.35+i*.95,17,-4.7,.66,1,.035,[0xe8e5ce,0x9baea1,0xd1b28a][i]));
  for(const resource of resources){const p=graph[resource.node],z=p.z+.6;
    const bowl=new THREE.Mesh(new THREE.CylinderGeometry(.32,.25,.13,20),mat(0xe3dac6));bowl.position.set(p.x,p.y+.07,z);scene.add(bowl);
    const contents=new THREE.Mesh(new THREE.CircleGeometry(.26,24),mat(resource.kind==='food'?0x927151:0x8fafaa));contents.rotation.x=-Math.PI/2;contents.position.set(p.x,p.y+.14,z);scene.add(contents);
    if(resource.kind==='food')for(let i=0;i<7;i++)ball(scene,p.x+Math.sin(i*2.4)*.17,p.y+.15,z+Math.cos(i*2.4)*.17,.045,.025,.04,0x795635);
  }
  // Small everyday objects provide sensory opportunities, not remembered historical placements.
  for(const stimulus of stimuli){const p=graph[stimulus.node],x=p.x+.5,z=p.z+.35;
    if(stimulus.id==='roof-shoes'){for(const offset of [-.12,.12]){ball(scene,x+offset,p.y+.08,z,.09,.08,.2,0x665541);ball(scene,x+offset,p.y+.14,z-.09,.08,.11,.09,0x574a3b);}}
    else if(stimulus.id==='tile-pot'){const pot=new THREE.Mesh(new THREE.CylinderGeometry(.19,.13,.3,10),mat(0xb67551));pot.position.set(x,p.y+.15,z);scene.add(pot);ball(scene,x,p.y+.4,z,.22,.18,.22,0x7b9360);}
    else if(stimulus.id==='west-crate'){box(scene,x,p.y+.18,z,.55,.36,.45,0xa48b63);for(let i=0;i<3;i++)box(scene,x,p.y+.07+i*.12,z+.235,.57,.04,.035,0x7e6d50);}
    else{for(let i=0;i<3;i++){const scrap=box(scene,x+Math.sin(i*2)*.15,p.y+.05+i*.016,z+Math.cos(i*2)*.1,.17,.025,.13,stimulus.id==='alley-leaves'?0xb4a166:0xeee6c8);scrap.rotation.set(.15*i,i*.7,.2*i);}}
  }
  // TV aerial, a familiar rooftop detail; no invented incident is simulated.
  rod(scene,new THREE.Vector3(-4,17.8,-4.3),new THREE.Vector3(-4,20,-4.3),.025,palette.metal);
  rod(scene,new THREE.Vector3(-5,19.7,-4.3),new THREE.Vector3(-3,19.7,-4.3),.025,palette.metal);
  for(let i=0;i<5;i++)rod(scene,new THREE.Vector3(-4.8+i*.4,19.7,-4.8),new THREE.Vector3(-4.8+i*.4,19.7,-3.8),.018,palette.metal);

  function makeCat(id:CatId){
    const root=new THREE.Group(),body=new THREE.Group();root.add(body);scene.add(root);const black=id==='godori',fur=black?palette.black:0xc68b52;
    // Bidori's broad orange shoulders and white bib follow the two surviving photos.
    const white=0xeee9dd;
    ball(body,0,.51,0,black?.27:.33,black?.29:.32,black?.5:.53,fur);
    ball(body,0,.54,.33,black?.25:.285,.3,.25,fur);
    if(!black){
      ball(body,0,.5,.49,.205,.265,.115,white);
      ball(body,-.045,.69,.47,.155,.16,.11,white);
      ball(body,0,.3,.19,.22,.09,.28,white);
    }
    const head=new THREE.Group();head.position.set(0,.84,.43);body.add(head);ball(head,0,0,0,.28,.25,.24,fur);
    if(!black)head.scale.set(1.14,1.03,1.06);
    ball(head,0,-.12,.17,.19,.12,.12,black?0x424a44:white);
    if(!black){
      // A narrow, slightly uneven white blaze, rather than an all-white face.
      ball(head,-.015,-.035,.229,.068,.105,.024,white);
      ball(head,-.10,-.105,.204,.095,.076,.082,white);
      ball(head,.10,-.105,.204,.095,.076,.082,white);
      ball(head,0,-.19,.15,.13,.055,.095,white);
      for(const x of [-.07,.035]){const stripe=ball(head,x,.17,.175,.018,.068,.016,0xab733f);stripe.rotation.z=x<0?-.2:.15;}
      for(const side of [-1,1]){const stripe=ball(head,side*.237,.015,.11,.014,.045,.065,0xaf7946);stripe.rotation.z=side*.35;}
    }
    for(const x of [-.17,.17]){const ear=new THREE.Mesh(new THREE.ConeGeometry(.13,black?.3:.25,3),mat(fur));ear.position.set(x,.23,-.015);ear.rotation.y=Math.PI;ear.rotation.z=x>0?-.15:.15;head.add(ear);const inner=new THREE.Mesh(new THREE.ConeGeometry(.075,black?.19:.155,3),mat(black?0x886e66:0xc28b75));inner.position.set(x,.23,.038);inner.rotation.y=Math.PI;head.add(inner);}
    const eyes:THREE.Mesh[]=[];
    for(const x of [-.115,.115]){eyes.push(ball(head,x,.012,.21,.057,.058,.023,0xc2c17a));ball(head,x,.012,.232,.014,.044,.009,0x182523);ball(head,x-.013,.03,.238,.009,.01,.008,0xffffff);}
    ball(head,0,-.073,.281,.035,.022,.019,black?0x94786f:0xa86b63);
    for(const side of [-1,1])for(let i=0;i<3;i++)rod(head,new THREE.Vector3(side*.075,-.105,.27),new THREE.Vector3(side*.38,-.08-i*.035,.27),.003,0xd1cfb9);
    const legs:THREE.Group[]=[];for(const x of [-.17,.17])for(const z of [-.29,.29]){const leg=new THREE.Group();leg.position.set(x,.44,z);body.add(leg);ball(leg,0,-.19,0,black?.09:.105,.22,.095,fur);if(!black&&z>0)ball(leg,0,-.285,.018,.106,.12,.098,white);ball(leg,0,-.36,.045,black?.1:.115,.07,.135,black?fur:white);legs.push(leg);}
    const tail=new THREE.Group();tail.position.set(0,.57,-.39);body.add(tail);
    if(black){rod(tail,new THREE.Vector3(0,0,0),new THREE.Vector3(0,.3,-.44),.065,fur);rod(tail,new THREE.Vector3(0,.3,-.44),new THREE.Vector3(.11,.44,-.49),.06,fur);ball(tail,.11,.44,-.49,.061,.061,.061,fur);}
    else{ball(tail,0,.015,-.08,.14,.145,.19,fur);for(const z of [-.28,-.08,.12]){ball(body,0,.807-Math.abs(z)*.15,z,.2,.018,.038,0xb37b45);}for(const x of [-.312,.312])for(const z of [-.2,.02])ball(body,x,.55,z,.019,.115,.032,0xb37b45);}
    return {root,body,head,tail,legs,eyes};
  }
  const cats={godori:makeCat('godori'),bidori:makeCat('bidori')};
  const person=new THREE.Group();scene.add(person);const personBody=new THREE.Group();person.add(personBody);
  ball(personBody,0,1.12,0,.29,.46,.19,0x82978c);ball(personBody,0,1.75,0,.22,.26,.22,0xcba889);ball(personBody,0,1.91,-.02,.23,.15,.23,0x45483c);
  const humanArms:THREE.Mesh[]=[];
  const humanLegs:THREE.Group[]=[];for(const x of [-.15,.15]){const leg=new THREE.Group();leg.position.set(x,.85,0);personBody.add(leg);box(leg,0,-.35,0,.19,.7,.22,0x59665d);box(leg,0,-.74,.055,.21,.1,.36,0xe2ddc8);humanLegs.push(leg);humanArms.push(ball(personBody,x*2.3,1.04,0,.09,.35,.1,0x82978c));}
  let handUntil=0;
  const playerLabel=label('나',0,0,0,.6);
  const marker=new THREE.Mesh(new THREE.RingGeometry(.28,.34,32),new THREE.MeshBasicMaterial({color:0xfaf7d8,side:THREE.DoubleSide}));marker.rotation.x=-Math.PI/2;scene.add(marker);marker.visible=false;
  batchStaticBoxes(scene,new Set<THREE.Object3D>([...laundry,marker]));
  let follow:'player'|CatId|'overview'='player',frame=0,last=performance.now(),publish=0,saveAt=15,disposed=false;
  // Manual gestures keep the camera in place until an explicit follow action.
  const stopFollowing=()=>{follow='overview';};
  controls.addEventListener('start',stopFollowing);
  const presses=new Map<number,{x:number;y:number}>();
  let gestureMoved=false;
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const down=(e:PointerEvent)=>{
    if(presses.size===0)gestureMoved=false;
    presses.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(presses.size>1)gestureMoved=true;
  };
  const move=(e:PointerEvent)=>{const start=presses.get(e.pointerId);if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>6)gestureMoved=true;};
  const cancel=(e:PointerEvent)=>{presses.delete(e.pointerId);gestureMoved=true;};
  const up=(e:PointerEvent)=>{const start=presses.get(e.pointerId);presses.delete(e.pointerId);if(!start||gestureMoved||presses.size>0||e.button!==0||Math.hypot(e.clientX-start.x,e.clientY-start.y)>6)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(scene.children,true).find(h=>!(h.object instanceof THREE.Sprite)&&h.object!==marker);if(hit?.object.userData.walkZone&&hit.object.userData.walkZone!=='neighbor'){const id=nearest(hit.point,hit.object.userData.walkZone);sim.move(id);follow='player';marker.position.set(graph[id].x,graph[id].y+.04,graph[id].z);marker.visible=true;}};
  renderer.domElement.addEventListener('pointerdown',down);renderer.domElement.addEventListener('pointerup',up);renderer.domElement.addEventListener('pointermove',move);renderer.domElement.addEventListener('pointercancel',cancel);
  const resize=()=>{const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();};const observer=new ResizeObserver(resize);observer.observe(host);resize();
  function snapshot():WorldSnapshot{return {cold:sim.memories.cold,doorWaiting:Object.values(sim.cats).some(c=>sim.memories.cats[c.id].mode==='exit-request'||sim.memories.cats[c.id].mode==='window'&&!c.route.length),outcomes:{godori:sim.outcomes.count('godori'),bidori:sim.outcomes.count('bidori')},journal:sim.journal.slice(-24).reverse(),lifeStorage,place:sim.presence==='inside'?'집 안에 있는 동안':sim.presence==='school'?'학교에 있는 동안':sim.player.position.y>14?'옥상에서 보내는 오후':sim.player.position.y>1?'다섯 층, 함께 오르는 길':'학교에서 돌아오는 길',godori:sim.cats.godori.status,bidori:sim.cats.bidori.status,message:sim.message,sitting:sim.sitting,presence:sim.presence,positions:{godori:{...sim.cats.godori.position},bidori:{...sim.cats.bidori.position},player:{...sim.player.position}},experience:{godori:sim.memory.count('godori'),bidori:sim.memory.count('bidori')},learning:{godori:sim.learning.count('godori'),bidori:sim.learning.count('bidori'),latest:{...sim.learning.latest},storage:storageNote}};}
  function moveObject(object:THREE.Object3D,a:Actor){object.position.set(a.position.x,a.position.y,a.position.z);let d=a.facing-object.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));object.rotation.y+=d*.12;}
  function animate(now:number){if(disposed)return;frame=requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.05);last=now;if(document.hidden)return;sim.tick(dt);const t=sim.time;
    saveAt-=dt;if(saveAt<=0){saveMemory();saveAt=15;}
    moveObject(person,sim.player);person.visible=sim.presence==='outside'||sim.player.route.length>0;playerLabel.visible=person.visible;personBody.position.y=sim.sitting?-.55:0;humanLegs.forEach((leg,i)=>leg.rotation.x=sim.sitting?-1.25:sim.player.moving?Math.sin(t*8+i*Math.PI)*.4:0);playerLabel.position.copy(person.position).add(new THREE.Vector3(0,sim.sitting?1.9:2.5,0));
    humanArms.forEach((arm,i)=>{const offered=i===1&&t<handUntil&&!sim.player.moving;arm.rotation.x=offered?-.95:0;arm.position.z=offered?.18:0;});
    for(const id of ['godori','bidori'] as CatId[]){const c=sim.cats[id],m=cats[id];moveObject(m.root,c);m.root.visible=!['indoors','exit-request'].includes(sim.memories.cats[id].mode);m.root.rotation.z=0;const gait=c.gait;m.body.position.y=c.moving?(id==='bidori'?Math.sin(gait)*.026+Math.sin(gait*.5)*.012:Math.sin(gait*2)*.017):Math.sin(t*2+gait)*.006;m.body.rotation.z=c.moving&&id==='bidori'?Math.sin(gait)*.025:0;m.legs.forEach((leg,i)=>leg.rotation.x=c.moving?Math.sin(gait+(i===0||i===3?0:Math.PI))*.48:0);m.head.rotation.set(0,c.moving?0:Math.sin(t*.7+gait)*.26,0);m.tail.rotation.z=Math.sin(t*1.5+gait)*.12;m.eyes.forEach(e=>e.scale.y=(Math.sin(t*.65+gait)> .996?.008:.058));
      const next=c.route[0],arc=next?jumpEdges[`${c.node}>${next}`]:0;
      if(arc){const progress=THREE.MathUtils.clamp(1-distance(c.position,graph[next])/Math.max(.001,distance(graph[c.node],graph[next])),0,1);m.root.position.y+=Math.sin(progress*Math.PI)*arc;m.body.rotation.x=-Math.sin(progress*Math.PI)*.18;m.legs.forEach(leg=>leg.rotation.x=-.6*Math.sin(progress*Math.PI));}else m.body.rotation.x=0;
      if(c.lap){const offset=new THREE.Vector3(0,.48,.4).applyAxisAngle(new THREE.Vector3(0,1,0),person.rotation.y);m.root.position.copy(person.position).add(offset);m.root.rotation.y=person.rotation.y+Math.PI/2;m.body.scale.set(1,.76,1);}
      else if(Math.abs(c.position.x-bx)<bw/2&&Math.abs(c.position.z-bz)<bd/2+.25&&Math.abs(c.position.y-by)<.2){m.body.scale.set(1,.60,.8);m.tail.rotation.x=.9;if(!c.moving){m.root.rotation.y=0;m.legs.forEach(leg=>leg.rotation.x=-.9);m.head.rotation.y=Math.sin(t*.3)*.08;}}
      else{m.body.scale.set(1,1,1);m.tail.rotation.x=0;}
      if(!c.lap&&!c.restInBox){
        const phase=Math.max(0,c.microEnd-t);
        if(c.micro==='sniff'){m.head.rotation.x=.8+Math.sin(t*9)*.07;m.head.rotation.y=c.attentionYaw*.3;m.body.position.y=-.04;}
        if(c.micro==='look')m.head.rotation.y=c.attentionYaw+Math.sin(t*1.8)*.16;
        if(c.micro==='groom'){m.body.scale.y=.84;m.head.rotation.set(.62,Math.sin(t*4)*.22,-.3);m.legs[1].rotation.x=-1.4+Math.sin(t*4)*.18;}
        if(c.micro==='stretch'){const stretch=Math.sin(Math.min(1,phase/1.5)*Math.PI/2);m.body.scale.set(1,.8,1+stretch*.18);m.body.rotation.x=.13;m.head.rotation.x=-.2;m.legs[1].rotation.x=-.55;m.legs[3].rotation.x=-.55;}
        if(c.micro==='doze'){m.body.scale.y=.62;m.head.rotation.x=.24;m.eyes.forEach(e=>e.scale.y=.008);m.legs.forEach(leg=>leg.rotation.x=-.7);}
        if(c.micro==='play'){m.body.position.y=Math.abs(Math.sin(t*4))*.13;m.head.rotation.x=-.15;m.legs[1].rotation.x=-.9;m.legs[3].rotation.x=-.5;}
        if(c.consuming){m.head.rotation.x=.9+Math.sin(t*7)*.06;m.head.rotation.y=0;m.body.position.y=-.06;}
      }
    }
    for(const id of ['godori','bidori'] as CatId[]){const m=cats[id],mode=sim.memories.cats[id].mode;
      if(mode==='rub'){const side=new THREE.Vector3(.38,0,Math.sin(t*2)*.22).applyAxisAngle(new THREE.Vector3(0,1,0),person.rotation.y);m.root.position.copy(person.position).add(side);m.root.rotation.y=person.rotation.y;m.body.rotation.z=-.18;m.head.rotation.z=-.12;}
      if(mode==='wrestle'){m.root.position.x+=id==='godori'?-.26:.26;m.root.position.y+=.25;m.root.rotation.z=Math.sin(t*3+(id==='godori'?0:Math.PI))*1.35;m.body.position.y=.04;m.legs.forEach((leg,i)=>leg.rotation.x=Math.sin(t*9+i)*.9);}
      if(mode==='window'&&!sim.cats[id].route.length){m.head.rotation.x=-.35;m.body.position.y+=Math.max(0,Math.sin(t*3))*.025;}
    }
    laundry.forEach((cloth,i)=>cloth.rotation.x=Math.sin(t*.9+i)*.06);
    if(follow!=='overview'){const target=follow==='player'?person.position:cats[follow].root.position;const desired=target.clone().add(new THREE.Vector3(0,.3,0));const delta=desired.sub(controls.target).multiplyScalar(Math.min(dt*2.5,1));controls.target.add(delta);camera.position.add(delta);}
    controls.update();renderer.render(scene,camera);publish-=dt;if(publish<=0){onUpdate(snapshot());publish=.25;}
  }
  frame=requestAnimationFrame(animate);
  const api:WorldController={
    setCold(cold){sim.setCold(cold);onUpdate(snapshot());},
    openDoor(){sim.openDoor();onUpdate(snapshot());},
    feedback(cat,id,reward){
      const ok=sim.learning.rate(cat,id,reward);
      if(!ok){sim.message='이미 평가했거나 지난 선택입니다. 새로운 자율 선택을 골라주세요.';onUpdate(snapshot());return {ok:false,message:sim.message};}
      let saved=false;try{saved=saveLearning(sim.learning,window.localStorage);}catch{/* Blocked browser storage: keep the in-memory update. */}
      storageNote=saved?'이 브라우저에 저장되었습니다':'저장하지 못했습니다. 이번 실행에서만 반영됩니다';
      sim.message=`${cat==='godori'?'고도리':'비도리'}의 다음 선택에 반영했습니다. ${storageNote}.`;
      onUpdate(snapshot());return {ok:true,message:sim.message};
    },
    call(id){sim.call(id);onUpdate(snapshot());},
    home(){sim.home();follow='player';onUpdate(snapshot());},
    sit(){sim.sit();onUpdate(snapshot());},
    offerHand(){if(sim.offerHand())handUntil=sim.time+5;onUpdate(snapshot());},
    leave(where){sim.leave(where);api.overview();onUpdate(snapshot());},
    returnOutside(where){sim.returnOutside(where);follow='player';const p=sim.player.position;controls.target.set(p.x,p.y,p.z);camera.position.set(p.x+15,p.y+11,p.z+20);onUpdate(snapshot());},
    reset(mode){handUntil=0;sim.reset(mode);follow='player';const p=sim.player.position;controls.target.set(p.x,p.y,p.z);camera.position.set(p.x+15,p.y+11,p.z+20);marker.visible=false;onUpdate(snapshot());},
    overview(){follow='overview';controls.target.set(0,0,-2);camera.position.set(90,130,115);},
    focus(id){if(id==='shelter'){follow='overview';controls.target.set(shelter.x,shelter.y+.4,shelter.z);camera.position.copy(controls.target).add(new THREE.Vector3(2.6,1.8,4.5));return;}follow=id;const p=cats[id].root.position;controls.target.copy(p);camera.position.copy(p).add(new THREE.Vector3(5,4,6));},
    dispose(){window.removeEventListener('storage',onStorage);saveMemory();document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pagehide',saveMemory);disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.removeEventListener('start',stopFollowing);controls.dispose();renderer.domElement.removeEventListener('pointerdown',down);renderer.domElement.removeEventListener('pointerup',up);renderer.domElement.removeEventListener('pointermove',move);renderer.domElement.removeEventListener('pointercancel',cancel);scene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();if(o instanceof THREE.Sprite){o.material.map?.dispose();o.material.dispose();}});materials.forEach(m=>m.dispose());stoneTexture.dispose();stoneMaterial.dispose();blueGlass.dispose();(marker.material as THREE.Material).dispose();renderer.dispose();renderer.domElement.remove();lifecycle.abort();}
  };
  // Optional browser agent API, using the same actions as the visible controls.
  const lifecycle=new AbortController();
  const context=(document as unknown as {modelContext?:{registerTool:(tool:unknown,options:unknown)=>unknown}}).modelContext;
  if(context?.registerTool){try{Promise.resolve(context.registerTool({name:'call_rooftop_cat',description:'Call Godori or Bidori in the current local scene. Starts following; does not skip travel.',inputSchema:{type:'object',properties:{cat:{type:'string',enum:['godori','bidori']}},required:['cat'],additionalProperties:false},annotations:{readOnlyHint:false},execute(input:unknown){const id=(input as {cat?:string})?.cat;if(id!=='godori'&&id!=='bidori')throw new Error('cat must be godori or bidori');api.call(id);return snapshot();}},{signal:lifecycle.signal})).catch(()=>{});}catch{/* Optional API is unavailable in most browsers. */}}
  onUpdate(snapshot());return api;
}
