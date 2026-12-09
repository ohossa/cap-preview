#!/usr/bin/env python3
"""
Generates public/cap.glb in Blender 5.3 matching reference/cap-front-left-3q.jpg
and reference/cap-front-emblem.jpg, plus docs/model-contract.md specifications.

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/create_cap_blender.py
"""

import math
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

# ---------------------------------------------------------------------------
# Texture generation sub-mode (runs under system python3 with PIL + numpy)
# ---------------------------------------------------------------------------

def generate_textures(out_dir: Path):
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter, ImageFont

    out_dir.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(42)

    # 1. Washed-navy cotton twill textures (1024x1024, seamlessly tileable)
    N = 1024
    y_idx, x_idx = np.mgrid[0:N, 0:N].astype(np.float32)

    # Diagonal 2/2 twill weave (period = 12 px, seamless over 1024 for crisp non-aliased twill)
    freq = 2.0 * math.pi / 12.0
    twill_diag = np.sin((x_idx + y_idx) * freq)
    twill_cross = 0.30 * np.sin((x_idx - y_idx) * freq * 2.0)
    warp_thread = 0.20 * np.sin(x_idx * (2.0 * math.pi / 6.0))
    weft_thread = 0.20 * np.sin(y_idx * (2.0 * math.pi / 6.0))
    weave_h = 0.60 * twill_diag + 0.18 * twill_cross + 0.11 * warp_thread + 0.11 * weft_thread

    # Multi-scale tileable enzyme-wash mottling
    def tileable_noise(grid_sz, amp):
        small = rng.normal(0.0, 1.0, (grid_sz, grid_sz)).astype(np.float32)
        img_n = Image.fromarray(((small - small.min()) / (small.max() - small.min() + 1e-6) * 255).astype(np.uint8))
        tiled = Image.new("L", (grid_sz * 3, grid_sz * 3))
        for dy in range(3):
            for dx in range(3):
                tiled.paste(img_n, (dx * grid_sz, dy * grid_sz))
        up = tiled.resize((N * 3, N * 3), Image.Resampling.BICUBIC)
        crop = up.crop((N, N, 2 * N, 2 * N))
        arr = np.asarray(crop, dtype=np.float32) / 255.0 - 0.5
        return arr * amp

    wash_macro = tileable_noise(18, 0.28) + tileable_noise(48, 0.16) + tileable_noise(140, 0.08)
    slub = rng.normal(0.0, 0.032, (N, N)).astype(np.float32)

    # Base washed-navy sRGB matching reference photos (#1e2a42 .. #37496b)
    base_r, base_g, base_b = 24.0, 33.0, 52.0
    lum_mod = 1.0 + wash_macro + 0.13 * weave_h + slub
    # Soft vintage enzyme-wash lift in mottled highlights
    dust = np.clip(wash_macro * 1.6, 0.0, 0.26)

    r_ch = np.clip(base_r * lum_mod + dust * 26.0, 11, 68)
    g_ch = np.clip(base_g * lum_mod + dust * 32.0, 15, 82)
    b_ch = np.clip(base_b * lum_mod + dust * 42.0, 24, 110)

    albedo_rgb = np.stack([r_ch, g_ch, b_ch], axis=-1).astype(np.uint8)
    Image.fromarray(albedo_rgb, mode="RGB").save(out_dir / "cap_fabric_albedo.jpg", quality=91)

    # Normal map from twill + micro-slub heightfield
    height = 0.70 * weave_h + 0.20 * tileable_noise(128, 0.4) + 0.10 * slub
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    strength = 0.85
    nx = -dx * strength
    ny = dy * strength
    nz = np.ones_like(nx)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    norm_rgb = np.stack(
        [
            np.clip((nx * inv_len * 0.5 + 0.5) * 255.0, 0, 255),
            np.clip((ny * inv_len * 0.5 + 0.5) * 255.0, 0, 255),
            np.clip((nz * inv_len * 0.5 + 0.5) * 255.0, 0, 255),
        ],
        axis=-1,
    ).astype(np.uint8)
    Image.fromarray(norm_rgb, mode="RGB").save(out_dir / "cap_fabric_normal.png", optimize=True)

    # Roughness map (matte cotton twill 0.84..0.94)
    rough = np.clip(0.89 - 0.035 * weave_h - 0.04 * wash_macro, 0.80, 0.96)
    Image.fromarray((rough * 255.0).astype(np.uint8), mode="L").save(
        out_dir / "cap_fabric_roughness.jpg", quality=88
    )

    # 2. Front Emblem textures (1536x1024) matching reference/cap-front-emblem.jpg
    EW, EH = 1536, 1024
    SW, SH = EW * 2, EH * 2  # 2x supersampled canvas for crisp vector curves

    cream_mask_img = Image.new("L", (SW, SH), 0)
    gold_mask_img = Image.new("L", (SW, SH), 0)
    dc = ImageDraw.Draw(cream_mask_img)
    dg = ImageDraw.Draw(gold_mask_img)

    # Load system bold fonts
    def load_font(candidates, size):
        for path in candidates:
            if os.path.exists(path):
                try:
                    return ImageFont.truetype(path, size)
                except Exception:
                    pass
        return ImageFont.load_default()

    din_candidates = [
        "/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    slab_candidates = [
        "/System/Library/Fonts/Supplemental/Rockwell.ttc",
        "/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial Black.ttf",
    ]
    font_semi = load_font(din_candidates, int(0.066 * SH))
    font_26 = load_font(din_candidates, int(0.072 * SH))
    font_asu = load_font(din_candidates, int(0.084 * SH))
    font_seniors = load_font(din_candidates, int(0.188 * SH))

    # Helper to draw tracked bold text centered at (cx, cy) with slight stitch-bolding
    def draw_tracked_text(draw, text, cx, cy, font, tracking_px=4, scale_x=1.0, bold_r=3):
        # Measure individual glyphs
        advances = []
        bboxes = []
        for ch in text:
            bb = draw.textbbox((0, 0), ch, font=font)
            bboxes.append(bb)
            advances.append((bb[2] - bb[0]) + tracking_px)
        total_w = sum(advances) - tracking_px
        # Draw onto temp tight canvas to allow horizontal scaling & bold dilation
        pad = 40
        tmp_w = int(total_w + pad * 2)
        tmp_h = int(font.size * 1.6 + pad * 2)
        tmp = Image.new("L", (tmp_w, tmp_h), 0)
        td = ImageDraw.Draw(tmp)
        x_cur = pad
        for ch, bb, adv in zip(text, bboxes, advances):
            td.text((x_cur - bb[0], pad), ch, fill=255, font=font)
            x_cur += adv
        if bold_r > 0:
            tmp = tmp.filter(ImageFilter.MaxFilter(bold_r * 2 + 1))
        if abs(scale_x - 1.0) > 0.01:
            tmp = tmp.resize((max(1, int(tmp_w * scale_x)), tmp_h), Image.Resampling.BICUBIC)
        # Paste centered by ink bbox
        nz_bb = tmp.getbbox()
        if nz_bb:
            crop = tmp.crop(nz_bb)
            px = int(cx - crop.width / 2)
            py = int(cy - crop.height / 2)
            # Composite max
            target = draw._image
            region = target.crop((px, py, px + crop.width, py + crop.height))
            merged = Image.fromarray(np.maximum(np.asarray(region), np.asarray(crop)))
            target.paste(merged, (px, py))

    # Draw crisp SENIORS matching reference
    draw_tracked_text(dc, "SENIORS", 0.502 * SW, 0.482 * SH, font_seniors, tracking_px=15, scale_x=1.08, bold_r=5)

    # SEMI sits cleanly inside upper-left of orbit (below upper orbit line)
    draw_tracked_text(dc, "SEMI", 0.308 * SW, 0.342 * SH, font_semi, tracking_px=7, scale_x=1.04, bold_r=2)
    draw_tracked_text(dc, "26'", 0.534 * SW, 0.602 * SH, font_26, tracking_px=4, scale_x=1.02, bold_r=2)
    draw_tracked_text(dc, "ASU", 0.492 * SW, 0.728 * SH, font_asu, tracking_px=10, scale_x=1.06, bold_r=3)

    # Horizontal bars flanking 26'
    bar_h = int(0.0085 * SH)
    dc.rounded_rectangle(
        [int(0.402 * SW), int(0.602 * SH - bar_h / 2), int(0.472 * SW), int(0.602 * SH + bar_h / 2)],
        radius=bar_h // 2,
        fill=255,
    )
    dc.rounded_rectangle(
        [int(0.592 * SW), int(0.602 * SH - bar_h / 2), int(0.662 * SW), int(0.602 * SH + bar_h / 2)],
        radius=bar_h // 2,
        fill=255,
    )

    # Helper to draw smooth anti-aliased polyline with round caps
    def draw_thick_curve(draw, pts, width_px, fill=255):
        if len(pts) < 2:
            return
        draw.line(pts, fill=fill, width=int(width_px), joint="curve")
        r = width_px * 0.48
        for px, py in (pts[0], pts[-1]):
            draw.ellipse([px - r, py - r, px + r, py + r], fill=fill)

    # Helper for cubic Bezier curve
    def cubic_bezier(p0, p1, p2, p3, steps=80):
        pts = []
        for i in range(steps + 1):
            t = i / steps
            mt = 1.0 - t
            x = (mt**3) * p0[0] + 3 * (mt**2) * t * p1[0] + 3 * mt * (t**2) * p2[0] + (t**3) * p3[0]
            y = (mt**3) * p0[1] + 3 * (mt**2) * t * p1[1] + 3 * mt * (t**2) * p2[1] + (t**3) * p3[1]
            pts.append((x * SW, y * SH))
        return pts

    # Two tilted interlocking oval orbit lines (#c8b486)
    def ellipse_pts(cx, cy, rx, ry, tilt_deg, steps=220):
        ang = math.radians(tilt_deg)
        ca, sa = math.cos(ang), math.sin(ang)
        pts = []
        for i in range(steps + 1):
            t = 2.0 * math.pi * i / steps
            lx = rx * math.cos(t)
            ly = ry * math.sin(t)
            gx = cx + lx * ca - ly * sa
            gy = cy + lx * sa + ly * ca
            pts.append((gx * SW, gy * SH))
        return pts

    orbit_w = 0.0082 * SH
    # Orbit 1: flatter, sweeping cleanly ABOVE SEMI & below 26'
    pts_o1 = ellipse_pts(0.505, 0.475, 0.376, 0.188, 13.5)
    # Orbit 2: slightly steeper/offset, interlocking cleanly above SEMI & through lower-right stars
    pts_o2 = ellipse_pts(0.494, 0.492, 0.362, 0.172, 20.5)
    draw_thick_curve(dg, pts_o1, orbit_w)
    draw_thick_curve(dg, pts_o2, orbit_w)

    # Stethoscope in upper-right (above ORS)
    steth_w = 0.0115 * SH
    # Left binaural arm (gold) + cream ear-tip
    arm_l = cubic_bezier((0.662, 0.118), (0.616, 0.162), (0.606, 0.228), (0.670, 0.248))
    draw_thick_curve(dg, arm_l, steth_w)
    tip_l = cubic_bezier((0.673, 0.110), (0.665, 0.114), (0.659, 0.120), (0.651, 0.129), steps=20)
    draw_thick_curve(dc, tip_l, steth_w * 1.25)

    # Right binaural arm (gold base + cream inner highlight on upper arm matching reference)
    arm_r = cubic_bezier((0.750, 0.174), (0.766, 0.220), (0.733, 0.254), (0.670, 0.248))
    draw_thick_curve(dg, arm_r, steth_w)
    tip_r = cubic_bezier((0.736, 0.162), (0.750, 0.172), (0.756, 0.191), (0.740, 0.216), steps=24)
    draw_thick_curve(dc, tip_r, steth_w * 0.95)

    # Stethoscope flexible tubing (S-curve down-left then sweeping right to chestpiece)
    tube_1 = cubic_bezier((0.658, 0.248), (0.610, 0.288), (0.610, 0.352), (0.668, 0.342))
    tube_2 = cubic_bezier((0.668, 0.342), (0.720, 0.332), (0.766, 0.262), (0.803, 0.292))
    tube_3 = cubic_bezier((0.803, 0.292), (0.820, 0.307), (0.816, 0.327), (0.802, 0.339))
    draw_thick_curve(dg, tube_1, steth_w * 0.95)
    draw_thick_curve(dg, tube_2, steth_w * 0.95)
    draw_thick_curve(dg, tube_3, steth_w * 0.90)

    # Stethoscope chestpiece diaphragm (gold outer ring + bright cream center)
    cx_d, cy_d = 0.800 * SW, 0.342 * SH
    r_outer = 0.025 * SH
    r_inner = 0.019 * SH
    dg.ellipse([cx_d - r_outer, cy_d - r_outer, cx_d + r_outer, cy_d + r_outer], fill=255)
    dc.ellipse([cx_d - r_inner, cy_d - r_inner, cx_d + r_inner, cy_d + r_inner], fill=255)

    # 4-point sparkle stars (warm champagne gold-cream)
    def draw_star(draw, cx, cy, rx, ry, inner_ratio=0.22, rot_deg=0.0):
        ang = math.radians(rot_deg)
        ca, sa = math.cos(ang), math.sin(ang)
        pts = []
        for i in range(8):
            a = i * math.pi / 4.0
            if i % 2 == 0:
                lx = rx * math.cos(a)
                ly = ry * math.sin(a)
            else:
                lx = rx * inner_ratio * math.cos(a)
                ly = ry * inner_ratio * math.sin(a)
            gx = cx * SW + lx * ca - ly * sa
            gy = cy * SH + lx * sa + ly * ca
            pts.append((gx, gy))
        draw.polygon(pts, fill=255)

    # Upper-left star above SEMI
    draw_star(dg, 0.268, 0.195, 0.024 * SW, 0.036 * SH, inner_ratio=0.22, rot_deg=0.0)
    # Left orbit star left of SEMI
    draw_star(dg, 0.198, 0.338, 0.030 * SW, 0.056 * SH, inner_ratio=0.18, rot_deg=0.0)
    # Lower-right 3-star cluster (+ tiny sparkle)
    draw_star(dg, 0.700, 0.688, 0.034 * SW, 0.062 * SH, inner_ratio=0.18, rot_deg=-10.0)
    draw_star(dg, 0.654, 0.758, 0.020 * SW, 0.036 * SH, inner_ratio=0.20, rot_deg=-5.0)
    draw_star(dg, 0.822, 0.698, 0.017 * SW, 0.028 * SH, inner_ratio=0.22, rot_deg=5.0)
    draw_star(dg, 0.742, 0.648, 0.008 * SW, 0.012 * SH, inner_ratio=0.28, rot_deg=0.0)

    # Downsample masks smoothly to 1536x1024
    cream_mask = np.asarray(
        cream_mask_img.resize((EW, EH), Image.Resampling.LANCZOS), dtype=np.float32
    ) / 255.0
    gold_mask = np.asarray(
        gold_mask_img.resize((EW, EH), Image.Resampling.LANCZOS), dtype=np.float32
    ) / 255.0

    # Cream sits on top where both overlap (e.g. chestpiece center over gold ring, ear-tips over arms)
    gold_eff = np.clip(gold_mask * (1.0 - cream_mask), 0.0, 1.0)
    total_alpha = np.clip(cream_mask + gold_eff, 0.0, 1.0)

    # Satin-stitch directional striations (micro thread relief + sheen)
    ey_i, ex_i = np.mgrid[0:EH, 0:EW].astype(np.float32)
    stitch_cream = np.sin(ey_i * (2.0 * math.pi / 3.4) + 0.35 * np.sin(ex_i * 0.15))
    stitch_gold = np.sin((ex_i * 0.7 + ey_i * 0.7) * (2.0 * math.pi / 3.2))
    stitch_tex = cream_mask * stitch_cream + gold_eff * stitch_gold

    # Build RGB colors:
    # Cream: #ece5d5 (236, 229, 213)
    # Champagne gold-cream: #c8b486 (200, 180, 134)
    w_sum = cream_mask + gold_eff + 1e-6
    base_r = (cream_mask * 236.0 + gold_eff * 200.0) / w_sum
    base_g = (cream_mask * 229.0 + gold_eff * 180.0) / w_sum
    base_b = (cream_mask * 213.0 + gold_eff * 134.0) / w_sum

    # Modulate slightly by satin stitch shading
    shade = 1.0 + 0.045 * stitch_tex
    rgb_u8 = np.stack(
        [
            np.clip(base_r * shade, 0, 255),
            np.clip(base_g * shade, 0, 255),
            np.clip(base_b * shade, 0, 255),
        ],
        axis=-1,
    ).astype(np.uint8)

    # Bleed RGB outward into alpha=0 pixels so bilinear filtering never creates dark halos
    alpha_mask_bool = total_alpha > 0.08
    # Simple 8-iteration morphological color bleed on RGB
    rgb_bleed = rgb_u8.copy()
    filled = alpha_mask_bool.copy()
    for _ in range(8):
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            shifted_filled = np.roll(filled, (dy, dx), axis=(0, 1))
            shifted_rgb = np.roll(rgb_bleed, (dy, dx), axis=(0, 1))
            take = (~filled) & shifted_filled
            rgb_bleed[take] = shifted_rgb[take]
            filled = filled | take

    alpha_u8 = np.clip(total_alpha * 255.0, 0, 255).astype(np.uint8)
    rgba = np.dstack([rgb_bleed, alpha_u8])
    Image.fromarray(rgba, mode="RGBA").save(out_dir / "emblem_albedo.png", optimize=True)

    # Raised embroidery heightmap (0..1) for BOTH vertex displacement & normal map
    alpha_img_blur = Image.fromarray(alpha_u8).filter(ImageFilter.GaussianBlur(radius=2.2))
    pillow_h = (np.asarray(alpha_img_blur, dtype=np.float32) / 255.0) * (total_alpha > 0.05)
    emb_height = np.clip(0.80 * pillow_h + 0.20 * total_alpha * (0.5 + 0.5 * stitch_tex), 0.0, 1.0)
    np.save(out_dir / "emblem_height.npy", emb_height.astype(np.float32))

    # Normal map from embroidery pillow + satin stitch grooves
    edx = np.roll(emb_height, -1, axis=1) - np.roll(emb_height, 1, axis=1)
    edy = np.roll(emb_height, -1, axis=0) - np.roll(emb_height, 1, axis=0)
    estrength = 2.4
    enx = -edx * estrength
    eny = edy * estrength
    enz = np.ones_like(enx)
    einv = 1.0 / np.sqrt(enx * enx + eny * eny + enz * enz)
    enorm_rgb = np.stack(
        [
            np.clip((enx * einv * 0.5 + 0.5) * 255.0, 0, 255),
            np.clip((eny * einv * 0.5 + 0.5) * 255.0, 0, 255),
            np.clip((enz * einv * 0.5 + 0.5) * 255.0, 0, 255),
        ],
        axis=-1,
    ).astype(np.uint8)
    Image.fromarray(enorm_rgb, mode="RGB").save(out_dir / "emblem_normal.png", optimize=True)

    # Satin thread roughness (0.42..0.54)
    erough = np.clip(0.46 - 0.05 * stitch_tex, 0.36, 0.58)
    Image.fromarray((erough * 255.0).astype(np.uint8), mode="L").save(
        out_dir / "emblem_roughness.jpg", quality=88
    )


