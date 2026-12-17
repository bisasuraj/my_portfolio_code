import * as THREE from "three";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry";
import { PHYSICS_CONFIG } from "../physics/physicsConfig.js";
import { IS_TOUCH } from "../core/device.js";
import { PALETTE, color } from "./palette.js";

// ==========================================
// MY NAME, AS LETTERS SHE CAN KNOCK OVER
// ==========================================
//
// Every letter is its own physics object standing on the ground. They sleep
// (cost nothing) until something hits them. R flies them back into place; on
// touch screens they go back by themselves.
//
// Layout: z = distance in front of where the character starts.
const LINES = [
  { text: "B.Suraj", size: 13, depth: 3.5, z: 74 },
  { text: "Software Developer", size: 5, depth: 2, z: 42 },
];
const CENTRE_X = -4;
const FACING = Math.PI; // turned toward the character's start position

const RETURN_SECONDS = 0.9; // flight time back into place
const RETURN_STAGGER = 0.03; // delay between letters, so they ripple back
const TOUCH_RETURN_AFTER = 8; // seconds at rest before going back on touch screens

export class NameLetters {
  constructor(scene, physics, font) {
    this._physics = physics;
    this._letters = [];
    this._restTime = 0;
    this._blastCooldown = 0;
    this._returnTime = null; // seconds since the return started, or null

    for (const line of LINES) this._createLine(scene, font, line);

    document.addEventListener("keydown", (event) => {
      if (event.code === "KeyR" && !event.ctrlKey && !event.metaKey) this.reset();
    });
  }

