import * as THREE from "three";
import { PALETTE, color } from "./palette.js";
import { toon, drawTexture } from "./toon.js";
import { roofFace } from "./roofFace.js";
import { mergeMeshes } from "./mergeMeshes.js";
import { HouseInterior } from "./HouseInterior.js";

// ==========================================
// SMALL SOUTH INDIAN HOUSE
// ==========================================
//
// One room with an open doorway and a veranda, made only of simple shapes.
// Everything below is in house coordinates: x = left/right, z = toward the
// front, floor at y = 0. The whole group is then placed and turned.

const PLACE = { x: 0, z: 190, facing: Math.PI }; // front faces the start

const ROOM = { width: 60, depth: 50, height: 26, wall: 2 };
const DOOR = { width: 16, height: 22 };
const VERANDA = { depth: 15, eave: 19, overhang: 4 };
const ROOF = { overhang: 5, rise: 20, ridge: 30 };
// She counts as inside once past `enter`, until she comes back past `leave`
// (distance from the front wall; the gap stops the camera flickering between them)
const THRESHOLD = { enter: 11, leave: 6 };

// Open windows: you can see in and out. Frames and bars are in _buildWindows.
const WINDOW = { w: 10, h: 10, y: 13 };
const WINDOWS = (() => {
  const front = ROOM.depth / 2 + ROOM.wall / 2;
  const side = ROOM.width / 2 + ROOM.wall / 2;
  return [
    { x: -19, z: front, turn: 0, alongX: true },
    { x: 19, z: front, turn: 0, alongX: true },
    { x: -side, z: 0, turn: -Math.PI / 2, alongX: false },
    { x: side, z: 0, turn: Math.PI / 2, alongX: false },
  ];
})();

const SEGMENTS = 14;

export class House {
  constructor(scene, physics) {
    this._physics = physics;
    this._isInside = false;
    this.group = new THREE.Group();
    this.group.position.set(PLACE.x, 0, PLACE.z);
    this.group.rotation.y = PLACE.facing;
    this.group.updateMatrixWorld();
    this.materials = this._createMaterials();

    this._buildWalls();
    this._buildWindows();
    this._buildRoof();
    this._buildVeranda();
    this._buildLamp();
    this._buildMuggu();
    this.interior = new HouseInterior(this, ROOM); // furniture and picture frames
    mergeMeshes(this.group, this.interior.pictures); // pictures change later, so keep them

    this.room = { ceiling: ROOM.height }; // for the indoor camera

    scene.add(this.group);
  }

  // ---------- where she is ----------

  // True while she is in the room
  isInside(position) {
    const { x, z } = this.group.worldToLocal(position.clone());
    // The margin only matters in line with the doorway; the corners are always inside
    const atDoor = Math.abs(x) < DOOR.width / 2 + 2;
    const margin = !atDoor ? 0 : this._isInside ? THRESHOLD.leave : THRESHOLD.enter;
    this._isInside =
      Math.abs(x) < ROOM.width / 2 && z > -ROOM.depth / 2 && z < ROOM.depth / 2 - margin;
    return this._isInside;
  }

  // In the doorway or under the veranda roof, where the camera has no room to swing
  isOnVeranda(position) {
    const { x, z } = this.group.worldToLocal(position.clone());
    const front = ROOM.depth / 2 + VERANDA.depth + VERANDA.overhang;
    return Math.abs(x) < ROOM.width / 2 + ROOF.overhang && z > ROOM.depth / 2 - THRESHOLD.enter && z < front;
  }

  _createMaterials() {
    const h = PALETTE.house;
    const tiles = this._createTileTexture();
    return {
      wall: toon(h.wall, { side: THREE.DoubleSide }),
      band: toon(h.band),
      floor: toon(h.floor),
      wood: toon(h.wood),
      darkWood: toon(h.darkWood),
      tiles: toon(0xffffff, { map: tiles, side: THREE.DoubleSide }),
      ridge: toon(h.ridge),
      brass: toon(h.brass),
      glow: new THREE.MeshBasicMaterial({ color: color(h.glow), fog: false }),
    };
  }

