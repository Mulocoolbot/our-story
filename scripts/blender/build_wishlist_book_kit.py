"""Procedural hero close-up prop builder for the Wishlist Book & Quill Pen Kit
(`wishlist-book-kit.glb`).

Exports 5 clean top-level hero components anchored at precise local origins in a
single glTF 2.0 binary (`wishlist-book-kit.glb`) with Dual-UV layers
(`UVMap_Tile` on TEXCOORD_0, `UVMap_AO` on TEXCOORD_1) and a shared 1024x1024
Cycles CPU AO atlas (`samples=32`, `OPENIMAGEDENOISE`):

  1. `BookLeatherCoverShell` (mesh at `(0, 0, 0)`, `mat_dark_leather`):
       - Hinge-aligned local origin matching `CoverLeafMesh` in `BookMesh3D.tsx`:
         `x in [0.000, 1.900]`, `y in [-1.260, +1.260]`, `z in [-0.012, +0.012]`.
       - Soft rounded outer bevel (`offset=0.0055`, `segments=3`), recessed 3D
         perimeter micro-stitching groove with subtle stitch dashes, and French-
         joint hinge crease near `x=0.061`. Central front/back faces stay
         strictly planar at `z = +/-0.0120` for clean `CanvasTexture` emboss.

  2. `BookBrassCornerGuard` (mesh at `(0, 0, 0)`, `mat_muted_brass`):
       - Symmetric Top-Right (`+X, +Y`) hollow L-channel corner guard centered
         at `(0, 0, 0)` matching `cornerCap` placement (`[BOOK_COVER_W - 0.065,
         ±(BOOK_COVER_H / 2 - 0.065), 0]`). Total wrap Z thickness `0.0336 m`
         with outer `+0.005 m` overhang, mitered inner elbow chamfer, and 2
         tiny domed embossed micro-rivets on both front and back plates.

  3. `BookSpineBack` (mesh at `(0, 0, 0)`, `mat_dark_leather`):
       - Thin curved half-cylinder leather shell (`R_out=0.078`, `R_in=0.064`,
         `y in [-1.260, +1.260]`) occupying strictly `z <= 0.000` so it never
         penetrates open pages, featuring 4 raised horizontal spine bands at
         exact `SPINE_RIB_OFFSETS = (-0.88, -0.30, 0.30, 0.88)` plus subtle
         head/tail reinforcement bands.

  4. `BookBinderRing` (mesh at `(0, 0, 0)`, `mat_muted_brass`):
       - Subdivided smooth torus in the XZ plane (`R=0.024`, `r=0.0046`) with
         an interlocking split-seam / clasp groove detail at `(0, 0, +0.024)`.

  5. `QuillPenAssembly` (parent Empty at `(0, 0, 0)` with 3 mesh children):
       - `QuillShaft` (`mat_quill_ivory`): tapered 3D Catmull-Rom rachis curve.
       - `QuillBrassNib` (`mat_muted_brass` + `mat_quill_ink_tip`): stepped
         lathed ferrule + arched split-tine calligraphy nib with breather hole
         and dark ink-dipped tip (`y <= -1.015`).
       - `QuillFeatherVane` (`mat_quill_ivory`): thin solid 3D curved organic
         vane following the shaft curve with asymmetric contour, 3 diagonal
         natural feather notches, cross-arch camber, and subtle barb ridges.
"""

from __future__ import annotations

import math
import os
import sys
from typing import Dict, List, Optional, Sequence, Tuple

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import common_utils as cu

# Calibrated dimensions matching BookMesh3D.tsx & QuillPen3D.tsx
BOOK_COVER_W = 1.90
BOOK_COVER_H = 2.52
BOOK_COVER_T = 0.024
BOOK_HALF_H = BOOK_COVER_H * 0.5
BOOK_HALF_T = BOOK_COVER_T * 0.5

CORNER_CAP_SIZE = 0.14
CORNER_HALF = CORNER_CAP_SIZE * 0.5
CORNER_WRAP_T = BOOK_COVER_T + 0.0096  # 0.0336 m
CORNER_WRAP_HALF_T = CORNER_WRAP_T * 0.5  # 0.0168 m
CORNER_PLATE_IN_Z = BOOK_HALF_T + 0.0002  # 0.0122 m
CORNER_WALL_T = 0.0045
CORNER_ARM_W = 0.044

SPINE_RADIUS = 0.078
SPINE_INNER_RADIUS = 0.064
SPINE_RIB_OFFSETS = (-0.88, -0.30, 0.30, 0.88)

BINDER_RING_RADIUS = 0.024
BINDER_RING_TUBE = 0.0046

QUILL_CONTROL_POINTS_THREE: Tuple[cu.Vec3, ...] = (
    (0.0, -0.80, 0.0),
    (0.01, -0.25, 0.02),
    (0.032, 0.38, 0.04),
    (0.072, 1.04, 0.018),
)


def _ensure_collection(name: str) -> bpy.types.Collection:
    existing = bpy.data.collections.get(name)
    if existing is not None:
        return existing
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def _create_empty_root(
    name: str, collection: bpy.types.Collection
) -> bpy.types.Object:
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.25
    empty.location = Vector((0.0, 0.0, 0.0))
    collection.objects.link(empty)
    return empty


