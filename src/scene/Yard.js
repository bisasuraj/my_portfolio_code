import * as THREE from "three";
import { PALETTE, color } from "./palette.js";
import { toon } from "./toon.js";
import { Scenery } from "./Scenery.js";
import { isInPark } from "./Park.js";

// ==========================================
// THE YARD AROUND THE HOUSE
// ==========================================
//
// World coordinates: she starts at [0, 0] facing +z, and the house stands
// around z = 165–215. On screen, +x is to the left.
// Repeated things (stones, leaves, grass) are instanced: one draw call each.

const PATH = { from: 88, to: 130 }; // name letters -> muggu
const LAMPS = [[11, 162.5], [-11, 162.5]]; // clay lamps either side of the door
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

export class Yard extends Scenery {
  constructor(scene, physics) {
    super(scene, physics, 2024);
    this._time = 0;
    this._m.rope = toon(PALETTE.yard.rope);
    this._m.grass = toon(0xffffff, { side: THREE.DoubleSide });

    this._buildPath();
    this._buildOilLamps();
    this._buildWell();
    for (const tree of TREES) this._buildTree(tree);
    for (const bush of BUSHES) this._buildBush(...bush);
    this._plantAll();
    this._buildGrass();
    this._buildFireflies();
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

  // Little clay lamps (diyas)
  _buildOilLamps() {
    const spots = LAMPS;
    const bowl = new THREE.LatheGeometry(
      [[0, 0], [0.7, 0], [1.3, 0.5], [1.5, 1], [1.2, 0.95], [0, 0.6]].map(([r, y]) => new THREE.Vector2(r, y)),
      14
    );
    const copies = (y, colour) => spots.map(([x, z]) => ({ x, y, z, size: 1, colour }));
    this._instance(bowl, toon(0xffffff), copies(0.12, PALETTE.house.clay), false);
    this._flameSpots = spots;
    this._flames = this._instance(new THREE.SphereGeometry(0.38, 8, 8), this._m.flame, copies(1.7, 0xffffff), false);

    this._lightPools(spots, 11, 0.3);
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
    if (Math.hypot(x - WELL.x, z - WELL.z) < 9) return false;
    if (Math.abs(x) < 40 && z > 36 && z < 80) return false;
    if (isInPark(x, z)) return false;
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
