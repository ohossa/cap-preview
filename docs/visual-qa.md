# Visual QA Report

Visual verification of the built production bundle (`dist/`) captured via `npm run qa:screenshots` (`tools/capture_qa.mjs`) in headless Chromium with SwiftShader WebGL (`1440×900` desktop and `360×640` mobile at `2×` DPR), cross-checked against [`reference/cap-front-left-3q.jpg`](../reference/cap-front-left-3q.jpg), [`reference/cap-front-emblem.jpg`](../reference/cap-front-emblem.jpg), [`docs/reference-analysis.md`](reference-analysis.md), and [`docs/model-contract.md`](model-contract.md).

All 7 captures completed with `document.documentElement.dataset.capReady === "1"`, `window.__cap.usingGLB === true`, zero console errors, and zero page errors.

---

## Summary Matrix

| Capture | Viewport / Query | State Verified | Result |
| --- | --- | --- | --- |
| [`docs/qa/01-hero-3q.png`](qa/01-hero-3q.png) | `1440×900` (`?` default) | Hero 3/4 framing, studio UI, washed-navy twill, `أحمد` side embroidery | Pass |
| [`docs/qa/02-front-emblem.png`](qa/02-front-emblem.png) | `1440×900` (`focusSide("front")`) | Front two-tone emblem accuracy, panel seam alignment, brim downward arch | Pass |
| [`docs/qa/03-side-left-blank.png`](qa/03-side-left-blank.png) | `1440×900` (`focusSide("left")`, blank input) | `NameArea` completely invisible when input is empty (`اكتب اسمك` placeholder) | Pass |
| [`docs/qa/04-side-left-arabic.png`](qa/04-side-left-arabic.png) | `1440×900` (`focusSide("left")`, `"محمد علي"`) | Horizontal RTL multi-word Arabic embroidery on `+X` side panel | Pass |
| [`docs/qa/05-back-strap-buckle.png`](qa/05-back-strap-buckle.png) | `1440×900` (`focusSide("back")`) | Rear keyhole cutout, adjustable strap, brushed brass metal buckle | Pass |
| [`docs/qa/06-mobile-360.png`](qa/06-mobile-360.png) | `360×640` (`deviceScaleFactor: 2`) | Responsive portrait fit, zero horizontal overflow, legible Arabic input | Pass |
| [`docs/qa/07-debug-hud.png`](qa/07-debug-hud.png) | `1440×900` (`/?debug=1`) | Live debug HUD metrics (`usingGLB`, `quality`, `draw calls`, `triangles`, `NameArea`) | Pass |

---

## Detailed View-by-View Findings

### 1. Hero 3/4 View — `docs/qa/01-hero-3q.png`

![Hero 3/4 view with Arabic name](qa/01-hero-3q.png)

- **Studio UI & Layout**: Soft warm beige-to-cool-grey studio backdrop frames a rounded WebGL stage. The top-left glass capsule presents the dark-navy `SEMI SENIORS 26'` pill alongside `ASU Medicine Cap Preview` and `Ain Shams University · Faculty of Medicine`; the top-right pill shows `Drag to rotate · Scroll to zoom`.
- **Single Input & Prohibited UI Check**: Only the bottom RTL Arabic input pill (`أحمد`) is present—no character counter, no side-placement chip, no download/WhatsApp buttons, no size selector, no price/deadline, and no marketing footer.
- **3D Model & Lighting**: The 6-panel unstructured crown, washed navy 2/2 diagonal cotton twill (per-panel arc-length UVs), tucked twin-row indigo radial seams, top button, eyelets, 4-row brim stitching, soft directional + radial contact shadows, two-tone front emblem (`Rockwell Bold` athletic slab `SENIORS` / `ASU`, `SEMI`, `— 26' —`, stethoscope, orbits, stars), and `+X` `Diwany Thuluth` side Arabic embroidery (`أحمد`) are simultaneously readable at initial framing.

---

