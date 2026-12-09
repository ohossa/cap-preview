#!/usr/bin/env python3
"""
Pure Python 3 stdlib validator for public/cap.glb against docs/model-contract.md & SPEC.md.
Exits 0 on pass, 1 on any contract violation.
"""

import json
import math
import os
import struct
import sys
from pathlib import Path

GLB_MAGIC = 0x46546C67  # "glTF"
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942

REQUIRED_MATERIALS = [
    "Cap_Fabric",
    "Cap_Brim",
    "Stitch_Thread",
    "Emblem_Embroidery",
    "Name_Embroidery",
    "Buckle_Metal",
]

REQUIRED_NODES_EXACT = [
    "Crown",
    "BrimTop",
    "BrimUnder",
    "BrimEdge",
    "Button",
    "BrimStitching",
    "Eyelets",
    "FrontEmblem",
    "NameArea",
    "Strap",
    "Buckle",
]

COMPONENT_FORMATS = {
    5120: ("b", 1),   # BYTE
    5121: ("B", 1),   # UNSIGNED_BYTE
    5122: ("h", 2),   # SHORT
    5123: ("H", 2),   # UNSIGNED_SHORT
    5125: ("I", 4),   # UNSIGNED_INT
    5126: ("f", 4),   # FLOAT
}

TYPE_COUNTS = {
    "SCALAR": 1,
    "VEC2": 2,
    "VEC3": 3,
    "VEC4": 4,
    "MAT2": 4,
    "MAT3": 9,
    "MAT4": 16,
}


def mat4_identity():
    return [
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        0.0, 0.0, 0.0, 1.0,
    ]


def mat4_mul(a, b):
    # Column-major 4x4 multiplication: out = a * b
    out = [0.0] * 16
    for col in range(4):
        for row in range(4):
            out[col * 4 + row] = (
                a[0 * 4 + row] * b[col * 4 + 0]
                + a[1 * 4 + row] * b[col * 4 + 1]
                + a[2 * 4 + row] * b[col * 4 + 2]
                + a[3 * 4 + row] * b[col * 4 + 3]
            )
    return out


def node_local_matrix(node):
    if "matrix" in node:
        return list(node["matrix"])
    t = node.get("translation", [0.0, 0.0, 0.0])
    r = node.get("rotation", [0.0, 0.0, 0.0, 1.0])
    s = node.get("scale", [1.0, 1.0, 1.0])

    x, y, z, w = r
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z

    sx, sy, sz = s
    # Column-major TRS
    return [
        (1.0 - 2.0 * (yy + zz)) * sx,
        (2.0 * (xy + wz)) * sx,
        (2.0 * (xz - wy)) * sx,
        0.0,
        (2.0 * (xy - wz)) * sy,
        (1.0 - 2.0 * (xx + zz)) * sy,
        (2.0 * (yz + wx)) * sy,
        0.0,
        (2.0 * (xz + wy)) * sz,
        (2.0 * (yz - wx)) * sz,
        (1.0 - 2.0 * (xx + yy)) * sz,
        0.0,
        t[0],
        t[1],
        t[2],
        1.0,
    ]


def transform_point(m, p):
    x, y, z = p
    return (
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    )


def transform_dir(m, v):
    x, y, z = v
    nx = m[0] * x + m[4] * y + m[8] * z
    ny = m[1] * x + m[5] * y + m[9] * z
    nz = m[2] * x + m[6] * y + m[10] * z
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    if length > 1e-12:
        return (nx / length, ny / length, nz / length)
    return (0.0, 0.0, 0.0)


