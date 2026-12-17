// ==========================================
// COLOUR PALETTE — every scene colour lives here
// ==========================================
//
// Built around the character's outfit: yellow trousers, cyan trim, red shoes,
// grey top. A deep blue night is yellow's complementary colour, so she stands
// out; the accents reuse her clothing colours so everything feels related.
//
// Colours are written as they should appear on screen (sRGB, like a colour
// picker). Use color() when passing one to a three.js material, light or fog:
// the renderer outputs sRGB, and this three.js version would otherwise treat
// the hex as linear and show it washed out. The sky shader takes raw hex.

import * as THREE from "three";

export const color = (hex) => new THREE.Color(hex).convertSRGBToLinear();

export const PALETTE = {
  // Sky gradient and the fog that blends the ground into it
  skyTop: 0x060b1f, // deep navy
  skyHorizon: 0x24405e, // dusky blue
  fog: 0x24405e, // same as skyHorizon, so the far ground melts into the sky

  // Lighting: cool moonlight from above, a dim violet bounce from below
  moonLight: 0xf2f0ff, // near-neutral so her yellow stays yellow (cool light turns it olive)
  hemiSky: 0xc9d3ec, // only slightly cool, so the fill light keeps her colours true
  hemiGround: 0x6b6378, // soft violet bounce; too dark and her trousers turn mustard

  ground: 0x263a49, // dark slate; the yellow trousers pop against it

  // Text
  nameText: 0xffd45a, // warm yellow, echoes the trousers
  nameGlow: 0xa07812, // added on top so the name stays bright yellow at night
  bodyText: 0x8fd8de, // soft cyan, echoes the trim
  linkGlow: [143, 216, 222], // RGB of bodyText, for the LinkedIn glow

  // Physics objects default colour (sceneObjects.js can override per object)
  object: 0xd2654c, // soft coral, echoes the shoes

  // House (House.js)
  house: {
    wall: 0xf0dfb8, // limewashed cream
    band: 0xa8503b, // red oxide
    floor: 0x9a4a38, // red oxide floor
    wood: 0x9a6238,
    darkWood: 0x6b3f22,
    ridge: 0x9c4735,
    tiles: ["#c4614a", "#b9573f", "#cf6f55", "#bd5c48"], // terracotta
    tileGap: "#8a3d2c",
    brass: 0xe2b84e,
    glow: 0xffcf70, // lamp and windows
    light: 0xffb45c, // the light they give off
    muggu: 0xf7f3e8, // rice flour

    // Furniture (HouseInterior.js)
    clay: 0xb8623c,
    cloth: 0x2f7f86, // teal blanket
    pillow: 0xf2ead6,
    steel: 0xc9d2d8,
    books: [0x2f7f86, 0xd2654c, 0xe2b84e],
    rug: ["#8c2f3a", "#e2b84e", "#2f7f86"],
    weave: ["#e8d9b0", "#b89a62"],
    canvas: 0xd9cdb0, // empty pictures
  },

  // Yard (Yard.js)
  yard: {
    stone: 0x8f97a3,
    darkStone: 0x6c7482,
    rope: 0xcbb285,
    water: 0x2b5a78,
    leaves: [0x2f6b52, 0x3f8560, 0x5a9e68], // underside to top
    grass: [0x3f7f66, 0x4d8f6a, 0x35705f],
    flowers: [0xffd45a, 0xf08a6b, 0xf7f3e8],
  },

  // Park (Park.js)
  park: {
    lawn: [0x33635a, 0x3d7565], // edge, middle
    paving: ["#b3a78f", "#a3967e", "#c0b49c", "#988b75"],
    pavingGap: "#6f6655",
    pathEdge: 0x6f6655,
    bank: 0x9c9077, // sand round the pond
    water: [0x2b5a78, 0x234a68], // edge, deep
    board: 0xe9dcbc, // empty boards
    lotus: 0xf0a3b4,
    lotusLeaf: 0x3f8560,
    reed: [0x4d8f6a, 0x3f7f66],
    blossom: [0xb5607f, 0xd98aa3, 0xf2b6c4], // underside to top
    petal: 0xffc4d2,
    ashoka: [0x27594a, 0x2f6b52],
    hills: [0x27495a, 0x2b5160],
    flowers: [0xf2b6c4, 0xffd45a, 0xf7f3e8, 0xb79be0],
  },
};
