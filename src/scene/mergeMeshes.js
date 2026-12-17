import * as THREE from "three";
import { mergeBufferGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Joins all the still meshes inside a group into one mesh per material, so the
// graphics card gets a few big pieces instead of hundreds of small ones.
// Call it last: the originals are gone afterwards. Meshes in `keep` stay separate.
export function mergeMeshes(group, keep = []) {
  group.updateMatrixWorld(true);
  const toGroup = group.matrixWorld.clone().invert();

  const batches = new Map(); // same material and shadow settings -> meshes
  group.traverse((object) => {
    if (!object.isMesh || object.isInstancedMesh || keep.includes(object)) return;
    const key = `${object.material.uuid} ${object.castShadow} ${object.receiveShadow}`;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(object);
  });

  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const pieces = meshes.map((mesh) => {
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return geometry.applyMatrix4(toGroup.clone().multiply(mesh.matrixWorld));
    });
    const merged = new THREE.Mesh(mergeBufferGeometries(pieces), meshes[0].material);
    merged.castShadow = meshes[0].castShadow;
    merged.receiveShadow = meshes[0].receiveShadow;

    for (const mesh of meshes) {
      mesh.parent.remove(mesh);
      mesh.geometry.dispose();
    }
    for (const piece of pieces) piece.dispose();
    group.add(merged);
  }
}
