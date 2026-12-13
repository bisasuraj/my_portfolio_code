import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const t = doc.getRoot().listMaterials()[0].getBaseColorTexture();
fs.writeFileSync(process.argv[3], t.getImage()); console.log(t.getMimeType());