  _add(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  _box(material, [w, h, d], [x, y, z]) {
    return this._add(new THREE.BoxGeometry(w, h, d), material, x, y, z);
  }

  // Makes a box solid. Same house coordinates as _box; tilt = lean around x.
  _solid([w, h, d], [x, y, z], { tilt = 0, blocksView = true } = {}) {
    const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
    this._physics.addFixedBox({
      size: [w, h, d],
      position: this.group.localToWorld(new THREE.Vector3(x, y, z)),
      quaternion: this.group.quaternion.clone().multiply(lean),
      blocksView,
    });
  }

  // ---------- walls ----------

  _buildWalls() {
    const { width, depth, height, wall } = ROOM;
    const m = this.materials;
    const sideWidth = (width - DOOR.width) / 2; // front wall, either side of the door
    const sideX = (DOOR.width + sideWidth) / 2;

    // [size x, size z, x, z]
    const pieces = [
      [width, wall, 0, -depth / 2],
      [wall, depth, -width / 2, 0],
      [wall, depth, width / 2, 0],
      [sideWidth, wall, -sideX, depth / 2],
      [sideWidth, wall, sideX, depth / 2],
    ];
    for (const [w, d, x, z] of pieces) {
      this._wallWithWindows([w, d], [x, z]);
      this._box(m.band, [w + 0.5, 4, d + 0.5], [x, 2, z]); // painted red band
      this._solid([w, height, d], [x, height / 2, z]);
    }

    const lintel = height - DOOR.height;
    this._box(m.wall, [DOOR.width, lintel, wall], [0, height - lintel / 2, depth / 2]);
    this._solid([DOOR.width, lintel, wall], [0, height - lintel / 2, depth / 2]);

    // Wooden ceiling with beams
    this._box(m.wood, [width, 0.6, depth], [0, height + 0.3, 0]);
    for (const z of [-16, -8, 0, 8, 16]) this._box(m.darkWood, [width, 1, 1.4], [0, height - 0.5, z]);

    // Door frame
    for (const side of [-1, 1]) {
      this._box(m.darkWood, [1.4, DOOR.height, wall + 1.2], [(side * DOOR.width) / 2, DOOR.height / 2, depth / 2]);
    }
    this._box(m.darkWood, [DOOR.width + 4, 1.6, wall + 1.4], [0, DOOR.height, depth / 2]);

    // Floor, veranda included. Nearly flat, because she can't climb
    const floorDepth = depth + VERANDA.depth;
    const floor = this._box(m.floor, [width, 0.12, floorDepth], [0, 0.06, VERANDA.depth / 2]);
    floor.castShadow = false;
  }

  // A wall piece with an opening wherever a window is (see WINDOWS)
  _wallWithWindows([w, d], [x, z]) {
    const m = this.materials;
    const height = ROOM.height;
    const alongX = w > d;
    const [length, centre] = alongX ? [w, x] : [d, z];
    const holes = WINDOWS.filter((spot) =>
      alongX ? spot.alongX && Math.abs(spot.z - z) < 2 && Math.abs(spot.x - x) < w / 2
             : !spot.alongX && Math.abs(spot.x - x) < 2 && Math.abs(spot.z - z) < d / 2
    ).map((spot) => (alongX ? spot.x : spot.z));

    // [start, end] along the wall, and [bottom, top]
    const piece = (from, to, bottom, top) => {
      const size = to - from;
      if (size <= 0) return;
      const mid = (from + to) / 2;
      const [px, pz] = alongX ? [mid, z] : [x, mid];
      this._box(m.wall, alongX ? [size, top - bottom, d] : [w, top - bottom, size], [px, (top + bottom) / 2, pz]);
    };
    const half = WINDOW.w / 2;
    const [low, high] = [WINDOW.y - WINDOW.h / 2, WINDOW.y + WINDOW.h / 2];
    let start = centre - length / 2;
    for (const hole of holes.sort((a, b) => a - b)) {
      piece(start, hole - half, 0, height);
      piece(hole - half, hole + half, 0, low);
      piece(hole - half, hole + half, high, height);
      start = hole + half;
    }
    piece(start, centre + length / 2, 0, height);
  }

  _buildWindows() {
    const m = this.materials;
    const size = WINDOW;
    for (const spot of WINDOWS) {
      const pane = new THREE.Group();
      pane.position.set(spot.x, size.y, spot.z);
      pane.rotation.y = spot.turn;
      this.group.add(pane);

      const part = (material, w, h, d, x, y, z) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(x, y, z);
        pane.add(mesh);
      };
      for (const s of [-1, 1]) {
        part(m.darkWood, 1.2, size.h + 2.4, 1.2, (s * (size.w + 1.2)) / 2, 0, 0.3);
        part(m.darkWood, size.w + 2.4, 1.2, 1.2, 0, (s * (size.h + 1.2)) / 2, 0.3);
      }
      for (const x of [-3, -1, 1, 3]) part(m.darkWood, 0.45, size.h, 0.45, x, 0, 0.5);
    }
  }

