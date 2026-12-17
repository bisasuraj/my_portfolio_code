import * as THREE from "three";
import { PALETTE, color } from "./palette.js";
import { toon, drawTexture } from "./toon.js";
import { Scenery } from "./Scenery.js";
import { roofFace } from "./roofFace.js";
import { mergeMeshes } from "./mergeMeshes.js";

// ==========================================
// THE PARK
// ==========================================
//
// To the right of the start. A winding path through lawns and trees, round a
// pond with a wooden bridge, with a pavilion on the far side.
// All places are world [x, z]. On screen from the start, -x is to the right.
// Curves are just lists of points: move a point and the shape follows.

const GATE = { at: [-88, 24], look: [-60, 15] };

const STONES = [[-15, 6], [-38, 2], [-62, 9], [-86, 23]]; // start -> gate
const PATHS = {
  entry: [[-84, 22.5], [-100, 29], [-118, 34]],
  loop: [
    [-116, 34], [-138, 6], [-168, -20], [-206, -10], [-242, -30], [-282, -14], [-290, 28],
    [-268, 60], [-284, 98], [-248, 126], [-206, 110], [-166, 130], [-130, 108], [-126, 68],
  ],
  // Across the middle; the gap between the two is the bridge
  toBridge: [[-206, -10], [-199, 12], [-196, 36]],
  fromBridge: [[-196, 66], [-199, 88], [-206, 110]],
  toPavilion: [[-269, 60], [-280, 63], [-296, 62]],
};
const PATH_WIDTH = { loop: 10, other: 8.5 };

const LAWN = [
  [-80, 24], [-96, -16], [-134, -48], [-190, -56], [-244, -70], [-306, -54], [-330, -8], [-344, 50],
  [-332, 106], [-298, 150], [-244, 164], [-200, 150], [-160, 166], [-112, 148], [-92, 100], [-86, 60],
];
const POND = [
  [-144, 50], [-150, 70], [-172, 79], [-194, 64], [-216, 72], [-238, 78], [-251, 56],
  [-240, 32], [-217, 26], [-195, 38], [-174, 22], [-153, 30],
];
const BRIDGE = { x: -196, z: 51, width: 10, length: 36 };
const PAVILION = { x: -307, z: 62, size: 24 };

const BOARDS = [
  { at: [-150, -35], look: [-160, -14] },
  { at: [-262, -44], look: [-258, -26] },
  { at: [-303, 102], look: [-284, 97] },
  { at: [-166, 148], look: [-166, 130] },
];
const BENCHES = [
  { at: [-164, 2], look: [-168, 40] },
  { at: [-236, 9], look: [-232, 45] },
  { at: [-168, 98], look: [-172, 60] },
];
const LANTERNS = [[-110, 43], [-146, -14], [-211, 18], [-187, 84], [-279, 82]];

const BLOSSOMS = [
  { at: [-118, -14], size: 1.05 }, { at: [-236, 98], size: 1.15 }, { at: [-146, 92], size: 0.95 },
  { at: [-262, 12], size: 1 }, { at: [-186, -40], size: 1.1 },
];
const TREES = [
  { at: [-108, 122], size: 1.1 }, { at: [-134, 148], size: 0.9 }, { at: [-226, 146], size: 1.25 },
  { at: [-314, 2], size: 1.15 }, { at: [-314, 130], size: 1.1 }, { at: [-290, -44], size: 1.2 },
  { at: [-222, -50], size: 0.85 }, { at: [-104, 82], size: 0.85 }, { at: [-272, 146], size: 0.9 },
];
// Tall slim trees: either side of the gate and the pavilion
const ASHOKAS = [
  [-99, 8], [-95, 48], [-112, 4], [-106, 58], [-318, 34], [-318, 90], [-329, 46], [-329, 78],
];
const BUSHES = [
  [-84, 40], [-92, 6], [-128, -34], [-140, -40], [-176, -50], [-206, -46], [-246, -58], [-276, -54],
  [-308, -36], [-322, -16], [-332, 24], [-334, 100], [-322, 116], [-296, 138], [-250, 154], [-208, 140],
  [-184, 150], [-120, 140], [-100, 108], [-92, 74], [-212, 92], [-222, 100], [-150, 14],
  [-256, -8], [-176, 112], [-262, 110],
];
const HILLS = [
  // x, z, radius, height: scenery in the distance, outside the park
  [-410, 40, 66, 30], [-392, -60, 56, 21], [-384, 146, 58, 24], [-320, 226, 56, 18],
  [-300, -134, 60, 19], [-214, 226, 48, 13], [-196, -122, 50, 13],
];

