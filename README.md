# sunflower.co.zw

The home page of **delowe projects** and the home of the Linc landing page. Static HTML, no build step,
deployed by Vercel on every push to `main`.

| Address | Shows |
|---|---|
| https://sunflower.co.zw (and `www.`) | `frontend/index.html`: the home page, with Linc pinned as a project |
| https://linc.sunflower.co.zw | `frontend/linc/`: the Linc landing page (Windows download, Android closed-test sign-up) |
| https://sunflower.co.zw/linc/ | the same landing page, by path |
| https://amazwi.sunflower.co.zw | `frontend/amazwi/`: the Amazwi site (a copy of `amazwi/web/`); downloads go to github.com/deloweProjects/amazwi-app/releases/latest. `/inzwi/` redirects here. Full flow: `web/README.md` in the amazwi repo |

## How it connects

```
sunflower.co.zw  --click the Linc card-->  linc.sunflower.co.zw/#in   (the "#in" plays the entry reveal once)
        \                                        |
         \__ both are ONE Vercel project         +-- Windows button  -> github.com/deloweProjects/LincApp/releases/latest
             (root directory: frontend/)         +-- Android button  -> Google Form (closed-test sign-up) -> Google Play
                                                 +-- same page also lives at deloweprojects.github.io/LincApp (GitHub Pages)
```

`frontend/vercel.json` sends any request whose host is `linc.sunflower.co.zw` to `frontend/linc/`
(`routes`, not `rewrites`, so it beats the home page's own `/`). The root `vercel.json` is the same
thing plus `"outputDirectory": "frontend"` in case the Vercel root directory is ever changed.

## Layout

```
frontend/index.html       home page (hand-edited)
frontend/assets/sunflower/ the 3D sunflower module (see below); frontend/flower-lab.html views it alone
frontend/linc-icon-sm.webp
frontend/linc/            the Linc landing page: index.html, privacy.html, img/ (screenshots, video, wallpaper)
frontend/amazwi/          the Amazwi site: index.html, styles.css, assets/ (copied from the amazwi repo's web/)
frontend/vercel.json      host routing
vercel.json               same routing + outputDirectory
tools/gen_home.py         writes frontend/index.html (python tools/gen_home.py)
tools/logo.js             the morphing dot-logo code (a copy is embedded by the generator)
```

## Working on it

- **Home page:** edit `frontend/index.html` directly (`tools/gen_home.py` is an older black-and-white
  version and no longer matches). One warm page; dark mode is the same page at dusk. The sunflower is fixed
  on screen; every element with `data-pose` (`data-pose-m` on phones) is a keyframe for where it sits and
  how it turns, and the scroll engine inline in `index.html` eases between them. "How we work" pins and
  scrolls sideways while the flower lies flat and rolls. Without WebGL the flat `assets/sunflower.webp`
  follows the same poses. Project cards are 3D cards (Atropos 2.0.2).
- **The 3D sunflower:** its own module in `frontend/assets/sunflower/` (Three.js 0.170 from jsDelivr):
  `flower.js` the model (petals, seed head, bracts, stem, leaves; `LOOK` at the top holds the main numbers),
  `textures.js` the painted textures (petal veins and outline, the floret disc, green parts), `lighting.js`
  the sky, sun, back light and tone mapping, `page.js` the home-page hook. Open `/flower-lab.html` on the
  local server to orbit the flower on its own with sliders for opening, exposure and the lights.
  AI-made or photographed surface textures go in `frontend/assets/sunflower/textures/` and are listed in its
  `manifest.json` (`{}` = painted textures); that folder's README has the sizes, orientations and prompts.
- **Linc landing page:** it is a copy of `LincApp/index.html` (deloweProjects/LincApp, GitHub Pages).
  Change it there, copy it here, and change the one `og:image` line to the `linc.sunflower.co.zw` URL.
  Keep both copies identical.
- **Amazwi site:** it is a copy of `web/` in the amazwi repo (deloweProjects/amazwi). Change it there,
  then copy `index.html`, `styles.css` and `assets/` (without `assets/concepts/`) into `frontend/amazwi/`.
  `amazwi.sunflower.co.zw` is routed to it in both `vercel.json` files.
- **Domain:** `linc.sunflower.co.zw` must be listed under the Vercel project, Settings, Domains, and DNS
  must point at Vercel. Both are done.
- **Vercel root directory is `frontend`.** Do not rename that folder without changing the setting.

## History

This repository used to be "Project Sunflower" (a Node backend and a static front end). It was
replaced on 2026-11-12 with ordinary commits, so the old site is still in the history (last commit
`e7d1548`). A complete mirror is kept at `D:\deloweProjects\BACKUP\sunflower-before-linc.git` on the
owner's PC.

The full write-up (all pages, the screenshot pipeline, the Google Form, the CI clean-up) is
`Vibe/distribution/WEBSITES.md` in the private Linc code repository.

The map of the whole workspace (all three repositories, every folder and what it is for) is `WORKSPACE.md` in
the private Linc code repository. On the owner's PC this repo is `D:\deloweProjects\yellow\sunflower`.
