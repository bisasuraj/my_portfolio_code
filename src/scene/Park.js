import * as THREE from "three";
import { PALETTE, color } from "./palette.js";
import { toon } from "./toon.js";
import { Scenery } from "./Scenery.js";
import { mergeMeshes } from "./mergeMeshes.js";

// ==========================================
// THE PARK
// ==========================================
//
// A round lawn to the right of the start: a gate, a loop path round a lotus
// pond, benches, trees and four empty boards.
// Angles are in degrees round the middle of the park, with 0 at the gate.

const CENTRE = { x: -165, z: 45 };
const RADIUS = { pond: 19, pathInner: 34, pathOuter: 45, boards: 55, lawn: 72 };
const START = { x: -16, z: 7 }; // where the stepping stones begin
const GATE_ANGLE = Math.atan2(START.x - CENTRE.x, START.z - CENTRE.z);
const GATE_HALF_WIDTH = 9;

const BOARDS = [58, 138, -138, -58];
const BENCHES = [98, -98];
const LANTERNS = [32, -32, 118, -118];
const TREES = [
  { angle: 98, radius: 66, size: 0.95 },
  { angle: 180, radius: 64, size: 1.25 },
  { angle: -98, radius: 66, size: 1.05 },
  { angle: 30, radius: 64, size: 0.7 },
];
const BUSH_EVERY = 15; // degrees, round the edge

const place = (degrees, radius) => {
  const a = GATE_ANGLE + THREE.MathUtils.degToRad(degrees);
  return { x: CENTRE.x + Math.sin(a) * radius, z: CENTRE.z + Math.cos(a) * radius, facing: a + Math.PI };
};

const GATE = place(0, RADIUS.lawn);

// True on the lawn or the stepping stones (the yard's grass keeps off both)
export const isInPark = (x, z) => {
  if (Math.hypot(x - CENTRE.x, z - CENTRE.z) < RADIUS.lawn + 4) return true;
  const path = new THREE.Line3(new THREE.Vector3(START.x, 0, START.z), new THREE.Vector3(GATE.x, 0, GATE.z));
  const point = new THREE.Vector3(x, 0, z);
  return path.closestPointToPoint(point, true, new THREE.Vector3()).distanceTo(point) < 8;
};

export class Park extends Scenery {
  // tiles: the house's roof material, so the little roofs match it
  constructor(scene, physics, tiles) {
    super(scene, physics, 77);
    const p = PALETTE.park;
    Object.assign(this._m, {
      tiles,
      ridge: toon(PALETTE.house.ridge),
      brass: toon(PALETTE.house.brass),
      board: toon(p.board, { emissive: color(p.board).multiplyScalar(0.22) }), // glows a little, to read at night
      lotus: toon(p.lotus, { side: THREE.DoubleSide }),
      lotusLeaf: toon(p.lotusLeaf, { side: THREE.DoubleSide }),
    });

    this._buildGround();
    this._buildSteppingStones();
    this._buildGate();
    this._buildPond();
    for (const angle of BOARDS) this._buildBoard(place(angle, RADIUS.boards));
    for (const angle of BENCHES) this._buildBench(place(angle, RADIUS.pathOuter + 4));
    this._buildLanterns();
    for (const { angle, radius, size } of TREES) this._buildTree({ ...place(angle, radius), size });
    for (let angle = BUSH_EVERY; angle <= 360 - BUSH_EVERY; angle += BUSH_EVERY) {
      const { x, z } = place(angle, RADIUS.lawn - 1);
      this._buildBush(x, z, this._between(0.75, 1.05));
    }
    this._plantAll();
    mergeMeshes(this.group);
  }

  // ---------- ground ----------

  // Flat shapes just above the ground; `layer` decides which one is on top
  _flat(geometry, hex, layer) {
    const material = toon(hex, {
      depthWrite: false, // drawn in layer order instead, so nothing flickers
      polygonOffset: true,
      polygonOffsetFactor: -layer,
      polygonOffsetUnits: -layer * 4,
    });
    const mesh = this._add(geometry.rotateX(-Math.PI / 2), material, CENTRE.x, 0.05 * layer, CENTRE.z);
    mesh.castShadow = false;
    mesh.renderOrder = layer;
  }