// ---------- shape helpers ----------

const curve = (points, closed = false) =>
  new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, "centripetal");

const outline = (points, samples = 160) => curve(points, true).getSpacedPoints(samples).slice(0, -1);

const isInside = (x, z, shape) => {
  let inside = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [a, b] = [shape[i], shape[j]];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
};

const distanceTo = (x, z, points) => Math.min(...points.map((p) => Math.hypot(p.x - x, p.z - z)));

const LAWN_SHAPE = outline(LAWN);
const POND_SHAPE = outline(POND);
const STONE_LINE = curve(STONES).getSpacedPoints(30);
const PATH_POINTS = Object.entries(PATHS).flatMap(([name, points]) =>
  curve(points, name === "loop").getSpacedPoints(name === "loop" ? 260 : 24)
);

// True on the lawn or the stepping stones (the yard's grass keeps off both)
export const isInPark = (x, z) =>
  isInside(x, z, LAWN_SHAPE) || distanceTo(x, z, LAWN_SHAPE) < 5 || distanceTo(x, z, STONE_LINE) < 8;

const turnTo = ([x, z], [lookX, lookZ]) => Math.atan2(lookX - x, lookZ - z);

export class Park extends Scenery {
  // tiles: the house's roof material, so the little roofs match it
  constructor(scene, physics, tiles) {
    super(scene, physics, 77);
    this._time = 0;
    const p = PALETTE.park;
    Object.assign(this._m, {
      tiles,
      ridge: toon(PALETTE.house.ridge),
      brass: toon(PALETTE.house.brass),
      floor: toon(PALETTE.house.floor),
      board: toon(p.board, { emissive: color(p.board).multiplyScalar(0.22) }), // glows a little, to read at night
      lotus: toon(p.lotus, { side: THREE.DoubleSide }),
      // Offset, so the water (see _flat) doesn't cover the leaves
      lotusLeaf: toon(p.lotusLeaf, {
        side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -60,
      }),
    });

    this._buildGround();
    this._buildPaths();
    this._buildSteppingStones();
    this._buildHills();
    this._buildGate();
    this._buildPond();
    this._buildBridge();
    this._buildPavilion();
    for (const board of BOARDS) this._buildBoard(board);
    for (const bench of BENCHES) this._buildBench(bench);
    this._buildLanterns();

    for (const { at: [x, z], size } of BLOSSOMS) this._buildTree({ x, z, size, shades: p.blossom });
    for (const { at: [x, z], size } of TREES) this._buildTree({ x, z, size });
    for (const [x, z] of ASHOKAS) this._buildAshoka(x, z);
    for (const [x, z] of BUSHES) this._buildBush(x, z, this._between(0.8, 1.25));
    this._plantFlowers();
    this._plantGrass();
    this._plantAll();
    this._buildPetals();
    mergeMeshes(this.group);
  }

  // ---------- ground ----------

  // Flat things just above the ground; `layer` decides which one is on top
  _flat(geometry, material, layer) {
    Object.assign(material, {
      depthWrite: false, // drawn in layer order instead, so nothing flickers
      polygonOffset: true,
      polygonOffsetFactor: -layer,
      polygonOffsetUnits: -layer * 4,
    });
    const mesh = this._add(geometry, material, 0, 0.03 * layer, 0);
    mesh.castShadow = false;
    mesh.renderOrder = layer;
    return mesh;
  }

  // A filled outline on the ground, grown or shrunk by `grow` units
  _area(points, grow = 0) {
    const centre = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
    const shape = new THREE.Shape(
      points.map((p) => {
        const out = p.clone().sub(centre);
        out.setLength(out.length() + grow).add(centre);
        return new THREE.Vector2(out.x, -out.z);
      })
    );
    return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  }