  _createLine(scene, font, { text, size, depth, z }) {
    const scale = size / font.data.resolution;
    const advance = (char) => font.data.glyphs[char].ha * scale;
    const width = [...text].reduce((sum, char) => sum + advance(char), 0);

    const material = new THREE.MeshPhongMaterial({
      color: color(PALETTE.nameText),
      emissive: color(PALETTE.nameGlow),
      fog: false,
    });
    const geometries = {}; // repeated letters share one geometry
    const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), FACING);

    let cursor = -width / 2;
    for (const char of text) {
      if (char !== " ") {
        const glyph = (geometries[char] ??= this._createGlyph(font, char, size, depth));
        const { mesh, body } = this._physics.addObject(
          {
            type: "letter",
            geometry: glyph.geometry,
            size: glyph.size,
            position: [CENTRE_X - (cursor + glyph.centreX), glyph.size[1] / 2, z],
            mass: PHYSICS_CONFIG.letters.mass,
          },
          scene,
          material
        );
        body.quaternion.copy(quaternion);
        body.initQuaternion.copy(quaternion);
        body.previousQuaternion.copy(quaternion);
        body.interpolatedQuaternion.copy(quaternion);
        body.aabbNeedsUpdate = true;
        mesh.quaternion.copy(quaternion);
        body.sleep();
        body.addEventListener("collide", (event) => this._onHit(event));

        this._letters.push({
          body,
          home: mesh.position.clone(),
          homeRotation: quaternion,
          from: new THREE.Vector3(),
          fromRotation: new THREE.Quaternion(),
          mask: body.collisionFilterMask,
        });
      }
      cursor += advance(char);
    }
  }

  // Geometry centred on its own middle, so it lines up with its physics box
  _createGlyph(font, char, size, depth) {
    const geometry = new TextGeometry(char, {
      font,
      size,
      height: depth,
      curveSegments: 8,
      bevelEnabled: true,
      bevelThickness: size * 0.05,
      bevelSize: size * 0.04,
      bevelSegments: 3,
    });
    // A letter with a tail stands on it, so "j" would tower over the rest:
    // shrink it to the height of a capital
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    const capital = size * 1.05;
    if (min.y < -size * 0.1 && max.y - min.y > capital) {
      geometry.scale(1, capital / (max.y - min.y), 1);
      geometry.computeVertexNormals();
    }
    geometry.computeBoundingBox();
    const centre = geometry.boundingBox.getCenter(new THREE.Vector3());
    const box = geometry.boundingBox.getSize(new THREE.Vector3());
    geometry.translate(-centre.x, -centre.y, -centre.z);
    return { geometry, size: box.toArray(), centreX: centre.x };
  }

  // Running into a letter blasts it and its neighbours; walking just tips it over
  _onHit(event) {
    if (this._blastCooldown > 0 || !this._physics.isCharacter(event.body)) return;
    const { popSpeed, popRadius, popUp, popOut, popSpin } = PHYSICS_CONFIG.letters;
    const runner = event.body;
    const speed = Math.hypot(runner.velocity.x, runner.velocity.z);
    if (speed < popSpeed) return;
    this._blastCooldown = 0.25; // one blast per row she crosses, not one per letter

    for (const { body } of this._letters) {
      const dx = body.position.x - runner.position.x;
      const dz = body.position.z - runner.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > popRadius) continue;

      const strength = Math.min(speed / 50, 1) * (1 - distance / popRadius);
      const spin = () => (Math.random() * 2 - 1) * popSpin * strength;
      // Away from her, plus some of her own direction
      const out = (popOut * strength) / (distance || 1);
      body.wakeUp();
      body.velocity.x += dx * out + runner.velocity.x * 0.4 * strength;
      body.velocity.z += dz * out + runner.velocity.z * 0.4 * strength;
      body.velocity.y += popUp * strength * (0.6 + Math.random() * 0.4);
      body.angularVelocity.set(spin(), spin(), spin());
    }
  }

  // Fly every letter back to where it started
  reset() {
    if (this._returnTime !== null) return;
    this._returnTime = 0;
    for (const letter of this._letters) {
      const { body } = letter;
      letter.from.copy(body.position);
      letter.fromRotation.copy(body.quaternion);
      body.collisionFilterMask = 0; // pass through everything on the way
      body.sleep();
    }
  }

  // character: her physics body
  update(dt, character) {
    this._blastCooldown -= dt;
    if (this._returnTime !== null) {
      this._updateReturn(dt);
      return;
    }
    this._makeSolid(character);
    if (IS_TOUCH) this._updateAutoReturn(dt);
  }

  _updateReturn(dt) {
    this._returnTime += dt;
    let done = true;

    this._letters.forEach((letter, i) => {
      const t = THREE.MathUtils.clamp((this._returnTime - i * RETURN_STAGGER) / RETURN_SECONDS, 0, 1);
      if (t < 1) done = false;
      const eased = THREE.MathUtils.smootherstep(t, 0, 1);

      const position = new THREE.Vector3().lerpVectors(letter.from, letter.home, eased);
      const hop = Math.min(letter.from.distanceTo(letter.home) * 0.3, 12);
      position.y += Math.sin(eased * Math.PI) * hop;
      const rotation = new THREE.Quaternion().slerpQuaternions(letter.fromRotation, letter.homeRotation, eased);

      const { body } = letter;
      for (const p of [body.position, body.previousPosition, body.interpolatedPosition]) p.copy(position);
      for (const q of [body.quaternion, body.previousQuaternion, body.interpolatedQuaternion]) q.copy(rotation);
      body.aabbNeedsUpdate = true;
    });

    if (done) this._returnTime = null;
  }

  // Returned letters become solid again, except any she is standing in:
  // those wait until she steps away, so they aren't shoved out of place
  _makeSolid(character) {
    for (const { body, mask } of this._letters) {
      if (body.collisionFilterMask === mask) continue;
      const distance = Math.hypot(
        body.position.x - character.position.x,
        body.position.z - character.position.z
      );
      if (distance > body.boundingRadius + 3) body.collisionFilterMask = mask;
    }
  }

  // Touch screens have no R key: go back once everything has been still for a while
  _updateAutoReturn(dt) {
    const moved = this._letters.some(({ body, home }) => home.distanceToSquared(body.position) > 0.25);
    const still = this._letters.every(({ body }) => body.velocity.lengthSquared() < 0.25);
    this._restTime = moved && still ? this._restTime + dt : 0;
    if (this._restTime > TOUCH_RETURN_AFTER) {
      this._restTime = 0;
      this.reset();
    }
  }
}
