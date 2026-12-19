# Image textures for the 3D sunflower

Put AI-made (or photographed) images here and list them in `manifest.json`. Each one replaces the painted
colour of that part as soon as it loads; any part not listed keeps the painted texture. The flower's shapes,
petal outlines and bumps stay as they are, so each image only needs to be the **surface**, filling the whole frame.

```json
{
  "petal": "petal.webp",
  "disc":  { "file": "disc.webp", "bump": 2 },
  "leaf":  "leaf.webp",
  "bract": "bract.webp",
  "stem":  "stem.webp"
}
```

`{}` (the default) means "use the painted textures". Keep each file small: WebP, quality ~80.
After changing anything, reload `/flower-lab.html` to check it.

## What each image must look like

| Part | Size, shape | Orientation (this matters: the image is wrapped onto the shape) |
|---|---|---|
| `petal` | 512×1024 portrait | Petal surface filling the frame. **Base at the bottom, tip at the top**, veins running top to bottom. Slightly more orange at the bottom. |
| `disc` | 1024×1024 or 2048×2048 square | Seed head seen **straight from above**, centred, the circle touching all four edges. |
| `leaf` | 1024×512 landscape | Leaf surface. **Stalk end on the left, tip on the right**, the midrib running left to right through the middle. |
| `bract` | 256×512 portrait | Green, hairy bract surface, base at the bottom, tip at the top. |
| `stem` | 256×512 portrait, tiles vertically | Green, hairy stem skin with fibres running top to bottom. Must tile seamlessly top-to-bottom. |

## Prompts

For any image model (FLUX, Stable Diffusion, Midjourney, ChatGPT/DALL·E, Gemini/Imagen). Add "flat even lighting,
no shadows, no background, texture map" to each: the 3D scene adds its own light and shadow, so baked-in
shading makes it look fake.

- **petal:** `macro photograph of a single sunflower ray petal surface filling the entire frame, vertical
  orientation, fine parallel longitudinal veins and ridges, rich golden yellow, slightly orange toward the bottom
  edge, natural colour variation, ultra detailed, flat even lighting, no shadows, texture map, 1:2 portrait`
- **disc:** `top-down orthographic macro photograph of a sunflower seed head only, perfectly centred, the circle
  fills the frame edge to edge, Fibonacci spiral of florets, dark brown-purple centre with green unopened buds at
  the middle, ring of open yellow florets with pollen at the outer edge, no petals, ultra detailed, flat even
  lighting, texture map, square`
- **leaf:** `macro photograph of a sunflower leaf surface filling the entire frame, midrib running horizontally
  through the centre from left to right, branching veins, coarse slightly hairy green texture, natural colour
  variation, flat even lighting, no shadows, texture map, 2:1 landscape`
- **bract:** `macro photograph of a green sunflower bract (phyllary) surface, fine white hairs, vertical
  orientation, filling the frame, flat even lighting, texture map, 1:2 portrait`
- **stem:** `seamless tileable texture of a hairy green sunflower stem skin, fine vertical fibres and short white
  hairs, filling the frame, flat even lighting, no shadows, texture map, 1:2 portrait`
