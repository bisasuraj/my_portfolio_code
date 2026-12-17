import * as THREE from "three";
import { PALETTE } from "./palette.js";
import { toon, drawTexture } from "./toon.js";

// ==========================================
// FURNITURE INSIDE THE HOUSE
// ==========================================
//
// Same coordinates as House.js: x = left/right, z = toward the door, floor at
// y = 0. `house` provides _box, _add and _solid. The middle of the room stays
// clear so she can walk about.

const ROUND = 16; // segments on round things
const FRAME = { width: 13, height: 9.5, y: 14.5 };

export class HouseInterior {
  constructor(house, room) {
    this._house = house;
    this._room = room;
    this._m = { ...house.materials, ...this._createMaterials() };

    this._buildLamp();
    this._buildRug();
    this._buildCot();
    this._buildChest();
    this._buildPots();
    this._buildWindows();
    this._buildFrames();
  }

  _createMaterials() {
    const h = PALETTE.house;
    return {
      clay: toon(h.clay),
      cloth: toon(h.cloth),
      pillow: toon(h.pillow),
      steel: toon(h.steel),
      books: h.books.map((hex) => toon(hex)),
      night: new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.skyTop) }),
      shade: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
    };
  }

  // Soft-looking contact shadow, so furniture doesn't seem to float
  _shade(width, depth, x, z) {
    const mesh = this._house._add(new THREE.PlaneGeometry(width, depth), this._m.shade, x, 0.16, z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = false;
  }

  // ---------- lamp ----------

  _buildLamp() {
    const [x, z] = [9.25, -12]; // between two frames, so it hides neither
    const top = this._room.height;
    this._house._add(new THREE.CylinderGeometry(0.12, 0.12, 4, 6), this._m.brass, x, top - 2, z);
    this._house._add(new THREE.ConeGeometry(2.6, 2, ROUND), this._m.brass, x, top - 4.6, z);
    this._house._add(new THREE.SphereGeometry(1.2, ROUND, 12), this._m.glow, x, top - 5.8, z);
  }

  // ---------- rug ----------

  _buildRug() {
    const h = PALETTE.house;
    const texture = drawTexture(1024, 640, (ctx) => {
      ctx.fillStyle = h.rug[0];
      ctx.fillRect(0, 0, 1024, 640);
      // Borders
      ctx.lineWidth = 22;
      ctx.strokeStyle = h.rug[1];
      ctx.strokeRect(36, 36, 952, 568);
      ctx.lineWidth = 8;
      ctx.strokeStyle = h.rug[2];
      ctx.strokeRect(66, 66, 892, 508);
      // A row of nested diamonds
      const diamond = (x, size, fill) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(x, 320 - size);
        ctx.lineTo(x + size * 0.75, 320);
        ctx.lineTo(x, 320 + size);
        ctx.lineTo(x - size * 0.75, 320);
        ctx.fill();
      };
      for (const x of [212, 512, 812]) {
        diamond(x, 190, h.rug[1]);
        diamond(x, 140, h.rug[0]);
        diamond(x, 95, h.rug[2]);
        diamond(x, 45, h.rug[0]);
      }
      // Small triangles along both long edges
      ctx.fillStyle = h.rug[2];
      for (let x = 90; x < 930; x += 60) {
        for (const [edge, tip] of [[82, 118], [558, 522]]) {
          ctx.beginPath();
          ctx.moveTo(x, edge);
          ctx.lineTo(x + 50, edge);
          ctx.lineTo(x + 25, tip);
          ctx.fill();
        }
      }
    });
    const rug = this._house._box(toon(0xffffff, { map: texture }), [28, 0.1, 17.5], [0, 0.2, -4]);
    rug.castShadow = false;
  }

  // ---------- cot (wooden frame with a woven top) ----------

  _buildCot() {
    const m = this._m;
    const [x, z, width, length, height] = [22.5, -10, 11, 23, 5];
    const weave = drawTexture(512, 512, (ctx) => {
      ctx.fillStyle = PALETTE.house.weave[0];
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = PALETTE.house.weave[1];
      ctx.lineWidth = 7;
      for (let i = -512; i < 1024; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 512, 512);
        ctx.moveTo(i + 512, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
      }
    });

    this._shade(width + 1, length + 1, x, z);
    this._house._box(toon(0xffffff, { map: weave }), [width, 0.5, length], [x, height, z]);
    for (const side of [-1, 1]) {
      this._house._box(m.wood, [1, 1, length + 1], [x + (side * width) / 2, height, z]);
      this._house._box(m.wood, [width + 1, 1, 1], [x, height, z + (side * length) / 2]);
      for (const end of [-1, 1]) {
        const leg = [x + (side * width) / 2, 3.2, z + (end * length) / 2];
        this._house._add(new THREE.CylinderGeometry(0.9, 0.6, 6.4, ROUND), m.darkWood, ...leg);
        this._house._add(new THREE.SphereGeometry(0.95, ROUND, 10), m.darkWood, leg[0], 6.6, leg[2]);
      }
    }

    // Pillow and a folded blanket
    const pillow = this._house._add(new THREE.SphereGeometry(1, ROUND, 12), m.pillow, x, 6.3, z - 8);
    pillow.scale.set(4, 1.2, 2.2);
    this._house._box(m.cloth, [width - 1.5, 0.9, 6], [x, 5.8, z + 7.5]);
    this._house._box(m.pillow, [width - 1.4, 0.3, 1], [x, 6.2, z + 6]);

    this._house._solid([width + 1, 8, length + 1], [x, 4, z], { blocksView: false });
  }

  // ---------- wooden chest with books and a tumbler ----------

  _buildChest() {
    const m = this._m;
    const [x, z] = [-25, -8];
    this._shade(9, 16, x, z);
    this._house._box(m.wood, [7, 6.5, 14], [x, 3.25, z]);
    this._house._box(m.darkWood, [7.6, 0.8, 14.6], [x, 6.8, z]);
    for (const dz of [-5.5, 5.5]) this._house._box(m.brass, [7.3, 6.6, 0.7], [x, 3.4, z + dz]);
    this._house._box(m.brass, [0.4, 1.6, 1.6], [x + 3.6, 4.6, z]);

    let y = 7.2;
    m.books.forEach((material, i) => {
      const book = this._house._box(material, [4.4, 0.9, 3.2], [x, y + 0.45, z - 3.5]);
      book.rotation.y = (i - 1) * 0.18;
      y += 0.9;
    });
    this._house._add(new THREE.CylinderGeometry(0.85, 0.65, 2, ROUND), m.steel, x, 8.2, z + 3.5);

    this._house._solid([7.6, 8, 14.6], [x, 4, z], { blocksView: false });
  }

  // ---------- clay water pots in the corner ----------

  _buildPots() {
    const pot = (x, z, size) => {
      // Outline of half a pot, spun round to make it
      const outline = [[0, 0], [1.6, 0.1], [2.6, 1], [3, 2.3], [2.6, 3.6], [1.5, 4.5], [1.3, 4.9], [1.9, 5.4]];
      const points = outline.map(([r, y]) => new THREE.Vector2(r * size, y * size));
      const mesh = this._house._add(new THREE.LatheGeometry(points, 24), this._m.clay, x, 0.1, z);
      mesh.material.side = THREE.DoubleSide;
      const stripe = this._house._add(new THREE.TorusGeometry(2.72 * size, 0.14 * size, 6, 28), this._m.pillow, x, 3.35 * size, z);
      stripe.rotation.x = Math.PI / 2;
      this._shade(6.4 * size, 6.4 * size, x, z);
      this._house._solid([5 * size, 6 * size, 5 * size], [x, 3 * size, z], { blocksView: false });
    };
    pot(-24.5, 10, 1.25);
    pot(-25.5, 3.5, 0.85);
  }

  // ---------- windows, seen from inside ----------

  _buildWindows() {
    const m = this._m;
    const size = 10;
    const wall = this._room.width / 2 - 1;
    for (const side of [-1, 1]) {
      const x = side * wall;
      const inward = -side;
      this._house._box(m.night, [0.2, size, size], [x + inward * 0.1, 13, 0]);
      for (const s of [-1, 1]) {
        this._house._box(m.darkWood, [1, size + 2.4, 1.2], [x + inward * 0.3, 13, s * 5.6]);
        this._house._box(m.darkWood, [1, 1.2, size + 2.4], [x + inward * 0.3, 13 + s * 5.6, 0]);
      }
      for (const z of [-3, -1, 1, 3]) this._house._box(m.darkWood, [0.45, size, 0.45], [x + inward * 0.5, 13, z]);
    }
  }

  // ---------- picture frames (for projects) ----------

  // Empty for now. this.pictures holds the four picture meshes, left to right
  // on the back wall and then the left wall; give one a texture to fill it.
  _buildFrames() {
    const back = -this._room.depth / 2 + 1;
    const left = -this._room.width / 2 + 1;
    const spots = [
      { x: -18.5, z: back, turn: 0 },
      { x: 0, z: back, turn: 0 },
      { x: 18.5, z: back, turn: 0 },
      { x: left, z: -15, turn: Math.PI / 2 },
    ];

    this.pictures = spots.map(({ x, z, turn }) => {
      const group = new THREE.Group();
      group.position.set(x, FRAME.y, z);
      group.rotation.y = turn;
      this._house.group.add(group);

      const part = (material, w, h, d, px, py, pz) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(px, py, pz);
        group.add(mesh);
        return mesh;
      };
      const { width, height } = FRAME;
      for (const s of [-1, 1]) {
        part(this._m.darkWood, 0.9, height + 1.8, 0.9, (s * (width + 0.9)) / 2, 0, 0.45);
        part(this._m.darkWood, width + 1.8, 0.9, 0.9, 0, (s * (height + 0.9)) / 2, 0.45);
      }
      part(this._m.brass, width, height, 0.2, 0, 0, 0.12);

      const picture = new THREE.Mesh(
        new THREE.PlaneGeometry(width - 0.7, height - 0.7),
        toon(PALETTE.house.canvas)
      );
      picture.position.z = 0.3;
      group.add(picture);
      return picture;
    });
  }
}
