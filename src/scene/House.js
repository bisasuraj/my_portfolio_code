import * as THREE from "three";
import { PALETTE, color } from "./palette.js";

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
// Inside, the camera sits above the doorway and only turns to follow her
const INDOOR_CAMERA = { y: 23.5, fromFrontWall: 2.5 };
// She counts as inside once past `enter`, until she comes back past `leave`
// (distance from the front wall; the gap stops the view flickering between them)
const THRESHOLD = { enter: 11, leave: 6 };

const SEGMENTS = 14;
const NIGHT = 0.5; // darkens the painted colours, so the lamps stand out

export class House {
  constructor(scene, physics) {
    this._physics = physics;
    this._isInside = false;
    this.group = new THREE.Group();
    this.group.position.set(PLACE.x, 0, PLACE.z);
    this.group.rotation.y = PLACE.facing;
    this.group.updateMatrixWorld();
    this._materials = this._createMaterials();

    this._buildWalls();
    this._buildWindows();
    this._buildRoof();
    this._buildVeranda();
    this._buildLamp();
    this._buildMuggu();

    this._indoorView = {
      position: this.group.localToWorld(
        new THREE.Vector3(0, INDOOR_CAMERA.y, ROOM.depth / 2 - INDOOR_CAMERA.fromFrontWall)
      ),
      direction: new THREE.Vector3(0, 0, -1).applyQuaternion(this.group.quaternion), // into the room
    };

    scene.add(this.group);
  }

  // ---------- where she is ----------

  // Call once a frame. Returns the fixed camera view while she is in the room,
  // or null when she is outside.
  updateView(position) {
    const { x, z } = this.group.worldToLocal(position.clone());
    // The margin only matters in line with the doorway; the corners are always inside
    const atDoor = Math.abs(x) < DOOR.width / 2 + 2;
    const margin = !atDoor ? 0 : this._isInside ? THRESHOLD.leave : THRESHOLD.enter;
    this._isInside =
      Math.abs(x) < ROOM.width / 2 && z > -ROOM.depth / 2 && z < ROOM.depth / 2 - margin;
    return this._isInside ? this._indoorView : null;
  }

  // In the doorway or under the veranda roof, where the camera has no room to swing
  isOnVeranda(position) {
    const { x, z } = this.group.worldToLocal(position.clone());
    const front = ROOM.depth / 2 + VERANDA.depth + VERANDA.overhang;
    return Math.abs(x) < ROOM.width / 2 + ROOF.overhang && z > ROOM.depth / 2 - THRESHOLD.enter && z < front;
  }

  // Toon shading: light falls in three flat bands, like a drawn background
  _createMaterials() {
    const bands = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
    bands.needsUpdate = true;
    const toon = (hex, extra = {}) =>
      new THREE.MeshToonMaterial({ color: color(hex).multiplyScalar(NIGHT), gradientMap: bands, ...extra });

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
    const m = this._materials;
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
      this._box(m.wall, [w, height, d], [x, height / 2, z]);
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

  _buildWindows() {
    const m = this._materials;
    const size = { w: 10, h: 10, y: 13 };
    const front = ROOM.depth / 2 + ROOM.wall / 2;
    const side = ROOM.width / 2 + ROOM.wall / 2;
    const spots = [
      { x: -19, z: front, turn: 0 },
      { x: 19, z: front, turn: 0 },
      { x: -side, z: 0, turn: -Math.PI / 2 },
      { x: side, z: 0, turn: Math.PI / 2 },
    ];

    for (const spot of spots) {
      const pane = new THREE.Group();
      pane.position.set(spot.x, size.y, spot.z);
      pane.rotation.y = spot.turn;
      this.group.add(pane);

      const part = (material, w, h, d, x, y, z) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(x, y, z);
        pane.add(mesh);
      };
      part(m.glow, size.w, size.h, 0.2, 0, 0, 0.1);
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

  // One flat roof face. Corners go: eave left, eave right, top right, top left
  // (seen from outside). Tiles always run straight down the slope.
  _roofFace(corners) {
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
    this._add(geometry, this._materials.tiles, 0, 0, 0);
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
    const m = this._materials;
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
    const m = this._materials;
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
    const m = this._materials;
    const z = ROOM.depth / 2 + 7;
    this._add(new THREE.CylinderGeometry(0.12, 0.12, 4, 6), m.brass, 0, 21, z);
    this._add(new THREE.ConeGeometry(1.6, 1.4, SEGMENTS), m.brass, 0, 19.2, z);
    this._add(new THREE.SphereGeometry(0.9, SEGMENTS, 10), m.glow, 0, 18.2, z).castShadow = false;

    const glow = color(PALETTE.house.light);
    const outside = new THREE.PointLight(glow, 1.5, 70, 1.5);
    outside.position.set(0, 15, z + 3);
    const inside = new THREE.PointLight(glow, 1.3, 60, 1.3);
    inside.position.set(0, 19, 0);
    this.group.add(outside, inside);
  }

  // ---------- muggu (rice-flour drawing on the ground) ----------

  _buildMuggu() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    ctx.translate(512, 512);
    ctx.strokeStyle = ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 11;
    ctx.lineCap = "round";

    const dot = (x, y, r = 11) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const around = (count, draw, offset = 0) => {
      for (let i = 0; i < count; i++) {
        ctx.save();
        ctx.rotate(((i + offset) / count) * Math.PI * 2);
        draw();
        ctx.restore();
      }
    };
    const petal = (from, to, width) => {
      const mid = (from + to) / 2;
      ctx.beginPath();
      ctx.moveTo(0, -from);
      ctx.bezierCurveTo(width, -mid + 20, width * 0.7, -to + 50, 0, -to);
      ctx.bezierCurveTo(-width * 0.7, -to + 50, -width, -mid + 20, 0, -from);
      ctx.stroke();
    };

    dot(0, 0, 18);
    around(8, () => { petal(40, 220, 62); dot(0, -130); });
    around(8, () => { petal(150, 350, 92); dot(0, -275, 13); }, 0.5);
    // A single looping line woven round a ring of dots
    ctx.beginPath();
    for (let i = 0; i <= 720; i++) {
      const a = (i / 720) * Math.PI * 2;
      const r = 400 + 42 * Math.cos(a * 16);
      ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 720; i++) {
      const a = (i / 720) * Math.PI * 2;
      const r = 400 - 42 * Math.cos(a * 16);
      ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
    }
    ctx.stroke();
    around(16, () => dot(0, -400, 10));
    around(16, () => dot(0, -480, 9), 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 8;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshBasicMaterial({
        map: texture,
        color: color(PALETTE.house.muggu),
        transparent: true,
        depthWrite: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.1, ROOM.depth / 2 + VERANDA.depth + 20);
    this.group.add(mesh);
  }
}
