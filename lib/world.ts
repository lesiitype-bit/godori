import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Simulation, graph, nearest, jumpEdges, tiledHomes, worldSize, shelter, distance, moodLabels, type CatId, type Actor, type CatMood } from './simulation';
import {loadLearning,saveLearning,type DecisionView} from './learning';
import {streets,buildings,greenArea} from './neighborhood';
import {spatialStorageKey} from './spatial-memory';
import {resources,stimuli,type LifeEvent} from './simulation';
import {loadSession,saveSession,sessionStorageKey,advanceWhileAway} from './session-storage';
import {batchStaticBoxes} from './static-geometry';

export type TimeMode='afternoon'|'sunset'|'night';
export type CatFeeling={mood:CatMood;label:string;reason:string};
export type WorldSnapshot={cold:boolean;doorWaiting:boolean;outcomes:Record<CatId,number>;journal:LifeEvent[];place:string;godori:string;bidori:string;message:string;sitting:boolean;presence:'outside'|'inside'|'school';lifeStorage:string;positions:Record<CatId|'player',{x:number;z:number}>;experience:Record<CatId,number>;learning:{godori:number;bidori:number;latest:Partial<Record<CatId,DecisionView>>;storage:string};timeMode:TimeMode;feelings:Record<CatId,CatFeeling>};
export type WorldController={setCold(cold:boolean):void;openDoor():void;dispose():void;call(id:CatId):void;home():void;sit():void;offerHand():void;reset(mode:'roof'|'street'):void;overview():void;focus(id:CatId|'shelter'):void;leave(where:'inside'|'school'):void;returnOutside(where:'roof'|'street'):void;feedback(cat:CatId,id:number,reward:1|-1):{ok:boolean;message:string};setTimeMode(mode:TimeMode):void};
const palette={wall:0xcbb7a0,trim:0xe5d9c2,roof:0x8eac98,metal:0x5e7369,room:0xf0dfba,orange:0xcf873f,black:0x293433,cream:0xf6edd7};

