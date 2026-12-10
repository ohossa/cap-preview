# Reference Photo Visual Analysis

This document records the physical, material, construction, and embroidery details observed in the two supplied reference photographs of the **Semi Seniors 26' ASU Medicine** cap:

- `reference/cap-front-left-3q.jpg` — Front-left 3/4 view showing crown silhouette, curved brim, panel seams, eyelets, front emblem, and wearer's-left (`+X`) side Arabic embroidery.
- `reference/cap-front-emblem.jpg` — Front close-up view showing the washed-navy cotton twill texture, center front seam topstitching, eyelets, and full two-tone front emblem composition.

---

## 1. Cap Silhouette & Panel Construction

- **Style**: Classic unstructured low-profile 6-panel cotton twill "dad cap".
- **Crown**:
  - Soft, relaxed dome profile (`~0.58 m` head fit circumference; `0.184 m` width × `0.200 m` depth × `0.103 m` crown height).
  - Six radial panels meeting at a centered fabric-covered top button (`~0.018 m` diameter, `~0.006 m` height).
  - Seam lines sit at `0°` (front center `+Z`), `60°` (front-left), `120°` (back-left), `180°` (rear center `-Z`), `240°` (back-right), and `300°` (front-right).
  - Noticeable seam valleys with subtle raised twin-row topstitching (`~3.6 mm` spacing) flanking each seam, plus double-row sweatband topstitching along the lower crown perimeter.
- **Eyelets**:
  - Six small stitched circular eyelets (`~0.006 m` outer diameter), one centered in the upper-middle of each panel (`30°`, `90°`, `150°`, `210°`, `270°`, `330°`).
  - Front eyelets (`330°` and `30°`) frame the top of the front emblem cleanly above `SEMI` and the stethoscope headset.
- **Pre-Curved Visor (Brim)**:
  - Extends `~0.070 m` forward from the front crown base (`0.189 m` outer span across `X`).
  - Pre-curved downward arch: outer lateral edges drop `~0.025 m` below the center-crown arch, with a rolled fabric edge binding (`~3 mm` thickness) and **4 concentric rows** of dark navy topstitching following the curved outer edge.
- **Rear Closure**:
  - Arched rear (`-Z`) keyhole opening (`~0.056 m` wide) with a woven washed-navy fabric strap (`~0.018 m` tall) secured by a brushed antique-brass rectangular slider buckle.

---

## 2. Fabric & Color Palette

- **Base Material**: Enzyme/pigment-washed dark navy 2/2 diagonal cotton twill (`#1d283f` to `#32425f`), showing fine 45° diagonal rib grain and matte cotton roughness (`~0.85–0.94`).
- **Wash & Wear**: Slightly lighter faded slate-blue highlights along raised seam edges, lower hem, and outer brim binding, contrasted with deeper navy shadows inside seam valleys and under the visor.
- **Thread**: Heavy-gauge dark indigo/navy topstitching (`Stitch_Thread`) matching the deeper navy base tone with mild thread sheen (`roughness ~0.56`).

---

## 3. Front Emblem (`FrontEmblem`) Layout & Two-Tone Embroidery

The front emblem crosses the front center vertical seam (`X = 0`) across the two front panels:

- **Off-White / Cream (`#ece5d5`) Satin Thread**:
  - `SEMI`: Bold uppercase sans-serif nestled inside the upper-left arc of the oval orbits (above `SEN`).
  - `SENIORS`: Large, bold, wide-tracked geometric uppercase lettering spanning horizontally across both front panels (`I` and `O` straddling the center seam).
  - `— 26' —`: Centered beneath `SENIORS`, flanked by crisp horizontal cream bars.
  - `ASU`: Bold uppercase sans-serif centered beneath `— 26' —` (center seam passes through `S`).
  - **Stethoscope Accents**: Cream inner ear-tip highlights on the binaural headset and the circular chestpiece diaphragm fill.
- **Warm Champagne / Gold-Cream (`#c8b486`) Satin Thread**:
  - **Two Interlocking Tilted Oval Orbit Rings**: Thin, crisp satin-stitched ellipses tilted slightly downward from upper-left to lower-right (`~13.5°` and `~20.5°`), sweeping cleanly above `SEMI` and below `— 26' —` while crossing near the left orbit star and lower-right star cluster.
  - **Stethoscope**: Positioned in the upper-right above `ORS`, with a tilted U-shaped headset, S-curved flexible tubing sweeping down-left and back up-right, and a round chestpiece ring framing the cream diaphragm above the trailing `S`.
  - **4-Point Sparkle Stars**:
    - 1 medium star above `SEMI` (upper-left).
    - 1 tall star intersecting the left orbit arc directly left of `SEMI`.
    - 3-star cluster (plus tiny accent sparkle) along the lower-right orbit arc beside `ASU`.

---

## 4. Wearer's Left (`+X`) Side Arabic Name Embroidery

- Positioned horizontally in the center of the wearer's left (`+X`) side panel (`60°–120°`), centered vertically in the lower-mid panel below the side eyelet and above the lower crown topstitching.
- Embroidered in warm champagne / gold-cream satin thread (`#c8b486`–`#e5d6b0`) matching the secondary accent palette of the front emblem.
- In `public/cap.glb`, this region is represented by the dedicated `NameArea` curved patch (`0.090 m` wide along `Z` × `0.034 m` high along `Y`), completely invisible (`Alpha = 0`, `alphaMode: "BLEND"`) until runtime Three.js attaches the user's Arabic `CanvasTexture` (`1920×640`, `Diwany Thuluth` calligraphy) and tangent-space `normalMap` (`768×256`).
