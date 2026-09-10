import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {batchStaticBoxes} from '../lib/static-geometry.ts';
test('static batches preserve bounds and raycast walk zones while animated boxes remain independent',()=>{
  const scene=new THREE.Scene(),material=new THREE.MeshBasicMaterial(),excluded=new Set();let expectedVertices=0;
  for(let i=0;i<12;i++){const mesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),material);mesh.position.set(i*2,0,0);mesh.rotation.y=i*.1;mesh.userData.walkZone=i<6?'street':'roof';scene.add(mesh);expectedVertices+=24;if(i===4)excluded.add(mesh);}
  scene.updateMatrixWorld(true);const before=new THREE.Box3().setFromObject(scene),result=batchStaticBoxes(scene,excluded);scene.updateMatrixWorld(true);const after=new THREE.Box3().setFromObject(scene);
  assert.equal(result.removed,11);assert.equal(result.created,2);assert.ok(before.min.distanceTo(after.min)<1e-5);assert.ok(before.max.distanceTo(after.max)<1e-5);assert.ok(scene.children.includes([...excluded][0]));
  assert.equal(scene.children.reduce((n,m)=>n+m.geometry.attributes.position.count,0),expectedVertices);
  for(const [x,zone] of [[0,'street'],[20,'roof']]){const ray=new THREE.Raycaster(new THREE.Vector3(x,10,0),new THREE.Vector3(0,-1,0));assert.equal(ray.intersectObjects(scene.children)[0].object.userData.walkZone,zone);}
});
test('batching keeps distant spatial cells separate for culling',()=>{
  const scene=new THREE.Scene(),material=new THREE.MeshBasicMaterial();for(let i=0;i<1000;i++){const m=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),material);m.position.set(i%50,0,Math.floor(i/50));scene.add(m);}const result=batchStaticBoxes(scene);assert.equal(result.removed,1000);assert.equal(result.created,2);assert.equal(scene.children.length,2);
});