type LightingTarget={top:THREE.Color;bottom:THREE.Color;fog:THREE.Color;sun:THREE.Color;sunI:number;sunPos:THREE.Vector3;hemiSky:THREE.Color;hemiGround:THREE.Color;hemiI:number;exposure:number;stars:number;lamp:number;window:number;cloud:THREE.Color;dust:number;firefly:number;exponent:number};
// Three moods for the same remembered afternoon: golden hour, sunset, and a quiet night.
const timeTargets:Record<TimeMode,LightingTarget>={
  afternoon:{top:new THREE.Color(0x6fb0e8),bottom:new THREE.Color(0xffe9c6),fog:new THREE.Color(0xf2e4c8),sun:new THREE.Color(0xffd9a2),sunI:3.2,sunPos:new THREE.Vector3(-18,40,15),hemiSky:new THREE.Color(0xf7f4dc),hemiGround:new THREE.Color(0x81967a),hemiI:2.4,exposure:1.2,stars:0,lamp:0,window:0,cloud:new THREE.Color(0xfff5e4),dust:.55,firefly:0,exponent:.72},
  sunset:{top:new THREE.Color(0x4d5a9e),bottom:new THREE.Color(0xff9d63),fog:new THREE.Color(0xe9a878),sun:new THREE.Color(0xff8a4e),sunI:2.7,sunPos:new THREE.Vector3(-40,12,18),hemiSky:new THREE.Color(0xffc79c),hemiGround:new THREE.Color(0x6d5c6a),hemiI:1.45,exposure:1.05,stars:.22,lamp:.7,window:.75,cloud:new THREE.Color(0xffc9a4),dust:.75,firefly:.25,exponent:.82},
  night:{top:new THREE.Color(0x081226),bottom:new THREE.Color(0x1f3454),fog:new THREE.Color(0x17253b),sun:new THREE.Color(0x9db4e6),sunI:.85,sunPos:new THREE.Vector3(24,36,-18),hemiSky:new THREE.Color(0x5a6d96),hemiGround:new THREE.Color(0x1f2733),hemiI:.95,exposure:1.02,stars:1,lamp:1,window:1,cloud:new THREE.Color(0x47587a),dust:0,firefly:1,exponent:.95}
};
function cloneTarget(t:LightingTarget):LightingTarget{return {top:t.top.clone(),bottom:t.bottom.clone(),fog:t.fog.clone(),sun:t.sun.clone(),sunI:t.sunI,sunPos:t.sunPos.clone(),hemiSky:t.hemiSky.clone(),hemiGround:t.hemiGround.clone(),hemiI:t.hemiI,exposure:t.exposure,stars:t.stars,lamp:t.lamp,window:t.window,cloud:t.cloud.clone(),dust:t.dust,firefly:t.firefly,exponent:t.exponent};}
function rng(seed:number){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};}
const moodEmoji:Record<CatMood,string>={content:'😌',curious:'🤔',hungry:'🍚',thirsty:'💧',sleepy:'💤',playful:'🐾',affectionate:'💗',alert:'👀',chilly:'🥶'};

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

  const hemi=new THREE.HemisphereLight(0xf5f4dc,0x809476,2.6);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xffe3ab,3);sun.position.set(-18,40,15);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-32;sun.shadow.camera.right=32;sun.shadow.camera.top=32;sun.shadow.camera.bottom=-32;sun.shadow.camera.far=95;sun.shadow.normalBias=.035;scene.add(sun);
  // Rooftop lamp and a small porch light wake up at dusk and night.
  const lampLight=new THREE.PointLight(0xffc271,0,24,1.6);lampLight.position.set(.8,17.15,3.85);scene.add(lampLight);
  const porchLight=new THREE.PointLight(0xffb062,0,8,1.8);porchLight.position.set(-1.4,16.05,-2.5);scene.add(porchLight);

  const extraMaterials:THREE.Material[]=[];const extraTextures:THREE.Texture[]=[];
  const maxAniso=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  function canvasTexture(size:number,draw:(ctx:CanvasRenderingContext2D,s:number)=>void,repeatX=1,repeatY=1){
    const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d')!;draw(ctx,size);
    const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(repeatX,repeatY);tex.anisotropy=maxAniso;extraTextures.push(tex);return tex;
  }
  // --- Procedural textures: rooftop urethane, stone wall, wood, roof tiles, asphalt, blankets, fur ---
  const roofTex=canvasTexture(512,(ctx,s)=>{const r=rng(11);ctx.fillStyle='#8fa996';ctx.fillRect(0,0,s,s);
    for(let i=0;i<200;i++){const x=r()*s,y=r()*s,rad=6+r()*34;ctx.fillStyle=`rgba(${90+r()*44|0},${122+r()*42|0},${106+r()*36|0},${.05+r()*.09})`;ctx.beginPath();ctx.ellipse(x,y,rad,rad*(.4+r()*.6),r()*3,0,7);ctx.fill();}
    ctx.strokeStyle='rgba(52,74,62,.4)';ctx.lineWidth=3;for(let i=0;i<=s;i+=128){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,s);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(s,i);ctx.stroke();}
    ctx.strokeStyle='rgba(230,240,222,.28)';ctx.lineWidth=1.2;for(let i=0;i<=s;i+=128){ctx.beginPath();ctx.moveTo(i+2,0);ctx.lineTo(i+2,s);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i+2);ctx.lineTo(s,i+2);ctx.stroke();}
    for(let i=0;i<900;i++){ctx.fillStyle=r()>.5?'rgba(255,255,255,.08)':'rgba(20,35,30,.09)';ctx.fillRect(r()*s,r()*s,2,2);}
  },3,3);
  const roofMat=new THREE.MeshStandardMaterial({map:roofTex,roughness:.94,metalness:.02});extraMaterials.push(roofMat);
  const woodTex=canvasTexture(256,(ctx,s)=>{const r=rng(23);ctx.fillStyle='#b48654';ctx.fillRect(0,0,s,s);
    for(let i=0;i<70;i++){const y=r()*s;ctx.strokeStyle=`rgba(${90+r()*60|0},${58+r()*40|0},${30+r()*25|0},${.1+r()*.25})`;ctx.lineWidth=.6+r()*1.8;ctx.beginPath();ctx.moveTo(0,y);for(let x=0;x<=s;x+=16)ctx.lineTo(x,y+Math.sin(x*.05+i)*2.2+(r()-.5)*1.5);ctx.stroke();}
    for(let k=0;k<4;k++){const x=60+r()*(s-120),y=60+r()*(s-120);for(let j=4;j>0;j--){ctx.strokeStyle='rgba(80,50,28,.2)';ctx.beginPath();ctx.ellipse(x,y,j*3,j*1.6,.2,0,7);ctx.stroke();}}
  },2,2);
  const woodMat=new THREE.MeshStandardMaterial({map:woodTex,roughness:.85});extraMaterials.push(woodMat);
  const tileTex=canvasTexture(256,(ctx,s)=>{ctx.fillStyle='#4f6663';ctx.fillRect(0,0,s,s);
    for(let x=0;x<s;x+=32){const g=ctx.createLinearGradient(x,0,x+32,0);g.addColorStop(0,'rgba(20,32,32,.55)');g.addColorStop(.45,'rgba(120,146,138,.35)');g.addColorStop(.55,'rgba(150,176,166,.32)');g.addColorStop(1,'rgba(22,34,34,.6)');ctx.fillStyle=g;ctx.fillRect(x,0,32,s);}
    for(let y=0;y<s;y+=42){ctx.fillStyle='rgba(16,26,26,.35)';ctx.fillRect(0,y,s,3);ctx.fillStyle='rgba(190,210,200,.18)';ctx.fillRect(0,y+3,s,2);}
  },2,4);
  const tileRoofMat=new THREE.MeshStandardMaterial({map:tileTex,roughness:.9,side:THREE.DoubleSide,color:0xdde8e3});extraMaterials.push(tileRoofMat);
  const asphaltTex=canvasTexture(256,(ctx,s)=>{const r=rng(37);ctx.fillStyle='#8d9690';ctx.fillRect(0,0,s,s);
    for(let i=0;i<2200;i++){const v=r();ctx.fillStyle=v>.5?`rgba(255,255,255,${.05+r()*.08})`:`rgba(25,32,30,${.05+r()*.12})`;ctx.fillRect(r()*s,r()*s,2,2);}
    ctx.strokeStyle='rgba(40,46,44,.3)';ctx.lineWidth=1.2;for(let k=0;k<5;k++){let x=r()*s,y=r()*s;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<6;j++){x+=(r()-.5)*36;y+=r()*26;ctx.lineTo(x,y);}ctx.stroke();}
  },1,4);
  const mainAsphaltMat=new THREE.MeshStandardMaterial({map:asphaltTex,roughness:.96,color:0xcfd6d2});extraMaterials.push(mainAsphaltMat);
  const sideAsphaltMat=new THREE.MeshStandardMaterial({map:asphaltTex,roughness:.96,color:0xefe9da});extraMaterials.push(sideAsphaltMat);
  const blanketTex=canvasTexture(128,(ctx,s)=>{const colors=['#e9d8c4','#d9a68f','#c9b58e','#9fb2a4','#e9d8c4'];for(let x=0;x<s;x+=16){ctx.fillStyle=colors[(x/16)%colors.length|0];ctx.fillRect(x,0,16,s);}ctx.fillStyle='rgba(255,255,255,.18)';for(let i=0;i<s;i+=32)ctx.fillRect(0,i,s,2);},1,1);
  const blanketMat=new THREE.MeshStandardMaterial({map:blanketTex,roughness:1});extraMaterials.push(blanketMat);
  const godoriFurTex=canvasTexture(256,(ctx,s)=>{const r=rng(53);ctx.fillStyle='#232b2a';ctx.fillRect(0,0,s,s);
    for(let i=0;i<260;i++){const x=r()*s,y=r()*s,len=10+r()*26,a=-1.2+(r()-.5)*.6;ctx.strokeStyle=r()>.5?`rgba(88,104,98,${.1+r()*.16})`:`rgba(8,12,12,${.18+r()*.2})`;ctx.lineWidth=.8+r()*1.2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len);ctx.stroke();}
  },2,1);
  const bidoriFurTex=canvasTexture(256,(ctx,s)=>{const r=rng(67);ctx.fillStyle='#c98f54';ctx.fillRect(0,0,s,s);
    for(let x=0;x<s;x+=32){ctx.fillStyle='rgba(158,96,44,.5)';ctx.beginPath();for(let y=0;y<=s;y+=8){const wob=Math.sin(y*.05+x)*3;if(y===0)ctx.moveTo(x+wob,y);else ctx.lineTo(x+wob,y);}for(let y=s;y>=0;y-=8){const wob=Math.sin(y*.05+x+1.1)*3;ctx.lineTo(x+11+wob,y);}ctx.closePath();ctx.fill();}
    for(let i=0;i<280;i++){const x=r()*s,y=r()*s,len=8+r()*18;ctx.strokeStyle=r()>.5?`rgba(244,220,180,${.1+r()*.16})`:`rgba(120,72,32,${.1+r()*.16})`;ctx.lineWidth=.8+r();ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len*.5,y+len);ctx.stroke();}
  },2,1);
  const godoriFurMat=new THREE.MeshStandardMaterial({map:godoriFurTex,roughness:.95});extraMaterials.push(godoriFurMat);
  const bidoriFurMat=new THREE.MeshStandardMaterial({map:bidoriFurTex,roughness:.95});extraMaterials.push(bidoriFurMat);
  const waterMat=new THREE.MeshStandardMaterial({color:0x7fb9b4,roughness:.12,metalness:.35,transparent:true,opacity:.9,emissive:0x335f66,emissiveIntensity:.2});extraMaterials.push(waterMat);
  const glintMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.7});extraMaterials.push(glintMat);
  const windowGlowMat=new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:0,depthWrite:false,toneMapped:false});extraMaterials.push(windowGlowMat);
  const lampBulbMat=new THREE.MeshStandardMaterial({color:0xfff1d0,emissive:0xffc271,emissiveIntensity:.08,roughness:.4});extraMaterials.push(lampBulbMat);

  // --- Sky dome, stars, moon, clouds ---
  const skyMat=new THREE.ShaderMaterial({
    uniforms:{topColor:{value:new THREE.Color(0x6fb0e8)},bottomColor:{value:new THREE.Color(0xffe9c6)},offset:{value:26},exponent:{value:.72}},
    vertexShader:'varying vec3 vDir;\nvoid main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'uniform vec3 topColor;\nuniform vec3 bottomColor;\nuniform float offset;\nuniform float exponent;\nvarying vec3 vDir;\nvoid main(){\nfloat h=normalize(vDir+vec3(0.0,offset,0.0)).y;\nvec3 col=mix(bottomColor,topColor,pow(max(h,0.0),exponent));\ngl_FragColor=vec4(col,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    side:THREE.BackSide,depthWrite:false,fog:false
  });
  extraMaterials.push(skyMat);
  const skyGroup=new THREE.Group();scene.add(skyGroup);
  const skyDome=new THREE.Mesh(new THREE.SphereGeometry(360,32,20),skyMat);skyDome.raycast=()=>{};skyDome.frustumCulled=false;skyDome.renderOrder=-10;skyGroup.add(skyDome);
  const starGeo=new THREE.BufferGeometry();{const sp=new Float32Array(560*3),r=rng(7);for(let i=0;i<560;i++){const az=r()*Math.PI*2,el=.1+r()*.88,rad=330;sp[i*3]=Math.cos(az)*Math.cos(el)*rad;sp[i*3+1]=Math.sin(el)*rad;sp[i*3+2]=Math.sin(az)*Math.cos(el)*rad;}starGeo.setAttribute('position',new THREE.BufferAttribute(sp,3));}
  const starMat=new THREE.PointsMaterial({color:0xfff4d6,size:1.7,sizeAttenuation:true,transparent:true,opacity:0,depthWrite:false,fog:false});extraMaterials.push(starMat);
  const stars=new THREE.Points(starGeo,starMat);stars.raycast=()=>{};stars.frustumCulled=false;stars.visible=false;skyGroup.add(stars);
  const moonMat=new THREE.MeshBasicMaterial({color:0xfff3cf,transparent:true,opacity:0,depthWrite:false,fog:false,toneMapped:false});extraMaterials.push(moonMat);
  const moon=new THREE.Mesh(new THREE.CircleGeometry(13,32),moonMat);moon.position.set(110,175,-195);moon.raycast=()=>{};moon.visible=false;skyGroup.add(moon);moon.lookAt(0,0,0);
  const cloudMat=new THREE.MeshStandardMaterial({color:0xfff5e4,roughness:1,emissive:0xfff0dc,emissiveIntensity:.3,transparent:true,opacity:.92});extraMaterials.push(cloudMat);
  const cloudGeo=new THREE.SphereGeometry(1,12,10);const clouds:{group:THREE.Group;speed:number}[]=[];
  for(let i=0;i<8;i++){const g=new THREE.Group(),cr=rng(100+i),puffs=4+Math.floor(cr()*3);for(let j=0;j<puffs;j++){const m=new THREE.Mesh(cloudGeo,cloudMat);m.position.set((cr()-.5)*17,(cr()-.5)*3.2,(cr()-.5)*9);const sz=3.2+cr()*4.4;m.scale.set(sz,sz*.55,sz*.8);m.raycast=()=>{};g.add(m);}g.position.set(-160+i*42+cr()*18,58+cr()*26,-70+cr()*110);clouds.push({group:g,speed:1.1+cr()*1.8});scene.add(g);}

  const materials=new Map<number,THREE.MeshStandardMaterial>();
  function mat(color:number){if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.9}));return materials.get(color)!;}
  function box(parent:THREE.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,color:number,material?:THREE.Material){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material??mat(color));m.position.set(x,y,z);if(material===windowGlowMat){m.castShadow=false;m.receiveShadow=false;}else{m.castShadow=true;m.receiveShadow=true;}parent.add(m);return m;}
  const unitSphere=new THREE.SphereGeometry(1,16,12);
  function ball(parent:THREE.Object3D,x:number,y:number,z:number,sx:number,sy:number,sz:number,color:number,material?:THREE.Material){const m=new THREE.Mesh(unitSphere,material??mat(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
  function rod(parent:THREE.Object3D,a:THREE.Vector3,b:THREE.Vector3,r:number,color:number,material?:THREE.Material){const delta=b.clone().sub(a);const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,delta.length(),8),material??mat(color));m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());m.castShadow=true;parent.add(m);return m;}
  function label(text:string,x:number,y:number,z:number,width=2,color='#3f5545'){
    const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d')!;ctx.fillStyle='rgba(252,252,236,.94)';ctx.beginPath();ctx.roundRect(12,10,488,108,42);ctx.fill();ctx.font='600 48px "Malgun Gothic",sans-serif';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,67);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const m=new THREE.SpriteMaterial({map:tex,depthTest:true});const s=new THREE.Sprite(m);s.position.set(x,y,z);s.scale.set(width,width/4,1);scene.add(s);return s;
  }
  // A miniature, inferred neighborhood; it is not a surveyed reconstruction.
  box(scene,0,-.5,0,worldSize.width,1,worldSize.depth,0xc8cfb8).userData.walkZone='street';
  box(scene,0,.008,7,46,.018,5.7,0xb5b8a5).userData.walkZone='street';
  for(const street of streets)for(let i=1;i<street.points.length;i++){
    const a=street.points[i-1],b=street.points[i],length=Math.hypot(b.x-a.x,b.z-a.z);
    const lane=box(scene,(a.x+b.x)/2,.015,(a.z+b.z)/2,street.width,.025,length+street.width*.25,street.id==='main'?0x949e96:0xb5b8a5,street.id==='main'?mainAsphaltMat:sideAsphaltMat);lane.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);lane.userData.walkZone='street';
  }
  const greenShape=new THREE.Shape();greenArea.forEach((p,i)=>i?greenShape.lineTo(p.x,-p.z):greenShape.moveTo(p.x,-p.z));greenShape.closePath();const green=new THREE.Mesh(new THREE.ShapeGeometry(greenShape),mat(0xa3b28a));green.rotation.x=-Math.PI/2;green.position.y=.012;scene.add(green);
  for(let i=-20;i<=20;i+=4)box(scene,i,.024,7,.9,.01,.045,0xe0dfc3);
  const facade=box(scene,0,7.4,-.5,10,14.8,9,palette.wall);
  const stoneCanvas=document.createElement('canvas');stoneCanvas.width=512;stoneCanvas.height=512;const stone=stoneCanvas.getContext('2d')!;
  stone.fillStyle='#8f8c7a';stone.fillRect(0,0,512,512);
  {const sr=rng(41);for(let row=0;row<12;row++)for(let col=-1;col<8;col++){const x=col*74+(row%2)*37,y=row*44;const shade=(row*17+col*31+90)%27;stone.fillStyle=`rgb(${192+shade},${181+shade},${159+shade})`;stone.fillRect(x+1,y+1,72,42);stone.fillStyle='rgba(255,255,255,.12)';stone.fillRect(x+2,y+2,70,3);stone.fillStyle='rgba(70,66,54,.22)';stone.fillRect(x+2,y+41,70,2);for(let k=0;k<6;k++){stone.fillStyle=sr()>.5?'rgba(255,255,255,.07)':'rgba(70,64,48,.1)';stone.fillRect(x+2+sr()*66,y+3+sr()*36,2,2);}}}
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
      box(scene,x,y+1.65,4.182,1.32,1.3,.012,0xffffff,windowGlowMat);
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
  box(scene,3.5,8.7,4.175,.95,11.7,.012,0xffffff,windowGlowMat);
  box(scene,0,14.88,-.5,10.4,.24,9.4,palette.roof,roofMat).userData.walkZone='roof';
  box(scene,7,14.87,-3,6,.26,1.5,palette.roof,roofMat).userData.walkZone='roof';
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
  box(scene,-3.5,16.4,-3.102,1.16,.96,.012,0xffffff,windowGlowMat);
  // A small foam box shared by both cats, based on the owner's memory.
  const foam=0xeeeedd,edge=0xe0e2d3,{x:bx,y:by,z:bz,width:bw,depth:bd,height:bh}=shelter;
  box(scene,bx,by+.04,bz,bw,.08,bd,foam);
  box(scene,bx-bw/2+.05,by+bh/2,bz,.1,bh,bd,foam);
  box(scene,bx+bw/2-.05,by+bh/2,bz,.1,bh,bd,foam);
  box(scene,bx,by+bh/2,bz-bd/2+.05,bw,bh,.1,foam);
  box(scene,bx,by+bh-.04,bz,bw,.08,bd,foam);
  box(scene,bx,by+.075,bz+bd/2-.04,bw,.15,.08,edge);
  box(scene,bx,by+.115,bz,bw-.34,.05,bd-.32,0xffffff,blanketMat);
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
  tiledHomes.forEach(({x,z,width,depth,height})=>{
    box(scene,x,(height-.15)/2,z,width,height-.15,depth,0xd4c7ab);
    box(scene,x,.15,z,width+.3,.3,depth+.3,0xa6aa92);
    for(const wx of [-width*.3,width*.3]){box(scene,x+wx,1.4,z+depth/2+.035,1.1,1.1,.08,0x5e6d62);box(scene,x+wx,1.4,z+depth/2+.085,.045,1.1,.04,0xbfb799);box(scene,x+wx,1.4,z+depth/2+.11,1.02,1.02,.012,0xffffff,windowGlowMat);}
    box(scene,x,1.05,z+depth/2+.06,.85,1.9,.1,0x81694e);
    const geometry=new THREE.BufferGeometry();const w=width/2+.3,d=depth/2;
    geometry.setAttribute('position',new THREE.Float32BufferAttribute([-w,0,d,w,0,d,w,.8,0,-w,0,d,w,.8,0,-w,.8,0,-w,.8,0,w,.8,0,w,0,-d,-w,.8,0,w,0,-d,-w,0,-d],3));geometry.computeVertexNormals();
    const roof=new THREE.Mesh(geometry,tileRoofMat);roof.position.set(x,height,z);roof.castShadow=true;roof.receiveShadow=true;roof.userData.walkZone='neighbor';scene.add(roof);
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
    box(scene,x,.55,wallFront,width+1.2,1.1,.35,0xb2b29a);
    box(scene,x,1.12,wallFront,width+1.35,.08,.45,0x797f6d);
    box(scene,x-width/2-.55,.55,z,.3,1.1,depth+2.6,0xb2b29a);
    label('기와집',x,height+1.4,z,1.7);
  });
  buildings.filter(b=>!b.tiled).forEach(({x,z,width:w,depth:d,height:h,color},i)=>{
    box(scene,x,h/2,z,w,h,d,color);box(scene,x,h,z,w+.25,.2,d+.25,[0x819a86,0x879b92,0xa5a592][i%3]);
    for(let yy=1.7;yy<h;yy+=2.5)for(let xx=x-w/2+.8;xx<x+w/2-.3;xx+=1.8){box(scene,xx,yy,z+d/2+.035,.65,1,.05,0x708882);box(scene,xx,yy,z-d/2-.035,.65,1,.05,0x708882);box(scene,xx,yy,z+d/2+.066,.58,.92,.012,0xffffff,windowGlowMat);}
    box(scene,x-w*.28,h+.5,z-d*.2,w*.32,1,d*.3,0xb9b7a2);
    if(i%3===0)box(scene,x,h+.25,z+d/2,w,.5,.12,0xb9bea6);
  });
  const swayLeaves:{group:THREE.Group;phase:number}[]=[];
  function plant(x:number,z:number,size=1){const pot=new THREE.Mesh(new THREE.CylinderGeometry(.27*size,.2*size,.5*size,12),mat(0xb67551));pot.position.set(x,15+.25*size,z);pot.castShadow=true;scene.add(pot);const sway=new THREE.Group();sway.position.set(x,15+.5*size,z);scene.add(sway);for(let i=0;i<5;i++){const a=i*2.4;ball(sway,Math.sin(a)*.15*size,(.15+i*.08)*size,Math.cos(a)*.15*size,.18*size,.26*size,.17*size,[0x66805b,0x829660,0x536f55][i%3]);}swayLeaves.push({group:sway,phase:x*.7+z});}
  plant(-4.5,2.8,1.3);plant(-4.5,1.7,.9);plant(3.8,-4.6,1.1);plant(4.5,-4.5,.7);
  for(let i=0;i<3;i++){const jar=new THREE.Mesh(new THREE.SphereGeometry(.34,12,10),mat(0x655b48));jar.scale.set(1,1.1,1);jar.position.set(-4.4+i*.8,15.34,-2.8);scene.add(jar);box(scene,-4.4+i*.8,15.66,-2.8,.55,.08,.55,0x514e3d);}
  // Wooden bench with grain and small legs.
  box(scene,2.5,15.03,1.1,2.4,.06,2.8,0xc0a576,woodMat);
  for(let z=0;z<2.4;z+=.25)box(scene,2.5,15.066,z,2.3,.015,.02,0x927d5b);
  for(const x of [1.45,3.55])for(const z of [.15,2.05])box(scene,x,14.99,z,.14,.1,.14,0x7d6244);
  // Water tank on the corner of the roof.
  {const tank=new THREE.Mesh(new THREE.CylinderGeometry(.46,.46,1.15,20),mat(0x7f9bb0));tank.position.set(4.35,15.62,3.55);tank.castShadow=true;tank.receiveShadow=true;scene.add(tank);const lid=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.08,20),mat(0x6d879b));lid.position.set(4.35,16.22,3.55);lid.castShadow=true;scene.add(lid);for(const y of [15.2,16.05]){const ring=new THREE.Mesh(new THREE.TorusGeometry(.465,.022,8,20),mat(0x5f7890));ring.rotation.x=Math.PI/2;ring.position.set(4.35,y,3.55);scene.add(ring);}for(const dx of [-.3,.3])for(const dz of [-.3,.3])box(scene,4.35+dx,15.04,3.55+dz,.07,.12,.07,palette.metal);}
  // Rooftop lamp post.
  {rod(scene,new THREE.Vector3(.8,15,.8),new THREE.Vector3(.8,17.2,.8),.04,palette.metal);rod(scene,new THREE.Vector3(.8,17.2,.8),new THREE.Vector3(.8,17.25,3.85),.03,palette.metal);const shade=new THREE.Mesh(new THREE.ConeGeometry(.22,.2,12,1,true),mat(0x40544c));shade.position.set(.8,17.12,3.85);scene.add(shade);const bulb=new THREE.Mesh(new THREE.SphereGeometry(.1,12,10),lampBulbMat);bulb.position.set(.8,17.02,3.85);scene.add(bulb);}
  // Small porch bulb above the rooftop room door.
  {const porch=new THREE.Mesh(new THREE.SphereGeometry(.07,10,8),lampBulbMat);porch.position.set(-1.4,17.16,-3.24);scene.add(porch);}
  for(const x of [-.2,3.2])rod(scene,new THREE.Vector3(x,15,-4.7),new THREE.Vector3(x,17.6,-4.7),.035,palette.metal);
  rod(scene,new THREE.Vector3(-.2,17.55,-4.7),new THREE.Vector3(3.2,17.55,-4.7),.012,palette.metal);
  const laundry:THREE.Mesh[]=[];
  for(let i=0;i<3;i++)laundry.push(box(scene,.35+i*.95,17,-4.7,.66,1,.035,[0xe8e5ce,0x9baea1,0xd1b28a][i]));
  const waterSurfaces:THREE.Mesh[]=[],waterGlints:THREE.Mesh[]=[];
  for(const resource of resources){const p=graph[resource.node],z=p.z+.6;
    const bowl=new THREE.Mesh(new THREE.CylinderGeometry(.32,.25,.13,20),mat(0xe3dac6));bowl.position.set(p.x,p.y+.07,z);scene.add(bowl);
    const contents=new THREE.Mesh(new THREE.CircleGeometry(.26,24),resource.kind==='water'?waterMat:mat(resource.kind==='food'?0x927151:0x8fafaa));contents.rotation.x=-Math.PI/2;contents.position.set(p.x,p.y+.14,z);scene.add(contents);
    if(resource.kind==='food')for(let i=0;i<7;i++)ball(scene,p.x+Math.sin(i*2.4)*.17,p.y+.15,z+Math.cos(i*2.4)*.17,.045,.025,.04,0x795635);
    if(resource.kind==='water'){waterSurfaces.push(contents);const glint=ball(scene,p.x-.08,p.y+.148,z-.05,.05,.006,.025,0xffffff,glintMat);glint.userData.baseX=p.x-.08;glint.userData.baseZ=z-.05;waterGlints.push(glint);}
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

  // Sunlit dust motes (day/sunset) and fireflies (night).
  function makePoints(count:number,rx:number,rz:number,cx:number,cz:number,yMin:number,yMax:number,seed:number){
    const r=rng(seed),pos=new Float32Array(count*3),base=new Float32Array(count*3),phase=new Float32Array(count);
    for(let i=0;i<count;i++){const x=cx+(r()-.5)*2*rx,y=yMin+r()*(yMax-yMin),z=cz+(r()-.5)*2*rz;pos[i*3]=base[i*3]=x;pos[i*3+1]=base[i*3+1]=y;pos[i*3+2]=base[i*3+2]=z;phase[i]=r()*Math.PI*2;}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(pos,3));return {geometry,pos,base,phase,count};
  }
  const dustData=makePoints(90,5.6,4.6,.5,-.5,15.2,17.8,71);
  const dustMat=new THREE.PointsMaterial({color:0xfff0c8,size:.05,sizeAttenuation:true,transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending,fog:false});extraMaterials.push(dustMat);
  const dust=new THREE.Points(dustData.geometry,dustMat);dust.raycast=()=>{};scene.add(dust);
  const fireflyData=makePoints(32,6.6,5.2,.5,-.5,15.15,17.1,83);
  const fireflyMat=new THREE.PointsMaterial({color:0xd8ff8a,size:.13,sizeAttenuation:true,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false});extraMaterials.push(fireflyMat);
  const fireflies=new THREE.Points(fireflyData.geometry,fireflyMat);fireflies.raycast=()=>{};fireflies.visible=false;scene.add(fireflies);

  // Two butterflies that wander over the rooftop and come closer when a cat is pouncing.
  type Butterfly={group:THREE.Group;left:THREE.Group;right:THREE.Group;phase:number;cx:number;cz:number;rx:number;rz:number;speed:number;pos:THREE.Vector3};
  const wingGeoR=new THREE.PlaneGeometry(.26,.2);wingGeoR.translate(.13,0,0);
  const wingGeoL=new THREE.PlaneGeometry(.26,.2);wingGeoL.translate(-.13,0,0);
  const butterflies:Butterfly[]=[];
  for(let i=0;i<2;i++){
    const color=[0xe8a24a,0x9fc6e8][i];const wm=new THREE.MeshStandardMaterial({color,roughness:.7,side:THREE.DoubleSide,emissive:color,emissiveIntensity:.22});extraMaterials.push(wm);
    const g=new THREE.Group();const left=new THREE.Group(),right=new THREE.Group();
    const lw=new THREE.Mesh(wingGeoL,wm),rw=new THREE.Mesh(wingGeoR,wm);lw.rotation.x=-Math.PI/2;rw.rotation.x=-Math.PI/2;left.add(lw);right.add(rw);g.add(left,right);
    const body=new THREE.Mesh(new THREE.CapsuleGeometry(.018,.14,4,6),mat(0x3c342c));body.rotation.x=Math.PI/2;g.add(body);
    g.traverse(o=>{o.raycast=()=>{};});scene.add(g);
    butterflies.push({group:g,left,right,phase:i*2.3+1.1,cx:i===0?.6:-1.2,cz:i===0?-.4:-2.2,rx:i===0?3.4:2.6,rz:i===0?2.6:2.1,speed:i===0?.9:1.15,pos:new THREE.Vector3(i===0?.6:1.2,16.1,-.4)});
    g.position.copy(butterflies[i].pos);
  }

  // Emotion speech-bubble sprites share cached textures per mood.
  const bubbleTextures=new Map<CatMood,THREE.Texture>();
  function bubbleTexture(mood:CatMood){let tex=bubbleTextures.get(mood);if(tex)return tex;const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d')!;ctx.clearRect(0,0,128,128);
    ctx.fillStyle='rgba(255,253,244,.95)';ctx.strokeStyle='rgba(64,84,66,.55)';ctx.lineWidth=5;ctx.beginPath();ctx.roundRect(14,10,100,84,40);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(52,91);ctx.lineTo(64,116);ctx.lineTo(78,91);ctx.closePath();ctx.fillStyle='rgba(255,253,244,.95)';ctx.fill();ctx.beginPath();ctx.moveTo(52,92);ctx.lineTo(64,116);ctx.lineTo(78,92);ctx.stroke();
    ctx.font='52px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(moodEmoji[mood],64,54);
    tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;bubbleTextures.set(mood,tex);extraTextures.push(tex);return tex;}

  function makeCat(id:CatId){
    const root=new THREE.Group(),body=new THREE.Group();root.add(body);scene.add(root);const black=id==='godori',fur=black?palette.black:0xc68b52,furMat=black?godoriFurMat:bidoriFurMat;
    // Bidori's broad orange shoulders and white bib follow the two surviving photos.
    const white=0xeee9dd;
    ball(body,0,.51,0,black?.27:.33,black?.29:.32,black?.5:.53,fur,furMat);
    ball(body,0,.54,.33,black?.25:.285,.3,.25,fur,furMat);
    if(!black){
      ball(body,0,.5,.49,.205,.265,.115,white);
      ball(body,-.045,.69,.47,.155,.16,.11,white);
      ball(body,0,.3,.19,.22,.09,.28,white);
    }
    const head=new THREE.Group();head.position.set(0,.84,.43);body.add(head);ball(head,0,0,0,.28,.25,.24,fur,furMat);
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
    for(const x of [-.17,.17]){const ear=new THREE.Mesh(new THREE.ConeGeometry(.13,black?.3:.25,3),mat(fur));ear.position.set(x,.23,-.015);ear.rotation.y=Math.PI;ear.rotation.z=x>0?-.15:.15;ear.castShadow=true;head.add(ear);const inner=new THREE.Mesh(new THREE.ConeGeometry(.085,black?.2:.165,3),mat(black?0xe6a79b:0xeab0a0));inner.position.set(x,.23,.045);inner.rotation.y=Math.PI;inner.rotation.z=x>0?-.15:.15;head.add(inner);}
    const eyes:THREE.Group[]=[];
    for(const x of [-.115,.115]){const eye=new THREE.Group();eye.position.set(x,.012,.21);head.add(eye);ball(eye,0,0,0,.057,.058,.023,0xc2c17a);ball(eye,0,0,.022,.014,.044,.009,0x182523);ball(eye,-.013,.018,.028,.011,.012,.008,0xffffff);ball(eye,.010,-.010,.026,.004,.004,.004,0xffffff);eyes.push(eye);}
    ball(head,0,-.073,.281,.035,.022,.019,black?0x94786f:0xa86b63);
    for(const side of [-1,1]){for(let i=0;i<3;i++)rod(head,new THREE.Vector3(side*.075,-.105,.27),new THREE.Vector3(side*.4,-.08-i*.035,.27),.0035,0xd1cfb9);rod(head,new THREE.Vector3(side*.06,.085,.24),new THREE.Vector3(side*.3,.14,.25),.003,0xd1cfb9);}
    const legs:THREE.Group[]=[];for(const x of [-.17,.17])for(const z of [-.29,.29]){const leg=new THREE.Group();leg.position.set(x,.44,z);body.add(leg);ball(leg,0,-.19,0,black?.09:.105,.22,.095,fur,black?furMat:undefined);if(!black&&z>0)ball(leg,0,-.285,.018,.106,.12,.098,white);ball(leg,0,-.36,.045,black?.1:.115,.07,.135,black?fur:white);legs.push(leg);}
    const tail=new THREE.Group();tail.position.set(0,.57,-.39);body.add(tail);
    if(black){rod(tail,new THREE.Vector3(0,0,0),new THREE.Vector3(0,.3,-.44),.065,fur,furMat);rod(tail,new THREE.Vector3(0,.3,-.44),new THREE.Vector3(.11,.44,-.49),.06,fur,furMat);rod(tail,new THREE.Vector3(.11,.44,-.49),new THREE.Vector3(.2,.5,-.56),.05,fur,furMat);ball(tail,.2,.5,-.56,.052,.052,.052,0x1c2322);}
    else{ball(tail,0,.015,-.08,.14,.145,.19,fur,bidoriFurMat);for(const z of [-.28,-.08,.12]){ball(body,0,.807-Math.abs(z)*.15,z,.2,.018,.038,0xb37b45);}for(const x of [-.312,.312])for(const z of [-.2,.02])ball(body,x,.55,z,.019,.115,.032,0xb37b45);}
    const bubbleMat=new THREE.SpriteMaterial({map:bubbleTexture('content'),transparent:true,depthTest:true});
    const bubble=new THREE.Sprite(bubbleMat);bubble.position.set(0,1.42,0);bubble.scale.set(.46,.46,1);root.add(bubble);
    return {root,body,head,tail,legs,eyes,bubble,bubbleMat,bubbleMood:'content' as CatMood};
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
  let timeMode:TimeMode='afternoon';
  const current=cloneTarget(timeTargets.afternoon);
  const bg=new THREE.Color(0xdde7d5);
  scene.background=bg;
  function applyLighting(dt:number,instant=false){
    const t=timeTargets[timeMode],k=instant?1:Math.min(1,dt*1.5);
    current.top.lerp(t.top,k);current.bottom.lerp(t.bottom,k);current.fog.lerp(t.fog,k);current.sun.lerp(t.sun,k);current.sunI+=(t.sunI-current.sunI)*k;current.sunPos.lerp(t.sunPos,k);current.hemiSky.lerp(t.hemiSky,k);current.hemiGround.lerp(t.hemiGround,k);current.hemiI+=(t.hemiI-current.hemiI)*k;current.exposure+=(t.exposure-current.exposure)*k;current.stars+=(t.stars-current.stars)*k;current.lamp+=(t.lamp-current.lamp)*k;current.window+=(t.window-current.window)*k;current.cloud.lerp(t.cloud,k);current.dust+=(t.dust-current.dust)*k;current.firefly+=(t.firefly-current.firefly)*k;current.exponent+=(t.exponent-current.exponent)*k;
    skyMat.uniforms.topColor.value.copy(current.top);skyMat.uniforms.bottomColor.value.copy(current.bottom);skyMat.uniforms.exponent.value=current.exponent;
    bg.copy(current.fog);if(scene.fog instanceof THREE.Fog)scene.fog.color.copy(current.fog);
    sun.color.copy(current.sun);sun.intensity=current.sunI;sun.position.copy(current.sunPos);
    hemi.color.copy(current.hemiSky);hemi.groundColor.copy(current.hemiGround);hemi.intensity=current.hemiI;
    renderer.toneMappingExposure=current.exposure;
    starMat.opacity=current.stars;stars.visible=current.stars>.02;
    moonMat.opacity=current.stars*.92;moon.visible=current.stars>.04;
    lampLight.intensity=current.lamp*30;porchLight.intensity=current.lamp*7;lampBulbMat.emissiveIntensity=.08+current.lamp*1.9;
    windowGlowMat.opacity=current.window*.92;
    cloudMat.color.copy(current.cloud);cloudMat.emissive.copy(current.cloud);
    dustMat.opacity=current.dust;dust.visible=current.dust>.02;
    if(current.firefly>.02){fireflyMat.opacity=current.firefly;}fireflies.visible=current.firefly>.02;
  }
  applyLighting(0,true);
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
  function feelingOf(id:CatId):CatFeeling{const c=sim.cats[id],mood:CatMood=c.mood&&moodLabels[c.mood]?c.mood:'content';return {mood,label:moodLabels[mood],reason:c.reason||''};}
  function snapshot():WorldSnapshot{return {cold:sim.memories.cold,doorWaiting:Object.values(sim.cats).some(c=>sim.memories.cats[c.id].mode==='exit-request'||sim.memories.cats[c.id].mode==='window'&&!c.route.length),outcomes:{godori:sim.outcomes.count('godori'),bidori:sim.outcomes.count('bidori')},journal:sim.journal.slice(-24).reverse(),lifeStorage,place:sim.presence==='inside'?'집 안에 있는 동안':sim.presence==='school'?'학교에 있는 동안':sim.player.position.y>14?'옥상에서 보내는 오후':sim.player.position.y>1?'다섯 층, 함께 오르는 길':'학교에서 돌아오는 길',godori:sim.cats.godori.status,bidori:sim.cats.bidori.status,message:sim.message,sitting:sim.sitting,presence:sim.presence,positions:{godori:{...sim.cats.godori.position},bidori:{...sim.cats.bidori.position},player:{...sim.player.position}},experience:{godori:sim.memory.count('godori'),bidori:sim.memory.count('bidori')},learning:{godori:sim.learning.count('godori'),bidori:sim.learning.count('bidori'),latest:{...sim.learning.latest},storage:storageNote},timeMode,feelings:{godori:feelingOf('godori'),bidori:feelingOf('bidori')}};}
  function moveObject(object:THREE.Object3D,a:Actor){object.position.set(a.position.x,a.position.y,a.position.z);let d=a.facing-object.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));object.rotation.y+=d*.12;}
  const catIds:CatId[]=['godori','bidori'];
  function animate(now:number){if(disposed)return;frame=requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.05);last=now;if(document.hidden)return;sim.tick(dt);const t=sim.time;
    saveAt-=dt;if(saveAt<=0){saveMemory();saveAt=15;}
    applyLighting(dt);
    moveObject(person,sim.player);person.visible=sim.presence==='outside'||sim.player.route.length>0;playerLabel.visible=person.visible;personBody.position.y=sim.sitting?-.55:0;humanLegs.forEach((leg,i)=>leg.rotation.x=sim.sitting?-1.25:sim.player.moving?Math.sin(t*8+i*Math.PI)*.4:0);playerLabel.position.copy(person.position).add(new THREE.Vector3(0,sim.sitting?1.9:2.5,0));
    humanArms.forEach((arm,i)=>{const offered=i===1&&t<handUntil&&!sim.player.moving;arm.rotation.x=offered?-.95:0;arm.position.z=offered?.18:0;});
    for(const id of catIds){const c=sim.cats[id],m=cats[id],mode=sim.memories.cats[id].mode;moveObject(m.root,c);m.root.visible=!['indoors','exit-request'].includes(mode);m.root.rotation.z=0;m.body.rotation.y=0;const gait=c.gait;
      m.body.position.y=c.moving?(id==='bidori'?Math.sin(gait)*.026+Math.sin(gait*.5)*.012:Math.sin(gait*2)*.017):Math.sin(t*2+gait)*.006;
      m.body.rotation.z=c.moving&&id==='bidori'?Math.sin(gait)*.025:0;
      m.legs.forEach((leg,i)=>leg.rotation.x=c.moving?Math.sin(gait+(i===0||i===3?0:Math.PI))*.48:0);
      m.head.rotation.set(0,c.moving?0:Math.sin(t*.7+gait)*.26,0);
      m.tail.rotation.z=Math.sin(t*1.5+gait)*.12;
      const eyeOpen=Math.sin(t*.62+(id==='godori'?0:1.9))<.994;
      m.eyes.forEach(e=>e.scale.y=eyeOpen?1:.08);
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
        if(c.micro==='doze'){m.body.scale.y=.62;m.head.rotation.x=.24;m.eyes.forEach(e=>e.scale.y=.08);m.legs.forEach(leg=>leg.rotation.x=-.7);}
        if(c.micro==='play'){m.body.position.y=Math.abs(Math.sin(t*4))*.13;m.head.rotation.x=-.15;m.legs[1].rotation.x=-.9;m.legs[3].rotation.x=-.5;m.body.rotation.y=Math.sin(t*18)*.1;m.tail.rotation.z=Math.sin(t*20)*.35;}
        if(c.consuming){m.head.rotation.x=.9+Math.sin(t*7)*.06;m.head.rotation.y=0;m.body.position.y=-.06;}
      }
      // Idle cats on the roof follow a nearby butterfly with their eyes and head.
      if(c.position.y>14.7&&!c.moving&&!c.lap&&!c.restInBox&&(c.micro==='none'||c.micro==='look')){
        let best:Butterfly|null=null,bestD=6.2;
        for(const bf of butterflies){const dd=(bf.pos.x-c.position.x)**2+(bf.pos.z-c.position.z)**2;if(dd<bestD){bestD=dd;best=bf;}}
        if(best){const ang=Math.atan2(best.pos.x-c.position.x,best.pos.z-c.position.z)-m.root.rotation.y;const rel=Math.atan2(Math.sin(ang),Math.cos(ang));m.head.rotation.y=THREE.MathUtils.clamp(rel,-.85,.85);m.head.rotation.x=-Math.atan2(best.pos.y-(c.position.y+1.05),Math.sqrt(bestD))*.75;}
      }
      const mood:CatMood=c.mood&&moodLabels[c.mood]?c.mood:'content';
      if(m.bubbleMood!==mood){m.bubbleMood=mood;m.bubbleMat.map=bubbleTexture(mood);m.bubbleMat.needsUpdate=true;}
      m.bubble.position.y=1.44+Math.sin(t*2.1+(id==='godori'?0:1.4))*.04;
    }
    for(const id of catIds){const m=cats[id],mode=sim.memories.cats[id].mode;
      if(mode==='rub'){const side=new THREE.Vector3(.38,0,Math.sin(t*2)*.22).applyAxisAngle(new THREE.Vector3(0,1,0),person.rotation.y);m.root.position.copy(person.position).add(side);m.root.rotation.y=person.rotation.y;m.body.rotation.z=-.18;m.head.rotation.z=-.12;}
      if(mode==='wrestle'){m.root.position.x+=id==='godori'?-.26:.26;m.root.position.y+=.25;m.root.rotation.z=Math.sin(t*3+(id==='godori'?0:Math.PI))*1.35;m.body.position.y=.04;m.legs.forEach((leg,i)=>leg.rotation.x=Math.sin(t*9+i)*.9);}
      if(mode==='window'&&!sim.cats[id].route.length){m.head.rotation.x=-.35;m.body.position.y+=Math.max(0,Math.sin(t*3))*.025;}
      if(mode==='greet'){const a=sim.cats.godori.position,b=sim.cats.bidori.position,mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2};let dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.05){dx=1;dz=0;len=1;}dx/=len;dz/=len;const side=id==='godori'?-.34:.34;m.root.position.lerp(new THREE.Vector3(mid.x+dx*side,mid.y,mid.z+dz*side),Math.min(1,dt*6));const o=sim.cats[id==='godori'?'bidori':'godori'].position;m.root.rotation.y=Math.atan2(o.x-m.root.position.x,o.z-m.root.position.z);m.head.rotation.x=.16+Math.sin(t*6)*.03;m.head.rotation.y=0;m.tail.rotation.z=Math.sin(t*6)*.3;}
      if(mode==='cuddle'){const a=sim.cats.godori.position,b=sim.cats.bidori.position,mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2};let dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.05){dx=1;dz=0;len=1;}dx/=len;dz/=len;const side=id==='godori'?-.38:.38;m.root.position.lerp(new THREE.Vector3(mid.x+dx*side,mid.y,mid.z+dz*side),Math.min(1,dt*6));m.body.scale.set(1.03,.62,.95);m.legs.forEach(leg=>leg.rotation.x=-.85);m.head.rotation.x=.12;m.eyes.forEach(e=>e.scale.y=.08);m.tail.rotation.x=.8;m.tail.rotation.z=Math.sin(t*1.6+(id==='godori'?0:1))* .18;}
    }
    // Living rooftop details.
    laundry.forEach((cloth,i)=>{cloth.rotation.x=Math.sin(t*.9+i*.7)*.12;cloth.rotation.z=Math.sin(t*1.3+i)*.05;});
    swayLeaves.forEach(({group,phase})=>{group.rotation.z=Math.sin(t*1.5+phase)*.055;group.rotation.x=Math.cos(t*1.1+phase*1.3)*.04;});
    waterSurfaces.forEach((m,i)=>{const s=1+Math.sin(t*2.2+i*1.7)*.03;m.scale.set(s,s,1);});
    waterGlints.forEach((m,i)=>{m.position.x=(m.userData.baseX as number)+Math.sin(t*1.7+i*2.1)*.07;m.position.z=(m.userData.baseZ as number)+Math.cos(t*1.3+i)*.05;});
    dust.rotation.y=t*.015;dust.position.y=Math.sin(t*.35)*.06;
    if(fireflies.visible){const pa=fireflyData.geometry.getAttribute('position') as THREE.BufferAttribute;for(let i=0;i<fireflyData.count;i++){const ph=fireflyData.phase[i];pa.setXYZ(i,fireflyData.base[i*3]+Math.sin(t*.6+ph)*.65,fireflyData.base[i*3+1]+Math.sin(t*1.1+ph*2)*.35,fireflyData.base[i*3+2]+Math.cos(t*.5+ph)*.65);}pa.needsUpdate=true;fireflyMat.opacity=current.firefly*(.72+.28*Math.sin(t*3.1));}
    clouds.forEach(({group,speed})=>{group.position.x+=speed*dt;if(group.position.x>195)group.position.x=-195;});
    butterflies.forEach((b,i)=>{
      let tx=b.cx+Math.sin(t*.35*b.speed+b.phase)*b.rx,tz=b.cz+Math.cos(t*.28*b.speed+b.phase*1.7)*b.rz,ty=15.6+Math.sin(t*.9+b.phase)*.35;
      for(const id of catIds){const c=sim.cats[id];if(c.micro==='play'&&c.status.includes('나비')&&c.position.y>14.5){tx=c.position.x+Math.cos(t*1.6+i)*.75;tz=c.position.z+Math.sin(t*1.6+i)*.75;ty=c.position.y+1.05+Math.abs(Math.sin(t*3))*.25;break;}}
      b.pos.x+=(tx-b.pos.x)*Math.min(1,dt*1.4);b.pos.y+=(ty-b.pos.y)*Math.min(1,dt*1.6);b.pos.z+=(tz-b.pos.z)*Math.min(1,dt*1.4);
      b.group.position.copy(b.pos);b.group.rotation.y=Math.atan2(tx-b.pos.x,tz-b.pos.z);
      const flap=Math.sin(t*20+i*1.7)*.95;b.left.rotation.z=flap;b.right.rotation.z=-flap;
    });
    skyGroup.position.copy(camera.position);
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
    setTimeMode(mode){if(!Object.hasOwn(timeTargets,mode))return;timeMode=mode;onUpdate(snapshot());},
    dispose(){window.removeEventListener('storage',onStorage);saveMemory();document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pagehide',saveMemory);disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.removeEventListener('start',stopFollowing);controls.dispose();renderer.domElement.removeEventListener('pointerdown',down);renderer.domElement.removeEventListener('pointerup',up);renderer.domElement.removeEventListener('pointermove',move);renderer.domElement.removeEventListener('pointercancel',cancel);scene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();if(o instanceof THREE.Sprite){o.material.map?.dispose();o.material.dispose();}});materials.forEach(m=>m.dispose());extraMaterials.forEach(m=>m.dispose());extraTextures.forEach(t=>t.dispose());starGeo.dispose();dustData.geometry.dispose();fireflyData.geometry.dispose();stoneTexture.dispose();stoneMaterial.dispose();blueGlass.dispose();(marker.material as THREE.Material).dispose();renderer.dispose();renderer.domElement.remove();lifecycle.abort();}
  };
  // Optional browser agent API, using the same actions as the visible controls.
  const lifecycle=new AbortController();
  const context=(document as unknown as {modelContext?:{registerTool:(tool:unknown,options:unknown)=>unknown}}).modelContext;
  if(context?.registerTool){try{Promise.resolve(context.registerTool({name:'call_rooftop_cat',description:'Call Godori or Bidori in the current local scene. Starts following; does not skip travel.',inputSchema:{type:'object',properties:{cat:{type:'string',enum:['godori','bidori']}},required:['cat'],additionalProperties:false},annotations:{readOnlyHint:false},execute(input:unknown){const id=(input as {cat?:string})?.cat;if(id!=='godori'&&id!=='bidori')throw new Error('cat must be godori or bidori');api.call(id);return snapshot();}},{signal:lifecycle.signal})).catch(()=>{});}catch{/* Optional API is unavailable in most browsers. */}}
  onUpdate(snapshot());return api;
}
