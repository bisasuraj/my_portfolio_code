import * as THREE from "three";
import { color } from "./palette.js";

// Toon shading: light falls in three flat bands, like a drawn background.
// Used by the house, its furniture and the welcome sign.

const NIGHT = 0.5; // darkens the painted colours, so the lamps stand out

const bands = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
bands.needsUpdate = true;

export const toon = (hex, extra = {}) =>
  new THREE.MeshToonMaterial({ color: color(hex).multiplyScalar(NIGHT), gradientMap: bands, ...extra });

// A texture drawn with canvas commands: draw(ctx) gets a width x height canvas
export const drawTexture = (width, height, draw) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"));
  const texture = new THREE.CanvasTexture(canvas);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = 8;
  return texture;
};
