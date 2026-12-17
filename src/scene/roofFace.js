import * as THREE from "three";

// One flat roof face. Corners go: eave left, eave right, top right, top left
// (seen from outside). Tiles always run straight down the slope.
export function roofFace(corners) {
  const [a, b, c, d] = corners.map((p) => new THREE.Vector3(...p));
  const along = b.clone().sub(a).normalize();
  const normal = along.clone().cross(d.clone().sub(a)).normalize();
  const up = normal.clone().cross(along);
  const tileSize = 20; // one texture repeat (8 tiles) in units

  const points = [a, b, c, a, c, d];
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const uv = points.flatMap((p) => {
    const from = p.clone().sub(a);
    return [from.dot(along) / tileSize, from.dot(up) / tileSize];
  });
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}
