// ==========================================
// PHYSICS SETTINGS — every tunable lives here
// ==========================================
//
// Scale: 1 unit = 10 cm (the character is ~16.6 units = 1.66 m tall).
//
// Mass: only the ratio to the character (70) matters. Measured with the
// settings below (box on the ground, friction 0.4):
//   mass 5–35    walking pushes it along; running knocks it away
//   mass ~70     walking barely budges it; running shoves it
//   mass 150+    doesn't move; she stops against it
//   mass 0       fixed in place (walls, platforms)

export const PHYSICS_CONFIG = {
  // Real earth gravity at this scale (9.82 m/s² = 98.2 units/s²).
  // Friction scales with gravity, so a much lower value makes pushed objects
  // slide away like on ice. Objects also fall faster than before; use about
  // -40 if you want floatier drops.
  gravity: -98.2,

  // Simulation steps run at a fixed rate; up to maxSubSteps catch-up steps per frame.
  fixedTimeStep: 1 / 60,
  maxSubSteps: 3,
  solverIterations: 10, // higher = stacked/pushed objects jitter less, costs a little CPU

  // Friction (0 = ice, 1 = rubber) and restitution (0 = no bounce, 1 = full bounce)
  // for each pair of material names. Objects pick a material in sceneObjects.js.
  // Any pair not listed uses `defaultContact`.
  defaultContact: { friction: 0.4, restitution: 0.2 },
  contacts: [
    { between: ["object", "ground"], friction: 0.4, restitution: 0.3 },
    { between: ["object", "object"], friction: 0.4, restitution: 0.1 },
    // Zero friction so the character slides along objects instead of
    // sticking to them or dragging them sideways.
    { between: ["character", "object"], friction: 0.0, restitution: 0.0 },
  ],

  character: {
    mass: 70,
    // How fast her real velocity can change (units/s²). It also caps how hard
    // she can push: push force = mass × maxAcceleration. Higher feels snappier;
    // lower makes objects feel heavier. Walking speed is ~10, running ~50.
    maxAcceleration: 250,
    // Spheres stacked from the feet up, sized to the model
    // (legs/torso ~2.1 units from the centre, head with hair ~2.7).
    // `y` is the sphere centre's height above the feet.
    spheres: [
      { y: 2.2, radius: 2.2 },
      { y: 6.6, radius: 2.2 },
      { y: 11.0, radius: 2.2 },
      { y: 14.4, radius: 2.2 },
    ],
  },

  // Letters of the name (scene/NameLetters.js). When she hits one faster than
  // popSpeed (so only when running), every letter within popRadius is blown up
  // (popUp) and away from her (popOut), in units/s, and spins (popSpin,
  // radians/s). It fades with distance and scales with her speed.
  letters: { mass: 4, popSpeed: 20, popRadius: 24, popUp: 50, popOut: 30, popSpin: 9 },

  // Mouse/touch dragging: a held object is steered toward the pointer.
  // followSpeed: how quickly it catches up (higher = snappier, per second).
  // maxSpeed: speed cap in units/s, so a fast flick can't fling it away.
  drag: { followSpeed: 8, maxSpeed: 60 },
};