def read_accessor(gltf, bin_data, accessor_idx):
    acc = gltf["accessors"][accessor_idx]
    comp_type = acc["componentType"]
    acc_type = acc["type"]
    count = acc["count"]
    fmt_char, comp_size = COMPONENT_FORMATS[comp_type]
    num_comps = TYPE_COUNTS[acc_type]
    elem_size = comp_size * num_comps

    bv_idx = acc.get("bufferView")
    if bv_idx is None:
        # Zero-initialized sparse/empty accessor
        return [(0.0,) * num_comps if num_comps > 1 else 0.0 for _ in range(count)]

    bv = gltf["bufferViews"][bv_idx]
    bv_offset = bv.get("byteOffset", 0)
    acc_offset = acc.get("byteOffset", 0)
    stride = bv.get("byteStride") or elem_size
    base = bv_offset + acc_offset

    out = []
    unpack_fmt = "<" + fmt_char * num_comps
    for i in range(count):
        pos = base + i * stride
        vals = struct.unpack_from(unpack_fmt, bin_data, pos)
        if acc.get("normalized"):
            if comp_type == 5121:
                vals = tuple(v / 255.0 for v in vals)
            elif comp_type == 5123:
                vals = tuple(v / 65535.0 for v in vals)
            elif comp_type == 5120:
                vals = tuple(max(v / 127.0, -1.0) for v in vals)
            elif comp_type == 5122:
                vals = tuple(max(v / 32767.0, -1.0) for v in vals)
        out.append(vals[0] if num_comps == 1 else vals)
    return out


def extract_primitive_triangles(gltf, bin_data, prim, world_mat):
    mode = prim.get("mode", 4)
    if mode != 4:
        return [], [], [], []
    attrs = prim.get("attributes", {})
    if "POSITION" not in attrs:
        return [], [], [], []

    positions = [transform_point(world_mat, p) for p in read_accessor(gltf, bin_data, attrs["POSITION"])]
    normals = (
        [transform_dir(world_mat, n) for n in read_accessor(gltf, bin_data, attrs["NORMAL"])]
        if "NORMAL" in attrs
        else []
    )
    uvs = (
        read_accessor(gltf, bin_data, attrs["TEXCOORD_0"])
        if "TEXCOORD_0" in attrs
        else []
    )

    if "indices" in prim:
        indices = read_accessor(gltf, bin_data, prim["indices"])
    else:
        indices = list(range(len(positions)))

    tris = []
    for i in range(0, len(indices) - 2, 3):
        tris.append((indices[i], indices[i + 1], indices[i + 2]))
    return positions, normals, uvs, tris


def parse_glb(path: Path):
    data = path.read_bytes()
    if len(data) < 12:
        raise ValueError("File too small to be a valid GLB")
    magic, version, total_len = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC:
        raise ValueError(f"Invalid GLB magic: 0x{magic:08x}")
    if version != 2:
        raise ValueError(f"Unsupported glTF version: {version}")
    if total_len != len(data):
        raise ValueError(f"GLB length mismatch: header={total_len}, actual={len(data)}")

    offset = 12
    json_chunk = None
    bin_chunk = b""
    while offset < len(data):
        chunk_len, chunk_type = struct.unpack_from("<II", data, offset)
        offset += 8
        chunk_bytes = data[offset : offset + chunk_len]
        offset += chunk_len
        if chunk_type == CHUNK_JSON:
            json_chunk = json.loads(chunk_bytes.decode("utf-8"))
        elif chunk_type == CHUNK_BIN:
            bin_chunk = chunk_bytes

    if json_chunk is None:
        raise ValueError("Missing JSON chunk in GLB")
    return json_chunk, bin_chunk, len(data)


