# Semi Seniors 26' — Cap Preview

Interactive 3D preview of the Semi Seniors 26' cohort cap for the Faculty of
Medicine, Ain Shams University. Students type their name in Arabic and watch
it appear as embroidery on the wearer's left side, in real time.

**Live site:** `https://USERNAME.github.io/REPO/`

## What it does

- Renders a washed navy six-panel dad cap with a pre-curved brim, panel seams,
  stitched eyelets, sweatband, back strap and brass buckle
- Projects the SEMI SENIORS 26' ASU emblem onto the curved front panel as an
  embroidery decal that follows the fabric
- Writes the typed Arabic name onto the wearer's left side as cream satin
  embroidery with a generated normal map so the thread catches light
- Adapts to the device: low-memory phones get lighter geometry and no shadows,
  desktops get the full-detail model with soft shadows
- No build step, no server, no API keys

## Deploy

1. Push this repository to `main` on GitHub.
2. Open **Settings → Pages**. Set **Source** to **GitHub Actions**.
3. The included workflow builds, tests and deploys on every push.

## Local testing

npm install
npx playwright install --with-deps chromium
npm test

## URL options

| URL | Effect |
|---|---|
| `/` | Normal site |
| `/?selftest=1` | 15 in-page assertions with a pass/fail report |
| `/?debug=1` | Live FPS, draw calls, triangles |
| `/?quality=low` | Force the mobile quality tier |
| `/?quality=high` | Force the desktop quality tier |

## Credits

- 3D engine: three.js r184 (MIT) via jsDelivr
- Arabic calligraphy: Aref Ruqaa and Rakkas (SIL OFL) via Google Fonts
- UI type: Manrope (SIL OFL)

## Licence

MIT.
