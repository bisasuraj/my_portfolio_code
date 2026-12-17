import * as THREE from "three";
import { PALETTE } from "./palette.js";
import { toon, drawTexture } from "./toon.js";

// ==========================================
// WELCOME SIGN NEAR THE START
// ==========================================

const TITLE = "Welcome!";
const LINES = [
  "I'm a full-stack software engineer",
  "at KAL, working on complex C# systems.",
  "",
  "Off work: swimming, cooking and",
  "building little worlds like this one.",
];

const PLACE = { x: 54, z: 84 };
const BOARD = { width: 34, height: 19, y: 18 };

export class WelcomeSign {
  constructor(scene, physics) {
    const group = new THREE.Group();
    group.position.set(PLACE.x, 0, PLACE.z);
    group.rotation.y = Math.atan2(-PLACE.x, -PLACE.z); // faces the start
    scene.add(group);

    const wood = toon(PALETTE.house.wood);
    const darkWood = toon(PALETTE.house.darkWood);
    const box = (material, [w, h, d], [x, y, z]) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    };

    const { width, height, y } = BOARD;
    box(wood, [width, height, 1], [0, y, 0]);
    for (const side of [-1, 1]) {
      box(darkWood, [1.8, y + height / 2 + 2, 1.8], [side * (width / 2 + 0.4), (y + height / 2 + 2) / 2, 0]);
      box(darkWood, [width, 1.1, 1.6], [0, y + (side * height) / 2, 0]);
    }

    // Unlit, so it stays readable at night
    const text = new THREE.Mesh(
      new THREE.PlaneGeometry(width - 2, height - 2),
      new THREE.MeshBasicMaterial({ map: this._drawText(), transparent: true, fog: false })
    );
    text.position.set(0, y, 0.55);
    group.add(text);

    physics.addFixedBox({
      size: [width + 2, y + height / 2, 2],
      position: new THREE.Vector3(PLACE.x, (y + height / 2) / 2, PLACE.z),
      quaternion: group.quaternion,
      blocksView: false,
    });
  }

  _drawText() {
    const scale = 48; // canvas pixels per unit
    const [w, h] = [(BOARD.width - 2) * scale, (BOARD.height - 2) * scale];
    return drawTexture(w, h, (ctx) => {
      const css = (hex) => "#" + hex.toString(16).padStart(6, "0");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = css(PALETTE.nameText);
      ctx.font = "bold 150px Georgia, serif";
      ctx.fillText(TITLE, w / 2, 120);
      ctx.fillStyle = css(PALETTE.house.muggu);
      ctx.font = "76px Georgia, serif";
      let y = 290;
      for (const line of LINES) {
        if (line) ctx.fillText(line, w / 2, y, w - 40);
        y += line ? 108 : 56;
      }
    });
  }
}
