# Semi Seniors 26' — ASU Medicine Cap Preview

Interactive 3D cap preview for **Ain Shams University · Faculty of Medicine (Semi Seniors 26')**, built with **Vite**, **TypeScript**, **Three.js**, and a Blender-generated `public/cap.glb` model. Students enter their name in Arabic and preview it live as raised warm champagne/gold-cream satin embroidery across the wearer's left (`+X`) side panel.

**Live site:** <https://ohossa.github.io/cap-preview/>

---

## Features

- **Blender-authored 3D model (`public/cap.glb`)**: Unstructured washed-navy 6-panel cotton twill dad cap with curved visor, 4-row brim stitching, radial panel seams, 6 stitched eyelets, top button, rear keyhole strap, brushed antique-brass buckle, and two-tone raised front emblem (`SEMI / SENIORS / 26' / ASU`, stethoscope, tilted orbits, and 4-point sparkle stars).
- **Real-time Arabic side embroidery**: Single RTL Arabic-only input (`lang="ar"`, `dir="rtl"`, placeholder `اكتب اسمك`) rendered horizontally across the curved `+X` `NameArea` patch via a high-resolution `1920×640` runtime `CanvasTexture` + `768×256` tangent-space `normalMap` (`Diwany Thuluth` primary font with `Aref Ruqaa` / `Rakkas` fallbacks). Strips Latin letters and digits, preserves Arabic word spaces, enforces a 14-character limit, and keeps `NameArea` transparent when blank.
- **Studio Three.js viewer**: `ACESFilmicToneMapping`, sRGB output, `RoomEnvironment` PMREM reflections, soft studio + radial contact shadows on desktop (`high` tier), DPR capped at `<= 2`, `OrbitControls` with drag-to-rotate, double-click hero reset, and gentle auto-rotate until first interaction, and responsive layout down to `360px` width.
- **Offline-safe self-hosted fonts & subpath build**: Self-hosted `Diwany Thuluth` (`woff2` + `ttf`) and `@fontsource/*` `.woff2` fonts with Vite `base: "./"` so the built `dist/` bundle runs identically at `/` and `/cap-preview/`.

---

## Local Development, Build & Tests

### Prerequisites

- **Node.js 22+** and **npm**
- **Python 3.12+** (pure standard library for GLB validation; `Pillow` and `numpy` if regenerating textures with Blender)
- **Blender 5.3** (only needed when regenerating `public/cap.glb`)

### Commands

```bash
# Install dependencies
npm ci

# Validate public/cap.glb against the model contract
npm run validate:glb

# Start Vite dev server
npm run dev

# Type-check TypeScript
npm run typecheck

# Build production bundle into dist/
npm run build

# Preview built dist/ locally on http://127.0.0.1:4173
npm run preview

# Install Playwright Chromium & run the 20-test suite
npx playwright install --with-deps chromium
npm test

# Capture visual QA screenshots into docs/qa/
npm run qa:screenshots
```

---

## Blender 3D Asset Pipeline

`public/cap.glb` is generated deterministically from `tools/create_cap_blender.py` and verified by `tools/validate_glb.py`:

```bash
# Regenerate public/cap.glb in headless Blender (macOS)
/Applications/Blender.app/Contents/MacOS/Blender --background --python tools/create_cap_blender.py

# Validate GLB hierarchy, materials, triangle budget, dimensions, and NameArea UVs
python3 tools/validate_glb.py
```

Key `public/cap.glb` contract details (see [`docs/model-contract.md`](docs/model-contract.md)):

- Uncompressed glTF 2.0 binary (`+Y` up, `+Z` front, `+X` wearer's left, root `Cap_Root`)
- 12 named nodes (`Crown`, `BrimTop`, `BrimUnder`, `BrimEdge`, `Button`, `PanelSeams`, `BrimStitching`, `Eyelets`, `FrontEmblem`, `NameArea`, `Strap`, `Buckle`)
- 6 named materials (`Cap_Fabric`, `Cap_Brim`, `Stitch_Thread`, `Emblem_Embroidery`, `Name_Embroidery`, `Buckle_Metal`)
- Triangle budget: `40,000–75,000` triangles (`66,476` in committed `public/cap.glb`, `5.39 MB`)

---

## URL Query Parameters

| Query | Effect |
| --- | --- |
| `?debug=1` | Displays the debug HUD (`fps`, `quality`, `usingGLB`, `drawCalls`, `triangles`, `NameArea` state) |
| `?quality=low` | Forces the lightweight mobile tier (reduced DPR cap, shadows disabled) |
| `?quality=high` | Forces the full desktop tier (`PCFSoftShadowMap`, DPR capped at `2`) |

---

## Documentation & References

- [`reference/cap-front-left-3q.jpg`](reference/cap-front-left-3q.jpg) — Reference front-left 3/4 photograph
- [`reference/cap-front-emblem.jpg`](reference/cap-front-emblem.jpg) — Reference front emblem close-up photograph
- [`docs/reference-analysis.md`](docs/reference-analysis.md) — Visual breakdown of silhouette, fabric, seams, and two-tone embroidery
- [`docs/model-contract.md`](docs/model-contract.md) — Canonical `public/cap.glb` node, material, dimension, and UV contract
- [`docs/visual-qa.md`](docs/visual-qa.md) — Visual QA report and captured screenshots (`docs/qa/`)

---

## CI/CD & GitHub Pages

- [`.github/workflows/tests.yml`](.github/workflows/tests.yml): Runs `npm run validate:glb`, `npm run typecheck`, `npm run build`, and the Playwright suite on pushes and PRs to `main`, uploading `playwright-report/` as an artifact.
- [`.github/workflows/pages.yml`](.github/workflows/pages.yml): Builds `dist/` with Vite and deploys to GitHub Pages on pushes to `main`.

---

## Credits & License

- 3D engine: [Three.js](https://threejs.org/) `0.184.0` (MIT)
- Arabic & UI typography: Self-hosted `arbfonts diwany thuluth Regular` (`Diwany Thuluth`), [`@fontsource/aref-ruqaa`](https://fontsource.org/fonts/aref-ruqaa), [`@fontsource/rakkas`](https://fontsource.org/fonts/rakkas), [`@fontsource/manrope`](https://fontsource.org/fonts/manrope)
- License: MIT