  _buildGround() {
    const p = PALETTE.park;
    const { pathInner, pathOuter, lawn } = RADIUS;
    this._flat(new THREE.CircleGeometry(lawn, 72), p.lawn, 1);
    this._flat(new THREE.RingGeometry(pathInner - 0.9, pathOuter + 0.9, 72), p.pathEdge, 2);
    this._flat(new THREE.RingGeometry(pathInner, pathOuter, 72), p.path, 3);

    // Short straight piece from the gate to the loop
    const length = lawn - pathOuter + 3;
    for (const [width, hex, layer] of [[12.8, p.pathEdge, 2], [11, p.path, 3]]) {
      const strip = new THREE.PlaneGeometry(width, length).translate(0, -(pathOuter - 2 + length / 2), 0);
      this._flat(strip.rotateZ(GATE_ANGLE), hex, layer);
    }
  }

  _buildSteppingStones() {
    const stones = [];
    const length = Math.hypot(GATE.x - START.x, GATE.z - START.z);
    const [dx, dz] = [(GATE.x - START.x) / length, (GATE.z - START.z) / length];
    for (let d = 0; d < length - 2; d += 4.8) {
      for (const side of [-1, 1]) {
        const along = d + side * 1.1 + this._between(-0.5, 0.5);
        const across = side * 3 + this._between(-0.7, 0.7);
        stones.push({
          x: START.x + dx * along - dz * across,
          y: 0.1,
          z: START.z + dz * along + dx * across,
          size: [this._between(2.2, 2.9), 1, this._between(1.8, 2.4)],
          turn: this._between(0, Math.PI),
          colour: this._random() < 0.5 ? PALETTE.yard.stone : PALETTE.yard.darkStone,
        });
      }
    }
    this._instance(new THREE.CylinderGeometry(1, 1.06, 0.3, 9), toon(0xffffff), stones, false);
  }

  // ---------- gate and boards ----------

