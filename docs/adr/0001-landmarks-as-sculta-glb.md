# Landmarks are modelled in Sculta and shipped as .glb

Landmarks used to be built by hand in three.js code. Their shapes were hard to refine and hard to judge, so each Landmark is now modelled in Sculta. The Sculta source is kept in `models/src/`, and the exported `.glb` goes in `public/models/` and is loaded at runtime. Each model uses named material slots (e.g. `glass`, `steel`, `tip`) that the page recolours from the live CSS palette, so the colours Sculta exports are only placeholders. Named empty nodes (`tip`, `crown`) mark where the night glows go. Props stay in code until they are worth the same treatment.

A Landmark's shape may be measured from someone else's model, as Merdeka 118's is: its folded faces were too hard to get right by eye. Only measurements are taken (outlines at a few heights, the roof slant); a script in `models/src/` generates new geometry from them, so none of the other model's geometry ships. Shipping a downloaded model directly was rejected: 3D Warehouse models may not be redistributed as standalone files, and a `.glb` in `public/` is one.

Vercel doesn't gzip `.glb`, so each export goes through `models/slim-glb.py`. It drops the vertex normals, which the flat-shaded materials don't use, and welds the vertices that were only there to carry them. That makes the file about 3× smaller without a decoder.

## Considered Options

- **Use Sculta only as a sketchpad and copy the shapes back into three.js code**: rejected, because the models would still be hard-coded, which is the problem this change fixes.
- **Bake colours into the .glb**: rejected, because the Landmarks would stop following the weather, day/night and the theme.