# ---------------------------------------------------------------------------
# Blender 5.3 geometry & material builder
# ---------------------------------------------------------------------------

def build_cap_in_blender():
    import bpy
    import bmesh
    import numpy as np
    from mathutils import Vector

    repo_root = Path(__file__).resolve().parent.parent
    glb_out = repo_root / "public" / "cap.glb"
    glb_out.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="cap_tex_") as tmp_str:
        tex_dir = Path(tmp_str)
        # Generate textures using system python3 (which has PIL + numpy)
        py_bin = shutil.which("python3") or "/usr/bin/python3"
        subprocess.check_call([py_bin, str(Path(__file__).resolve()), "--gen-textures", str(tex_dir)])

        emblem_height = np.load(tex_dir / "emblem_height.npy")

        # Reset Blender scene cleanly
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene

        # Root empty object: Cap_Root
        cap_root = bpy.data.objects.new("Cap_Root", None)
        cap_root.empty_display_type = "PLAIN_AXES"
        scene.collection.objects.link(cap_root)

        # Coordinate helper:
        # glTF target: +Y up, +Z front, +X wearer's left
        # Blender export_yup=True maps Blender (x, y, z) -> glTF (x, z, -y)
        # So glTF (gx, gy, gz) corresponds to Blender (gx, -gz, gy)!
        def to_bl(gx, gy, gz):
            return Vector((gx, -gz, gy))

        # -------------------------------------------------------------------
        # Crown parametric surface (in glTF coordinates: +Y up, +Z front, +X left)
        # -------------------------------------------------------------------
        RX = 0.0920   # half-width -> 0.184m total X
        RZ = 0.1025   # half-depth -> 0.205m total Z
        H_CROWN = 0.1010  # crown height (excluding button)
        SEAMS = [k * math.pi / 3.0 for k in range(6)]  # 0, 60, 120, 180, 240, 300 deg

        def angle_diff(a, b):
            d = (a - b + math.pi) % (2.0 * math.pi) - math.pi
            return d

        def crown_point_and_meta(theta, phi):
            """
            theta: 0 = +Z front, +pi/2 = +X wearer's left, pi = -Z back
            phi:   0 = base rim (Y ~ 0), pi/2 = apex (Y = H_CROWN)
            Returns (Vector_gltf, seam_factor, wash_ao)
            """
            # Unstructured dad-cap profile
            r_horiz = math.cos(phi) ** 0.78
            y = H_CROWN * (math.sin(phi) ** 0.88)

            # Slight realistic head-shape taper at front/back vs sides
            x = RX * r_horiz * math.sin(theta)
            z = RZ * r_horiz * math.cos(theta)

            # Subtle unstructured soft cotton crown drape/undulation
            soft_drape = (
                -0.0014 * math.sin(phi * math.pi) * (0.5 + 0.5 * math.cos(theta))
                + 0.0005 * math.sin(3.0 * theta + 0.7) * math.sin(2.0 * phi)
                + 0.0004 * math.cos(5.0 * theta - 0.4) * math.sin(3.0 * phi)
            )

            # 6-panel seam valleys + gentle seam-edge puffing
            min_d = min(abs(angle_diff(theta, s)) for s in SEAMS)
            seam_valley = -0.0015 * math.exp(-((min_d / 0.022) ** 2)) * (1.0 - 0.55 * (phi / (0.5 * math.pi)) ** 2)
            seam_ridge = 0.00045 * math.exp(-(((min_d - 0.042) / 0.022) ** 2)) * math.cos(phi)
            panel_puff = 0.0009 * (math.sin(3.0 * theta) ** 2) * math.sin(phi * 1.35)

            rad_offset = soft_drape + seam_valley + seam_ridge + panel_puff

            # Radial outward direction in XZ + slight Y
            nx_dir = math.sin(theta) * math.cos(phi)
            nz_dir = math.cos(theta) * math.cos(phi)
            ny_dir = math.sin(phi) * 0.4

            x += nx_dir * rad_offset
            z += nz_dir * rad_offset
            y += ny_dir * rad_offset

            # Vertex color wash shading:
            # - darker in seam valley (0.70)
            # - subtle chalky washed fade along seam ridges (1.0) & base hem
            # - neutral panel body (0.87)
            ao = 0.87
            ao -= 0.18 * math.exp(-((min_d / 0.020) ** 2))
            ao += 0.13 * math.exp(-(((min_d - 0.036) / 0.022) ** 2))
            ao += 0.09 * math.exp(-((phi / 0.09) ** 2))
            ao = max(0.65, min(1.0, ao))

            return Vector((x, y, z)), min_d, ao

        def crown_normal_gltf(theta, phi):
            eps = 1e-3
            p0, _, _ = crown_point_and_meta(theta, phi)
            pt, _, _ = crown_point_and_meta(theta + eps, phi)
            pp, _, _ = crown_point_and_meta(theta, min(0.5 * math.pi - 1e-4, phi + eps))
            # (dP/dphi) x (dP/dtheta) or check outward dot
            dtheta = (pt - p0) / eps
            dphi = (pp - p0) / eps
            n = dphi.cross(dtheta)
            if n.length < 1e-9:
                return Vector((0.0, 1.0, 0.0))
            n.normalize()
            if n.dot(Vector((math.sin(theta), 0.35, math.cos(theta)))) < 0:
                n = -n
            return n

        def keyhole_phi_limit(theta):
            """Arched rear keyhole opening centered at theta = pi (-Z)."""
            d = abs(angle_diff(theta, math.pi))
            half_w = 0.30  # ~0.058m wide opening
            if d >= half_w:
                return 0.0
            return 0.44 * math.sqrt(max(0.0, 1.0 - (d / half_w) ** 2))

        # -------------------------------------------------------------------
        # Load textures & create the 6 required materials
        # -------------------------------------------------------------------
        def load_img(path, colorspace="sRGB"):
            img = bpy.data.images.load(str(path))
            img.colorspace_settings.name = colorspace
            img.pack()
            return img

        img_fab_alb = load_img(tex_dir / "cap_fabric_albedo.jpg", "sRGB")
        img_fab_nrm = load_img(tex_dir / "cap_fabric_normal.png", "Non-Color")
        img_fab_rgh = load_img(tex_dir / "cap_fabric_roughness.jpg", "Non-Color")

        img_emb_alb = load_img(tex_dir / "emblem_albedo.png", "sRGB")
        img_emb_nrm = load_img(tex_dir / "emblem_normal.png", "Non-Color")
        img_emb_rgh = load_img(tex_dir / "emblem_roughness.jpg", "Non-Color")

        def make_twill_material(name, roughness_bias=0.0, uv_scale=4.5, tint=(1.0, 1.0, 1.0)):
            mat = bpy.data.materials.new(name)
            nt = mat.node_tree
            nodes = nt.nodes
            links = nt.links
            bsdf = nodes["Principled BSDF"]
            bsdf.inputs["Specular IOR Level"].default_value = 0.20
            if "Sheen Weight" in bsdf.inputs:
                bsdf.inputs["Sheen Weight"].default_value = 0.08
                bsdf.inputs["Sheen Roughness"].default_value = 0.72
                if "Sheen Tint" in bsdf.inputs:
                    bsdf.inputs["Sheen Tint"].default_value = (0.14, 0.18, 0.30, 1.0)

            tex_coord = nodes.new("ShaderNodeTexCoord")
            mapping = nodes.new("ShaderNodeMapping")
            mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, 1.0)
            links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

            # Albedo
            tex_alb = nodes.new("ShaderNodeTexImage")
            tex_alb.image = img_fab_alb
            links.new(mapping.outputs["Vector"], tex_alb.inputs["Vector"])

            if tint != (1.0, 1.0, 1.0):
                mul = nodes.new("ShaderNodeMix")
                mul.data_type = "RGBA"
                mul.blend_type = "MULTIPLY"
                mul.inputs["Factor"].default_value = 1.0
                mul.inputs[7].default_value = (tint[0], tint[1], tint[2], 1.0)
                links.new(tex_alb.outputs["Color"], mul.inputs[6])
                links.new(mul.outputs[2], bsdf.inputs["Base Color"])
            else:
                links.new(tex_alb.outputs["Color"], bsdf.inputs["Base Color"])

            # Roughness
            tex_rgh = nodes.new("ShaderNodeTexImage")
            tex_rgh.image = img_fab_rgh
            links.new(mapping.outputs["Vector"], tex_rgh.inputs["Vector"])
            if abs(roughness_bias) > 1e-4:
                math_add = nodes.new("ShaderNodeMath")
                math_add.operation = "ADD"
                math_add.use_clamp = True
                math_add.inputs[1].default_value = roughness_bias
                links.new(tex_rgh.outputs["Color"], math_add.inputs[0])
                links.new(math_add.outputs["Value"], bsdf.inputs["Roughness"])
            else:
                links.new(tex_rgh.outputs["Color"], bsdf.inputs["Roughness"])

            # Normal map
            tex_nrm = nodes.new("ShaderNodeTexImage")
            tex_nrm.image = img_fab_nrm
            links.new(mapping.outputs["Vector"], tex_nrm.inputs["Vector"])
            nrm_node = nodes.new("ShaderNodeNormalMap")
            nrm_node.inputs["Strength"].default_value = 0.72
            links.new(tex_nrm.outputs["Color"], nrm_node.inputs["Color"])
            links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])

            return mat

        # 1. Cap_Fabric
        mat_fabric = make_twill_material("Cap_Fabric", roughness_bias=0.0, uv_scale=3.4)

        # 2. Cap_Brim
        mat_brim = make_twill_material("Cap_Brim", roughness_bias=-0.03, uv_scale=3.2, tint=(0.98, 0.98, 1.0))

        # 3. Stitch_Thread (heavy dark indigo/navy thread with satin sheen)
        mat_stitch = bpy.data.materials.new("Stitch_Thread")
        bsdf_st = mat_stitch.node_tree.nodes["Principled BSDF"]
        bsdf_st.inputs["Base Color"].default_value = (0.042, 0.062, 0.118, 1.0)
        bsdf_st.inputs["Roughness"].default_value = 0.56
        bsdf_st.inputs["Specular IOR Level"].default_value = 0.35

        # 4. Emblem_Embroidery (two-tone satin embroidery with relief normal map)
        mat_emblem = bpy.data.materials.new("Emblem_Embroidery")
        nt_e = mat_emblem.node_tree
        bsdf_e = nt_e.nodes["Principled BSDF"]
        bsdf_e.inputs["Specular IOR Level"].default_value = 0.38

        tc_e = nt_e.nodes.new("ShaderNodeTexCoord")
        tex_ea = nt_e.nodes.new("ShaderNodeTexImage")
        tex_ea.image = img_emb_alb
        tex_ea.extension = "CLIP"
        nt_e.links.new(tc_e.outputs["UV"], tex_ea.inputs["Vector"])
        nt_e.links.new(tex_ea.outputs["Color"], bsdf_e.inputs["Base Color"])
        nt_e.links.new(tex_ea.outputs["Alpha"], bsdf_e.inputs["Alpha"])

        tex_er = nt_e.nodes.new("ShaderNodeTexImage")
        tex_er.image = img_emb_rgh
        nt_e.links.new(tc_e.outputs["UV"], tex_er.inputs["Vector"])
        nt_e.links.new(tex_er.outputs["Color"], bsdf_e.inputs["Roughness"])

        tex_en = nt_e.nodes.new("ShaderNodeTexImage")
        tex_en.image = img_emb_nrm
        nt_e.links.new(tc_e.outputs["UV"], tex_en.inputs["Vector"])
        nrm_e = nt_e.nodes.new("ShaderNodeNormalMap")
        nrm_e.inputs["Strength"].default_value = 0.75
        nt_e.links.new(tex_en.outputs["Color"], nrm_e.inputs["Color"])
        nt_e.links.new(nrm_e.outputs["Normal"], bsdf_e.inputs["Normal"])

        mat_emblem.blend_method = "CLIP" if hasattr(mat_emblem, "blend_method") else "HASHED"
        if hasattr(mat_emblem, "alpha_threshold"):
            mat_emblem.alpha_threshold = 0.35

        # 5. Name_Embroidery (transparent BLEND, RGB [1,1,1], Alpha 0.0)
        mat_name = bpy.data.materials.new("Name_Embroidery")
        bsdf_n = mat_name.node_tree.nodes["Principled BSDF"]
        bsdf_n.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        bsdf_n.inputs["Alpha"].default_value = 0.0
        bsdf_n.inputs["Roughness"].default_value = 0.45
        bsdf_n.inputs["Specular IOR Level"].default_value = 0.35
        if hasattr(mat_name, "blend_method"):
            mat_name.blend_method = "BLEND"

        # 6. Buckle_Metal (brushed antique brass)
        mat_buckle = bpy.data.materials.new("Buckle_Metal")
        bsdf_b = mat_buckle.node_tree.nodes["Principled BSDF"]
        bsdf_b.inputs["Base Color"].default_value = (0.58, 0.47, 0.28, 1.0)
        bsdf_b.inputs["Metallic"].default_value = 0.92
        bsdf_b.inputs["Roughness"].default_value = 0.35
        bsdf_b.inputs["Specular IOR Level"].default_value = 0.55

        # Helper to create object from bmesh
        def create_mesh_obj(name, bm, mat, smooth=True, parent=cap_root):
            mesh = bpy.data.meshes.new(name + "_Mesh")
            bm.normal_update()
            bm.to_mesh(mesh)
            bm.free()
            if smooth:
                for p in mesh.polygons:
                    p.use_smooth = True
            obj = bpy.data.objects.new(name, mesh)
            obj.data.materials.append(mat)
            scene.collection.objects.link(obj)
            obj.parent = parent
            return obj

        # -------------------------------------------------------------------
        # Node 1: Crown (with 6 panels, keyhole cutout, inner sweatband rim)
        # -------------------------------------------------------------------
        bm_crown = bmesh.new()
        uv_c = bm_crown.loops.layers.uv.new("UVMap")
        col_c = bm_crown.loops.layers.color.new("Color")

        N_THETA = 180
        N_PHI = 46
        crown_verts = [[None] * N_THETA for _ in range(N_PHI + 1)]
        crown_uvs = [[None] * N_THETA for _ in range(N_PHI + 1)]
        crown_aos = [[1.0] * N_THETA for _ in range(N_PHI + 1)]

        for j in range(N_PHI + 1):
            t_phi = j / N_PHI
            for i in range(N_THETA):
                theta = 2.0 * math.pi * i / N_THETA
                phi_min = keyhole_phi_limit(theta)
                phi = phi_min + t_phi * (0.5 * math.pi - phi_min)
                p_gl, _, ao = crown_point_and_meta(theta, phi)
                v = bm_crown.verts.new(to_bl(p_gl.x, p_gl.y, p_gl.z))
                crown_verts[j][i] = v
                # Planar-cylindrical UVs for uniform cotton twill grain
                u = (p_gl.x * 4.5 + 0.5 * math.sin(theta)) * 0.6 + theta / (2.0 * math.pi)
                v_uv = phi / (0.5 * math.pi)
                crown_uvs[j][i] = (u, v_uv)
                crown_aos[j][i] = ao

        for j in range(N_PHI):
            for i in range(N_THETA):
                inext = (i + 1) % N_THETA
                v00 = crown_verts[j][i]
                v10 = crown_verts[j][inext]
                v11 = crown_verts[j + 1][inext]
                v01 = crown_verts[j + 1][i]
                # Outward winding in Blender: (v00, v10, v11, v01)
                if j == N_PHI - 1:
                    # Merge apex ring cleanly into triangles around single apex or small cap
                    f = bm_crown.faces.new((v00, v10, v01))
                    uvs = (crown_uvs[j][i], crown_uvs[j][inext], crown_uvs[j + 1][i])
                    aos = (crown_aos[j][i], crown_aos[j][inext], crown_aos[j + 1][i])
                else:
                    f = bm_crown.faces.new((v00, v10, v11, v01))
                    uvs = (crown_uvs[j][i], crown_uvs[j][inext], crown_uvs[j + 1][inext], crown_aos[j + 1][i])
                    uvs = (crown_uvs[j][i], crown_uvs[j][inext], crown_uvs[j + 1][inext], crown_uvs[j + 1][i])
                    aos = (crown_aos[j][i], crown_aos[j][inext], crown_aos[j + 1][inext], crown_aos[j + 1][i])
                for loop, uv_val, ao_val in zip(f.loops, uvs, aos):
                    loop[uv_c].uv = uv_val
                    loop[col_c] = (ao_val * 0.96, ao_val * 0.97, ao_val, 1.0)

        # Add rolled inner rim / sweatband lip along j=0 following crown curvature cleanly
        inner_ring = []
        mid_ring = []
        for i in range(N_THETA):
            theta = 2.0 * math.pi * i / N_THETA
            phi_min = keyhole_phi_limit(theta)
            p_gl, _, _ = crown_point_and_meta(theta, phi_min)
            n_gl = crown_normal_gltf(theta, phi_min)
            # Rolled bottom thickness (1.8mm inward, 1.2mm down)
            p_mid = p_gl - n_gl * 0.0018 + Vector((0.0, -0.0010, 0.0))
            # Inner sweatband follows crown interior cleanly (never poking outside keyhole)
            phi_in = min(0.5 * math.pi - 0.05, phi_min + (0.045 if phi_min > 0.02 else 0.18))
            p_in_surf, _, _ = crown_point_and_meta(theta, phi_in)
            n_in_surf = crown_normal_gltf(theta, phi_in)
            p_in = p_in_surf - n_in_surf * 0.0032
            mid_ring.append(bm_crown.verts.new(to_bl(p_mid.x, p_mid.y, p_mid.z)))
            inner_ring.append(bm_crown.verts.new(to_bl(p_in.x, p_in.y, p_in.z)))

        for i in range(N_THETA):
            inext = (i + 1) % N_THETA
            f1 = bm_crown.faces.new((crown_verts[0][inext], crown_verts[0][i], mid_ring[i], mid_ring[inext]))
            f2 = bm_crown.faces.new((mid_ring[inext], mid_ring[i], inner_ring[i], inner_ring[inext]))
            for f, ao_v in ((f1, 0.85), (f2, 0.62)):
                for idx_l, loop in enumerate(f.loops):
                    loop[uv_c].uv = (i / N_THETA, 0.05 * idx_l)
                    loop[col_c] = (ao_v, ao_v, ao_v, 1.0)

        bmesh.ops.recalc_face_normals(bm_crown, faces=bm_crown.faces)
        create_mesh_obj("Crown", bm_crown, mat_fabric, smooth=True)

        # -------------------------------------------------------------------
        # Nodes 2, 3, 4: BrimTop, BrimUnder, BrimEdge
        # -------------------------------------------------------------------
        TH_BRIM_MAX = math.radians(74.0)
        NB_TH = 76
        NB_RAD = 24
        BRIM_THICK = 0.0029

        def brim_surface_gltf(u_th, s):
            """
            u_th in [-1, 1] across front arc (-74 deg .. +74 deg)
            s    in [0, 1] from crown attachment to visor outer edge
            Returns (pos_top, wash_ao)
            """
            theta = u_th * TH_BRIM_MAX
            p_root, _, _ = crown_point_and_meta(theta, 0.02)

            # Smooth crescent projection: 0.0725m at center, tapering smoothly to 0 at temple tips (|u_th|=1)
            cos_u = max(0.0, math.cos(u_th * math.pi * 0.5))
            sin_u = math.sin(abs(u_th) * math.pi * 0.5)
            proj_len = 0.0725 * (cos_u ** 0.78)

            # Tuck s=0 cleanly into crown base; gentle outward flare around curved shoulders
            s_in = -0.035 * (1.0 - s) * cos_u
            flare = 0.017 * math.sin(theta) * (cos_u ** 0.35) * s
            x = p_root.x * (1.0 - 0.012 * (1.0 - s)) + flare
            z = p_root.z * (1.0 - 0.012 * (1.0 - s)) + proj_len * (0.98 * math.cos(theta * 0.45)) * (s + s_in)

            # Pre-curved dad-cap visor drop:
            # Flush with crown rim along s=0 AND at temple tips (|u_th|=1 -> cos_u=0),
            # dropping ~0.026m smoothly along curved lateral shoulders as visor projects forward.
            y_root = p_root.y + 0.0012
            edge_drop = -0.035 * (sin_u ** 1.35) * (cos_u ** 0.45) * (s ** 0.85)
            tip_drop = -0.0110 * (s ** 1.25) * (cos_u ** 0.70)
            y = y_root + edge_drop + tip_drop

            # Subtle washed-navy edge fade near outer perimeter
            ao = 0.87 + 0.13 * (s ** 2.6) * (0.4 + 0.6 * cos_u)
            return Vector((x, y, z)), min(1.0, ao)

        def build_brim_grids():
            top_pts = [[None] * (NB_TH + 1) for _ in range(NB_RAD + 1)]
            bot_pts = [[None] * (NB_TH + 1) for _ in range(NB_RAD + 1)]
            aos = [[0.9] * (NB_TH + 1) for _ in range(NB_RAD + 1)]

            for j in range(NB_RAD + 1):
                s = j / NB_RAD
                for i in range(NB_TH + 1):
                    u_th = -1.0 + 2.0 * (i / NB_TH)
                    pt, ao = brim_surface_gltf(u_th, s)
                    top_pts[j][i] = pt
                    aos[j][i] = ao

            # Compute smooth brim normals for underside thickness offset
            for j in range(NB_RAD + 1):
                s = j / NB_RAD
                for i in range(NB_TH + 1):
                    u_th = -1.0 + 2.0 * (i / NB_TH)
                    i0, i1 = max(0, i - 1), min(NB_TH, i + 1)
                    j0, j1 = max(0, j - 1), min(NB_RAD, j + 1)
                    tu = top_pts[j][i1] - top_pts[j][i0]
                    tv = top_pts[j1][i] - top_pts[j0][i]
                    n = tv.cross(tu)
                    if n.length < 1e-8:
                        n = Vector((0.0, 1.0, 0.0))
                    if n.y < 0:
                        n = -n
                    n.normalize()
                    # Taper thickness smoothly into temple tips so attachment is flush
                    cos_u = max(0.0, math.cos(u_th * math.pi * 0.49))
                    thick = BRIM_THICK * (0.20 + 0.80 * (cos_u ** 0.55) * (0.45 + 0.55 * s))
                    bot_pts[j][i] = top_pts[j][i] - n * thick

            return top_pts, bot_pts, aos

        top_pts, bot_pts, brim_aos = build_brim_grids()

        # BrimTop
        bm_btop = bmesh.new()
        uv_bt = bm_btop.loops.layers.uv.new("UVMap")
        col_bt = bm_btop.loops.layers.color.new("Color")
        v_btop = [
            [bm_btop.verts.new(to_bl(top_pts[j][i].x, top_pts[j][i].y, top_pts[j][i].z)) for i in range(NB_TH + 1)]
            for j in range(NB_RAD + 1)
        ]
        for j in range(NB_RAD):
            for i in range(NB_TH):
                f = bm_btop.faces.new((v_btop[j][i], v_btop[j + 1][i], v_btop[j + 1][i + 1], v_btop[j][i + 1]))
                coords = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
                for loop, (ci, cj) in zip(f.loops, coords):
                    p = top_pts[cj][ci]
                    loop[uv_bt].uv = (p.x * 6.5 + 0.5, p.z * 6.5)
                    ao_v = brim_aos[cj][ci]
                    loop[col_bt] = (ao_v * 0.96, ao_v * 0.97, ao_v, 1.0)
        bmesh.ops.recalc_face_normals(bm_btop, faces=bm_btop.faces)
        # Ensure BrimTop faces +Y
        for f in bm_btop.faces:
            if f.normal.z < 0:
                f.normal_flip()
        create_mesh_obj("BrimTop", bm_btop, mat_brim, smooth=True)

        # BrimUnder
        bm_bbot = bmesh.new()
        uv_bb = bm_bbot.loops.layers.uv.new("UVMap")
        col_bb = bm_bbot.loops.layers.color.new("Color")
        v_bbot = [
            [bm_bbot.verts.new(to_bl(bot_pts[j][i].x, bot_pts[j][i].y, bot_pts[j][i].z)) for i in range(NB_TH + 1)]
            for j in range(NB_RAD + 1)
        ]
        for j in range(NB_RAD):
            for i in range(NB_TH):
                f = bm_bbot.faces.new((v_bbot[j][i], v_bbot[j][i + 1], v_bbot[j + 1][i + 1], v_bbot[j + 1][i]))
                coords = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))
                for loop, (ci, cj) in zip(f.loops, coords):
                    p = bot_pts[cj][ci]
                    loop[uv_bb].uv = (p.x * 6.5 + 0.5, p.z * 6.5)
                    ao_v = brim_aos[cj][ci] * 0.85
                    loop[col_bb] = (ao_v * 0.96, ao_v * 0.97, ao_v, 1.0)
        bmesh.ops.recalc_face_normals(bm_bbot, faces=bm_bbot.faces)
        for f in bm_bbot.faces:
            if f.normal.z > 0:
                f.normal_flip()
        create_mesh_obj("BrimUnder", bm_bbot, mat_brim, smooth=True)

        # BrimEdge (rolled outer binding around s=1 perimeter + left/right corners)
        bm_bedge = bmesh.new()
        uv_be = bm_bedge.loops.layers.uv.new("UVMap")
        col_be = bm_bedge.loops.layers.color.new("Color")

        edge_profile_pts = []
        # Outer crescent perimeter (i=0..NB_TH along s=1; temple tips already meet crown flush)
        for i in range(NB_TH + 1):
            edge_profile_pts.append((top_pts[NB_RAD][i], bot_pts[NB_RAD][i]))

        N_ARC = 6  # C-shaped rounded binding
        ring_verts = []
        for idx, (pt_t, pt_b) in enumerate(edge_profile_pts):
            mid = 0.5 * (pt_t + pt_b)
            half_vec = 0.5 * (pt_t - pt_b)
            # Outward tangent in XZ plane
            if idx == 0:
                tang = edge_profile_pts[1][0] - pt_t
            elif idx == len(edge_profile_pts) - 1:
                tang = pt_t - edge_profile_pts[-2][0]
            else:
                tang = edge_profile_pts[idx + 1][0] - edge_profile_pts[idx - 1][0]
            tang.y = 0.0
            if tang.length < 1e-6:
                out_dir = Vector((mid.x, 0.0, mid.z)).normalized()
            else:
                tang.normalize()
                out_dir = Vector((-tang.z, 0.0, tang.x))
                if out_dir.dot(Vector((mid.x, 0.0, mid.z))) < 0:
                    out_dir = -out_dir

            # Taper edge binding bead at the very temple tips
            u_edge = -1.0 + 2.0 * (idx / max(1, len(edge_profile_pts) - 1))
            tip_scale = 0.30 + 0.70 * (max(0.0, math.cos(u_edge * math.pi * 0.49)) ** 0.5)
            prof = []
            for k in range(N_ARC + 1):
                ang = math.pi * 0.5 - math.pi * (k / N_ARC)  # +90 deg (top) -> 0 (out) -> -90 (bottom)
                p_ring = mid + half_vec * math.sin(ang) + out_dir * (0.0018 * tip_scale * math.cos(ang))
                prof.append(bm_bedge.verts.new(to_bl(p_ring.x, p_ring.y, p_ring.z)))
            ring_verts.append(prof)

        for idx in range(len(ring_verts) - 1):
            for k in range(N_ARC):
                f = bm_bedge.faces.new((ring_verts[idx][k], ring_verts[idx + 1][k], ring_verts[idx + 1][k + 1], ring_verts[idx][k + 1]))
                for loop in f.loops:
                    loop[uv_be].uv = (idx / len(ring_verts), k / N_ARC)
                    loop[col_be] = (0.98, 0.98, 1.0, 1.0)
        bmesh.ops.recalc_face_normals(bm_bedge, faces=bm_bedge.faces)
        create_mesh_obj("BrimEdge", bm_bedge, mat_brim, smooth=True)

        # -------------------------------------------------------------------
        # Node 5: Button (top fabric-covered dome button, ~0.018m dia, ~0.006m h)
        # -------------------------------------------------------------------
        bm_btn = bmesh.new()
        uv_btn = bm_btn.loops.layers.uv.new("UVMap")
        col_btn = bm_btn.loops.layers.color.new("Color")
        R_BTN = 0.0090
        H_BTN = 0.0062
        NB_SEG = 32
        NB_RING = 8
        btn_rings = []
        for j in range(NB_RING + 1):
            t = j / NB_RING  # 0 = underside lip, 1 = apex
            ang = t * math.pi * 0.62 - math.pi * 0.12
            rad = R_BTN * math.cos(ang)
            yy = H_CROWN - 0.0005 + H_BTN * (0.25 + 0.75 * math.sin(ang))
            ring = []
            for i in range(NB_SEG):
                a = 2.0 * math.pi * i / NB_SEG
                ring.append(bm_btn.verts.new(to_bl(rad * math.cos(a), yy, rad * math.sin(a))))
            btn_rings.append(ring)

        apex_btn = bm_btn.verts.new(to_bl(0.0, H_CROWN - 0.0005 + H_BTN, 0.0))
        for j in range(NB_RING):
            for i in range(NB_SEG):
                inext = (i + 1) % NB_SEG
                f = bm_btn.faces.new((btn_rings[j][i], btn_rings[j][inext], btn_rings[j + 1][inext], btn_rings[j + 1][i]))
                for loop in f.loops:
                    loop[uv_btn].uv = (i / NB_SEG, j / NB_RING)
                    loop[col_btn] = (0.92, 0.93, 0.96, 1.0)
        for i in range(NB_SEG):
            inext = (i + 1) % NB_SEG
            f = bm_btn.faces.new((btn_rings[NB_RING][i], btn_rings[NB_RING][inext], apex_btn))
            for loop in f.loops:
                loop[uv_btn].uv = (i / NB_SEG, 1.0)
                loop[col_btn] = (0.96, 0.97, 1.0, 1.0)
        bmesh.ops.recalc_face_normals(bm_btn, faces=bm_btn.faces)
        create_mesh_obj("Button", bm_btn, mat_fabric, smooth=True)

        # -------------------------------------------------------------------
        # Helper for 3D stitch-dash segments
        # -------------------------------------------------------------------
        def add_stitch_dash(bm, p0_gl, p1_gl, n_gl, radius=0.00042):
            """Adds a 4-sided raised thread stitch dash from p0 to p1."""
            d = p1_gl - p0_gl
            length = d.length
            if length < 1e-6:
                return
            t_dir = d / length
            n_dir = n_gl.normalized()
            side = t_dir.cross(n_dir)
            if side.length < 1e-6:
                return
            side.normalize()
            n_dir = side.cross(t_dir).normalized()

            mid = 0.5 * (p0_gl + p1_gl) + n_dir * (radius * 0.55)
            p_a = p0_gl - n_dir * (radius * 0.25)
            p_b = p1_gl - n_dir * (radius * 0.25)

            prof_angles = [0.0, 0.5 * math.pi, math.pi, 1.5 * math.pi]
            rings = []
            for pt, r_scale in ((p_a, 0.55), (mid, 1.0), (p_b, 0.55)):
                r_vec = []
                for ang in prof_angles:
                    off = (side * math.cos(ang) + n_dir * math.sin(ang)) * (radius * r_scale)
                    p = pt + off
                    r_vec.append(bm.verts.new(to_bl(p.x, p.y, p.z)))
                rings.append(r_vec)

            for r_idx in range(2):
                for k in range(4):
                    k2 = (k + 1) % 4
                    bm.faces.new((rings[r_idx][k], rings[r_idx + 1][k], rings[r_idx + 1][k2], rings[r_idx][k2]))
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[2])

        # -------------------------------------------------------------------
        # Node 6: PanelSeams (twin topstitch rows on 6 seams + sweatband + keyhole)
        # -------------------------------------------------------------------
        bm_seams = bmesh.new()

        # 6 radial seams, twin parallel stitch lines (+-1.8mm offset)
        for s_theta in SEAMS:
            phi_start = max(0.02, keyhole_phi_limit(s_theta) + 0.02)
            phi_end = 0.5 * math.pi - 0.085
            for side_sign in (-1.0, 1.0):
                n_dashes = 38
                for k in range(n_dashes):
                    phi0 = phi_start + (k / n_dashes) * (phi_end - phi_start)
                    phi1 = phi_start + ((k + 0.66) / n_dashes) * (phi_end - phi_start)
                    r_est = max(0.015, RX * (math.cos(0.5 * (phi0 + phi1)) ** 0.78))
                    d_th = side_sign * (0.0018 / r_est)
                    p0, _, _ = crown_point_and_meta(s_theta + d_th, phi0)
                    p1, _, _ = crown_point_and_meta(s_theta + d_th, phi1)
                    n0 = crown_normal_gltf(s_theta + d_th, 0.5 * (phi0 + phi1))
                    add_stitch_dash(bm_seams, p0 + n0 * 0.00025, p1 + n0 * 0.00025, n0, radius=0.00042)

        # Lower crown rim / sweatband topstitch (above base edge, skipping keyhole)
        n_rim_dashes = 92
        for k in range(n_rim_dashes):
            th0 = 2.0 * math.pi * k / n_rim_dashes
            th1 = 2.0 * math.pi * (k + 0.65) / n_rim_dashes
            th_mid = 0.5 * (th0 + th1)
            if keyhole_phi_limit(th_mid) > 0.02:
                continue
            for phi_row in (0.045, 0.075):
                p0, _, _ = crown_point_and_meta(th0, phi_row)
                p1, _, _ = crown_point_and_meta(th1, phi_row)
                n0 = crown_normal_gltf(th_mid, phi_row)
                add_stitch_dash(bm_seams, p0 + n0 * 0.00025, p1 + n0 * 0.00025, n0, radius=0.00040)

        # Keyhole border stitch dashes
        n_kh_dashes = 22
        for k in range(n_kh_dashes):
            th0 = math.pi - 0.30 + (k / n_kh_dashes) * 0.60
            th1 = math.pi - 0.30 + ((k + 0.65) / n_kh_dashes) * 0.60
            phi0 = keyhole_phi_limit(th0) + 0.032
            phi1 = keyhole_phi_limit(th1) + 0.032
            p0, _, _ = crown_point_and_meta(th0, phi0)
            p1, _, _ = crown_point_and_meta(th1, phi1)
            n0 = crown_normal_gltf(0.5 * (th0 + th1), 0.5 * (phi0 + phi1))
            add_stitch_dash(bm_seams, p0 + n0 * 0.00025, p1 + n0 * 0.00025, n0, radius=0.00040)

        bmesh.ops.recalc_face_normals(bm_seams, faces=bm_seams.faces)
        create_mesh_obj("PanelSeams", bm_seams, mat_stitch, smooth=True)

        # -------------------------------------------------------------------
        # Node 7: BrimStitching (4 concentric rows of topstitching on BrimTop)
        # -------------------------------------------------------------------
        bm_bstitch = bmesh.new()
        brim_rows_s = [0.40, 0.56, 0.72, 0.88]
        for s_row in brim_rows_s:
            n_dashes = 54
            for k in range(n_dashes):
                u0 = -0.90 + (k / n_dashes) * 1.80
                u1 = -0.90 + ((k + 0.65) / n_dashes) * 1.80
                p0, _ = brim_surface_gltf(u0, s_row)
                p1, _ = brim_surface_gltf(u1, s_row)
                p_fwd, _ = brim_surface_gltf(0.5 * (u0 + u1), min(1.0, s_row + 0.03))
                n_up = (p_fwd - p0).cross(p1 - p0)
                if n_up.length < 1e-8:
                    n_up = Vector((0.0, 1.0, 0.0))
                if n_up.y < 0:
                    n_up = -n_up
                n_up.normalize()
                add_stitch_dash(bm_bstitch, p0 + n_up * 0.00022, p1 + n_up * 0.00022, n_up, radius=0.00040)

        bmesh.ops.recalc_face_normals(bm_bstitch, faces=bm_bstitch.faces)
        create_mesh_obj("BrimStitching", bm_bstitch, mat_stitch, smooth=True)

        # -------------------------------------------------------------------
        # Node 8: Eyelets (6 stitched circular eyelets ~0.006m outer diameter)
        # -------------------------------------------------------------------
        bm_eyelets = bmesh.new()
        EYELET_THETAS = [k * math.pi / 3.0 + math.pi / 6.0 for k in range(6)]
        EYELET_PHI = 0.66
        R_EYE_MAJ = 0.0023  # ring centerline radius -> outer diameter ~ 0.0060m
        R_EYE_MIN = 0.00075

        for e_th in EYELET_THETAS:
            center_gl, _, _ = crown_point_and_meta(e_th, EYELET_PHI)
            n_gl = crown_normal_gltf(e_th, EYELET_PHI)
            # Tangent basis on crown surface
            up_ref = Vector((0.0, 1.0, 0.0))
            t1 = up_ref.cross(n_gl)
            if t1.length < 1e-4:
                t1 = Vector((1.0, 0.0, 0.0))
            t1.normalize()
            t2 = n_gl.cross(t1).normalized()

            N_RING = 24
            N_TUBE = 10
            rings = []
            for i in range(N_RING):
                u = 2.0 * math.pi * i / N_RING
                radial = t1 * math.cos(u) + t2 * math.sin(u)
                ring_c = center_gl + radial * R_EYE_MAJ + n_gl * 0.0002
                tube = []
                for j in range(N_TUBE):
                    v = 2.0 * math.pi * j / N_TUBE
                    # Slight stitch-ridge ripple around eyelet ring
                    r_mod = R_EYE_MIN * (1.0 + 0.08 * math.sin(12.0 * u))
                    p = ring_c + radial * (r_mod * math.cos(v)) + n_gl * (r_mod * math.sin(v))
                    tube.append(bm_eyelets.verts.new(to_bl(p.x, p.y, p.z)))
                rings.append(tube)

            for i in range(N_RING):
                inext = (i + 1) % N_RING
                for j in range(N_TUBE):
                    jnext = (j + 1) % N_TUBE
                    bm_eyelets.faces.new((rings[i][j], rings[inext][j], rings[inext][jnext], rings[i][jnext]))

        bmesh.ops.recalc_face_normals(bm_eyelets, faces=bm_eyelets.faces)
        create_mesh_obj("Eyelets", bm_eyelets, mat_stitch, smooth=True)

        # -------------------------------------------------------------------
        # Node 9: FrontEmblem (curved raised embroidery patch across front 2 panels)
        # -------------------------------------------------------------------
        bm_emb = bmesh.new()
        uv_emb = bm_emb.loops.layers.uv.new("UVMap")
        NE_U = 96
        NE_V = 66
        TH_EMB_MAX = math.radians(38.0)  # spans -38..+38 deg (~11.8cm wide across front)
        PHI_EMB_MIN = 0.09
        PHI_EMB_MAX = 0.80

        eh_h, eh_w = emblem_height.shape
        emb_verts = [[None] * (NE_U + 1) for _ in range(NE_V + 1)]
        emb_uvs = [[None] * (NE_U + 1) for _ in range(NE_V + 1)]

        for j in range(NE_V + 1):
            v_norm = j / NE_V  # 0 = bottom, 1 = top
            phi = PHI_EMB_MIN + v_norm * (PHI_EMB_MAX - PHI_EMB_MIN)
            for i in range(NE_U + 1):
                u_norm = i / NE_U  # 0 = viewer's left (-X), 1 = viewer's right (+X)
                # Looking at cap front (+Z) from +Z:
                # Viewer's left is wearer's right (-X, negative theta)!
                # Viewer's right is wearer's left (+X, positive theta)!
                theta = -TH_EMB_MAX + u_norm * (2.0 * TH_EMB_MAX)
                p_gl, _, _ = crown_point_and_meta(theta, phi)
                n_gl = crown_normal_gltf(theta, phi)

                # Sample emblem heightmap (img row 0 = top -> v_norm=1)
                row = int(np.clip((1.0 - v_norm) * (eh_h - 1), 0, eh_h - 1))
                col = int(np.clip(u_norm * (eh_w - 1), 0, eh_w - 1))
                h_val = float(emblem_height[row, col])

                # Offset 0.45mm clear of crown + up to 0.85mm physical stitch relief
                p_off = p_gl + n_gl * (0.00045 + 0.00085 * h_val)
                emb_verts[j][i] = bm_emb.verts.new(to_bl(p_off.x, p_off.y, p_off.z))
                # Blender UV (0,0) = bottom-left -> glTF flips V -> image top at v_norm=1
                emb_uvs[j][i] = (u_norm, v_norm)

        for j in range(NE_V):
            for i in range(NE_U):
                f = bm_emb.faces.new((emb_verts[j][i], emb_verts[j][i + 1], emb_verts[j + 1][i + 1], emb_verts[j + 1][i]))
                uvs = (emb_uvs[j][i], emb_uvs[j][i + 1], emb_uvs[j + 1][i + 1], emb_uvs[j + 1][i])
                for loop, uv_val in zip(f.loops, uvs):
                    loop[uv_emb].uv = uv_val

        bmesh.ops.recalc_face_normals(bm_emb, faces=bm_emb.faces)
        # Verify FrontEmblem faces +Z
        for f in bm_emb.faces:
            if f.normal.y > 0:  # remember Blender -Y = glTF +Z
                f.normal_flip()
        create_mesh_obj("FrontEmblem", bm_emb, mat_emblem, smooth=True)

        # -------------------------------------------------------------------
        # Node 10: NameArea (0.090m Z x 0.030m Y curved patch on +X side panel)
        # -------------------------------------------------------------------
        bm_name = bmesh.new()
        uv_name = bm_name.loops.layers.uv.new("UVMap")
        NN_U = 40
        NN_V = 16

        # Target exact bounds:
        # Z span = 0.090m (-0.045..+0.045), Y span = 0.030m (0.022..0.052)
        Z_MIN, Z_MAX = -0.045, 0.045
        Y_MIN, Y_MAX = 0.022, 0.052

        # Solve (theta, phi) on +X side panel so vertex positions hit exact Z & Y cleanly
        # while conforming tightly to the crown curvature at ~1.1mm offset
        def crown_side_at_zy(z_target, y_target):
            # Initial guess
            phi = math.asin(min(0.99, (y_target / H_CROWN) ** (1.0 / 0.88)))
            theta = 0.5 * math.pi
            for _ in range(8):
                p, _, _ = crown_point_and_meta(theta, phi)
                # Adjust phi for Y and theta for Z (on +X side, dz/dtheta < 0)
                r_z_est = max(0.04, RZ * (math.cos(phi) ** 0.78))
                dphi = (y_target - p.y) / max(0.03, H_CROWN * 0.88 * math.cos(phi))
                dtheta = -(z_target - p.z) / max(0.03, r_z_est * math.sin(theta))
                phi = max(0.05, min(1.2, phi + 0.7 * dphi))
                theta = max(0.6, min(2.5, theta + 0.7 * dtheta))
            p_gl, _, _ = crown_point_and_meta(theta, phi)
            n_gl = crown_normal_gltf(theta, phi)
            p_patch = p_gl + n_gl * 0.00115
            # Snap exact outer boundary Z/Y slightly so bbox is crisp 0.090 x 0.030
            return Vector((p_patch.x, y_target, z_target))

        name_verts = [[None] * (NN_U + 1) for _ in range(NN_V + 1)]
        name_uvs = [[None] * (NN_U + 1) for _ in range(NN_V + 1)]

        for j in range(NN_V + 1):
            # V_gltf = 1 at +Y, V_gltf = 0 at -Y
            v_gltf = j / NN_V
            y_val = Y_MIN + v_gltf * (Y_MAX - Y_MIN)
            # Remember: Blender glTF exporter outputs v_gltf = 1.0 - v_blender!
            v_blender = 1.0 - v_gltf
            for i in range(NN_U + 1):
                # U = 0 at +Z edge, U = 1 at -Z edge
                u_gltf = i / NN_U
                z_val = Z_MAX - u_gltf * (Z_MAX - Z_MIN)
                p_gl = crown_side_at_zy(z_val, y_val)
                name_verts[j][i] = bm_name.verts.new(to_bl(p_gl.x, p_gl.y, p_gl.z))
                name_uvs[j][i] = (u_gltf, v_blender)

        # Build faces with explicit +X winding:
        # In glTF: p00 = (+Z, -Y), p10 = (-Z, -Y), p11 = (-Z, +Y), p01 = (+Z, +Y)
        # Edge e1 = p10 - p00 ~ (0, 0, -dZ), e2 = p01 - p00 ~ (0, +dY, 0)
        # e1 x e2 = (0, 0, -dZ) x (0, +dY, 0) = (+dZ*dY, 0, 0) -> +X!!
        for j in range(NN_V):
            for i in range(NN_U):
                v00 = name_verts[j][i]
                v10 = name_verts[j][i + 1]
                v11 = name_verts[j + 1][i + 1]
                v01 = name_verts[j + 1][i]
                f = bm_name.faces.new((v00, v10, v11, v01))
                uvs = (name_uvs[j][i], name_uvs[j][i + 1], name_uvs[j + 1][i + 1], name_uvs[j + 1][i])
                for loop, uv_val in zip(f.loops, uvs):
                    loop[uv_name].uv = uv_val

        # Do NOT call recalc_face_normals blindly if it could flip; check explicit +X normal
        bm_name.normal_update()
        for f in bm_name.faces:
            if f.normal.x < 0:
                f.normal_flip()
        create_mesh_obj("NameArea", bm_name, mat_name, smooth=True)

        # -------------------------------------------------------------------
        # Node 11: Strap (rear adjustable woven strap across keyhole)
        # -------------------------------------------------------------------
        bm_strap = bmesh.new()
        uv_st = bm_strap.loops.layers.uv.new("UVMap")
        col_st = bm_strap.loops.layers.color.new("Color")

        N_SU = 36
        N_SV = 8
        TH_S_MIN = math.pi - 0.36
        TH_S_MAX = math.pi + 0.36
        Y_S_LOW = 0.0055
        Y_S_HIGH = 0.0235  # 18mm strap height
        STRAP_THICK = 0.0024

        def strap_surface_pt(u, v_frac, thick_offset):
            theta = TH_S_MIN + u * (TH_S_MAX - TH_S_MIN)
            y = Y_S_LOW + v_frac * (Y_S_HIGH - Y_S_LOW)
            # Follow rear crown curve slightly recessed inside keyhole, bulging slightly over buckle
            r_x = RX * 0.96
            r_z = RZ * 0.96
            bulge = 0.0022 * math.exp(-(((u - 0.50) / 0.14) ** 2))
            x = (r_x + thick_offset) * math.sin(theta)
            z = (r_z + thick_offset + bulge) * math.cos(theta)
            return Vector((x, y, z))

        # Closed rectangular strap slab
        front_grid = [
            [bm_strap.verts.new(to_bl(*strap_surface_pt(i / N_SU, j / N_SV, 0.0012))) for i in range(N_SU + 1)]
            for j in range(N_SV + 1)
        ]
        back_grid = [
            [bm_strap.verts.new(to_bl(*strap_surface_pt(i / N_SU, j / N_SV, -0.0012))) for i in range(N_SU + 1)]
            for j in range(N_SV + 1)
        ]
        for j in range(N_SV):
            for i in range(N_SU):
                f_out = bm_strap.faces.new((front_grid[j][i], front_grid[j][i + 1], front_grid[j + 1][i + 1], front_grid[j + 1][i]))
                f_in = bm_strap.faces.new((back_grid[j][i], back_grid[j + 1][i], back_grid[j + 1][i + 1], back_grid[j][i + 1]))
                for f, ao in ((f_out, 0.92), (f_in, 0.72)):
                    coords = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)) if f is f_out else ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
                    for loop, (ci, cj) in zip(f.loops, coords):
                        loop[uv_st].uv = (ci / N_SU * 0.45, cj / N_SV * 0.14)
                        loop[col_st] = (ao, ao, ao, 1.0)
        for i in range(N_SU):
            f_top = bm_strap.faces.new((front_grid[N_SV][i], front_grid[N_SV][i + 1], back_grid[N_SV][i + 1], back_grid[N_SV][i]))
            f_bot = bm_strap.faces.new((front_grid[0][i], back_grid[0][i], back_grid[0][i + 1], front_grid[0][i + 1]))
            for f in (f_top, f_bot):
                for loop in f.loops:
                    loop[uv_st].uv = (i / N_SU, 0.5)
                    loop[col_st] = (0.95, 0.95, 0.98, 1.0)
        bmesh.ops.recalc_face_normals(bm_strap, faces=bm_strap.faces)
        create_mesh_obj("Strap", bm_strap, mat_fabric, smooth=True)

        # -------------------------------------------------------------------
        # Node 12: Buckle (brushed brass rectangular clasp on rear strap)
        # -------------------------------------------------------------------
        bm_buckle = bmesh.new()
        # Center of rear keyhole at theta ~ pi + 0.08 (slightly right of center like classic clasp)
        th_bk = math.pi + 0.06
        center_bk = Vector((RX * 0.97 * math.sin(th_bk), 0.0145, RZ * 0.98 * math.cos(th_bk)))
        n_bk = Vector((math.sin(th_bk), 0.0, math.cos(th_bk))).normalized()
        t_bk = Vector((math.cos(th_bk), 0.0, -math.sin(th_bk))).normalized()
        u_bk = Vector((0.0, 1.0, 0.0))

        def add_bar(c_off, sx, sy, sz):
            """Adds a bevelled bar centered at center_bk + offset in (t_bk, u_bk, n_bk)."""
            c = center_bk + t_bk * c_off[0] + u_bk * c_off[1] + n_bk * c_off[2]
            hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
            pts = []
            for dx in (-hx, hx):
                for dy in (-hy, hy):
                    for dz in (-hz, hz):
                        p = c + t_bk * dx + u_bk * dy + n_bk * dz
                        pts.append(bm_buckle.verts.new(to_bl(p.x, p.y, p.z)))
            # 6 faces of box
            faces_idx = [
                (0, 1, 3, 2), (4, 6, 7, 5),
                (0, 4, 5, 1), (2, 3, 7, 6),
                (0, 2, 6, 4), (1, 5, 7, 3),
            ]
            for f_i in faces_idx:
                bm_buckle.faces.new([pts[k] for k in f_i])

        # Outer rectangular buckle frame (21mm wide x 23mm tall x 4.5mm bar) + center slider bar
        add_bar((-0.0085, 0.0, 0.0015), 0.0036, 0.0235, 0.0052)
        add_bar((+0.0085, 0.0, 0.0015), 0.0036, 0.0235, 0.0052)
        add_bar((0.0, +0.0102, 0.0015), 0.0206, 0.0034, 0.0052)
        add_bar((0.0, -0.0102, 0.0015), 0.0206, 0.0034, 0.0052)
        # Center sliding clamp bar & keeper tongue
        add_bar((0.0, 0.0, 0.0022), 0.0028, 0.0210, 0.0032)
        add_bar((0.0035, 0.0, 0.0035), 0.0080, 0.0036, 0.0020)

        bmesh.ops.bevel(
            bm_buckle,
            geom=list(bm_buckle.edges),
            offset=0.0005,
            segments=2,
            affect="EDGES",
        )
        bmesh.ops.recalc_face_normals(bm_buckle, faces=bm_buckle.faces)
        create_mesh_obj("Buckle", bm_buckle, mat_buckle, smooth=True)

        # -------------------------------------------------------------------
        # Export uncompressed GLB
        # -------------------------------------------------------------------
        bpy.ops.object.select_all(action="DESELECT")
        cap_root.select_set(True)
        for ch in cap_root.children:
            ch.select_set(True)

        bpy.ops.export_scene.gltf(
            filepath=str(glb_out),
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_normals=True,
            export_texcoords=True,
            export_materials="EXPORT",
            export_image_format="AUTO",
            export_draco_mesh_compression_enable=False,
        )

        # Enforce exact glTF material contract for Name_Embroidery
        # (Blender 5.3 exporter maps constant Alpha=0.0 to MASK; patch to BLEND + [1,1,1,0])
        import json
        import struct
        raw = glb_out.read_bytes()
        magic, version, _ = struct.unpack_from("<III", raw, 0)
        json_len, json_type = struct.unpack_from("<II", raw, 12)
        gltf_json = json.loads(raw[20 : 20 + json_len].decode("utf-8"))
        rest_chunks = raw[20 + json_len :]

        for m in gltf_json.get("materials", []):
            if m.get("name") == "Name_Embroidery":
                m["alphaMode"] = "BLEND"
                m.pop("alphaCutoff", None)
                m.setdefault("pbrMetallicRoughness", {})["baseColorFactor"] = [1.0, 1.0, 1.0, 0.0]

        new_json_bytes = json.dumps(gltf_json, separators=(",", ":")).encode("utf-8")
        pad_len = (4 - (len(new_json_bytes) % 4)) % 4
        new_json_bytes += b" " * pad_len
        new_total_len = 12 + 8 + len(new_json_bytes) + len(rest_chunks)
        patched = (
            struct.pack("<IIIII", magic, version, new_total_len, len(new_json_bytes), json_type)
            + new_json_bytes
            + rest_chunks
        )
        glb_out.write_bytes(patched)

        # Print triangle counts per object
        total_tris = 0
        for obj in cap_root.children:
            tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
            total_tris += tris
            print(f"  {obj.name:16s}: {tris:6d} tris")
        print(f"Exported {glb_out} ({glb_out.stat().st_size:,} bytes), total tris: {total_tris:,}")


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--gen-textures":
        generate_textures(Path(sys.argv[2]))
    else:
        build_cap_in_blender()
