# 3D Model Contract (`public/cap.glb`)

`public/cap.glb` is generated deterministically in Blender 5.3.0 by `tools/create_cap_blender.py` and verified by `tools/validate_glb.py` (`npm run validate:glb`).

---

## 1. Format, Coordinate System & Budgets

| Property | Contract | Measured (`public/cap.glb`) |
| --- | --- | --- |
| Container | Uncompressed glTF 2.0 binary (`.glb`), no `KHR_draco_mesh_compression` | Uncompressed `.glb` (no Draco) |
| Units | Metres (`1.0` unit = `1.0 m`) | Metres |
| Axes | `+Y` up, `+Z` front, `+X` wearer's left | `+Y` up, `+Z` front, `+X` left |
| Root Node | `Cap_Root` | `Cap_Root` |
| File Size | `< 10 MB` max (`< 6 MB` preferred) | `5,655,592 bytes` (`5.39 MB`) |
| Total Triangles | `40,000 <= triangles <= 75,000` | `66,476` |

---

## 2. Physical Dimensions

- **Crown**:
  - Width (`X`): `0.1840 m` (`0.172–0.205 m`)
  - Depth (`Z`): `0.2004 m` (`0.185–0.225 m`)
  - Height (`Y`, excluding button): `0.1030 m` (`0.088–0.118 m`)
  - Base rim sits near `Y = 0.000 m`.
- **Brim**:
  - Width (`X`): `0.1800 m` (`0.168–0.202 m`)
  - Forward projection (`+Z` beyond front crown): `0.0703 m` (`0.058–0.085 m`)
  - Downward curvature: outer lateral edges drop `~0.025 m` below the brim midline arch (`> 0.015 m` required).
- **Button**: `~0.018 m` diameter, `~0.006 m` height at crown apex.
- **Eyelets**: 6 stitched circular rings (`~0.006 m` outer diameter), one per panel at `30°, 90°, 150°, 210°, 270°, 330°`.

---

## 3. Required Scene Hierarchy (12 Named Nodes in `Cap_Root`)

| Node Name | Role | Material | Triangles |
| --- | --- | --- | --- |
| `Crown` | 6-panel unstructured crown + keyhole + inner sweatband lip | `Cap_Fabric` | 17,100 |
| `BrimTop` | Upper surface of curved visor | `Cap_Brim` | 3,648 |
| `BrimUnder` | Underside of curved visor | `Cap_Brim` | 3,648 |
| `BrimEdge` | Continuous rolled fabric perimeter binding | `Cap_Brim` | 912 |
| `Button` | Crown apex covered button | `Cap_Fabric` | 544 |
| `PanelSeams` | Twin-row topstitching on 6 seams, sweatband & keyhole | `Stitch_Thread` | 14,520 |
| `BrimStitching` | 4 concentric topstitch rows on visor | `Stitch_Thread` | 4,800 |
| `Eyelets` | 6 embroidered upper-panel eyelets | `Stitch_Thread` | 2,880 |
| `FrontEmblem` | Curved relief front embroidery (`SEMI / SENIORS / 26' / ASU`, orbits, stethoscope, stars) | `Emblem_Embroidery` | 14,560 |
| `NameArea` | Curved `+X` side patch for runtime Arabic embroidery | `Name_Embroidery` | 1,920 |
| `Strap` | Rear adjustable woven fabric strap | `Cap_Fabric` | 1,296 |
| `Buckle` | Brushed antique-brass rear clasp/slider | `Buckle_Metal` | 648 |

---

## 4. Required Materials (6 Named Materials)

1. **`Cap_Fabric`**: Washed dark-navy 2/2 diagonal cotton twill (`1024x1024` albedo JPEG, normal PNG, roughness JPEG, per-panel isometric arc-length UVs, multiplied by subtle seam-valley/ridge vertex colors).
2. **`Cap_Brim`**: Matched washed dark-navy cotton twill with slightly tighter sheen/roughness profile.
3. **`Stitch_Thread`**: Heavy-gauge dark indigo/navy thread (`roughness ~0.62`).
4. **`Emblem_Embroidery`**: Two-tone raised satin embroidery (`1536x1024` RGBA albedo PNG supersampled `3x` at `4608x3072` with color-bleed padding, directional satin-stitch normal PNG, roughness JPEG; `#ece5d5` cream + `#c8b486` warm champagne gold-cream).
5. **`Name_Embroidery`**: Assigned exclusively to `NameArea`. Exported with `alphaMode: "BLEND"` and `baseColorFactor: [1.0, 1.0, 1.0, 0.0]` so `NameArea` is invisible until runtime Three.js attaches the `Diwany Thuluth` Arabic `CanvasTexture` (`1920x640`) and tangent-space `normalMap` (`768x256`).
6. **`Buckle_Metal`**: Brushed antique brass (`metallicFactor: 0.92`, `roughnessFactor: 0.35`).

---

## 5. `NameArea` Geometry & UV Contract

- **Center position**: `(0.0811, 0.0370, 0.0000) m` — strictly on wearer's left (`+X > 0.075 m`), offset `~1.15 mm` outside `Crown` to avoid Z-fighting.
- **Dimensions**: `0.0900 m` wide along `Z` (`[-0.045, +0.045]`) × `0.0340 m` high along `Y` (`[0.020, 0.054]`).
- **Normals & Triangle Winding**:
  - Average outward vertex normal `normal.x = +0.930` (`> 0.75`).
  - 100% of triangles satisfy `dot(cross(p1 - p0, p2 - p0), (1, 0, 0)) > 0`, ensuring single-sided rendering never back-face culls `NameArea`.
- **UVs (`TEXCOORD_0`)**:
  - Normalized `[0.0, 1.0] × [0.0, 1.0]`.
  - Oriented for Three.js `CanvasTexture` (`flipY = true`) viewed from `+X`:
    - `U = 0` at `+Z` (front edge, viewer's left)
    - `U = 1` at `-Z` (rear edge, viewer's right)
    - `V = 1` at `+Y` (top edge)
    - `V = 0` at `-Y` (bottom edge)

---

## 6. Validation (`tools/validate_glb.py`)

Run `python3 tools/validate_glb.py` (or `npm run validate:glb`). The validator uses pure Python 3 standard library only and verifies:

- GLB v2 binary integrity, `< 10 MB` file size (`< 6 MB` warning threshold), no Draco compression.
- `Cap_Root` and all 12 required child nodes (`PanelSeams` or `Stitching`).
- All 6 required materials (`Name_Embroidery` `BLEND` + `[1, 1, 1, 0]`; `Buckle_Metal` `metallicFactor >= 0.85`).
- Triangle budget in `[40,000, 75,000]`.
- Crown and brim physical extents and downward brim edge curvature.
- `NameArea` `+X` placement, `~0.090 × 0.030 m` bounds, `+X` vertex normals, `+X` triangle winding, and `[0, 1]` UV bounds & orientation.