def main():
    repo_root = Path(__file__).resolve().parent.parent
    glb_path = Path(sys.argv[1]) if len(sys.argv) > 1 else repo_root / "public" / "cap.glb"

    errors = []
    warnings = []

    if not glb_path.exists():
        print(f"FAIL: GLB file does not exist: {glb_path}")
        return 1

    try:
        gltf, bin_data, file_size = parse_glb(glb_path)
    except Exception as exc:
        print(f"FAIL: Could not parse GLB ({glb_path}): {exc}")
        return 1

    size_mb = file_size / (1024 * 1024)
    if file_size >= 10 * 1024 * 1024:
        errors.append(f"File size {size_mb:.2f} MB exceeds 10 MB hard limit")
    elif file_size >= 6 * 1024 * 1024:
        warnings.append(f"File size {size_mb:.2f} MB >= 6 MB preferred target")

    # 1. No Draco compression
    for ext_key in ("extensionsUsed", "extensionsRequired"):
        if "KHR_draco_mesh_compression" in gltf.get(ext_key, []):
            errors.append(f"Draco compression disallowed ({ext_key})")
    for mesh in gltf.get("meshes", []):
        for prim in mesh.get("primitives", []):
            if "KHR_draco_mesh_compression" in prim.get("extensions", {}):
                errors.append("Draco compression disallowed on mesh primitive")

    # 2. Nodes & hierarchy
    nodes = gltf.get("nodes", [])
    name_to_idx = {}
    for idx, n in enumerate(nodes):
        name = n.get("name", "")
        if name:
            name_to_idx.setdefault(name, []).append(idx)

    if "Cap_Root" not in name_to_idx:
        errors.append("Missing root node 'Cap_Root'")
        cap_root_idx = None
    else:
        cap_root_idx = name_to_idx["Cap_Root"][0]

    # Compute world matrices & Cap_Root descendants
    world_mats = {}
    cap_descendants = set()

    def walk(node_idx, parent_mat, in_cap_root):
        node = nodes[node_idx]
        wmat = mat4_mul(parent_mat, node_local_matrix(node))
        world_mats[node_idx] = wmat
        now_in_root = in_cap_root or (node_idx == cap_root_idx)
        if now_in_root:
            cap_descendants.add(node_idx)
        for child in node.get("children", []):
            walk(child, wmat, now_in_root)

    scenes = gltf.get("scenes", [])
    scene_idx = gltf.get("scene", 0)
    root_nodes = scenes[scene_idx].get("nodes", []) if scenes else []
    for rn in root_nodes:
        walk(rn, mat4_identity(), False)

    for req_name in REQUIRED_NODES_EXACT:
        if req_name not in name_to_idx:
            errors.append(f"Missing required node '{req_name}'")
        else:
            idx = name_to_idx[req_name][0]
            if cap_root_idx is not None and idx not in cap_descendants:
                errors.append(f"Node '{req_name}' is not inside Cap_Root hierarchy")

    seams_name = None
    if "PanelSeams" in name_to_idx:
        seams_name = "PanelSeams"
    elif "Stitching" in name_to_idx:
        seams_name = "Stitching"
    else:
        errors.append("Missing required node 'PanelSeams' (or 'Stitching')")

    if seams_name is not None and cap_root_idx is not None:
        if name_to_idx[seams_name][0] not in cap_descendants:
            errors.append(f"Node '{seams_name}' is not inside Cap_Root hierarchy")

    # 3. Materials
    materials = gltf.get("materials", [])
    mat_by_name = {m.get("name", ""): m for m in materials if m.get("name")}
    for req_mat in REQUIRED_MATERIALS:
        if req_mat not in mat_by_name:
            errors.append(f"Missing required material '{req_mat}'")

    if "Name_Embroidery" in mat_by_name:
        nm = mat_by_name["Name_Embroidery"]
        if nm.get("alphaMode") != "BLEND":
            errors.append(f"Name_Embroidery alphaMode must be 'BLEND', got {nm.get('alphaMode')!r}")
        pbr = nm.get("pbrMetallicRoughness", {})
        bcf = pbr.get("baseColorFactor", [1.0, 1.0, 1.0, 1.0])
        if len(bcf) != 4 or any(abs(bcf[c] - 1.0) > 0.02 for c in range(3)):
            errors.append(f"Name_Embroidery baseColorFactor RGB must be [1, 1, 1], got {bcf}")
        if bcf[3] > 0.02:
            errors.append(f"Name_Embroidery baseColorFactor alpha must be 0.0, got {bcf[3]}")

    if "Buckle_Metal" in mat_by_name:
        bm = mat_by_name["Buckle_Metal"]
        pbr = bm.get("pbrMetallicRoughness", {})
        mf = pbr.get("metallicFactor", 1.0)
        if mf < 0.85:
            errors.append(f"Buckle_Metal metallicFactor must be >= 0.85, got {mf}")

    # 4. Extract geometry per named node inside Cap_Root
    meshes = gltf.get("meshes", [])
    node_geom = {}
    total_triangles = 0

    for idx in cap_descendants:
        node = nodes[idx]
        if "mesh" not in node:
            continue
        mesh = meshes[node["mesh"]]
        wmat = world_mats[idx]
        all_pos = []
        all_norm = []
        all_uv = []
        all_tris = []
        for prim in mesh.get("primitives", []):
            pos, norm, uv, tris = extract_primitive_triangles(gltf, bin_data, prim, wmat)
            base_v = len(all_pos)
            all_pos.extend(pos)
            all_norm.extend(norm)
            all_uv.extend(uv)
            all_tris.extend((a + base_v, b + base_v, c + base_v) for (a, b, c) in tris)
        total_triangles += len(all_tris)
        node_name = node.get("name", f"node_{idx}")
        node_geom[node_name] = (all_pos, all_norm, all_uv, all_tris)

    if total_triangles < 40_000 or total_triangles > 75_000:
        errors.append(f"Total triangles {total_triangles} outside budget [40000, 75000]")

    # 5. Physical dimensions check (Crown + Brim)
    if "Crown" in node_geom:
        cpos = node_geom["Crown"][0]
        xs = [p[0] for p in cpos]
        ys = [p[1] for p in cpos]
        zs = [p[2] for p in cpos]
        crown_w = max(xs) - min(xs)
        crown_h = max(ys) - min(ys)
        crown_d = max(zs) - min(zs)
        if not (0.172 <= crown_w <= 0.205):
            errors.append(f"Crown width X {crown_w:.4f}m outside [0.172, 0.205]")
        if not (0.088 <= crown_h <= 0.118):
            errors.append(f"Crown height Y {crown_h:.4f}m outside [0.088, 0.118]")
        if not (0.185 <= crown_d <= 0.225):
            errors.append(f"Crown depth Z {crown_d:.4f}m outside [0.185, 0.225]")
        if min(ys) < -0.020 or min(ys) > 0.020:
            errors.append(f"Crown base minY {min(ys):.4f}m not near Y=0")
        crown_max_z = max(zs)
    else:
        crown_w = crown_h = crown_d = 0.0
        crown_max_z = 0.0

    if "BrimTop" in node_geom:
        bpos = node_geom["BrimTop"][0]
        bxs = [p[0] for p in bpos]
        bys = [p[1] for p in bpos]
        bzs = [p[2] for p in bpos]
        brim_w = max(bxs) - min(bxs)
        brim_proj = max(bzs) - crown_max_z
        if not (0.168 <= brim_w <= 0.202):
            errors.append(f"BrimTop width X {brim_w:.4f}m outside [0.168, 0.202]")
        if not (0.058 <= brim_proj <= 0.085):
            errors.append(f"BrimTop forward projection {brim_proj:.4f}m outside [0.058, 0.085]")

        # Downward curvature check: midline vs outer lateral edges
        max_abs_x = max(abs(x) for x in bxs)
        mid_ys = [p[1] for p in bpos if abs(p[0]) < 0.015 and p[2] < crown_max_z + 0.035]
        edge_ys = [p[1] for p in bpos if abs(p[0]) > max_abs_x * 0.72]
        if not mid_ys or not edge_ys:
            errors.append("Could not sample BrimTop midline/edge vertices for curvature check")
        else:
            brim_mid_y = max(mid_ys)
            brim_edge_y = min(edge_ys)
            drop = brim_mid_y - brim_edge_y
            if drop < 0.015:
                errors.append(f"Brim downward drop {drop:.4f}m too shallow (< 0.015m)")
    else:
        brim_w = brim_proj = 0.0

    # 6. NameArea geometry, orientation, winding & UV check
    name_info = {}
    if "NameArea" in node_geom:
        npos, nnorm, nuv, ntris = node_geom["NameArea"]
        if not npos or not ntris:
            errors.append("NameArea has empty geometry")
        else:
            xs = [p[0] for p in npos]
            ys = [p[1] for p in npos]
            zs = [p[2] for p in npos]
            cx = 0.5 * (min(xs) + max(xs))
            cy = 0.5 * (min(ys) + max(ys))
            cz = 0.5 * (min(zs) + max(zs))
            w_z = max(zs) - min(zs)
            h_y = max(ys) - min(ys)
            d_x = max(xs) - min(xs)
            name_info = {
                "center": (cx, cy, cz),
                "width_z": w_z,
                "height_y": h_y,
                "depth_x": d_x,
            }

            if cx <= 0.075:
                errors.append(f"NameArea centerX {cx:.4f}m must be > +0.075m (wearer's left +X)")
            if not (0.075 <= w_z <= 0.105):
                errors.append(f"NameArea width (Z) {w_z:.4f}m outside [0.075, 0.105]")
            if not (0.024 <= h_y <= 0.038):
                errors.append(f"NameArea height (Y) {h_y:.4f}m outside [0.024, 0.038]")
            if abs(cz) > 0.025:
                errors.append(f"NameArea centerZ {cz:.4f}m too far from side center (|Z| <= 0.025)")

            # Normals check
            if not nnorm:
                errors.append("NameArea missing vertex normals")
            else:
                avg_nx = sum(n[0] for n in nnorm) / len(nnorm)
                min_nx = min(n[0] for n in nnorm)
                name_info["avg_nx"] = avg_nx
                if avg_nx <= 0.75:
                    errors.append(f"NameArea average normal.x {avg_nx:.3f} must be > 0.75")
                if min_nx <= 0.40:
                    errors.append(f"NameArea min normal.x {min_nx:.3f} must be > 0.40")

            # Triangle geometric winding check (+X)
            bad_wind = 0
            for a, b, c in ntris:
                p0, p1, p2 = npos[a], npos[b], npos[c]
                e1 = (p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
                e2 = (p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2])
                cross_x = e1[1] * e2[2] - e1[2] * e2[1]
                if cross_x <= 0.0:
                    bad_wind += 1
            if bad_wind > 0:
                errors.append(f"NameArea has {bad_wind}/{len(ntris)} triangles with non-+X winding")

            # UV bounds & orientation check
            if not nuv:
                errors.append("NameArea missing TEXCOORD_0 UVs")
            else:
                us = [uv[0] for uv in nuv]
                vs = [uv[1] for uv in nuv]
                min_u, max_u = min(us), max(us)
                min_v, max_v = min(vs), max(vs)
                name_info["uv_bounds"] = (min_u, max_u, min_v, max_v)
                if min_u > 0.02 or max_u < 0.98 or min_v > 0.02 or max_v < 0.98:
                    errors.append(
                        f"NameArea UV bounds U=[{min_u:.3f},{max_u:.3f}] V=[{min_v:.3f},{max_v:.3f}] must span [0,1]"
                    )
                # Orientation: U=0 at +Z, U=1 at -Z; V=1 at +Y, V=0 at -Y
                pos_z_us = [nuv[i][0] for i, p in enumerate(npos) if p[2] > cz + 0.25 * w_z]
                neg_z_us = [nuv[i][0] for i, p in enumerate(npos) if p[2] < cz - 0.25 * w_z]
                pos_y_vs = [nuv[i][1] for i, p in enumerate(npos) if p[1] > cy + 0.25 * h_y]
                neg_y_vs = [nuv[i][1] for i, p in enumerate(npos) if p[1] < cy - 0.25 * h_y]
                if pos_z_us and neg_z_us and (sum(pos_z_us) / len(pos_z_us)) >= (sum(neg_z_us) / len(neg_z_us)):
                    errors.append("NameArea UV U orientation inverted (expected U=0 at +Z, U=1 at -Z)")
                if pos_y_vs and neg_y_vs and (sum(pos_y_vs) / len(pos_y_vs)) <= (sum(neg_y_vs) / len(neg_y_vs)):
                    errors.append("NameArea UV V orientation inverted (expected V=1 at +Y, V=0 at -Y)")

    # Print summary
    print(f"GLB: {glb_path}")
    print(f"Size: {file_size:,} bytes ({size_mb:.2f} MB)")
    print(f"Triangles: {total_triangles:,}")
    print(f"Nodes in Cap_Root: {len(node_geom)} mesh nodes")
    print(f"Materials ({len(mat_by_name)}): {', '.join(sorted(mat_by_name))}")
    if "Crown" in node_geom:
        print(f"Crown dims (X/Y/Z): {crown_w:.4f}m x {crown_h:.4f}m x {crown_d:.4f}m")
    if "BrimTop" in node_geom:
        print(f"Brim dims: width={brim_w:.4f}m, proj={brim_proj:.4f}m")
    if name_info:
        cx, cy, cz = name_info["center"]
        print(
            f"NameArea: center=({cx:.4f}, {cy:.4f}, {cz:.4f})m, "
            f"sizeZ={name_info['width_z']:.4f}m x sizeY={name_info['height_y']:.4f}m, "
            f"avgNx={name_info.get('avg_nx', 0):.3f}, UV={name_info.get('uv_bounds')}"
        )

    for w in warnings:
        print(f"WARN: {w}")
    if errors:
        for e in errors:
            print(f"FAIL: {e}")
        return 1

    print("PASS: All GLB contract checks succeeded.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