  // A small two-sided tiled roof along x, with its ridge at height y
  _tiledRoof(width, y, depth) {
    const slope = 0.62; // radians
    const length = depth / Math.cos(slope);
    for (const side of [-1, 1]) {
      const geometry = new THREE.BoxGeometry(width, 0.5, length);
      // Same tile size as the house: the texture repeats every 20 units
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (width / 20), uv.getY(i) * (length / 20));
      const roof = this._add(geometry, this._m.tiles, 0, y - (Math.sin(slope) * length) / 2, (side * depth) / 2);
      roof.rotation.x = side * slope;
    }
    const ridge = this._add(new THREE.CylinderGeometry(0.55, 0.55, width + 0.8, 8), this._m.ridge, 0, y + 0.3, 0);
    ridge.rotation.z = Math.PI / 2;
  }

  _buildGate() {
    const m = this._m;
    this._at(GATE.x, GATE.z, GATE.facing, () => {
      for (const side of [-1, 1]) {
        const x = side * (GATE_HALF_WIDTH + 1);
        this._box(m.darkStone, [4, 4, 4], [x, 2, 0]);
        this._add(new THREE.CylinderGeometry(1.1, 1.3, 20, 14), m.wood, x, 13, 0);
        this._box(m.darkWood, [3.4, 1.2, 3.4], [x, 22.4, 0]);
        this._add(new THREE.TorusGeometry(1.35, 0.3, 8, 14), m.brass, x, 5.4, 0).rotation.x = Math.PI / 2;
        this._solid([4, 22, 4], [x, 11, 0]);
      }
      this._box(m.darkWood, [26, 1.6, 2], [0, 23.4, 0]);
      this._box(m.wood, [18, 1, 1.4], [0, 20.4, 0]);
      for (const x of [-6, -2, 2, 6]) this._box(m.wood, [0.8, 2.4, 0.8], [x, 21.8, 0]);
      this._tiledRoof(29, 29, 5.5);
      this._solid([30, 10, 11], [0, 25, 0], { blocksView: true });
    });
  }

  _buildBoard({ x, z, facing }) {
    const m = this._m;
    this._at(x, z, facing, () => {
      for (const side of [-1, 1]) {
        this._box(m.darkWood, [1.5, 20, 1.5], [side * 11.6, 10, 0]);
        this._box(m.darkStone, [3, 1.6, 3], [side * 11.6, 0.8, 0]);
      }
      for (const y of [5.4, 18.4]) this._box(m.darkWood, [23, 1.1, 1.4], [0, y, 0]);
      this._box(m.wood, [22, 12.4, 0.7], [0, 11.9, -0.1]);
      this._box(m.board, [20, 10.8, 0.3], [0, 11.9, 0.45]);
      this._tiledRoof(27, 23.2, 3.4);
      this._solid([25, 20, 2.4], [0, 10, 0]);
    });
  }

  // ---------- pond ----------

  _buildPond() {
    const r = RADIUS.pond;
    const blocks = [];
    const count = 40;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      blocks.push({
        x: CENTRE.x + Math.sin(a) * r,
        y: 0.9,
        z: CENTRE.z + Math.cos(a) * r,
        size: [2.85, this._between(1.7, 2.1), 2.4],
        turn: a,
        colour: i % 3 ? PALETTE.yard.stone : PALETTE.yard.darkStone,
      });
    }
    this._instance(new THREE.BoxGeometry(1, 1, 1), toon(0xffffff), blocks, true);

    const m = this._m;
    this._at(CENTRE.x, CENTRE.z, 0, () => {
      const water = this._add(new THREE.CircleGeometry(r - 0.5, 48).rotateX(-Math.PI / 2), m.water, 0, 1.1, 0);
      water.castShadow = false;

      // Lotus leaves with a notch, and a few flowers
      const leaf = new THREE.CircleGeometry(1, 20, 0.2, Math.PI * 2 - 0.4).rotateX(-Math.PI / 2);
      for (let i = 0; i < 17; i++) {
        const a = i * 2.4; // golden angle: spreads them evenly
        const d = 3.5 + Math.sqrt(i / 17) * (r - 7);
        const size = this._between(1.5, 2.6);
        const pad = this._add(leaf.clone(), m.lotusLeaf, Math.sin(a) * d, 1.2 + i * 0.004, Math.cos(a) * d);
        pad.scale.set(size, 1, size);
        pad.rotation.y = this._between(0, Math.PI * 2);
        pad.castShadow = false;
        if (i % 4 === 1) this._buildLotus(Math.sin(a) * d, Math.cos(a) * d);
      }

      // Solid all round: two crossed boxes make a rough circle
      for (const turn of [0, Math.PI / 4]) this._solid([r * 1.85, 8, r * 1.85], [0, 4, 0], { turn });
    });
  }

  _buildLotus(x, z) {
    const petal = new THREE.SphereGeometry(1, 8, 6);
    for (const [count, lean, size] of [[8, 1.05, 1], [6, 0.5, 0.9]]) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + lean;
        const mesh = this._add(petal.clone(), this._m.lotus, x + Math.sin(a) * lean * 0.9, 1.9 + (1 - lean) * 0.5, z + Math.cos(a) * lean * 0.9);
        mesh.scale.set(0.42 * size, 1.15 * size, 0.2 * size);
        mesh.rotation.set(lean, a, 0, "YXZ");
      }
    }
    this._add(new THREE.SphereGeometry(0.4, 8, 6), this._m.brass, x, 2.2, z);
  }

  // ---------- benches and lanterns ----------

  _buildBench({ x, z, facing }) {
    const m = this._m;
    this._at(x, z, facing, () => {
      for (const side of [-1, 1]) {
        this._box(m.darkStone, [1.4, 4, 4], [side * 5.5, 2, 0]);
        this._box(m.darkWood, [0.9, 5, 0.9], [side * 5.5, 6.2, -1.8]);
      }
      for (const dz of [-1.3, 0, 1.3]) this._box(m.wood, [14, 0.6, 1.1], [0, 4.3, dz]);
      for (const y of [6.2, 8]) this._box(m.wood, [14, 1.1, 0.5], [0, y, -1.3]);
      this._solid([14, 9, 4.5], [0, 4.5, 0]);
    });
  }

  _buildLanterns() {
    const m = this._m;
    const spots = LANTERNS.map((angle) => place(angle, RADIUS.pathOuter + 2.5));
    for (const { x, z } of spots) {
      this._at(x, z, 0, () => {
        this._box(m.darkStone, [2, 1, 2], [0, 0.5, 0]);
        this._add(new THREE.CylinderGeometry(0.35, 0.5, 13, 10), m.darkWood, 0, 7, 0);
        this._box(m.flame, [1.7, 2.2, 1.7], [0, 14.6, 0]).castShadow = false;
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          this._box(m.darkWood, [0.3, 2.6, 0.3], [dx * 0.95, 14.6, dz * 0.95]);
        }
        this._box(m.darkWood, [2.4, 0.4, 2.4], [0, 13.3, 0]);
        this._add(new THREE.ConeGeometry(2, 1.6, 4), m.ridge, 0, 16.7, 0).rotation.y = Math.PI / 4;
      });
    }
    this._lightPools(spots.map(({ x, z }) => [x, z]), 30, 0.3);
  }
}