  // ---------- roof ----------

  // Rows of rounded clay tiles, each a slightly different shade
  _createTileTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    const [cols, rows] = [8, 8];
    const [w, h] = [512 / cols, 512 / rows];
    const shades = PALETTE.house.tiles;

    ctx.fillStyle = PALETTE.house.tileGap;
    ctx.fillRect(0, 0, 512, 512);
    // Bottom row first, so each row overlaps the one below it
    for (let row = rows; row >= -1; row--) {
      for (let col = -1; col <= cols; col++) {
        const x = col * w + (row % 2 ? w / 2 : 0);
        const y = row * h;
        // Wrapped indexes, so the texture repeats without a seam
        const shade = ((((col + cols) % cols) * 5 + ((row + rows) % rows) * 3) % 7) % shades.length;
        ctx.fillStyle = shades[shade];
        ctx.beginPath();
        ctx.moveTo(x + 2, y - 8);
        ctx.lineTo(x + 2, y + h * 0.6);
        ctx.quadraticCurveTo(x + w / 2, y + h * 1.3, x + w - 2, y + h * 0.6);
        ctx.lineTo(x + w - 2, y - 8);
        ctx.fill();
        ctx.strokeStyle = PALETTE.house.tileGap;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;
    return texture;
  }

  _roofFace(corners) {
    this._add(roofFace(corners), this.materials.tiles, 0, 0, 0);
  }

  // A round beam between two points (ridges, eave edges)
  _beam(from, to, radius, material) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const mesh = this._add(
      new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 8),
      material,
      ...a.clone().add(b).multiplyScalar(0.5).toArray()
    );
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  }

  _buildRoof() {
    const m = this.materials;
    const y = ROOM.height - 0.5;
    const top = y + ROOF.rise;
    const x = ROOM.width / 2 + ROOF.overhang;
    const z = ROOM.depth / 2 + ROOF.overhang;
    const r = ROOF.ridge / 2;

    const [fl, fr, br, bl] = [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]];
    const [left, right] = [[-r, top, 0], [r, top, 0]];
    this._roofFace([fl, fr, right, left]);
    this._roofFace([br, bl, left, right]);
    this._roofFace([fr, br, right, right]);
    this._roofFace([bl, fl, left, left]);

    this._solid([x * 2, 1, z * 2], [0, ROOM.height + 0.8, 0]); // flat, at ceiling level

    this._beam(left, right, 1.3, m.ridge);
    for (const [corner, end] of [[fl, left], [bl, left], [fr, right], [br, right]]) {
      this._beam(corner, end, 0.9, m.ridge);
    }
    for (const [a, b] of [[fl, fr], [fr, br], [br, bl], [bl, fl]]) this._beam(a, b, 0.7, m.darkWood);
    for (const end of [left, right]) {
      this._add(new THREE.SphereGeometry(1.9, SEGMENTS, 10), m.ridge, ...end);
    }
  }

  // ---------- veranda ----------

  _buildVeranda() {
    const m = this.materials;
    const wallZ = ROOM.depth / 2;
    const z = wallZ + VERANDA.depth + VERANDA.overhang;
    const x = ROOM.width / 2 + ROOF.overhang;
    const eave = VERANDA.eave;
    const top = ROOM.height - 0.8;

    const [fl, fr, tr, tl] = [[-x, eave, z], [x, eave, z], [x - 3, top, wallZ], [-x + 3, top, wallZ]];
    this._roofFace([fl, fr, tr, tl]);
    const [run, drop] = [z - wallZ, top - eave];
    this._solid([x * 2, 0.6, Math.hypot(run, drop)], [0, (top + eave) / 2, (z + wallZ) / 2], {
      tilt: Math.atan2(drop, run),
    });
    this._beam(fl, fr, 0.8, m.darkWood);
    this._beam(fl, tl, 0.8, m.ridge);
    this._beam(fr, tr, 0.8, m.ridge);

    // Four turned wooden pillars; the middle gap lines up with the door
    const pillarZ = wallZ + VERANDA.depth - 1.5;
    const height = eave + 0.9;
    for (const px of [-28, -11, 11, 28]) {
      this._add(new THREE.CylinderGeometry(1, 1.25, height, SEGMENTS), m.wood, px, height / 2, pillarZ);
      this._box(m.darkWood, [3.6, 1.6, 3.6], [px, 0.8, pillarZ]);
      this._solid([3, height, 3], [px, height / 2, pillarZ], { blocksView: false });
      this._add(new THREE.CylinderGeometry(1.7, 1.1, 2, SEGMENTS), m.darkWood, px, height - 2.4, pillarZ);
      this._add(new THREE.TorusGeometry(1.2, 0.3, 8, SEGMENTS), m.brass, px, 3.2, pillarZ).rotation.x = Math.PI / 2;
    }
    this._box(m.darkWood, [58, 1.4, 1.6], [0, height - 0.4, pillarZ]);
  }

  // A hanging brass lamp by the door, and the warm light that spills outside
  _buildLamp() {
    const m = this.materials;
    const z = ROOM.depth / 2 + 7;
    this._add(new THREE.CylinderGeometry(0.12, 0.12, 4, 6), m.brass, 0, 21, z);
    this._add(new THREE.ConeGeometry(1.6, 1.4, SEGMENTS), m.brass, 0, 19.2, z);
    this._add(new THREE.SphereGeometry(0.9, SEGMENTS, 10), m.glow, 0, 18.2, z).castShadow = false;

    const glow = color(PALETTE.house.light);
    const outside = new THREE.PointLight(glow, 1.5, 70, 1.5);
    outside.position.set(0, 15, z + 3);
    const inside = new THREE.PointLight(glow, 1.3, 60, 1.3);
    inside.position.set(0, 18, -6);
    this.group.add(outside, inside);
  }

  // ---------- muggu (rice-flour drawing on the ground) ----------

  _buildMuggu() {
    // The simple everyday kind: five dots, and one line looping round them
    const texture = drawTexture(512, 512, (ctx) => {
      ctx.translate(256, 256);
      ctx.strokeStyle = ctx.fillStyle = "#ffffff";
      ctx.lineWidth = 13;
      ctx.lineJoin = "round";

      ctx.beginPath();
      for (let i = 0; i <= 240; i++) {
        const a = (i / 240) * Math.PI * 2;
        ctx.lineTo(
          128 * Math.cos(a) + 102 * Math.cos(3 * a),
          128 * Math.sin(a) - 102 * Math.sin(3 * a)
        );
      }
      ctx.stroke();

      for (const [x, y] of [[0, 0], [150, 0], [-150, 0], [0, 150], [0, -150]]) {
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 11),
      new THREE.MeshBasicMaterial({
        map: texture,
        color: color(PALETTE.house.muggu),
        transparent: true,
        depthWrite: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.1, ROOM.depth / 2 + VERANDA.depth + 12);
    this.group.add(mesh);
  }
}
