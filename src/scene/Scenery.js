import * as THREE from "three";
import { PALETTE, color } from "./palette.js";
import { toon } from "./toon.js";

// ==========================================
// SHARED TOOLS FOR OUTDOOR SCENERY
// ==========================================
//
// Yard.js and Park.js build on this: simple meshes, instanced copies, solid
// boxes, trees and bushes.

// Same "random" layout on every visit
const createRandom = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export class Scenery {
  constructor(scene, physics, seed) {
    this._physics = physics;
    this._random = createRandom(seed);
    this.group = new THREE.Group();
    this._target = this.group; // where _add and _solid put things, see _at
    scene.add(this.group);

    const y = PALETTE.yard;
    this._m = {
      stone: toon(y.stone),
      darkStone: toon(y.darkStone),
      wood: toon(PALETTE.house.wood),
      darkWood: toon(PALETTE.house.darkWood),
      leaf: toon(0xffffff), // each leaf ball brings its own colour
      flower: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      water: new THREE.MeshBasicMaterial({ color: color(y.water) }),
      flame: new THREE.MeshBasicMaterial({ color: color(PALETTE.house.glow), fog: false }),
    };
    this._leaves = []; // { x, y, z, size, colour }
    this._flowers = [];
  }

  _between(min, max) {
    return min + this._random() * (max - min);
  }

  // Runs build() with its own origin: [x, z] on the ground, turned around y
  _at(x, z, turn, build) {
    const spot = new THREE.Group();
    spot.position.set(x, 0, z);
    spot.rotation.y = turn;
    this.group.add(spot);
    spot.updateMatrixWorld(true);
    this._target = spot;
    build();
    this._target = this.group;
  }

  _add(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this._target.add(mesh);
    return mesh;
  }

  _box(material, [w, h, d], [x, y, z]) {
    return this._add(new THREE.BoxGeometry(w, h, d), material, x, y, z);
  }

  // blocksView: the camera comes in front of it instead of looking through
  _solid(size, [x, y, z], { turn = 0, blocksView = false } = {}) {
    const own = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    this._physics.addFixedBox({
      size,
      position: this._target.localToWorld(new THREE.Vector3(x, y, z)),
      quaternion: this._target.quaternion.clone().multiply(own),
      blocksView,
    });
  }

  // One mesh for many copies. Items: { x, y, z, size (number or [x, y, z]), turn, colour }
  _instance(geometry, material, items, castShadow) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    geometry.computeBoundingSphere();
    const dummy = new THREE.Object3D();
    items.forEach((item, i) => {
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(0, item.turn ?? 0, 0);
      const size = Array.isArray(item.size) ? item.size : [item.size, item.size, item.size];
      dummy.scale.set(...size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color(item.colour));
    });
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    // Three.js would only measure one copy; measure them all, so it can skip
    // drawing this when it's off screen
    const reach = Math.max(...items.flatMap(({ size }) => size)) * geometry.boundingSphere.radius;
    const points = items.map(({ x, y, z }) => new THREE.Vector3(x, y, z));
    geometry.boundingSphere.setFromPoints(points);
    geometry.boundingSphere.radius += reach;
    mesh.frustumCulled = true;
    this.group.add(mesh);
    return mesh;
  }

  // A pool of warm light on the ground at each [x, z] (cheaper than real lights)
  _lightPools(spots, size, y) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, "rgba(255, 112, 26, 0.5)");
    glow.addColorStop(1, "rgba(255, 112, 26, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
    const material = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pool = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
    this._instance(pool, material, spots.map(([x, z]) => ({ x, y, z, size: 1, colour: 0xffffff })), false);
  }

  // ---------- trees and bushes ----------

  // shades: leaf colours from underside to top
  _buildTree({ x, z, size, shades = PALETTE.yard.leaves }) {
    const trunk = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1.4, 8, 0.6),
      new THREE.Vector3(0.2, 16, -0.6),
      new THREE.Vector3(1.8, 25, 0),
    ]);
    const bark = this._m.darkWood;
    const parts = [
      this._add(new THREE.TubeGeometry(trunk, 12, 1.9, 9), bark, x, 0, z),
      this._add(new THREE.CylinderGeometry(1.9, 3.1, 3, 9), bark, x, 1.5 * size, z),
    ];
    // Two branches
    for (const [dx, dy, dz] of [[9, 25, 3], [-8, 24, -3]]) {
      const branch = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.4, 13, 0),
        new THREE.Vector3(dx * 0.55, 18, dz * 0.5),
        new THREE.Vector3(dx, dy, dz),
      ]);
      parts.push(this._add(new THREE.TubeGeometry(branch, 8, 0.95, 7), bark, x, 0, z));
    }
    for (const part of parts) part.scale.setScalar(size);

    // Round clumps of leaves, darker underneath
    const clumps = [
      [0, 32, 0, 10], [10, 28, 3, 7.5], [-9, 28, -3, 8], [3, 27, -9, 7],
      [-3, 28, 9, 7.2], [6, 37, -2, 6.5], [-6, 37, 2, 6], [0, 24, 0, 6.5],
    ];
    for (const [dx, dy, dz, r] of clumps) {
      this._leaves.push({
        x: x + dx * size,
        y: dy * size,
        z: z + dz * size,
        size: [r * size, r * 0.82 * size, r * size],
        colour: dy < 27.5 ? shades[0] : dy > 35 ? shades[2] : shades[1],
      });
    }
    this._solid([4.2 * size, 20, 4.2 * size], [x, 10, z]);
  }

  _buildBush(x, z, size) {
    const shades = PALETTE.yard.leaves;
    const balls = [[0, 2.4, 0, 3.4], [2.9, 1.8, 0.8, 2.4], [-2.8, 1.9, -0.4, 2.6], [0.4, 1.7, 2.6, 2.2]];
    balls.forEach(([dx, dy, dz, r], i) => {
      this._leaves.push({
        x: x + dx * size,
        y: dy * size,
        z: z + dz * size,
        size: [r * size, r * 0.85 * size, r * size],
        colour: shades[i % 2 ? 1 : 2],
      });
      // Flowers sit on the surface, on the upper half
      for (let n = 0; n < 4; n++) {
        const a = this._between(0, Math.PI * 2);
        const up = this._between(0.15, 0.95);
        const out = Math.sqrt(1 - up * up);
        this._flowers.push({
          x: x + (dx + Math.sin(a) * out * r) * size,
          y: (dy + up * r * 0.85) * size,
          z: z + (dz + Math.cos(a) * out * r) * size,
          size: 0.4 * size,
          colour: PALETTE.yard.flowers[n % PALETTE.yard.flowers.length],
        });
      }
    });
  }

  // Grass, 1 unit tall
  _tuft() {
    // A tuft: five thin blades leaning outwards
    const points = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      const height = 1 - (i % 3) * 0.2;
      points.push(
        new THREE.Vector3(dx * 0.15 - dz * 0.13, 0, dz * 0.15 + dx * 0.13),
        new THREE.Vector3(dx * 0.15 + dz * 0.13, 0, dz * 0.15 - dx * 0.13),
        new THREE.Vector3(dx * 0.55, height, dz * 0.55)
      );
    }
    const tuft = new THREE.BufferGeometry().setFromPoints(points);
    // Light every blade from above, so they don't flicker between bands
    tuft.setAttribute("normal", new THREE.Float32BufferAttribute(points.flatMap(() => [0, 1, 0]), 3));
    return tuft;
  }

  // Call once, after the last tree and bush
  _plantAll() {
    this._instance(new THREE.SphereGeometry(1, 14, 9), this._m.leaf, this._leaves, true);
    this._instance(new THREE.IcosahedronGeometry(1, 0), this._m.flower, this._flowers, false);
  }
}
