# Character conversion (FBX → compressed GLB)

The site loads `public/resources/character/character.glb`: the Mixamo character, its textures and the idle/walk/run/dance animations in one file (about 1.8 MB, down from about 24 MB of FBX).

The original FBX files are kept in `source/`. They are not deployed, because Vite only publishes `public/`.

## Why it was 24 MB

`character.fbx` had four 4096×4096 PNG textures embedded in it (19.5 MB). The mesh itself is small. The specular texture is a flat 56/255 everywhere, so `CharacterController.js` folds it into the material's specular colour. The glossiness texture was never used: three.js's FBXLoader skips it.

## Re-running the conversion (no Blender needed)

1. **FBX → GLB.** This uses three.js itself, so the result matches what the site rendered from FBX. Run these from the repo root:
   ```bash
   npx vite
   ```
   Open http://localhost:5173/my_portfolio_code/tools/convert-character/convert.html
   In the browser console, run this. It downloads `character_raw.glb`:
   ```js
   const r = await run(4096);
   const a = document.createElement('a');
   a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.b64), c => c.charCodeAt(0))]));
   a.download = 'character_raw.glb'; a.click();
   ```
2. **Compress.**
   ```bash
   G="npx @gltf-transform/cli@4"
   $G dedup character_raw.glb a.glb && $G prune a.glb a.glb && $G resample a.glb a.glb
   $G resize a.glb a.glb --width 2048 --height 2048
   $G webp a.glb a.glb --quality 85
   $G meshopt a.glb public/resources/character/character.glb --level medium
   ```

The mesh is never simplified, so geometry and animations are unchanged. Only the textures are resized (4096 → 2048) and compressed (WebP).

## Skin tone (applied 2026-12-13)

The skin was recoloured to `#B06C49` (medium warm brown) by editing the colour texture. Run this between steps 1 and 2 above:

```bash
cd tools/convert-character
npm i --no-save @gltf-transform/core @gltf-transform/extensions
node extract-texture.mjs character_raw.glb diffuse.png         # the GLB stores it upside down, so edit this copy, not the FBX PNG
python3 recolor-skin.py diffuse.png diffuse_skin.png B06C49 mask.png   # any hex; check mask.png
node replace-texture.mjs character_raw.glb diffuse_skin.png character_raw.glb
```
