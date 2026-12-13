// ==========================================
// PHYSICS OBJECTS IN THE WORLD
// ==========================================
//
// To add an object, add an entry. Fields:
//   type      "box" | "sphere"
//   position  [x, y, z]: where it spawns; a high y means it drops in
//   size      box: [width, height, depth]; sphere: radius
//   mass      relative to the character (70). Lower = easier to push.
//             0 = fixed in place (a wall or platform)
//   color     hex colour (optional, default PALETTE.object in palette.js)
//   label     text printed on each side (optional, boxes only; "\n" = new line)
//   material  name used in physicsConfig.js contacts (optional, default "object")
//
// The character starts at [0, 0, 0] facing +z.

export const SCENE_OBJECTS = [
  {
    type: "box",
    label: "DON'T\nDRAG\nME",
    position: [15, 20, 15],
    size: [10, 10, 10],
    mass: 8,
  },
  {
    type: "box",
    label: "Hi again :)",
    position: [-45, 50, 15],
    size: [8, 8, 8],
    mass: 5,
  },
];
