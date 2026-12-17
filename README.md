# my_portfolio_code

An interactive 3D portfolio: walk a character around a small world built with Three.js.

**Live:** https://bisasuraj.github.io/my_portfolio_code/ (first load takes a few seconds)

## Controls

| Input | Action |
|---|---|
| W / ↑, S / ↓ | Walk forward / back |
| A / ←, D / → | Turn |
| Shift (hold) | Run |
| Space | Dance |
| Click empty space | Toggle free orbit camera (mouse look) |
| Run into the name | Letters fly apart; R puts them back (automatic on touch) |
| Drag a letter | Push it around (physics) |
| Touch: joystick | Walk; push fully to run |
| Touch: swipe / pinch | Look around / zoom |

## Features

- Animation state machine (idle, walk, run, dance) with cross-fades
- Third-person follow camera with a pointer-lock orbit mode
- Physics with cannon-es: draggable name letters and a character collider
- 3D text and a clickable LinkedIn link
- Character, textures and animations in one compressed 1.8 MB GLB (was 24 MB of FBX)
- Loading screen with progress, shown until the model and all animations are ready
- Mobile support through a virtual joystick

## Stack

Three.js, cannon-es, Vite, GitHub Actions → GitHub Pages

## Project structure

```
src/
├── main.js                         # Entry point
├── core/World.js                   # Scene, physics, character and camera; game loop
├── scene/
│   ├── SceneSetup.js               # Renderer, camera, lights, ground
│   ├── House.js                    # Small Indian house she can walk into
│   ├── HouseInterior.js            # Furniture and picture frames
│   ├── NameLetters.js              # My name as physics letters
│   ├── Scenery.js                  # Shared tools for the yard and park (trees, bushes, solid boxes)
│   ├── Park.js                     # Winding paths, pond and bridge, pavilion, blossom trees, empty boards
│   ├── Yard.js                     # Path, two oil lamps, well, trees, grass, fireflies
│   ├── WelcomeSign.js              # Wooden sign near the start
│   ├── roofFace.js                 # Shared tiled roof shape
│   ├── mergeMeshes.js              # Joins still meshes, for speed
│   ├── toon.js                     # Shared anime-style shading
│   └── TextElements.js             # Floating text and LinkedIn link
├── character/
│   ├── CharacterController.js      # Model/animation loading, movement, loading screen
│   ├── CharacterInput.js           # Keyboard and virtual joystick
│   └── animations/
│       ├── FiniteStateMachine.js   # Generic FSM
│       ├── CharacterFSM.js         # Registers the character states
│       ├── AnimationProxy.js
│       └── states/                 # State, Idle, Walk, Run, Dance
├── camera/ThirdPersonCamera.js     # Follow camera and orbit mode
└── physics/PhysicsWorld.js         # cannon-es world, objects, character collider
public/resources/                   # character.glb (model + animations), fonts, textures
tools/convert-character/            # How character.glb was made from the original FBX (no Blender)
```

## Run locally

```bash
npm install
npm run dev       # dev server
npm run build     # production build in dist/
npm run preview   # serve the build
```

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: it builds the site and publishes `dist/` to the `release` branch, which GitHub Pages serves.
