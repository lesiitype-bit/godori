import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Only direct, static boxes are eligible. Spatial buckets retain useful frustum culling.
export function batchStaticBoxes(scene:THREE.Scene,exclude:Set<THREE.Object3D>=new Set()){
  const buckets=new Map<string,THREE.Mesh<THREE.BufferGeometry,THREE.Material>[]>();
  for(const object of scene.children){
    if(!(object instanceof THREE.Mesh)||object instanceof THREE.InstancedMesh||exclude.has(object)||!object.visible||object.geometry.type!=='BoxGeometry'||Array.isArray(object.material))continue;
    const key=[object.material.uuid,object.userData.walkZone??'',object.castShadow,object.receiveShadow,Math.floor(object.position.x/32),Math.floor(object.position.z/32)].join('|');
    const group=buckets.get(key)??[];group.push(object);buckets.set(key,group);
  }
  let removed=0,created=0;
  for(const objects of buckets.values()){
    if(objects.length<3)continue;
    const geometries=objects.map(o=>{o.updateMatrix();return o.geometry.clone().applyMatrix4(o.matrix);});
    const geometry=mergeGeometries(geometries);geometries.forEach(g=>g.dispose());if(!geometry)continue;
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const first=objects[0],mesh=new THREE.Mesh(geometry,first.material);mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;mesh.userData={...first.userData};mesh.name='static-neighborhood-batch';scene.add(mesh);
    for(const o of objects){scene.remove(o);o.geometry.dispose();}removed+=objects.length;created++;
  }
  return {removed,created,savedMeshSubmissions:removed-created};
}
