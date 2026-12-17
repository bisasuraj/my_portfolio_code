import * as THREE from "three";
import { PALETTE, color } from "./palette.js";
import { toon } from "./toon.js";

// ==========================================
// THE YARD AROUND THE HOUSE
// ==========================================
//
// World coordinates: she starts at [0, 0] facing +z, and the house stands
// around z = 165–215. On screen, +x is to the left.
// Repeated things (stones, leaves, grass) are instanced: one draw call each.

const PATH = { from: 88, to: 113 }; // name letters -> muggu
const MUGGU = { z: 130, radius: 15 };
const WELL = { x: -56, z: 146 };
const TREES = [
  { x: 60, z: 176, size: 1.25 },
  { x: -64, z: 206, size: 1.05 },
  { x: 92, z: 134, size: 0.8 },
];
const BUSHES = [
  [39, 160, 1], [42, 168, 0.75], [-39, 168, 0.95], [-41, 177, 0.7],
  [-37, 160, 0.65], [-67, 156, 0.8], [71, 186, 0.9], [53, 92, 0.7], [66, 80, 0.55],
];
const GRASS = { count: 900, radius: 150, centre: [0, 95] };
const FIREFLIES = 36;

// Same "random" layout on every visit
const createRandom = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export class Yard {
  constructor(scene, physics) {
    this._physics = physics;
    this._random = createRandom(2024);
    this._time = 0;
    this.group = new THREE.Group();
    scene.add(this.group);

    const y = PALETTE.yard;
    this._m = {
      stone: toon(y.stone),
      darkStone: toon(y.darkStone),
      wood: toon(PALETTE.house.wood),
      darkWood: toon(PALETTE.house.darkWood),
      rope: toon(y.rope),
      leaf: toon(0xffffff), // each leaf ball brings its own colour
      grass: toon(0xffffff, { side: THREE.DoubleSide }),
      flower: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      water: new THREE.MeshBasicMaterial({ color: color(y.water) }),
      flame: new THREE.MeshBasicMaterial({ color: color(PALETTE.house.glow), fog: false }),
    };
    this._leaves = []; // { x, y, z, size, colour }
    this._flowers = [];

    this._buildPath();
    this._buildOilLamps();
    this._buildWell();
    for (const tree of TREES) this._buildTree(tree);
    for (const bush of BUSHES) this._buildBush(...bush);
    this._instance(new THREE.SphereGeometry(1, 18, 12), this._m.leaf, this._leaves, true);
    this._instance(new THREE.IcosahedronGeometry(1, 0), this._m.flower, this._flowers, false);
    this._buildGrass();
    this._buildFireflies();
  }

  _between(min, max) {
    return min + this._random() * (max - min);
  }

  _add(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  _solid(size, [x, y, z]) {
    this._physics.addFixedBox({
      size,
      position: new THREE.Vector3(x, y, z),
      quaternion: new THREE.Quaternion(),
      blocksView: false,
    });
  }

  // One mesh for many copies. Items: { x, y, z, size (number or [x, y, z]), turn, colour }
  _instance(geometry, material, items, castShadow) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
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
    mesh.frustumCulled = false; // its bounds only cover one copy
    this.group.add(mesh);
    return mesh;
  }

  // ---------- path and lamps ----------

  _buildPath() {
    const stones = [];
    for (let z = PATH.from; z <= PATH.to; z += 4.6) {
      for (const side of [-1, 1]) {
        stones.push({
          x: side * 3 + this._between(-0.7, 0.7),
          y: 0.1,
          z: z + side * 1.1 + this._between(-0.5, 0.5),
          size: [this._between(2.2, 2.9), 1, this._between(1.7, 2.2)],
          turn: this._between(-0.4, 0.4),
          colour: this._random() < 0.5 ? PALETTE.yard.stone : PALETTE.yard.darkStone,
        });
      }
    }
    this._instance(new THREE.CylinderGeometry(1, 1.06, 0.3, 9), toon(0xffffff), stones, false);
  }

  // Little clay lamps (diyas) along the path and round the muggu
  _buildOilLamps() {
    const spots = [];
    for (let z = PATH.from + 1; z <= PATH.to - 4; z += 10) spots.push([8, z], [-8, z]);
    for (const angle of [50, 90, 130, 230, 270, 310]) {
      const a = THREE.MathUtils.degToRad(angle);
      spots.push([Math.sin(a) * (MUGGU.radius + 4), MUGGU.z - Math.cos(a) * (MUGGU.radius + 4)]);
    }

    const bowl = new THREE.LatheGeometry(
      [[0, 0], [0.7, 0], [1.3, 0.5], [1.5, 1], [1.2, 0.95], [0, 0.6]].map(([r, y]) => new THREE.Vector2(r, y)),
      14
    );
    const copies = (y, colour) => spots.map(([x, z]) => ({ x, y, z, size: 1, colour }));
    this._instance(bowl, toon(0xffffff), copies(0.05, PALETTE.house.clay), false);
    this._flameSpots = spots;
    this._flames = this._instance(new THREE.SphereGeometry(0.38, 8, 8), this._m.flame, copies(1.7, 0xffffff), false);

    // A pool of light on the ground round each lamp (cheaper than real lights)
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
    const pool = new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2);
    this._instance(pool, material, copies(0.3, 0xffffff), false);
  }

  // ---------- well ----------

  _buildWell() {
    const { x, z } = WELL;
    const m = this._m;
    const round = 20;

    // Two rows of stone blocks in a ring
    const blocks = [];
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 14; i++) {
        const a = ((i + (row % 2) / 2) / 14) * Math.PI * 2;
        blocks.push({
          x: x + Math.sin(a) * 6.2,
          y: 1.1 + row * 2,
          z: z + Math.cos(a) * 6.2,
          size: [2.65, 1.9, 1.7],
          turn: a,
          colour: (i * 3 + row) % 4 ? PALETTE.yard.stone : PALETTE.yard.darkStone,
        });
      }
    }
    this._instance(new THREE.BoxGeometry(1, 1, 1), toon(0xffffff), blocks, true);
    this._add(new THREE.CylinderGeometry(5.5, 5.5, 0.2, round), m.water, x, 3.6, z).castShadow = false;
    const rim = this._add(new THREE.TorusGeometry(6.2, 0.95, 8, 28), m.darkStone, x, 6.4, z);
    rim.rotation.x = Math.PI / 2;
    rim.scale.z = 0.6;

    // Posts, beam, pulley, rope and bucket
    for (const side of [-1, 1]) {
      this._add(new THREE.CylinderGeometry(0.6, 0.75, 17, 10), m.wood, x + side * 7.4, 8.5, z);
    }
    const beam = this._add(new THREE.CylinderGeometry(0.6, 0.6, 18.5, 10), m.darkWood, x, 16.2, z);
    beam.rotation.z = Math.PI / 2;
    const pulley = this._add(new THREE.TorusGeometry(1.1, 0.35, 8, 18), m.darkWood, x, 14.6, z);
    pulley.rotation.y = Math.PI / 2;
    this._add(new THREE.CylinderGeometry(0.13, 0.13, 5.4, 6), m.rope, x, 11, z);
    this._add(new THREE.CylinderGeometry(1.6, 1.2, 2.5, 14), m.wood, x, 7.4, z);
    for (const y of [6.8, 8.1]) {
      const band = this._add(new THREE.TorusGeometry(y > 7 ? 1.55 : 1.32, 0.13, 6, 18), m.darkStone, x, y, z);
      band.rotation.x = Math.PI / 2;
    }

    this._solid([13, 14, 13], [x, 7, z]);
    this._solid([17, 14, 2], [x, 7, z]);
  }

  // ---------- trees and bushes ----------

  _buildTree({ x, z, size }) {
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
    const shades = PALETTE.yard.leaves;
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

  // ---------- grass ----------

  _buildGrass() {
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

    const tufts = [];
    while (tufts.length < GRASS.count) {
      // Grows in patches: pick a spot, then scatter tufts round it
      const a = this._between(0, Math.PI * 2);
      const r = Math.sqrt(this._random()) * GRASS.radius;
      const [px, pz] = [GRASS.centre[0] + Math.sin(a) * r, GRASS.centre[1] + Math.cos(a) * r];
      for (let i = 0; i < 9; i++) {
        const x = px + this._between(-6, 6);
        const z = pz + this._between(-6, 6);
        if (!this._canGrow(x, z)) continue;
        const height = this._between(1.3, 2.8);
        tufts.push({
          x, y: 0, z,
          size: [height * 0.9, height, height * 0.9],
          turn: this._between(0, Math.PI),
          colour: PALETTE.yard.grass[i % PALETTE.yard.grass.length],
        });
      }
    }
    this._instance(tuft, this._m.grass, tufts, false);
  }

  // Keeps grass off the house, path, muggu, well and the name letters
  _canGrow(x, z) {
    if (Math.abs(x) < 38 && z > 146 && z < 219) return false;
    if (Math.abs(x) < 11 && z > 84 && z < 150) return false;
    if (Math.hypot(x, z - MUGGU.z) < MUGGU.radius + 6) return false;
    if (Math.hypot(x - WELL.x, z - WELL.z) < 9) return false;
    if (Math.abs(x) < 40 && z > 36 && z < 80) return false;
    return Math.hypot(x, z) > 9; // where she starts
  }

  // ---------- fireflies ----------

  _buildFireflies() {
    this._flies = Array.from({ length: FIREFLIES }, () => ({
      x: this._between(-85, 100),
      y: this._between(4, 20),
      z: this._between(92, 212),
      phase: this._between(0, Math.PI * 2),
      speed: this._between(0.25, 0.6),
    })).filter(({ x, z }) => !(Math.abs(x) < 40 && z > 142)); // not through the house

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d");
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "rgba(236, 255, 150, 1)");
    glow.addColorStop(0.25, "rgba(170, 235, 50, 0.7)");
    glow.addColorStop(1, "rgba(120, 200, 30, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(this._flies.length * 3), 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(this._flies.length * 3), 3));
    this._flyPoints = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(canvas),
        size: 2.2,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    this._flyPoints.frustumCulled = false;
    this.group.add(this._flyPoints);
    this.update(0);
  }

  // Call once a frame: fireflies drift and blink, lamp flames flicker
  update(dt) {
    this._time += dt;
    const t = this._time;
    const { position, color: tint } = this._flyPoints.geometry.attributes;
    this._flies.forEach(({ x, y, z, phase, speed }, i) => {
      const a = t * speed + phase;
      position.setXYZ(i, x + Math.sin(a) * 6, y + Math.sin(a * 1.7) * 2, z + Math.cos(a * 0.8) * 6);
      const light = Math.max(0, Math.sin(t * speed * 4 + phase * 3)) ** 0.6;
      tint.setXYZ(i, light, light, light);
    });
    position.needsUpdate = tint.needsUpdate = true;

    const matrix = new THREE.Matrix4();
    this._flameSpots.forEach(([x, z], i) => {
      const flicker = Math.sin(t * 9 + i * 2) * 0.12 + Math.sin(t * 23 + i) * 0.08;
      matrix.makeScale(1 - flicker * 0.4, 1.7 + flicker, 1 - flicker * 0.4).setPosition(x, 1.7, z);
      this._flames.setMatrixAt(i, matrix);
    });
    this._flames.instanceMatrix.needsUpdate = true;
  }
}