def _link_mesh_object(
    name: str,
    mesh: bpy.types.Mesh,
    collection: bpy.types.Collection,
    location_three: cu.Vec3 = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(cu.to_blender(*location_three))
    collection.objects.link(obj)
    return obj


def _finalize_at_origin(obj: bpy.types.Object) -> bpy.types.Object:
    """Apply location/rotation/scale so mesh origin is strictly (0, 0, 0)."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.location = Vector((0.0, 0.0, 0.0))
    return obj


def _apply_weighted_normals(obj: bpy.types.Object) -> None:
    """Keep flat faces optically crisp while rolling specular light across bevels."""
    mod = obj.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
    mod.mode = "FACE_AREA"
    mod.weight = 100
    mod.keep_sharp = False
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def _create_book_materials() -> Dict[str, bpy.types.Material]:
    """Create the 4 calibrated materials for the wishlist book & quill kit."""
    base_mats = cu.create_museum_materials()
    return {
        "mat_dark_leather": cu._make_principled_material(
            name="mat_dark_leather",
            hex_color="#231813",
            roughness=0.72,
            metallic=0.06,
            bump_cfg={
                "scale": 140.0,
                "detail": 7.0,
                "roughness": 0.62,
                "strength": 0.055,
                "distance": 0.002,
            },
        ),
        "mat_muted_brass": base_mats["mat_muted_brass"],
        "mat_quill_ivory": cu._make_principled_material(
            name="mat_quill_ivory",
            hex_color="#EDE3D2",
            roughness=0.46,
            metallic=0.04,
            bump_cfg={
                "scale": 95.0,
                "detail": 5.0,
                "roughness": 0.50,
                "strength": 0.025,
                "distance": 0.001,
            },
        ),
        "mat_quill_ink_tip": cu._make_principled_material(
            name="mat_quill_ink_tip",
            hex_color="#1C1917",
            roughness=0.24,
            metallic=0.15,
        ),
    }


def _catmull_rom_point(
    pts: Sequence[Vector], t: float
) -> Vector:
    """Evaluate a uniform Catmull-Rom spline across 4 control points for t in [0, 1]."""
    n = len(pts) - 1
    scaled = max(0.0, min(1.0, t)) * n
    seg = min(int(math.floor(scaled)), n - 1)
    u = scaled - seg

    p1 = pts[seg]
    p2 = pts[seg + 1]
    p0 = pts[seg - 1] if seg > 0 else p1 + (p1 - p2)
    p3 = pts[seg + 2] if seg + 2 <= n else p2 + (p2 - p1)

    u2 = u * u
    u3 = u2 * u
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * u
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3
    )


def _catmull_rom_tangent(pts: Sequence[Vector], t: float) -> Vector:
    eps = 1e-3
    t0 = max(0.0, t - eps)
    t1 = min(1.0, t + eps)
    return (_catmull_rom_point(pts, t1) - _catmull_rom_point(pts, t0)).normalized()


def _build_quill_frame(t: float) -> Tuple[Vector, Vector, Vector, Vector]:
    """Return `(pos_three, tangent_three, side_three, normal_three)` along quill curve."""
    pts = [Vector(p) for p in QUILL_CONTROL_POINTS_THREE]
    pos = _catmull_rom_point(pts, t)
    tangent = _catmull_rom_tangent(pts, t)
    ref_front = Vector((0.0, 0.0, 1.0))
    side = tangent.cross(ref_front)
    if side.length < 1e-5:
        side = Vector((1.0, 0.0, 0.0))
    else:
        side.normalize()
    # Keep +side pointing toward Three.js +X so leading/trailing sides are consistent
    if side.x < 0.0:
        side = -side
    normal = side.cross(tangent).normalized()
    if normal.z < 0.0:
        normal = -normal
    return pos, tangent, side, normal


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / max(1e-6, edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def build_book_leather_cover_shell(
    mats: Dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build `BookLeatherCoverShell` hinge-aligned at `(0, 0, 0)`."""
    col = _ensure_collection("BookLeatherCoverShell")
    m_leather = mats["mat_dark_leather"]

    # Structured X and Y grids keep the entire central emboss area strictly flat at z=+/-0.0120
    xs = [
        0.000,
        0.028,
        0.030,
        0.036,
        0.038,
        0.056,
        0.058,
        0.064,
        0.066,
        BOOK_COVER_W - 0.038,
        BOOK_COVER_W - 0.036,
        BOOK_COVER_W - 0.030,
        BOOK_COVER_W - 0.028,
        BOOK_COVER_W,
    ]
    ys = [
        -BOOK_HALF_H,
        -BOOK_HALF_H + 0.028,
        -BOOK_HALF_H + 0.030,
        -BOOK_HALF_H + 0.036,
        -BOOK_HALF_H + 0.038,
        BOOK_HALF_H - 0.038,
        BOOK_HALF_H - 0.036,
        BOOK_HALF_H - 0.030,
        BOOK_HALF_H - 0.028,
        BOOK_HALF_H,
    ]

    def groove_depth(x: float, y: float) -> float:
        eps = 1e-4
        # Outer perimeter frame stitching groove
        in_x_band = (0.030 - eps <= x <= 0.036 + eps) or (
            BOOK_COVER_W - 0.036 - eps <= x <= BOOK_COVER_W - 0.030 + eps
        )
        in_y_span = (-BOOK_HALF_H + 0.030 - eps) <= y <= (BOOK_HALF_H - 0.030 + eps)
        in_y_band = (
            (-BOOK_HALF_H + 0.030 - eps) <= y <= (-BOOK_HALF_H + 0.036 + eps)
        ) or ((BOOK_HALF_H - 0.036 - eps) <= y <= (BOOK_HALF_H - 0.030 + eps))
        in_x_span = 0.030 - eps <= x <= BOOK_COVER_W - 0.030 + eps
        if (in_x_band and in_y_span) or (in_y_band and in_x_span):
            return 0.0022

        # Vertical French-joint hinge crease near the spine
        in_hinge_x = 0.058 - eps <= x <= 0.064 + eps
        in_hinge_y = (-BOOK_HALF_H + 0.038 - eps) <= y <= (BOOK_HALF_H - 0.038 + eps)
        if in_hinge_x and in_hinge_y:
            return 0.0020
        return 0.0

    nx = len(xs)
    ny = len(ys)
    bm = bmesh.new()

    front_grid: List[List[bmesh.types.BMVert]] = []
    back_grid: List[List[bmesh.types.BMVert]] = []
    for ix, x in enumerate(xs):
        col_f: List[bmesh.types.BMVert] = []
        col_b: List[bmesh.types.BMVert] = []
        for iy, y in enumerate(ys):
            d = groove_depth(x, y)
            z_f = BOOK_HALF_T - d
            z_b = -BOOK_HALF_T + d
            col_f.append(bm.verts.new(cu.to_blender(x, y, z_f)))
            col_b.append(bm.verts.new(cu.to_blender(x, y, z_b)))
        front_grid.append(col_f)
        back_grid.append(col_b)

    # Front (+Z) and back (-Z) faces
    for ix in range(nx - 1):
        for iy in range(ny - 1):
            # Front CCW viewed from +Z
            bm.faces.new(
                (
                    front_grid[ix][iy],
                    front_grid[ix + 1][iy],
                    front_grid[ix + 1][iy + 1],
                    front_grid[ix][iy + 1],
                )
            )
            # Back CCW viewed from -Z
            bm.faces.new(
                (
                    back_grid[ix][iy],
                    back_grid[ix][iy + 1],
                    back_grid[ix + 1][iy + 1],
                    back_grid[ix + 1][iy],
                )
            )

    # 4 perimeter side walls
    for ix in range(nx - 1):
        # Bottom (y = -BOOK_HALF_H)
        bm.faces.new(
            (
                back_grid[ix][0],
                back_grid[ix + 1][0],
                front_grid[ix + 1][0],
                front_grid[ix][0],
            )
        )
        # Top (y = +BOOK_HALF_H)
        bm.faces.new(
            (
                front_grid[ix][ny - 1],
                front_grid[ix + 1][ny - 1],
                back_grid[ix + 1][ny - 1],
                back_grid[ix][ny - 1],
            )
        )
    for iy in range(ny - 1):
        # Spine edge (x = 0)
        bm.faces.new(
            (
                front_grid[0][iy],
                front_grid[0][iy + 1],
                back_grid[0][iy + 1],
                back_grid[0][iy],
            )
        )
        # Fore-edge (x = BOOK_COVER_W)
        bm.faces.new(
            (
                back_grid[nx - 1][iy],
                back_grid[nx - 1][iy + 1],
                front_grid[nx - 1][iy + 1],
                front_grid[nx - 1][iy],
            )
        )

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    # Bevel ONLY outer silhouette boundary edges (segments=3 soft rounded leather edge)
    eps = 1e-4
    outer_edges: List[bmesh.types.BMEdge] = []
    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        p0 = e.verts[0].co
        p1 = e.verts[1].co
        # Convert Blender (x, -z, y) -> Three.js (x, y, z)
        on_x_edge = (
            (abs(p0.x) < eps and abs(p1.x) < eps)
            or (abs(p0.x - BOOK_COVER_W) < eps and abs(p1.x - BOOK_COVER_W) < eps)
        )
        on_y_edge = (
            (abs(p0.z + BOOK_HALF_H) < eps and abs(p1.z + BOOK_HALF_H) < eps)
            or (abs(p0.z - BOOK_HALF_H) < eps and abs(p1.z - BOOK_HALF_H) < eps)
        )
        is_corner_edge = e.link_faces[0].normal.dot(e.link_faces[1].normal) < 0.2
        if (on_x_edge or on_y_edge) and is_corner_edge:
            outer_edges.append(e)

    bmesh.ops.bevel(
        bm,
        geom=outer_edges,
        offset=0.0055,
        offset_type="OFFSET",
        segments=3,
        profile=0.5,
        affect="EDGES",
        clamp_overlap=True,
    )
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new("BookLeatherCoverShell_Board")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.materials.append(m_leather)

    board_obj = _link_mesh_object("BookLeatherCoverShell_Board", mesh, col)
    _apply_weighted_normals(board_obj)

    # Add recessed subtle 3D stitch dashes nested inside the perimeter groove
    # (peaks stay at |z| <= 0.0108, strictly beneath the flat face at |z| = 0.0120)
    bm_st = bmesh.new()
    stitch_thick = 0.0014  # z from 0.0094 to 0.0108
    stitch_w = 0.0026
    stitch_len = 0.024
    stitch_pitch = 0.044

    def add_dash(cx: float, cy: float, sx: float, sy: float) -> None:
        for sign_z in (-1.0, 1.0):
            cz = sign_z * (BOOK_HALF_T - 0.0019)
            mat_xform = Matrix.Translation(cu.to_blender(cx, cy, cz)) @ Matrix.Diagonal(
                (*cu.size_to_blender(sx, sy, stitch_thick), 1.0)
            )
            bmesh.ops.create_cube(bm_st, size=1.0, matrix=mat_xform)

    # Horizontal top/bottom grooves
    x_pos = 0.068
    while x_pos < BOOK_COVER_W - 0.068:
        add_dash(x_pos, BOOK_HALF_H - 0.033, stitch_len, stitch_w)
        add_dash(x_pos, -BOOK_HALF_H + 0.033, stitch_len, stitch_w)
        x_pos += stitch_pitch

    # Vertical left/right grooves
    y_pos = -BOOK_HALF_H + 0.068
    while y_pos < BOOK_HALF_H - 0.068:
        add_dash(0.033, y_pos, stitch_w, stitch_len)
        add_dash(BOOK_COVER_W - 0.033, y_pos, stitch_w, stitch_len)
        y_pos += stitch_pitch

    bmesh.ops.recalc_face_normals(bm_st, faces=list(bm_st.faces))
    st_mesh = bpy.data.meshes.new("BookLeatherCoverShell_Stitches")
    bm_st.to_mesh(st_mesh)
    bm_st.free()
    for p in st_mesh.polygons:
        p.use_smooth = False
    st_mesh.materials.append(m_leather)
    stitch_obj = _link_mesh_object("BookLeatherCoverShell_Stitches", st_mesh, col)

    cover = cu.join_objects([board_obj, stitch_obj], "BookLeatherCoverShell")
    return _finalize_at_origin(cover)


def _extrude_xy_polygon_z(
    name: str,
    poly_xy: Sequence[Tuple[float, float]],
    z0: float,
    z1: float,
    mat: bpy.types.Material,
    collection: bpy.types.Collection,
    bevel_width: float = 0.0,
    bevel_segments: int = 2,
) -> bpy.types.Object:
    bm = bmesh.new()
    v_bot = [bm.verts.new(cu.to_blender(x, y, z0)) for (x, y) in poly_xy]
    v_top = [bm.verts.new(cu.to_blender(x, y, z1)) for (x, y) in poly_xy]

    n = len(poly_xy)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v_bot[i], v_bot[j], v_top[j], v_top[i]))
    bm.faces.new(list(reversed(v_bot)))
    bm.faces.new(list(v_top))

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    if bevel_width > 1e-5 and bevel_segments >= 1:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel_width,
            offset_type="OFFSET",
            segments=bevel_segments,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = bevel_segments >= 2
    mesh.materials.append(mat)
    return _link_mesh_object(name, mesh, collection)