  // A strip of even width along a curve. The texture runs along it.
  _ribbon(points, closed, width) {
    const line = curve(points, closed);
    const length = line.getLength();
    const steps = Math.ceil(length / 2);
    const [position, uv, index] = [[], [], []];
    for (let i = 0; i <= steps; i++) {
      const at = line.getPointAt(i / steps);
      const along = line.getTangentAt(i / steps);
      for (const side of [-1, 1]) {
        position.push(at.x + along.z * side * (width / 2), 0, at.z - along.x * side * (width / 2));
        uv.push((side + 1) / 2, ((i / steps) * Math.round(length / width)));
      }
      if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geometry.setIndex(index);
    return geometry;
  }

  _buildGround() {
    const [edge, middle] = PALETTE.park.lawn;
    this._flat(this._area(LAWN_SHAPE), toon(edge), 1);
    this._flat(this._area(LAWN_SHAPE, -9), toon(middle), 2);
  }

  _buildPaths() {
    const p = PALETTE.park;
    const paving = this._createPavingTexture();
    for (const [name, points] of Object.entries(PATHS)) {
      const closed = name === "loop";
      const width = closed ? PATH_WIDTH.loop : PATH_WIDTH.other;
      const twoSided = { side: THREE.DoubleSide };
      this._flat(this._ribbon(points, closed, width + 1.6), toon(p.pathEdge, twoSided), 4);
      this._flat(this._ribbon(points, closed, width), toon(0xffffff, { map: paving, ...twoSided }), 5);
    }
  }

  // Irregular flagstones, in staggered rows
  _createPavingTexture() {
    const { paving, pavingGap } = PALETTE.park;
    const texture = drawTexture(512, 512, (ctx) => {
      ctx.fillStyle = pavingGap;
      ctx.fillRect(0, 0, 512, 512);
      const rows = [[0, 150, 180, 182], [1, 122, 196, 194], [2, 190, 146, 176], [3, 160, 210, 142]];
      for (const [row, ...widths] of rows) {
        let x = 0;
        widths.forEach((w, i) => {
          ctx.fillStyle = paving[(row * 2 + i * 3) % paving.length];
          const [l, t, r, b] = [x + 6, row * 128 + 6, x + w - 6, row * 128 + 122];
          const cut = 16 + ((row * 7 + i * 11) % 14);
          ctx.beginPath();
          ctx.moveTo(l + cut, t);
          ctx.quadraticCurveTo(r, t, r, t + cut);
          ctx.quadraticCurveTo(r, b, r - cut, b);
          ctx.quadraticCurveTo(l, b, l, b - cut);
          ctx.quadraticCurveTo(l, t, l + cut, t);
          ctx.fill();
          x += w;
        });
      }
    });
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  _buildSteppingStones() {
    const stones = [];
    const line = curve(STONES);
    const steps = Math.floor(line.getLength() / 4.8);
    for (let i = 0; i < steps; i++) {
      for (const side of [-1, 1]) {
        const at = line.getPointAt(Math.min(1, (i + 0.5 + side * 0.22) / steps));
        const along = line.getTangentAt(i / steps);
        const across = side * 3 + this._between(-0.7, 0.7);
        stones.push({
          x: at.x - along.z * across,
          y: 0.1,
          z: at.z + along.x * across,
          size: [this._between(2.2, 2.9), 1, this._between(1.8, 2.4)],
          turn: this._between(0, Math.PI),
          colour: this._random() < 0.5 ? PALETTE.yard.stone : PALETTE.yard.darkStone,
        });
      }
    }
    this._instance(new THREE.CylinderGeometry(1, 1.06, 0.3, 9), toon(0xffffff), stones, false);
  }

  _buildHills() {
    HILLS.forEach(([x, z, radius, height], i) => {
      const hill = this._add(new THREE.SphereGeometry(1, 32, 12), toon(PALETTE.park.hills[i % 2]), x, -2, z);
      hill.scale.set(radius, height, radius * 0.8);
      hill.castShadow = false;
      this._solid([radius * 1.5, 20, radius * 1.2], [x, 10, z]);
    });
  }

  // ---------- gate, boards, pavilion ----------

  // A small two-sided tiled roof along x, with its ridge at height y
  _tiledRoof(width, y, depth) {
    const drop = depth * 0.7;
    const [w, d] = [width / 2, depth];
    for (const side of [-1, 1]) {
      const eave = [[-w * side, y - drop, d * side], [w * side, y - drop, d * side]];
      const top = [[w * side, y, 0], [-w * side, y, 0]];
      this._add(roofFace([...eave, ...top]), this._m.tiles, 0, 0, 0);
      this._box(this._m.darkWood, [width, 0.7, 0.7], [0, y - drop, d * side]);
    }
    const ridge = this._add(new THREE.CylinderGeometry(0.6, 0.6, width + 1, 8), this._m.ridge, 0, y + 0.2, 0);
    ridge.rotation.z = Math.PI / 2;
  }

  _buildGate() {
    const m = this._m;
    this._at(...GATE.at, turnTo(GATE.at, GATE.look), () => {
      for (const side of [-1, 1]) {
        const x = side * 10;
        this._box(m.darkStone, [4, 4, 4], [x, 2, 0]);
        this._add(new THREE.CylinderGeometry(1.1, 1.3, 20, 14), m.wood, x, 13, 0);
        this._box(m.darkWood, [3.4, 1.2, 3.4], [x, 22.4, 0]);
        this._add(new THREE.TorusGeometry(1.35, 0.3, 8, 14), m.brass, x, 5.4, 0).rotation.x = Math.PI / 2;
        this._solid([4, 22, 4], [x, 11, 0]);
      }
      this._box(m.darkWood, [26, 1.6, 2], [0, 23.4, 0]);
      this._box(m.wood, [18, 1, 1.4], [0, 20.4, 0]);
      for (const x of [-6, -2, 2, 6]) this._box(m.wood, [0.8, 2.4, 0.8], [x, 21.8, 0]);
      this._tiledRoof(29, 29.4, 6);
      this._solid([30, 10, 12], [0, 25, 0], { blocksView: true });
    });
  }

  _buildBoard({ at, look }) {
    const m = this._m;
    this._at(...at, turnTo(at, look), () => {
      for (const side of [-1, 1]) {
        this._box(m.darkWood, [1.5, 20, 1.5], [side * 11.6, 10, 0]);
        this._box(m.darkStone, [3, 1.6, 3], [side * 11.6, 0.8, 0]);
      }
      for (const y of [5.4, 18.4]) this._box(m.darkWood, [23, 1.1, 1.4], [0, y, 0]);
      this._box(m.wood, [22, 12.4, 0.7], [0, 11.9, -0.1]);
      this._box(m.board, [20, 10.8, 0.3], [0, 11.9, 0.45]);
      this._tiledRoof(27, 23.4, 3.8);
      this._solid([25, 20, 2.4], [0, 10, 0]);
    });
  }

  // Open on all sides, with the floor level with the path
  _buildPavilion() {
    const m = this._m;
    const { x, z, size } = PAVILION;
    const half = size / 2;
    this._at(x, z, Math.PI / 2, () => {
      this._box(m.stone, [size + 3, 0.3, size + 3], [0, 0.15, 0]).castShadow = false;
      this._box(m.floor, [size, 0.36, size], [0, 0.2, 0]).castShadow = false;
      for (const px of [-1, 1]) {
        for (const pz of [-1, 1]) {
          const [cx, cz] = [px * (half - 1.5), pz * (half - 1.5)];
          this._add(new THREE.CylinderGeometry(1.1, 1.35, 20, 14), m.wood, cx, 10, cz);
          this._box(m.darkStone, [3.8, 2.2, 3.8], [cx, 1.1, cz]);
          this._box(m.darkWood, [3.6, 1.4, 3.6], [cx, 19.4, cz]);
          this._add(new THREE.TorusGeometry(1.4, 0.3, 8, 14), m.brass, cx, 3.6, cz).rotation.x = Math.PI / 2;
          this._solid([3.4, 20, 3.4], [cx, 10, cz]);
        }
        this._box(m.darkWood, [size, 1.6, 1.6], [0, 20.4, px * (half - 1.5)]);
        this._box(m.darkWood, [1.6, 1.6, size], [px * (half - 1.5), 20.4, 0]);
      }

      // Two-tier pointed roof
      const tier = (reach, low, high) => {
        const top = reach * 0.34;
        const ring = (r, y) => [[-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r]];
        const [eave, upper] = [ring(reach, low), ring(top, high)];
        for (let i = 0; i < 4; i++) {
          const n = (i + 1) % 4;
          this._add(roofFace([eave[i], eave[n], upper[n], upper[i]]), m.tiles, 0, 0, 0);
          this._beam(eave[i], eave[n], 0.6, m.darkWood);
          this._beam(eave[i], upper[i], 0.7, m.ridge);
        }
      };
      tier(half + 5, 20.5, 30);
      this._box(m.darkWood, [9.5, 3, 9.5], [0, 31, 0]);
      tier(8.6, 32, 39);
      this._add(new THREE.ConeGeometry(4.2, 4.4, 4), m.ridge, 0, 41, 0).rotation.y = Math.PI / 4;
      this._add(new THREE.SphereGeometry(1.1, 14, 10), m.brass, 0, 43.8, 0);
      this._add(new THREE.ConeGeometry(0.5, 3, 10), m.brass, 0, 45.8, 0);
      this._solid([size + 10, 10, size + 10], [0, 26, 0], { blocksView: true });

      // Hanging lamp, and a low seat along the back
      this._add(new THREE.CylinderGeometry(0.12, 0.12, 4, 6), m.brass, 0, 19, 0);
      this._add(new THREE.ConeGeometry(2, 1.6, 14), m.brass, 0, 17, 0);
      this._add(new THREE.SphereGeometry(1, 14, 10), m.flame, 0, 16, 0).castShadow = false;
      this._box(m.wood, [size - 8, 0.8, 3.6], [0, 4.2, -half + 2.4]);
      for (const side of [-1, 1]) this._box(m.darkStone, [1.4, 4, 3.4], [side * (half - 6), 2, -half + 2.4]);
      this._solid([size - 8, 8, 3.6], [0, 4, -half + 2.4]);
    });
  }

  // A round beam between two points
  _beam(from, to, radius, material) {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const middle = a.clone().add(b).multiplyScalar(0.5);
    const beam = this._add(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 8), material, middle.x, middle.y, middle.z);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  }

  // ---------- pond and bridge ----------

  _buildPond() {
    const p = PALETTE.park;
    this._flat(this._area(POND_SHAPE, 3.4), toon(p.bank), 6);
    this._flat(this._area(POND_SHAPE), new THREE.MeshBasicMaterial({ color: color(p.water[0]) }), 7);
    this._flat(this._area(POND_SHAPE, -5), new THREE.MeshBasicMaterial({ color: color(p.water[1]) }), 8);

    // Stones of all sizes on the bank, with gaps, and reeds here and there
    const [stones, reeds] = [[], []];
    POND_SHAPE.forEach((at, i) => {
      if (Math.abs(at.x - BRIDGE.x) < 8) return;
      const next = POND_SHAPE[(i + 1) % POND_SHAPE.length];
      if (this._random() < 0.62) {
        const size = this._between(0.9, 2.3);
        stones.push({
          x: at.x + this._between(-0.9, 0.9), y: size * 0.18, z: at.z + this._between(-0.9, 0.9),
          size: [size * 1.25, size * 0.75, size], turn: this._between(0, 3),
          colour: this._random() < 0.6 ? PALETTE.yard.stone : PALETTE.yard.darkStone,
        });
      }
      if (i % 20 < 5) {
        for (let n = 0; n < 4; n++) {
          const height = this._between(3.4, 6.2);
          reeds.push({
            x: at.x + this._between(-1.6, 1.6), y: 0, z: at.z + this._between(-1.6, 1.6),
            size: [1.5, height, 1.5], turn: this._between(0, 3), colour: p.reed[n % 2],
          });
        }
      }
      // Solid shoreline, one short wall per step
      const length = at.distanceTo(next) + 0.6;
      this._at((at.x + next.x) / 2, (at.z + next.z) / 2, Math.atan2(next.x - at.x, next.z - at.z), () =>
        this._solid([1.6, 8, length], [0, 4, 0])
      );
    });
    this._instance(new THREE.DodecahedronGeometry(1, 0), toon(0xffffff), stones, true);
    this._instance(this._tuft(), toon(0xffffff, { side: THREE.DoubleSide }), reeds, false);

    // Lotus leaves in loose groups, a few with flowers
    const leaf = new THREE.CircleGeometry(1, 20, 0.2, Math.PI * 2 - 0.4).rotateX(-Math.PI / 2);
    const groups = [[-162, 66, 6, 2], [-158, 36, 5, 1], [-178, 32, 4, 1], [-232, 68, 6, 2], [-242, 48, 5, 1], [-222, 34, 4, 1]];
    for (const [x, z, count, flowers] of groups) {
      for (let i = 0; i < count; i++) {
        const a = i * 2.4 + x;
        const d = 1.4 + Math.sqrt(i) * 2.5;
        const [lx, lz] = [x + Math.sin(a) * d, z + Math.cos(a) * d];
        const size = this._between(1.3, 2.4);
        const pad = this._add(leaf.clone(), this._m.lotusLeaf, lx, 0.36 + i * 0.01, lz);
        pad.scale.set(size, 1, size);
        pad.rotation.y = this._between(0, Math.PI * 2);
        pad.castShadow = false;
        if (i < flowers) this._buildLotus(lx, lz);
      }
    }
  }

  _buildLotus(x, z) {
    const petal = new THREE.SphereGeometry(1, 8, 6);
    for (const [count, lean, size] of [[8, 1.05, 1], [6, 0.5, 0.9]]) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + lean;
        const out = lean * 0.9;
        const mesh = this._add(petal.clone(), this._m.lotus, x + Math.sin(a) * out, 1.1 + (1 - lean) * 0.5, z + Math.cos(a) * out);
        mesh.scale.set(0.42 * size, 1.15 * size, 0.2 * size);
        mesh.rotation.set(lean, a, 0, "YXZ");
      }
    }
    this._add(new THREE.SphereGeometry(0.4, 8, 6), this._m.brass, x, 1.4, z);
  }

  // Flat, because she can't climb
  _buildBridge() {
    const m = this._m;
    const { x, z, width, length } = BRIDGE;
    this._at(x, z, 0, () => {
      const planks = Math.round(length / 1.9);
      for (let i = 0; i < planks; i++) {
        const pz = -length / 2 + (i + 0.5) * (length / planks);
        this._box(i % 3 ? m.wood : m.darkWood, [width, 0.4, length / planks - 0.22], [0, 0.34, pz]);
      }
      for (const side of [-1, 1]) {
        const rail = side * (width / 2);
        this._box(m.darkWood, [0.9, 0.7, length], [rail, 0.5, 0]);
        for (let i = 0; i <= 5; i++) {
          const pz = -length / 2 + (i / 5) * length;
          this._box(m.darkWood, [1.1, i % 5 ? 5 : 6.6, 1.1], [rail, (i % 5 ? 5 : 6.6) / 2, pz]);
        }
        // Handrail that rises gently in the middle
        const arch = new THREE.CatmullRomCurve3([
          new THREE.Vector3(rail, 5, -length / 2), new THREE.Vector3(rail, 6, 0), new THREE.Vector3(rail, 5, length / 2),
        ]);
        this._add(new THREE.TubeGeometry(arch, 16, 0.5, 8), m.wood, 0, 0, 0);
        this._box(m.wood, [0.4, 0.5, length], [rail, 2.8, 0]);
        this._solid([1.4, 8, length], [rail, 4, 0]);
        // Closes the gap between the rails and the shoreline walls
        for (const end of [-1, 1]) this._solid([6, 8, 1.4], [side * (width / 2 + 3), 4, end * 13]);
      }
    });
  }

  // ---------- benches and lanterns ----------

  _buildBench({ at, look }) {
    const m = this._m;
    this._at(...at, turnTo(at, look), () => {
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
    for (const [x, z] of LANTERNS) {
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
    this._lightPools([...LANTERNS, [PAVILION.x, PAVILION.z]], 34, 0.42);
  }

  // ---------- plants ----------

  // Ashoka: tall and slim, drooping leaves in layers
  _buildAshoka(x, z) {
    const shades = PALETTE.park.ashoka;
    const size = this._between(0.85, 1.1);
    this._add(new THREE.CylinderGeometry(0.7, 1.1, 8, 8), this._m.darkWood, x, 4, z);
    for (let i = 0; i < 6; i++) {
      const wide = [3.6, 4, 3.7, 3.1, 2.4, 1.5][i] * size;
      this._leaves.push({
        x: x + (i % 2 ? 0.3 : -0.3), y: (8 + i * 5.2) * size, z,
        size: [wide, 5 * size, wide], colour: shades[i % 2],
      });
    }
    this._solid([3, 20, 3], [x, 10, z]);
  }

  // Free ground: on the lawn, and clear of paths, water and buildings
  _isFree(x, z, pathGap) {
    return (
      isInside(x, z, LAWN_SHAPE) &&
      distanceTo(x, z, PATH_POINTS) > PATH_WIDTH.loop / 2 + pathGap &&
      !isInside(x, z, POND_SHAPE) &&
      distanceTo(x, z, POND_SHAPE) > 5 &&
      Math.hypot(x - PAVILION.x, z - PAVILION.z) > 21
    );
  }

  // Drifts of flowers that follow the edge of the path, one colour each
  _plantFlowers() {
    const loop = curve(PATHS.loop, true).getSpacedPoints(260);
    const [heads, stems] = [[], []];
    for (let start = 8; start < 250; start += 19) {
      const side = this._random() < 0.5 ? -1 : 1;
      const colour = PALETTE.park.flowers[(start / 19 | 0) % PALETTE.park.flowers.length];
      for (let n = 0; n < 34; n++) {
        const i = start + Math.floor(this._between(0, 10));
        const [at, next] = [loop[i], loop[i + 1]];
        const along = next.clone().sub(at).normalize();
        const out = side * (PATH_WIDTH.loop / 2 + 1.6 + this._random() * this._random() * 7);
        const x = at.x - along.z * out + this._between(-1, 1);
        const z = at.z + along.x * out + this._between(-1, 1);
        if (!this._isFree(x, z, 0.8)) continue;
        const height = this._between(1, 1.9);
        heads.push({ x, y: height, z, size: this._between(0.42, 0.62), colour });
        stems.push({ x, y: 0, z, size: [1.1, height, 1.1], turn: n, colour: PALETTE.yard.grass[n % 3] });
      }
    }
    this._instance(new THREE.IcosahedronGeometry(1, 0), this._m.flower, heads, false);
    this._stems = stems; // planted with the grass
  }

  _plantGrass() {
    const tufts = this._stems;
    while (tufts.length < 900) {
      const [px, pz] = [this._between(-340, -84), this._between(-66, 162)];
      for (let i = 0; i < 8; i++) {
        const [x, z] = [px + this._between(-5, 5), pz + this._between(-5, 5)];
        if (!this._isFree(x, z, 1.5)) continue;
        const height = this._between(1.2, 2.4);
        tufts.push({
          x, y: 0, z, size: [height * 0.9, height, height * 0.9],
          turn: this._between(0, Math.PI), colour: PALETTE.yard.leaves[i % 3],
        });
      }
    }
    this._instance(this._tuft(), toon(0xffffff, { side: THREE.DoubleSide }), tufts, false);
  }

  // ---------- falling petals ----------

  _buildPetals() {
    this._petals = BLOSSOMS.flatMap(({ at: [x, z], size }) =>
      Array.from({ length: 12 }, () => ({
        x: x + this._between(-13, 13) * size,
        z: z + this._between(-13, 13) * size,
        top: 27 * size,
        phase: this._between(0, 100),
        speed: this._between(1.6, 2.8),
      }))
    );
    const petal = new THREE.CircleGeometry(0.42, 5);
    petal.scale(1, 0.65, 1);
    const material = new THREE.MeshBasicMaterial({ color: color(PALETTE.park.petal), side: THREE.DoubleSide });
    const items = this._petals.map(({ x, z }) => ({ x, y: 14, z, size: 1, colour: 0xffffff }));
    this._petalMesh = this._instance(petal, material, items, false);
    this._petalMesh.geometry.boundingSphere.radius += 20;
    this._dummy = new THREE.Object3D();
  }

  // Call once a frame: petals drift down from the blossom trees
  update(dt) {
    this._time += dt;
    const { _dummy: dummy, _time: t } = this;
    this._petals.forEach(({ x, z, top, phase, speed }, i) => {
      const fallen = (t * speed + phase) % top;
      dummy.position.set(x + Math.sin(t * 0.7 + phase) * 2.2 + fallen * 0.12, top - fallen, z + Math.cos(t * 0.5 + phase) * 2);
      dummy.rotation.set(t * 1.3 + phase, t * 0.9, phase);
      dummy.updateMatrix();
      this._petalMesh.setMatrixAt(i, dummy.matrix);
    });
    this._petalMesh.instanceMatrix.needsUpdate = true;
  }
}
