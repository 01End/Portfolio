# The eyes, rendered from code

`render.sh` makes every picture in `public/eyes` and the lid curves in `src/data/lids.json`. There are no model files, textures or photos: feathers, fur, skin, glass and metal are all built in Python and rendered with Blender's Cycles.

```bash
pip install bpy OpenEXR pillow scipy
scripts/eyes/render.sh          # all nine, about an hour on four cores
scripts/eyes/render.sh cat      # just one
```

| File | What it makes |
|---|---|
| `falcon.py` | The falcon: pebbled gold ring, wrinkled lids, 15,000 feathers |
| `eye3d.py` | The cat, the horse, the camel and the dog: skin, fur, lashes |
| `lens.py` | The camera lens (its glass and its nine blades are drawn live) |
| `objects.py` | The headlight, the alarm light and the toy's button eye |
| `iris.py` | The irises |
| `kit.py` | Camera, lights, materials, render settings |
| `pack.py` | Packs the layers of one eye into one picture |

Each eye is several layers in one square picture: the face with a hole where the eyeball goes, the shut lids (falcon; the others close by moving their own skin), the hole itself, the iris, the shade on the eyeball, the depth, and how much of the light comes from the warm lamp. `src/eye/shaders.js` puts them back together, sixty times a second.