def _create_domed_rivet(
    name: str,
    center_xy: Tuple[float, float],
    plate_z: float,
    sign_z: float,
    mat: bpy.types.Material,
    collection: bpy.types.Collection,
) -> bpy.types.Object:
    cx, cy = center_xy
    bm = bmesh.new()
    segs = 12
    profile = [
        (0.0068, 0.0000),
        (0.0068, 0.0006),
        (0.0055, 0.0008),
        (0.0050, 0.0014),
        (0.0036, 0.0019),
        (0.0018, 0.0022),
    ]
    rings: List[List[bmesh.types.BMVert]] = []
    for r, h in profile:
        z_val = plate_z + sign_z * h
        ring = [
            bm.verts.new(
                cu.to_blender(
                    cx + r * math.cos(2.0 * math.pi * s / segs),
                    cy + r * math.sin(2.0 * math.pi * s / segs),
                    z_val,
                )
            )
            for s in range(segs)
        ]
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    apex = bm.verts.new(cu.to_blender(cx, cy, plate_z + sign_z * 0.0023))
    top_ring = rings[-1]
    for s in range(segs):
        sn = (s + 1) % segs
        bm.faces.new((top_ring[s], top_ring[sn], apex))

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.materials.append(mat)
    return _link_mesh_object(name, mesh, collection)