### 2. Front Emblem View — `docs/qa/02-front-emblem.png`

![Front emblem view](qa/02-front-emblem.png)

- **Emblem Composition**: Accurately matches `reference/cap-front-emblem.jpg`:
  - Off-white/cream (`#ece5d5`) `SEMI` nestled in the upper-left orbit, large wide-tracked `SENIORS` crossing the front center seam, `— 26' —` centered underneath, `ASU` below `26'`, plus cream stethoscope ear-tips and chestpiece diaphragm.
  - Warm champagne/gold-cream (`#c8b486`) interlocking tilted oval orbits, stethoscope headset/tubing arching upper-right above `ORS`, upper-left 4-point star, left-orbit 4-point star, and 3-star lower-right cluster.
- **Silhouette & Brim Curvature**: The front visor curves downward cleanly toward its lateral edges and front lip (`BrimTop`, `BrimUnder`, `BrimEdge` with 4 concentric stitch rows), matching the dad-cap arch in the reference photos.

---

### 3. Wearer's Left (`+X`) Blank State — `docs/qa/03-side-left-blank.png`

![Wearer's left side view when input is blank](qa/03-side-left-blank.png)

- When `#nameInput` is cleared (displaying the Arabic placeholder `اكتب اسمك`), `NameArea` is hidden (`opacity = 0`, `visible = false`).
- The `+X` side panel displays uninterrupted washed-navy cotton twill, upper stitched eyelet, front/back radial seams, and lower sweatband topstitching with **zero visible rectangle, alpha halo, or seam artifact**.

---

### 4. Wearer's Left (`+X`) Arabic Embroidery — `docs/qa/04-side-left-arabic.png`

![Wearer's left side view with Arabic name](qa/04-side-left-arabic.png)

- Typing `"محمد علي"` renders crisp, un-mirrored RTL Arabic calligraphy in `Diwany Thuluth` (`arbfonts diwany thuluth Regular`) horizontally across the curved `+X` `NameArea` patch (`0.090 m × 0.034 m`) onto a `1920×640` `CanvasTexture` + `768×256` tangent-space `normalMap`.
- Arabic word spaces are preserved cleanly, warm champagne/gold-cream satin thread tones match the front emblem accent palette, and the patch follows crown curvature with no Z-fighting or clipping against adjacent seams.

---

### 5. Rear (`-Z`) Strap & Buckle View — `docs/qa/05-back-strap-buckle.png`

![Rear strap and buckle view](qa/05-back-strap-buckle.png)

- Displays the arched rear keyhole cutout with stitched perimeter binding, two rear panel eyelets, vertical rear center seam, woven washed-navy fabric `Strap`, and brushed antique-brass `Buckle` catching realistic metallic reflections from `RoomEnvironment`.

---

### 6. Mobile `360×640` Portrait Layout — `docs/qa/06-mobile-360.png`

![Mobile 360px portrait layout](qa/06-mobile-360.png)

- Fits cleanly within `100dvh` (`360×640`) with zero horizontal overflow (`scrollWidth <= clientWidth`).
- The desktop-only rotate-hint pill hides below `760px`, keeping the stacked header capsule legible, while the 3D stage frames the full cap and the bottom Arabic input remains comfortably sized and centered.

---

### 7. Debug HUD (`?debug=1`) — `docs/qa/07-debug-hud.png`

![Debug HUD active on desktop](qa/07-debug-hud.png)

- `?debug=1` renders the top-left `#debugHud` telemetry overlay:
  - `fps: 4` (software SwiftShader in headless capture)
  - `quality: high (dpr 1.00)`
  - `usingGLB: true`
  - `draw calls: 14`
  - `triangles: 66480` (`66,476` `public/cap.glb` single-sided triangles + `2` ground shadow-catcher triangles + `2` radial contact-shadow triangles)
  - `NameArea: visible | opacity=1.00 | X=0.081` (confirming wearer's left `+X` placement at `~0.081 m`)