def build_book_brass_corner_guard(
    mats: Dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build Top-Right (`+X, +Y`) hollow L-channel `BookBrassCornerGuard` at `(0, 0, 0)`."""
    col = _ensure_collection("BookBrassCornerGuard")
    m_brass = mats["mat_muted_brass"]

    inner_arm = CORNER_HALF - CORNER_ARM_W  # +0.026
    # CCW L-plate silhouette with mitered inner elbow chamfer & slightly softened ends
    l_poly = [
        (CORNER_HALF, CORNER_HALF),
        (-CORNER_HALF, CORNER_HALF),
        (-CORNER_HALF, inner_arm + 0.006),
        (-CORNER_HALF + 0.006, inner_arm),
        (inner_arm - 0.012, inner_arm),
        (inner_arm, inner_arm - 0.012),
        (inner_arm, -CORNER_HALF + 0.006),
        (inner_arm + 0.006, -CORNER_HALF),
        (CORNER_HALF, -CORNER_HALF),
    ]

    parts: List[bpy.types.Object] = []
    # Front and back beveled L-plates
    parts.append(
        _extrude_xy_polygon_z(
            "corner_front_plate",
            l_poly,
            CORNER_PLATE_IN_Z,
            CORNER_WRAP_HALF_T,
            m_brass,
            col,
            bevel_width=0.0014,
            bevel_segments=2,
        )
    )
    parts.append(
        _extrude_xy_polygon_z(
            "corner_back_plate",
            l_poly,
            -CORNER_WRAP_HALF_T,
            -CORNER_PLATE_IN_Z,
            m_brass,
            col,
            bevel_width=0.0014,
            bevel_segments=2,
        )
    )

    # Outer +X and +Y wrap walls bridging front & back plates
    parts.append(
        cu.add_beveled_box(
            "corner_wrap_x",
            (CORNER_HALF - CORNER_WALL_T * 0.5, 0.0, 0.0),
            (CORNER_WALL_T, CORNER_CAP_SIZE, CORNER_WRAP_T),
            bevel_width=0.0014,
            segments=2,
            mat=m_brass,
            collection=col,
        )
    )
    parts.append(
        cu.add_beveled_box(
            "corner_wrap_y",
            (0.0, CORNER_HALF - CORNER_WALL_T * 0.5, 0.0),
            (CORNER_CAP_SIZE, CORNER_WALL_T, CORNER_WRAP_T),
            bevel_width=0.0014,
            segments=2,
            mat=m_brass,
            collection=col,
        )
    )

    # 2 tiny embossed micro-rivets on both front and back faces
    rivet_positions = ((-0.044, 0.048), (0.048, -0.044))
    for face_tag, sign_z in (("front", 1.0), ("back", -1.0)):
        plate_z = sign_z * (CORNER_WRAP_HALF_T - 0.0002)
        for idx, rxy in enumerate(rivet_positions):
            parts.append(
                _create_domed_rivet(
                    f"corner_rivet_{face_tag}_{idx}",
                    rxy,
                    plate_z,
                    sign_z,
                    m_brass,
                    col,
                )
            )

    guard = cu.join_objects(parts, "BookBrassCornerGuard")
    for p in guard.data.polygons:
        p.use_smooth = True
    _apply_weighted_normals(guard)
    return _finalize_at_origin(guard)


def _spine_outer_radius(y: float) -> float:
    """Compute spine outer radius with 4 classic raised bands & head/tail bands."""
    r = SPINE_RADIUS

    for band_y in SPINE_RIB_OFFSETS:
        dy = abs(y - band_y)
        if dy < 0.022:
            # Smooth raised rounded band crest (+0.010 m peak -> 0.088 m)
            crest = math.cos((dy / 0.022) * (math.pi * 0.5)) ** 1.35
            r += 0.010 * crest
        elif dy < 0.036:
            # Crisp adjacent blind-tooled crease line (-0.0025 m valley)
            t = (dy - 0.022) / 0.014
            dip = math.sin(t * math.pi)
            r -= 0.0025 * dip

    # Subtle head and tail reinforcement bands near y = +/-1.235
    for end_y in (-BOOK_HALF_H + 0.025, BOOK_HALF_H - 0.025):
        dy = abs(y - end_y)
        if dy < 0.020:
            crest = math.cos((dy / 0.020) * (math.pi * 0.5)) ** 1.4
            r += 0.005 * crest

    # Soft bevel taper at very top/bottom edges
    dist_end = BOOK_HALF_H - abs(y)
    if dist_end < 0.006:
        t = max(0.0, dist_end / 0.006)
        r -= 0.004 * (1.0 - t * t)

    return r


def build_book_spine_back(
    mats: Dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build thin hollow half-cylinder `BookSpineBack` strictly in `z <= 0.000`."""
    col = _ensure_collection("BookSpineBack")
    m_leather = mats["mat_dark_leather"]

    # Dense Y stations exclusively around the 4 bands and head/tail caps
    y_set = {-BOOK_HALF_H, -BOOK_HALF_H + 0.002, -BOOK_HALF_H + 0.006, BOOK_HALF_H - 0.006, BOOK_HALF_H - 0.002, BOOK_HALF_H}
    for end_y in (-BOOK_HALF_H + 0.025, BOOK_HALF_H - 0.025):
        for dy in (-0.022, -0.012, 0.0, 0.012, 0.022):
            val = max(-BOOK_HALF_H, min(BOOK_HALF_H, end_y + dy))
            y_set.add(round(val, 5))
    for band_y in SPINE_RIB_OFFSETS:
        for dy in (-0.042, -0.034, -0.028, -0.022, -0.014, -0.006, 0.0, 0.006, 0.014, 0.022, 0.028, 0.034, 0.042):
            y_set.add(round(band_y + dy, 5))
    ys = sorted(y_set)

    theta_segs = 24
    thetas = [math.pi * 0.5 + (math.pi * i) / theta_segs for i in range(theta_segs + 1)]

    bm = bmesh.new()
    outer_rings: List[List[bmesh.types.BMVert]] = []
    inner_rings: List[List[bmesh.types.BMVert]] = []

    for y in ys:
        r_out = _spine_outer_radius(y)
        r_in = SPINE_INNER_RADIUS
        dist_end = BOOK_HALF_H - abs(y)
        if dist_end < 0.005:
            r_in += 0.0025 * (1.0 - max(0.0, dist_end / 0.005))

        ring_o: List[bmesh.types.BMVert] = []
        ring_i: List[bmesh.types.BMVert] = []
        for theta in thetas:
            st = math.sin(theta)
            ct = math.cos(theta)
            # Clamp strictly to z <= 0.0 so zero penetration into open pages
            z_out = min(0.0, r_out * ct)
            z_in = min(0.0, r_in * ct)
            ring_o.append(bm.verts.new(cu.to_blender(r_out * st, y, z_out)))
            ring_i.append(bm.verts.new(cu.to_blender(r_in * st, y, z_in)))
        outer_rings.append(ring_o)
        inner_rings.append(ring_i)

    ny = len(ys)
    nt = len(thetas)
    # Outer curved leather surface & inner lining surface
    for iy in range(ny - 1):
        for it in range(nt - 1):
            bm.faces.new(
                (
                    outer_rings[iy][it],
                    outer_rings[iy][it + 1],
                    outer_rings[iy + 1][it + 1],
                    outer_rings[iy + 1][it],
                )
            )
            bm.faces.new(
                (
                    inner_rings[iy][it],
                    inner_rings[iy + 1][it],
                    inner_rings[iy + 1][it + 1],
                    inner_rings[iy][it + 1],
                )
            )

    # Top and bottom crescent caps
    for it in range(nt - 1):
        bm.faces.new(
            (
                outer_rings[0][it],
                inner_rings[0][it],
                inner_rings[0][it + 1],
                outer_rings[0][it + 1],
            )
        )
        bm.faces.new(
            (
                outer_rings[ny - 1][it],
                outer_rings[ny - 1][it + 1],
                inner_rings[ny - 1][it + 1],
                inner_rings[ny - 1][it],
            )
        )

    # Left and right flat vertical lips right at z = 0.0
    for iy in range(ny - 1):
        bm.faces.new(
            (
                outer_rings[iy][0],
                outer_rings[iy + 1][0],
                inner_rings[iy + 1][0],
                inner_rings[iy][0],
            )
        )
        bm.faces.new(
            (
                outer_rings[iy][nt - 1],
                inner_rings[iy][nt - 1],
                inner_rings[iy + 1][nt - 1],
                outer_rings[iy + 1][nt - 1],
            )
        )

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new("BookSpineBack_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.materials.append(m_leather)

    spine_obj = _link_mesh_object("BookSpineBack", mesh, col)
    _apply_weighted_normals(spine_obj)
    return _finalize_at_origin(spine_obj)


def build_book_binder_ring(
    mats: Dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build smooth XZ-plane `BookBinderRing` with front clasp split-seam detail."""
    col = _ensure_collection("BookBinderRing")
    m_brass = mats["mat_muted_brass"]

    # Non-uniform major angle sampling puts extra detail right around seam apex theta=0
    base_count = 36
    angles_set = {2.0 * math.pi * i / base_count for i in range(base_count)}
    for delta in (-0.18, -0.13, -0.09, -0.055, -0.025, 0.0, 0.025, 0.055, 0.09, 0.13, 0.18):
        angles_set.add(delta % (2.0 * math.pi))
    thetas = sorted(angles_set)

    tube_segs = 16
    bm = bmesh.new()
    rings: List[List[bmesh.types.BMVert]] = []

    for theta in thetas:
        # Signed shortest distance from front seam apex (theta=0 -> (0, 0, +R))
        d_theta = abs(((theta + math.pi) % (2.0 * math.pi)) - math.pi)
        r_minor = BINDER_RING_TUBE
        if d_theta < 0.038:
            # Pinched center interlocking split-seam groove
            notch = math.cos((d_theta / 0.038) * (math.pi * 0.5))
            r_minor = BINDER_RING_TUBE - 0.0012 * notch
        elif 0.075 < d_theta < 0.155:
            # Subtle raised micro-collar step flanking the seam
            collar = math.sin(((d_theta - 0.075) / 0.080) * math.pi)
            r_minor = BINDER_RING_TUBE + 0.0006 * collar

        sin_t = math.sin(theta)
        cos_t = math.cos(theta)
        ring: List[bmesh.types.BMVert] = []
        for j in range(tube_segs):
            phi = (2.0 * math.pi * j) / tube_segs
            rad = BINDER_RING_RADIUS + r_minor * math.cos(phi)
            x_t = rad * sin_t
            z_t = rad * cos_t
            y_t = r_minor * math.sin(phi)
            ring.append(bm.verts.new(cu.to_blender(x_t, y_t, z_t)))
        rings.append(ring)

    n_major = len(rings)
    for i in range(n_major):
        r0 = rings[i]
        r1 = rings[(i + 1) % n_major]
        for j in range(tube_segs):
            jn = (j + 1) % tube_segs
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new("BookBinderRing_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.materials.append(m_brass)

    ring_obj = _link_mesh_object("BookBinderRing", mesh, col)
    return _finalize_at_origin(ring_obj)


def _build_quill_shaft(
    mats: Dict[str, bpy.types.Material],
    col: bpy.types.Collection,
) -> bpy.types.Object:
    """Build tapered organic 3D Catmull-Rom `QuillShaft` (`mat_quill_ivory`)."""
    m_ivory = mats["mat_quill_ivory"]
    length_steps = 28
    radial_segs = 12

    bm = bmesh.new()
    rings: List[List[bmesh.types.BMVert]] = []
    centers: List[Vector] = []

    for i in range(length_steps + 1):
        t = i / length_steps
        pos, _tan, side, normal = _build_quill_frame(t)
        # Slightly oval rachis shaft tapering from r=0.020 at calamus base to r=0.0025 at tip
        radius = 0.020 * ((1.0 - t) ** 0.72) + 0.0025 * t
        rx = radius * 1.04
        rz = radius * 0.90
        centers.append(pos)

        ring: List[bmesh.types.BMVert] = []
        for s in range(radial_segs):
            phi = (2.0 * math.pi * s) / radial_segs
            pt = pos + side * (rx * math.cos(phi)) + normal * (rz * math.sin(phi))
            ring.append(bm.verts.new(cu.to_blender(pt.x, pt.y, pt.z)))
        rings.append(ring)

    for i in range(length_steps):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    # Cap base and tip cleanly
    v_base = bm.verts.new(cu.to_blender(centers[0].x, centers[0].y, centers[0].z))
    v_tip = bm.verts.new(cu.to_blender(centers[-1].x, centers[-1].y, centers[-1].z))
    for s in range(radial_segs):
        sn = (s + 1) % radial_segs
        bm.faces.new((v_base, rings[0][sn], rings[0][s]))
        bm.faces.new((v_tip, rings[-1][s], rings[-1][sn]))

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new("QuillShaft_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.materials.append(m_ivory)

    obj = _link_mesh_object("QuillShaft", mesh, col)
    return _finalize_at_origin(obj)


def _nib_half_width(y: float) -> float:
    """Calligraphy nib outer half-width profile for `y in [-1.068, -0.865]`."""
    t = max(0.0, min(1.0, (y - (-1.068)) / (-0.865 - (-1.068))))
    if t < 0.70:
        # Sharp elegant taper from fine tip to flared shoulders around y=-0.925
        u = t / 0.70
        return 0.0022 + 0.0298 * (u ** 0.78)
    # Shoulder taper smoothly into ferrule collar at y=-0.865
    u = (t - 0.70) / 0.30
    return 0.032 * (1.0 - u) + 0.021 * u


def _nib_arch_z(x: float, y: float) -> float:
    """Concave inner / convex outer arched nib surface bowing softly toward +Z."""
    hw = max(0.004, _nib_half_width(y))
    xn = max(-1.0, min(1.0, x / hw))
    t = max(0.0, min(1.0, (y - (-1.068)) / (-0.865 - (-1.068))))
    arch_amp = 0.006 + 0.011 * t
    return arch_amp * (1.0 - xn * xn) - 0.006 * (1.0 - t)


def _nib_inner_gap(y: float) -> float:
    """Half-width of central ink slit and teardrop breather hole at height y."""
    # Fine ink slit from tip y=-1.068 up to breather hole y=-0.955
    if y < -0.968:
        return 0.0009
    if y <= -0.942:
        # Oval/teardrop breather hole centered at y=-0.955
        u = (y - (-0.955)) / 0.013
        return max(0.0009, 0.0052 * math.sqrt(max(0.0, 1.0 - u * u)))
    return 0.0


def _build_quill_brass_nib(
    mats: Dict[str, bpy.types.Material],
    col: bpy.types.Collection,
) -> bpy.types.Object:
    """Build stepped ferrule + arched split-tine `QuillBrassNib` with dark ink tip."""
    m_brass = mats["mat_muted_brass"]
    m_ink = mats["mat_quill_ink_tip"]

    # 1. Stepped ornamental lathed brass ferrule (`y in [-0.875, -0.765]`)
    ferrule_profile = [
        (0.0195, -0.875),
        (0.0235, -0.875),
        (0.0245, -0.866),
        (0.0218, -0.858),
        (0.0212, -0.829),
        (0.0255, -0.822),
        (0.0255, -0.814),
        (0.0218, -0.807),
        (0.0226, -0.774),
        (0.0242, -0.768),
        (0.0228, -0.765),
        (0.0195, -0.765),
    ]
    segs = 20
    bm_f = bmesh.new()
    rings: List[List[bmesh.types.BMVert]] = []
    for r, y_val in ferrule_profile:
        ring = [
            bm_f.verts.new(
                cu.to_blender(
                    r * math.cos(2.0 * math.pi * s / segs),
                    y_val,
                    r * math.sin(2.0 * math.pi * s / segs),
                )
            )
            for s in range(segs)
        ]
        rings.append(ring)

    n_rings = len(rings)
    for i in range(n_rings):
        r0 = rings[i]
        r1 = rings[(i + 1) % n_rings]
        for s in range(segs):
            sn = (s + 1) % segs
            bm_f.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    bmesh.ops.recalc_face_normals(bm_f, faces=list(bm_f.faces))
    ferrule_mesh = bpy.data.meshes.new("QuillFerrule_Mesh")
    bm_f.to_mesh(ferrule_mesh)
    bm_f.free()
    for p in ferrule_mesh.polygons:
        p.use_smooth = True
    ferrule_mesh.materials.append(m_brass)
    ferrule_obj = _link_mesh_object("QuillFerrule", ferrule_mesh, col)

    # 2. Arched solid split-tine calligraphy nib (`y in [-1.068, -0.865]`)
    ys = [
        -1.068,
        -1.052,
        -1.032,
        -1.015,
        -0.996,
        -0.978,
        -0.968,
        -0.962,
        -0.955,
        -0.948,
        -0.942,
        -0.925,
        -0.905,
        -0.885,
        -0.865,
    ]
    thickness = 0.0028
    half_t = thickness * 0.5
    cols_per_tine = 3

    bm_n = bmesh.new()

    def build_tine(sign_x: float) -> None:
        out_grid: List[List[bmesh.types.BMVert]] = []
        in_grid: List[List[bmesh.types.BMVert]] = []
        for y in ys:
            hw = _nib_half_width(y)
            gap = _nib_inner_gap(y)
            inner_x = sign_x * min(gap, hw * 0.55)
            outer_x = sign_x * hw
            row_o: List[bmesh.types.BMVert] = []
            row_i: List[bmesh.types.BMVert] = []
            for ic in range(cols_per_tine + 1):
                u = ic / cols_per_tine
                x = inner_x + (outer_x - inner_x) * u
                z_mid = _nib_arch_z(x, y)
                row_o.append(bm_n.verts.new(cu.to_blender(x, y, z_mid + half_t)))
                row_i.append(bm_n.verts.new(cu.to_blender(x, y, z_mid - half_t)))
            out_grid.append(row_o)
            in_grid.append(row_i)

        ny = len(ys)
        nx = cols_per_tine + 1
        for iy in range(ny - 1):
            for ic in range(nx - 1):
                if sign_x > 0:
                    bm_n.faces.new(
                        (
                            out_grid[iy][ic],
                            out_grid[iy][ic + 1],
                            out_grid[iy + 1][ic + 1],
                            out_grid[iy + 1][ic],
                        )
                    )
                    bm_n.faces.new(
                        (
                            in_grid[iy][ic],
                            in_grid[iy + 1][ic],
                            in_grid[iy + 1][ic + 1],
                            in_grid[iy][ic + 1],
                        )
                    )
                else:
                    bm_n.faces.new(
                        (
                            out_grid[iy][ic],
                            out_grid[iy + 1][ic],
                            out_grid[iy + 1][ic + 1],
                            out_grid[iy][ic + 1],
                        )
                    )
                    bm_n.faces.new(
                        (
                            in_grid[iy][ic],
                            in_grid[iy][ic + 1],
                            in_grid[iy + 1][ic + 1],
                            in_grid[iy + 1][ic],
                        )
                    )

            # Inner slit / breather wall & outer silhouette wall
            bm_n.faces.new(
                (
                    in_grid[iy][0],
                    out_grid[iy][0],
                    out_grid[iy + 1][0],
                    in_grid[iy + 1][0],
                )
            )
            bm_n.faces.new(
                (
                    out_grid[iy][nx - 1],
                    in_grid[iy][nx - 1],
                    in_grid[iy + 1][nx - 1],
                    out_grid[iy + 1][nx - 1],
                )
            )

        # Tip and shoulder end caps
        for ic in range(nx - 1):
            bm_n.faces.new(
                (
                    in_grid[0][ic],
                    in_grid[0][ic + 1],
                    out_grid[0][ic + 1],
                    out_grid[0][ic],
                )
            )
            bm_n.faces.new(
                (
                    out_grid[ny - 1][ic],
                    out_grid[ny - 1][ic + 1],
                    in_grid[ny - 1][ic + 1],
                    in_grid[ny - 1][ic],
                )
            )

    build_tine(-1.0)
    build_tine(1.0)

    bmesh.ops.remove_doubles(bm_n, verts=list(bm_n.verts), dist=1e-5)
    bmesh.ops.recalc_face_normals(bm_n, faces=list(bm_n.faces))

    # Material index 0 = mat_muted_brass, index 1 = mat_quill_ink_tip (y <= -1.015)
    for f in bm_n.faces:
        center_blender = f.calc_center_median()
        y_three = center_blender.z
        f.material_index = 1 if y_three <= -1.015 else 0

    nib_mesh = bpy.data.meshes.new("QuillNibBody_Mesh")
    bm_n.to_mesh(nib_mesh)
    bm_n.free()
    for p in nib_mesh.polygons:
        p.use_smooth = True
    nib_mesh.materials.append(m_brass)
    nib_mesh.materials.append(m_ink)
    nib_body_obj = _link_mesh_object("QuillNibBody", nib_mesh, col)

    nib_obj = cu.join_objects([ferrule_obj, nib_body_obj], "QuillBrassNib")
    return _finalize_at_origin(nib_obj)


def _feather_half_width(t: float, side: str) -> float:
    """Asymmetric organic wing-feather outline with 3 natural diagonal notches.

    `t in [0, 1]` runs from vane base (`y ~ -0.34`) to rounded plume apex (`y ~ +1.12`).
    """
    if t <= 0.0 or t >= 1.0:
        return 0.0

    # Smooth organic asymmetric envelope
    if side == "right":
        # Fuller trailing edge peaking ~0.245 m around t=0.58
        base = 0.245 * (math.sin(math.pi * (t ** 0.88)) ** 0.78)
        notches = ((0.34, 0.042, 0.34), (0.68, 0.036, 0.28))
    else:
        # Sleeker leading edge peaking ~0.165 m around t=0.56
        base = 0.165 * (math.sin(math.pi * (t ** 0.84)) ** 0.82)
        notches = ((0.52, 0.038, 0.30),)

    # Gentle natural margin undulation
    base *= 1.0 + 0.03 * math.sin(t * math.pi * 7.0 + (0.6 if side == "right" else 0.0))

    notch_factor = 1.0
    for center_t, half_w, depth in notches:
        dt = abs(t - center_t)
        if dt < half_w:
            # Asymmetric crisp diagonal V-notch
            u = 1.0 - (dt / half_w)
            notch_factor -= depth * (u ** 1.7)

    return max(0.004, base * notch_factor)


def _build_quill_feather_vane(
    mats: Dict[str, bpy.types.Material],
    col: bpy.types.Collection,
) -> bpy.types.Object:
    """Build thin solid 3D curved organic `QuillFeatherVane` (`mat_quill_ivory`)."""
    m_ivory = mats["mat_quill_ivory"]

    t_steps = 36
    u_steps = 4  # per half-vane from shaft (0) to outer margin (1)
    y_start = -0.34
    y_end = 1.12

    bm = bmesh.new()
    top_rows: List[List[bmesh.types.BMVert]] = []
    bot_rows: List[List[bmesh.types.BMVert]] = []

    for it in range(t_steps + 1):
        tv = it / t_steps
        y_target = y_start + (y_end - y_start) * tv

        # Map y_target onto quill spline (extend smoothly past shaft tip y=1.04 up to 1.12)
        if y_target <= 1.04:
            t_curve = (y_target - (-0.80)) / (1.04 - (-0.80))
            pos, _tan, side_vec, normal_vec = _build_quill_frame(t_curve)
        else:
            pos_tip, tan_tip, side_vec, normal_vec = _build_quill_frame(1.0)
            extra = (y_target - 1.04) / max(0.2, tan_tip.y)
            pos = pos_tip + tan_tip * extra

        w_left = _feather_half_width(tv, "left")
        w_right = _feather_half_width(tv, "right")
        # Slight longitudinal bow along the vane
        long_bow = math.sin(tv * math.pi) * 0.022

        # Collect horizontal profile from outer left edge (-1) -> shaft (0) -> outer right (+1)
        s_coords: List[float] = []
        for iu in range(u_steps, 0, -1):
            s_coords.append(-(iu / u_steps))
        s_coords.append(0.0)
        for iu in range(1, u_steps + 1):
            s_coords.append(iu / u_steps)

        row_t: List[bmesh.types.BMVert] = []
        row_b: List[bmesh.types.BMVert] = []
        for sc in s_coords:
            abs_s = abs(sc)
            offset_x = (w_right * sc) if sc >= 0.0 else (w_left * sc)
            # Gentle cross-arch camber curving backward (-Z) away from rachis
            arch = -0.042 * (abs_s ** 1.35) + long_bow
            # Subtle angled 3D barb ridges sweeping upward from shaft outward
            barb_phase = (tv - abs_s * 0.095) * math.pi * 24.0
            barb_ridge = 0.0011 * math.sin(barb_phase) * abs_s * math.sin(tv * math.pi)
            # Thickness tapers smoothly from 0.0045 at shaft to 0.0014 at outer vane edge
            half_thick = 0.5 * (0.0045 * (1.0 - abs_s) + 0.0014 * abs_s)
            if tv < 0.06 or tv > 0.94:
                half_thick *= max(0.55, math.sin(tv * math.pi) * 3.0)

            p_mid = pos + side_vec * offset_x + normal_vec * (arch + barb_ridge)
            p_top = p_mid + normal_vec * half_thick
            p_bot = p_mid - normal_vec * half_thick
            row_t.append(bm.verts.new(cu.to_blender(p_top.x, p_top.y, p_top.z)))
            row_b.append(bm.verts.new(cu.to_blender(p_bot.x, p_bot.y, p_bot.z)))

        top_rows.append(row_t)
        bot_rows.append(row_b)

    nt = len(top_rows)
    ns = len(top_rows[0])
    for it in range(nt - 1):
        for ic in range(ns - 1):
            bm.faces.new(
                (
                    top_rows[it][ic],
                    top_rows[it][ic + 1],
                    top_rows[it + 1][ic + 1],
                    top_rows[it + 1][ic],
                )
            )
            bm.faces.new(
                (
                    bot_rows[it][ic],
                    bot_rows[it + 1][ic],
                    bot_rows[it + 1][ic + 1],
                    bot_rows[it][ic + 1],
                )
            )

        # Left and right thin outer margin rims
        bm.faces.new(
            (
                bot_rows[it][0],
                top_rows[it][0],
                top_rows[it + 1][0],
                bot_rows[it + 1][0],
            )
        )
        bm.faces.new(
            (
                top_rows[it][ns - 1],
                bot_rows[it][ns - 1],
                bot_rows[it + 1][ns - 1],
                top_rows[it + 1][ns - 1],
            )
        )

    # Close base & apex caps cleanly
    for ic in range(ns - 1):
        bm.faces.new(
            (
                bot_rows[0][ic],
                bot_rows[0][ic + 1],
                top_rows[0][ic + 1],
                top_rows[0][ic],
            )
        )
        bm.faces.new(
            (
                top_rows[nt - 1][ic],
                top_rows[nt - 1][ic + 1],
                bot_rows[nt - 1][ic + 1],
                bot_rows[nt - 1][ic],
            )
        )

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new("QuillFeatherVane_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.materials.append(m_ivory)

    obj = _link_mesh_object("QuillFeatherVane", mesh, col)
    return _finalize_at_origin(obj)


def build_quill_pen_assembly(
    mats: Dict[str, bpy.types.Material],
) -> Tuple[bpy.types.Object, List[bpy.types.Object]]:
    """Build `QuillPenAssembly` root Empty with 3 child sub-meshes at `(0, 0, 0)`."""
    col = _ensure_collection("QuillPenAssembly")
    root = _create_empty_root("QuillPenAssembly", col)

    shaft = _build_quill_shaft(mats, col)
    nib = _build_quill_brass_nib(mats, col)
    vane = _build_quill_feather_vane(mats, col)

    for child in (shaft, nib, vane):
        child.parent = root

    return root, [shaft, nib, vane]


def bake_book_kit_ao_atlas(
    mesh_objects: Sequence[bpy.types.Object],
    uv_tile_meters_by_name: Dict[str, float],
    bake_stations: Sequence[Tuple[bpy.types.Object, cu.Vec3]],
    ao_name: str = "wishlist_book_kit_ao",
    resolution: int = 1024,
    samples: int = 32,
    ao_strength: float = 0.80,
    tmp_dir: Optional[str] = None,
) -> bpy.types.Image:
    """Create Dual-UV layers, bake shared Cycles CPU AO atlas, and wire Occlusion."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.render.bake.margin = 4
    scene.render.bake.use_clear = True
    scene.render.bake.target = "IMAGE_TEXTURES"
    # Tighter AO ray reach for crisp close-up prop crevice shading
    scene.world.light_settings.distance = 0.45

    # 1. UV Layer 0 (`UVMap_Tile` -> TEXCOORD_0)
    for obj in mesh_objects:
        tile_m = uv_tile_meters_by_name.get(obj.name, 0.25)
        cu.apply_world_box_uv(obj, uv_name="UVMap_Tile", tile_meters=tile_m)

    # 2. UV Layer 1 (`UVMap_AO` -> TEXCOORD_1)
    for obj in mesh_objects:
        uv_ao = obj.data.uv_layers.new(name="UVMap_AO")
        obj.data.uv_layers.active = uv_ao
        uv_ao.active_render = True

    # 3. Shared non-overlapping Smart UV Project + Pack Islands
    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objects[0]

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66.0),
        island_margin=0.02,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=True,
    )
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin=0.015, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")

    ao_image = bpy.data.images.new(
        name=ao_name,
        width=resolution,
        height=resolution,
        alpha=False,
        float_buffer=False,
    )
    ao_image.colorspace_settings.name = "Non-Color"

    unique_materials: List[bpy.types.Material] = []
    temp_bake_nodes: List[Tuple[bpy.types.Material, bpy.types.Node]] = []
    for obj in mesh_objects:
        for slot in obj.material_slots:
            mat = slot.material
            if mat is None or mat in unique_materials or not mat.use_nodes:
                continue
            unique_materials.append(mat)
            nt = mat.node_tree
            for node in nt.nodes:
                node.select = False
            bake_node = nt.nodes.new("ShaderNodeTexImage")
            bake_node.name = f"__AO_Bake_{ao_name}"
            bake_node.image = ao_image
            bake_node.select = True
            nt.nodes.active = bake_node
            temp_bake_nodes.append((mat, bake_node))

    # Temporarily move each root to an isolated bake station >= 4 m apart
    saved_locations = [(root, root.location.copy()) for (root, _) in bake_stations]
    try:
        for root, station_three in bake_stations:
            root.location = Vector(cu.to_blender(*station_three))
        bpy.context.view_layer.update()

        bpy.ops.object.select_all(action="DESELECT")
        for obj in mesh_objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = mesh_objects[0]

        bpy.ops.object.bake(type="AO")
    finally:
        for root, prev_loc in saved_locations:
            root.location = prev_loc
        bpy.context.view_layer.update()

    pixels = np.empty(resolution * resolution * 4, dtype=np.float32)
    ao_image.pixels.foreach_get(pixels)
    rgba = pixels.reshape((-1, 4))
    rgba[:, :3] = np.clip((1.0 - ao_strength) + ao_strength * rgba[:, :3], 0.0, 1.0)
    rgba[:, 3] = 1.0
    ao_image.pixels.foreach_set(pixels)
    ao_image.update()

    if tmp_dir:
        os.makedirs(tmp_dir, exist_ok=True)
        png_path = os.path.join(tmp_dir, f"{ao_name}.png")
        ao_image.filepath_raw = png_path
        ao_image.file_format = "PNG"
        ao_image.save()
    ao_image.pack()

    gltf_output_group = cu._get_or_create_gltf_material_output_group()
    for mat, bake_node in temp_bake_nodes:
        nt = mat.node_tree
        for node in list(nt.nodes):
            if node.type in ("BUMP", "TEX_NOISE", "TEX_COORD"):
                nt.nodes.remove(node)

        bsdf = cu._ensure_principled_bsdf(mat)
        if bsdf is None:
            nt.nodes.remove(bake_node)
            continue

        stored = mat.get("base_linear_rgba")
        if stored is not None:
            bsdf.inputs["Base Color"].default_value = tuple(stored)

        uv_node = nt.nodes.new("ShaderNodeUVMap")
        uv_node.uv_map = "UVMap_AO"
        uv_node.location = (-440, -260)

        bake_node.location = (-180, -260)
        bake_node.interpolation = "Linear"
        bake_node.extension = "EXTEND"

        gltf_node = nt.nodes.new("ShaderNodeGroup")
        gltf_node.name = "glTF Material Output"
        gltf_node.node_tree = gltf_output_group
        gltf_node.location = (180, -260)

        nt.links.new(uv_node.outputs["UV"], bake_node.inputs["Vector"])
        nt.links.new(bake_node.outputs["Color"], gltf_node.inputs["Occlusion"])

    # Restore UVMap_Tile as default active UV layer 0 (TEXCOORD_0)
    for obj in mesh_objects:
        uv_tile = obj.data.uv_layers["UVMap_Tile"]
        obj.data.uv_layers.active = uv_tile
        uv_tile.active_render = True

    return ao_image


def _blender_to_three_co(co: Vector) -> Tuple[float, float, float]:
    """Inverse of `cu.to_blender`: Blender (x, y, z) -> Three.js (x, z, -y)."""
    return (float(co.x), float(co.z), float(-co.y))


def _assert_kit_invariants(mesh_objects: Sequence[bpy.types.Object]) -> None:
    expected_nodes = (
        "BookLeatherCoverShell",
        "BookBrassCornerGuard",
        "BookSpineBack",
        "BookBinderRing",
        "QuillPenAssembly",
        "QuillShaft",
        "QuillBrassNib",
        "QuillFeatherVane",
    )
    for name in expected_nodes:
        if bpy.data.objects.get(name) is None:
            raise AssertionError(f"Missing expected object '{name}'")

    cover = bpy.data.objects["BookLeatherCoverShell"]
    c_pts = [_blender_to_three_co(v.co) for v in cover.data.vertices]
    cx = [p[0] for p in c_pts]
    cy = [p[1] for p in c_pts]
    cz = [p[2] for p in c_pts]
    assert abs(min(cx) - 0.0) < 0.001, f"Cover min X mismatch: {min(cx)}"
    assert abs(max(cx) - BOOK_COVER_W) < 0.001, f"Cover max X mismatch: {max(cx)}"
    assert abs(min(cy) + BOOK_HALF_H) < 0.001, f"Cover min Y mismatch: {min(cy)}"
    assert abs(max(cy) - BOOK_HALF_H) < 0.001, f"Cover max Y mismatch: {max(cy)}"
    assert abs(min(cz) + BOOK_HALF_T) < 0.001, f"Cover min Z mismatch: {min(cz)}"
    assert abs(max(cz) - BOOK_HALF_T) < 0.001, f"Cover max Z mismatch: {max(cz)}"

    spine = bpy.data.objects["BookSpineBack"]
    max_spine_z = max(_blender_to_three_co(v.co)[2] for v in spine.data.vertices)
    assert max_spine_z <= 0.0001, f"BookSpineBack penetrated +Z: max_z={max_spine_z}"

    for obj in mesh_objects:
        uv_names = [layer.name for layer in obj.data.uv_layers]
        assert uv_names[:2] == ["UVMap_Tile", "UVMap_AO"], (
            f"{obj.name} UV layers mismatch: {uv_names}"
        )

    print(
        f"[blender] Verified book-kit invariants: cover=[{min(cx):.4f}..{max(cx):.4f}] x "
        f"[{min(cy):.4f}..{max(cy):.4f}] x [{min(cz):.4f}..{max(cz):.4f}], "
        f"spine max Z={max_spine_z:.5f}"
    )


def build_wishlist_book_kit(output_path: str) -> None:
    cu.clear_scene()
    mats = _create_book_materials()

    cover = build_book_leather_cover_shell(mats)
    corner = build_book_brass_corner_guard(mats)
    spine = build_book_spine_back(mats)
    ring = build_book_binder_ring(mats)
    quill_root, quill_children = build_quill_pen_assembly(mats)

    mesh_objects: List[bpy.types.Object] = [
        cover,
        corner,
        spine,
        ring,
        *quill_children,
    ]

    uv_tile_meters_by_name = {
        "BookLeatherCoverShell": 0.95,
        "BookSpineBack": 0.95,
        "BookBrassCornerGuard": 0.25,
        "BookBinderRing": 0.25,
        "QuillShaft": 0.25,
        "QuillBrassNib": 0.25,
        "QuillFeatherVane": 0.25,
    }

    # Isolate book parts from each other while keeping QuillPenAssembly together
    # so shaft, ferrule/nib, and vane cast realistic mutual contact AO.
    bake_stations: List[Tuple[bpy.types.Object, cu.Vec3]] = [
        (cover, (0.0, 0.0, 0.0)),
        (corner, (6.0, 0.0, 0.0)),
        (spine, (10.0, 0.0, 0.0)),
        (ring, (14.0, 0.0, 0.0)),
        (quill_root, (18.0, 0.0, 0.0)),
    ]

    tmp_dir = os.path.join(SCRIPT_DIR, "tmp")
    bake_book_kit_ao_atlas(
        mesh_objects=mesh_objects,
        uv_tile_meters_by_name=uv_tile_meters_by_name,
        bake_stations=bake_stations,
        ao_name="wishlist_book_kit_ao",
        resolution=1024,
        samples=32,
        ao_strength=0.80,
        tmp_dir=tmp_dir,
    )

    _assert_kit_invariants(mesh_objects)
    cu.export_glb(output_path)


if __name__ == "__main__":
    build_wishlist_book_kit(cu.parse_output_arg("wishlist-book-kit.glb"))
