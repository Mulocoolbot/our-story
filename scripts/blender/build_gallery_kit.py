"""Procedural architectural builder for the Modular Gallery Kit (`gallery-kit.glb`).

Exports 4 clean modular top-level nodes/collections, each centered at local origin
`(0, 0, 0)` in a single glTF 2.0 binary (`gallery-kit.glb`) with Dual-UV layers
(`UVMap_Tile` on TEXCOORD_0, `UVMap_AO` on TEXCOORD_1) and a shared 1024x1024
Cycles CPU AO atlas (`samples=32`, `OPENIMAGEDENOISE`):

  1. `GalleryBayPillar` (mesh object at `(0, 0, 0)`):
       - Height `5.400 m` (matches `ROOM_HEIGHT` in `src/lib/roomLayout.ts`)
       - Footprint matches bay pilaster colliders (`0.28 m` X by `0.42 m` Z shaft,
         flared plinth/crown up to `0.33 m` X by `0.47 m` Z)
       - Anchored at bottom center `(0, 0, 0)`, `y in [0.000, 5.400]`.

  2. `GalleryDoubleFrame` (parent Empty at `(0, 0, 0)` with 2 modular children):
       - `FrameEdgeBar`: `1.000 m` reference molding bar along X (`x in [-0.5, 0.5]`,
         `y in [-0.04, 0.04]` where `+Y` is outer perimeter and `-Y` is inner lip,
         `z in [0.000, 0.076]` protruding into `+Z`). Flat butt ends prevent bevel
         distortion when Three.js scales `[span, 1, 1]` for any aspect ratio.
       - `FrameCornerCap`: 45-degree mitered Top-Right (`+X, +Y`) corner block
         occupying `x in [-0.04, 0.04]`, `y in [-0.04, 0.04]`, `z in [0.000, 0.076]`.

       Three.js assembly formula for exhibit aperture `(frameW, frameH)`
       (outer frame size `(frameW + 0.16, frameH + 0.16)`, profile width `0.08`):
         - Corner inset center: `cx = (frameW + 0.08) / 2`, `cy = (frameH + 0.08) / 2`
         - Top bar:    pos `(0, +cy, 0)`, rot `(0, 0, 0)`,           scale `(frameW, 1, 1)`
         - Bottom bar: pos `(0, -cy, 0)`, rot `(0, 0, Math.PI)`,     scale `(frameW, 1, 1)`
         - Right bar:  pos `(+cx, 0, 0)`, rot `(0, 0, -Math.PI/2)`,  scale `(frameH, 1, 1)`
         - Left bar:   pos `(-cx, 0, 0)`, rot `(0, 0, +Math.PI/2)`,  scale `(frameH, 1, 1)`
         - TR corner:  pos `(+cx, +cy, 0)`, rot `(0, 0, 0)`
         - BR corner:  pos `(+cx, -cy, 0)`, rot `(0, 0, -Math.PI/2)`
         - BL corner:  pos `(-cx, -cy, 0)`, rot `(0, 0, Math.PI)`
         - TL corner:  pos `(-cx, +cy, 0)`, rot `(0, 0, +Math.PI/2)`

  3. `TrackSpotlightFixture` (parent Empty at `(0, 0, 0)` with 2 modular children):
       - Local origin `(0, 0, 0)` is the gimbal pivot center.
       - `TrackSpotlightMount`: ceiling track bracket flush at `y = +0.240`
         (matches `stemLength = 0.24` in `ExhibitFrame.tsx`), slim stem, brass
         knuckle, U-shaped yoke, and brass trunnion caps.
       - `TrackSpotlightHead`: matte-charcoal cylindrical barrel with rear cooling
         fins, brass front bezel ring (`z = +0.127`), dark optical baffle, and
         recessed emissive lens facing strictly toward `+Z` so Three.js
         `lookAt(targetPosition)` aims directly at the exhibit center.

  4. `GalleryPlaqueMount` (mesh object at `(0, 0, 0)`):
       - Beveled dark travertine slab with muted-brass perimeter trim matching
         `DynamicGalleryWing.tsx` plaques (`2.30 m x 0.92 m` inner slab,
         `2.34 m x 0.944 m` outer brass frame).
       - Flat stone front face sits at exact `z = +0.020` so 3D `<Text>` at
         `z = +0.026..+0.028` has clean clearance without z-fighting.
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

# Architectural dimensions matching src/lib/roomLayout.ts & ExhibitFrame.tsx
ROOM_HEIGHT = 5.4
STEM_LENGTH = 0.24
FRAME_PROFILE_HALF = 0.040
FRAME_BAR_LENGTH = 1.000
INNER_EDGE_R = -FRAME_PROFILE_HALF

Point2D = Tuple[float, float]
SubProfile = Tuple[str, List[Point2D], str]  # (label, closed CCW (r, z) polygon, material_key)


def _ensure_collection(name: str) -> bpy.types.Collection:
    existing = bpy.data.collections.get(name)
    if existing is not None:
        return existing
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def _create_empty_root(name: str, collection: bpy.types.Collection) -> bpy.types.Object:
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
    """Apply location/rotation/scale so the mesh origin is strictly (0, 0, 0)."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.location = Vector((0.0, 0.0, 0.0))
    return obj


def _create_matte_charcoal_material() -> bpy.types.Material:
    """Powder-coated dark charcoal material kept un-overridden by stone PBR presets."""
    return cu._make_principled_material(
        name="mat_matte_charcoal",
        hex_color="#1B1918",
        roughness=0.72,
        metallic=0.22,
        bump_cfg={
            "scale": 120.0,
            "detail": 5.0,
            "roughness": 0.55,
            "strength": 0.035,
            "distance": 0.002,
        },
    )


def _add_cylinder_along_axis(
    name: str,
    center_three: cu.Vec3,
    radius_a: float,
    radius_b: float,
    length: float,
    axis: str,
    segments: int,
    mat: bpy.types.Material,
    collection: bpy.types.Collection,
    smooth_sides: bool = True,
    cap_ends: bool = True,
    bevel_width: float = 0.0,
    bevel_segments: int = 2,
) -> bpy.types.Object:
    """Create a cylinder aligned along Three.js 'x', 'y', or 'z' axis.

    `radius_a` sits at `-length/2` along the chosen axis, `radius_b` at `+length/2`.
    """
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=float(radius_a),
        radius2=float(radius_b),
        depth=float(length),
    )

    if bevel_width > 1e-5 and bevel_segments >= 1 and cap_ends:
        cap_edges = [
            e
            for e in bm.edges
            if len(e.link_faces) == 2
            and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal)) < 0.5
        ]
        if cap_edges:
            bmesh.ops.bevel(
                bm,
                geom=cap_edges,
                offset=min(bevel_width, min(radius_a, radius_b, length) * 0.25),
                offset_type="OFFSET",
                segments=bevel_segments,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )

    # Rotate from Blender Z-up cylinder into target Three.js axis inside Blender space
    # Three.js (x, y, z) -> Blender (x, -z, y)
    if axis == "x":
        bmesh.ops.rotate(
            bm,
            verts=list(bm.verts),
            cent=(0.0, 0.0, 0.0),
            matrix=Matrix.Rotation(math.pi * 0.5, 3, "Y"),
        )
    elif axis == "y":
        # Blender Z already corresponds to Three.js Y
        pass
    elif axis == "z":
        # Blender -Y corresponds to Three.js +Z
        bmesh.ops.rotate(
            bm,
            verts=list(bm.verts),
            cent=(0.0, 0.0, 0.0),
            matrix=Matrix.Rotation(math.pi * 0.5, 3, "X"),
        )
    else:
        bm.free()
        raise ValueError(f"Unsupported axis '{axis}'")

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    axis_vec = {
        "x": Vector((1.0, 0.0, 0.0)),
        "y": Vector((0.0, 0.0, 1.0)),
        "z": Vector((0.0, -1.0, 0.0)),
    }[axis]

    for poly in mesh.polygons:
        # Keep flat end caps crisp while curving barrel walls smoothly
        is_cap = abs(poly.normal.dot(axis_vec)) > 0.92
        poly.use_smooth = smooth_sides and not is_cap

    mesh.materials.append(mat)
    return _link_mesh_object(name, mesh, collection, location_three=center_three)


def _add_lathe_profile_along_z(
    name: str,
    profile_rz: Sequence[Tuple[float, float]],
    segments: int,
    mat: bpy.types.Material,
    collection: bpy.types.Collection,
    closed: bool = True,
    smooth: bool = True,
) -> bpy.types.Object:
    """Revolve a 2D `(radius, z_three)` profile around Three.js Z axis (`+Z` front)."""
    bm = bmesh.new()
    rings: List[List[bmesh.types.BMVert]] = []

    for r, z_three in profile_rz:
        ring: List[bmesh.types.BMVert] = []
        for s in range(segments):
            theta = (2.0 * math.pi * s) / segments
            x_t = r * math.cos(theta)
            y_t = r * math.sin(theta)
            ring.append(bm.verts.new(cu.to_blender(x_t, y_t, z_three)))
        rings.append(ring)

    ring_count = len(rings)
    edge_count = ring_count if closed else ring_count - 1
    for i in range(edge_count):
        r0 = rings[i]
        r1 = rings[(i + 1) % ring_count]
        for s in range(segments):
            s_next = (s + 1) % segments
            bm.faces.new((r0[s], r0[s_next], r1[s_next], r1[s]))

    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    z_axis_blender = Vector((0.0, -1.0, 0.0))
    for poly in mesh.polygons:
        is_flat_face = abs(poly.normal.dot(z_axis_blender)) > 0.96
        poly.use_smooth = smooth and not is_flat_face

    mesh.materials.append(mat)
    return _link_mesh_object(name, mesh, collection)


def _chamfer_2d_polygon(
    corners: Sequence[Point2D],
    bevel_indices: Dict[int, float],
    segments: int = 2,
) -> List[Point2D]:
    """Round selected corners of a 2D polygon with clean multi-segment chamfers."""
    n = len(corners)
    out: List[Point2D] = []
    for i in range(n):
        radius = bevel_indices.get(i, 0.0)
        p_curr = Vector(corners[i])
        if radius <= 1e-6:
            out.append((p_curr.x, p_curr.y))
            continue

        p_prev = Vector(corners[(i - 1) % n])
        p_next = Vector(corners[(i + 1) % n])
        v_prev = p_prev - p_curr
        v_next = p_next - p_curr
        len_prev = v_prev.length
        len_next = v_next.length
        if len_prev < 1e-6 or len_next < 1e-6:
            out.append((p_curr.x, p_curr.y))
            continue

        d = min(radius, len_prev * 0.45, len_next * 0.45)
        start = p_curr + v_prev.normalized() * d
        end = p_curr + v_next.normalized() * d

        for s in range(segments + 1):
            t = s / segments
            # Quadratic Bezier arc anchored at corner vertex for crisp architectural bevel
            pt = ((1.0 - t) ** 2) * start + (2.0 * (1.0 - t) * t) * p_curr + (t ** 2) * end
            out.append((float(pt.x), float(pt.y)))

    return out


def _build_frame_subprofiles() -> List[SubProfile]:
    """Return the shared stepped double-frame cross-section in `(r, z)` space.

    `r in [-0.040, +0.040]`: `-0.040` is inner opening edge, `+0.040` is outer edge.
    `z in [0.000, +0.076]`: strictly protruding toward `+Z`.
    """
    # A: Rear structural backing spine (mat_dark_travertine)
    poly_backing = _chamfer_2d_polygon(
        [
            (-0.040, 0.000),
            (0.036, 0.000),
            (0.036, 0.034),
            (-0.040, 0.034),
        ],
        bevel_indices={1: 0.004, 2: 0.003},
        segments=2,
    )

    # B: Outer beveled muted brass lip (mat_muted_brass)
    poly_outer_brass = _chamfer_2d_polygon(
        [
            (0.010, 0.008),
            (0.040, 0.008),
            (0.040, 0.076),
            (0.010, 0.076),
        ],
        bevel_indices={1: 0.005, 2: 0.005, 3: 0.004},
        segments=2,
    )

    # C: Middle recessed brass step with crisp 4 mm shadow-reveal groove at r in [0.008, 0.012]
    poly_mid_brass = _chamfer_2d_polygon(
        [
            (-0.022, 0.020),
            (0.012, 0.020),
            (0.012, 0.046),
            (0.008, 0.046),
            (0.008, 0.056),
            (-0.022, 0.056),
        ],
        bevel_indices={4: 0.003, 5: 0.004},
        segments=2,
    )

    # D: Inner dark shadow lip framing the recessed passe-partout / mat board
    poly_inner_lip = _chamfer_2d_polygon(
        [
            (-0.040, 0.024),
            (-0.020, 0.024),
            (-0.020, 0.044),
            (-0.040, 0.044),
        ],
        bevel_indices={2: 0.003, 3: 0.003},
        segments=2,
    )

    return [
        ("backing", poly_backing, "mat_dark_travertine"),
        ("outer_brass", poly_outer_brass, "mat_muted_brass"),
        ("mid_brass", poly_mid_brass, "mat_muted_brass"),
        ("inner_lip", poly_inner_lip, "mat_dark_travertine"),
    ]


def _extrude_frame_edge_bar(
    subprofiles: Sequence[SubProfile],
    mats: Dict[str, bpy.types.Material],
    collection: bpy.types.Collection,
) -> bpy.types.Object:
    """Create `FrameEdgeBar`: exact 1.000 m bar along X with flat cut end caps."""
    half_len = FRAME_BAR_LENGTH * 0.5
    parts: List[bpy.types.Object] = []

    for label, poly, mat_key in subprofiles:
        bm = bmesh.new()
        verts_neg = [bm.verts.new(cu.to_blender(-half_len, r, z)) for (r, z) in poly]
        verts_pos = [bm.verts.new(cu.to_blender(half_len, r, z)) for (r, z) in poly]

        n = len(poly)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((verts_neg[i], verts_neg[j], verts_pos[j], verts_pos[i]))

        # Flat un-beveled cut end caps at x = +/- 0.500
        bm.faces.new(list(reversed(verts_neg)))
        bm.faces.new(list(verts_pos))

        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

        mesh = bpy.data.meshes.new(f"FrameEdgeBar_{label}")
        bm.to_mesh(mesh)
        bm.free()
        for p in mesh.polygons:
            p.use_smooth = False
        mesh.materials.append(mats[mat_key])
        parts.append(_link_mesh_object(f"FrameEdgeBar_{label}", mesh, collection))

    joined = cu.join_objects(parts, "FrameEdgeBar")
    return _finalize_at_origin(joined)


def _sweep_frame_corner_cap(
    subprofiles: Sequence[SubProfile],
    mats: Dict[str, bpy.types.Material],
    collection: bpy.types.Collection,
) -> bpy.types.Object:
    """Create `FrameCornerCap`: seamless 45-degree mitered (+X, +Y) corner block."""
    parts: List[bpy.types.Object] = []
    eps = 1e-6

    def connect_slices(
        bm: bmesh.types.BMesh,
        poly: Sequence[Point2D],
        slice_u: Sequence[bmesh.types.BMVert],
        slice_v: Sequence[bmesh.types.BMVert],
    ) -> None:
        n = len(poly)
        for i in range(n):
            j = (i + 1) % n
            r0 = poly[i][0]
            r1 = poly[j][0]
            is_inner_0 = abs(r0 - INNER_EDGE_R) < eps
            is_inner_1 = abs(r1 - INNER_EDGE_R) < eps
            if is_inner_0 and is_inner_1:
                continue
            if is_inner_0:
                bm.faces.new((slice_u[i], slice_u[j], slice_v[j]))
            elif is_inner_1:
                bm.faces.new((slice_u[i], slice_u[j], slice_v[i]))
            else:
                bm.faces.new((slice_u[i], slice_u[j], slice_v[j], slice_v[i]))

    for label, poly, mat_key in subprofiles:
        bm = bmesh.new()
        slice_a = [bm.verts.new(cu.to_blender(INNER_EDGE_R, r, z)) for (r, z) in poly]
        slice_b = [bm.verts.new(cu.to_blender(r, r, z)) for (r, z) in poly]
        slice_c = [bm.verts.new(cu.to_blender(r, INNER_EDGE_R, z)) for (r, z) in poly]

        connect_slices(bm, poly, slice_a, slice_b)
        connect_slices(bm, poly, slice_b, slice_c)

        # Flat butt end caps meeting Top bar (x = -0.04) and Right bar (y = -0.04)
        bm.faces.new(list(reversed(slice_a)))
        bm.faces.new(list(slice_c))

        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

        mesh = bpy.data.meshes.new(f"FrameCornerCap_{label}")
        bm.to_mesh(mesh)
        bm.free()
        for p in mesh.polygons:
            p.use_smooth = False
        mesh.materials.append(mats[mat_key])
        parts.append(_link_mesh_object(f"FrameCornerCap_{label}", mesh, collection))

    joined = cu.join_objects(parts, "FrameCornerCap")
    return _finalize_at_origin(joined)


def build_gallery_bay_pillar(mats: Dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Build `GalleryBayPillar` at bottom center `(0, 0, 0)`, height `5.400 m`."""
    col = _ensure_collection("GalleryBayPillar")
    m_trav = mats["mat_dark_travertine"]
    m_plaster = mats["mat_warm_plaster"]
    m_brass = mats["mat_muted_brass"]

    parts: List[bpy.types.Object] = []

    # 1. Dark travertine plinth baseboard & lower brass reveal collar (y: 0.000 -> 0.278)
    parts.append(
        cu.add_beveled_box(
            "pillar_plinth_foot",
            (0.0, 0.110, 0.0),
            (0.320, 0.220, 0.460),
            bevel_width=0.012,
            segments=2,
            mat=m_trav,
            collection=col,
        )
    )
    parts.append(
        cu.add_beveled_box(
            "pillar_plinth_molding",
            (0.0, 0.240, 0.0),
            (0.300, 0.040, 0.440),
            bevel_width=0.008,
            segments=2,
            mat=m_trav,
            collection=col,
        )
    )
    parts.append(
        cu.add_beveled_box(
            "pillar_plinth_brass",
            (0.0, 0.269, 0.0),
            (0.295, 0.018, 0.435),
            bevel_width=0.004,
            segments=2,
            mat=m_brass,
            collection=col,
        )
    )

    # 2. Paneled warm plaster shaft (y: 0.278 -> 5.140, outer envelope 0.28 x 0.42)
    shaft_y0 = 0.278
    shaft_y1 = 5.140
    shaft_h = shaft_y1 - shaft_y0
    shaft_cy = (shaft_y0 + shaft_y1) * 0.5

    parts.append(
        cu.add_beveled_box(
            "pillar_shaft_core",
            (0.0, shaft_cy, 0.0),
            (0.256, shaft_h, 0.396),
            bevel_width=0.010,
            segments=2,
            mat=m_plaster,
            collection=col,
        )
    )
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            parts.append(
                cu.add_beveled_box(
                    f"pillar_stile_{int(sx)}_{int(sz)}",
                    (sx * 0.114, shaft_cy, sz * 0.184),
                    (0.052, shaft_h, 0.052),
                    bevel_width=0.006,
                    segments=2,
                    mat=m_plaster,
                    collection=col,
                )
            )
    for rail_name, rail_y, rail_h in (
        ("rail_bottom", 0.335, 0.114),
        ("rail_dado", 1.050, 0.070),
        ("rail_frieze", 5.083, 0.114),
    ):
        parts.append(
            cu.add_beveled_box(
                f"pillar_{rail_name}",
                (0.0, rail_y, 0.0),
                (0.280, rail_h, 0.420),
                bevel_width=0.006,
                segments=2,
                mat=m_plaster,
                collection=col,
            )
        )

    # 3. Crown cap with muted brass accent bands (y: 5.140 -> 5.400)
    parts.append(
        cu.add_beveled_box(
            "pillar_crown_brass_low",
            (0.0, 5.153, 0.0),
            (0.304, 0.026, 0.444),
            bevel_width=0.005,
            segments=2,
            mat=m_brass,
            collection=col,
        )
    )
    parts.append(
        cu.add_beveled_box(
            "pillar_crown_neck",
            (0.0, 5.206, 0.0),
            (0.300, 0.080, 0.440),
            bevel_width=0.010,
            segments=2,
            mat=m_trav,
            collection=col,
        )
    )
    parts.append(
        cu.add_beveled_box(
            "pillar_crown_brass_high",
            (0.0, 5.253, 0.0),
            (0.314, 0.014, 0.454),
            bevel_width=0.003,
            segments=2,
            mat=m_brass,
            collection=col,
        )
    )
    parts.append(
        cu.add_beveled_box(
            "pillar_crown_abacus",
            (0.0, 5.330, 0.0),
            (0.330, 0.140, 0.470),
            bevel_width=0.012,
            segments=2,
            mat=m_trav,
            collection=col,
        )
    )

    pillar = cu.join_objects(parts, "GalleryBayPillar")
    return _finalize_at_origin(pillar)


def build_gallery_double_frame(
    mats: Dict[str, bpy.types.Material],
) -> Tuple[bpy.types.Object, List[bpy.types.Object]]:
    """Build `GalleryDoubleFrame` root Empty with `FrameEdgeBar` & `FrameCornerCap`."""
    col = _ensure_collection("GalleryDoubleFrame")
    root = _create_empty_root("GalleryDoubleFrame", col)

    subprofiles = _build_frame_subprofiles()
    edge_bar = _extrude_frame_edge_bar(subprofiles, mats, col)
    corner_cap = _sweep_frame_corner_cap(subprofiles, mats, col)

    edge_bar.parent = root
    corner_cap.parent = root
    return root, [edge_bar, corner_cap]


def build_track_spotlight_fixture(
    mats: Dict[str, bpy.types.Material],
) -> Tuple[bpy.types.Object, List[bpy.types.Object]]:
    """Build `TrackSpotlightFixture` centered at gimbal pivot `(0, 0, 0)`.

    `TrackSpotlightHead` lens faces strictly along Three.js `+Z`.
    """
    col = _ensure_collection("TrackSpotlightFixture")
    root = _create_empty_root("TrackSpotlightFixture", col)

    m_charcoal = mats["mat_matte_charcoal"]
    m_brass = mats["mat_muted_brass"]
    m_emissive = mats["mat_cove_emissive"]

    # --- Mount (ceiling track adapter at y=+0.240, stem, knuckle, U-yoke) ---
    mount_parts: List[bpy.types.Object] = []
    mount_parts.append(
        cu.add_beveled_box(
            "spot_track_adapter",
            (0.0, STEM_LENGTH - 0.017, 0.0),
            (0.088, 0.034, 0.062),
            bevel_width=0.004,
            segments=2,
            mat=m_charcoal,
            collection=col,
        )
    )
    mount_parts.append(
        cu.add_beveled_box(
            "spot_track_brass_lock",
            (0.0, STEM_LENGTH - 0.004, 0.0),
            (0.092, 0.008, 0.020),
            bevel_width=0.002,
            segments=2,
            mat=m_brass,
            collection=col,
        )
    )
    mount_parts.append(
        _add_cylinder_along_axis(
            "spot_stem",
            (0.0, 0.178, 0.0),
            radius_a=0.011,
            radius_b=0.011,
            length=0.060,
            axis="y",
            segments=16,
            mat=m_charcoal,
            collection=col,
            smooth_sides=True,
        )
    )
    mount_parts.append(
        _add_cylinder_along_axis(
            "spot_brass_knuckle",
            (0.0, 0.161, 0.0),
            radius_a=0.020,
            radius_b=0.020,
            length=0.022,
            axis="y",
            segments=16,
            mat=m_brass,
            collection=col,
            smooth_sides=True,
            bevel_width=0.003,
            bevel_segments=2,
        )
    )
    # Gimbal yoke (clears full head swing arc inside +/- 0.064)
    mount_parts.append(
        cu.add_beveled_box(
            "spot_yoke_crossbar",
            (0.0, 0.145, 0.0),
            (0.148, 0.012, 0.018),
            bevel_width=0.003,
            segments=2,
            mat=m_charcoal,
            collection=col,
        )
    )
    for sx in (-1.0, 1.0):
        mount_parts.append(
            cu.add_beveled_box(
                f"spot_yoke_arm_{int(sx)}",
                (sx * 0.069, 0.0725, 0.0),
                (0.010, 0.157, 0.018),
                bevel_width=0.0025,
                segments=2,
                mat=m_charcoal,
                collection=col,
            )
        )
        mount_parts.append(
            _add_cylinder_along_axis(
                f"spot_trunnion_cap_{int(sx)}",
                (sx * 0.076, 0.0, 0.0),
                radius_a=0.011,
                radius_b=0.011,
                length=0.008,
                axis="x",
                segments=16,
                mat=m_brass,
                collection=col,
                smooth_sides=True,
                bevel_width=0.002,
                bevel_segments=1,
            )
        )

    mount_obj = cu.join_objects(mount_parts, "TrackSpotlightMount")
    _finalize_at_origin(mount_obj)
    mount_obj.parent = root

    # --- Head (cylindrical matte-charcoal barrel, fins, brass bezel, baffle, +Z lens) ---
    head_parts: List[bpy.types.Object] = []

    # Main beveled cylindrical housing (`z in [-0.095, +0.124]`, outer radius `0.056`)
    head_parts.append(
        _add_cylinder_along_axis(
            "spot_head_barrel",
            (0.0, 0.0, 0.0145),
            radius_a=0.056,
            radius_b=0.056,
            length=0.219,
            axis="z",
            segments=24,
            mat=m_charcoal,
            collection=col,
            smooth_sides=True,
            bevel_width=0.005,
            bevel_segments=2,
        )
    )
    # Twin brass trunnion bosses bridging barrel to yoke arms
    for sx in (-1.0, 1.0):
        head_parts.append(
            _add_cylinder_along_axis(
                f"spot_head_boss_{int(sx)}",
                (sx * 0.0585, 0.0, 0.0),
                radius_a=0.010,
                radius_b=0.010,
                length=0.011,
                axis="x",
                segments=16,
                mat=m_brass,
                collection=col,
                smooth_sides=True,
            )
        )
    # Rear ventilation cooling cap (`z in [-0.114, -0.092]`)
    head_parts.append(
        _add_cylinder_along_axis(
            "spot_head_rear_cap",
            (0.0, 0.0, -0.103),
            radius_a=0.049,
            radius_b=0.054,
            length=0.022,
            axis="z",
            segments=24,
            mat=m_charcoal,
            collection=col,
            smooth_sides=True,
            bevel_width=0.004,
            bevel_segments=2,
        )
    )
    # 10 slim radial rear ventilation fins
    fin_count = 10
    for i in range(fin_count):
        angle = (2.0 * math.pi * i) / fin_count
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        # Local X: radial thickness (0.014 -> r from 0.046 to 0.060), Y: fin width 0.004, Z: 0.042
        bmesh.ops.scale(bm, verts=list(bm.verts), vec=(0.014, 0.004, 0.042))
        bmesh.ops.translate(bm, verts=list(bm.verts), vec=(0.053, 0.0, 0.0))
        bmesh.ops.rotate(
            bm,
            verts=list(bm.verts),
            cent=(0.0, 0.0, 0.0),
            matrix=Matrix.Rotation(angle, 3, "Z"),
        )
        # Map Three.js (x, y, z) -> Blender (x, -z, y): swap Y/Z cleanly
        rot_to_blender = Matrix(((1.0, 0.0, 0.0), (0.0, 0.0, -1.0), (0.0, 1.0, 0.0)))
        bmesh.ops.transform(bm, verts=list(bm.verts), matrix=rot_to_blender.to_4x4())
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=0.001,
            offset_type="OFFSET",
            segments=1,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        mesh = bpy.data.meshes.new(f"spot_fin_{i}")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(m_charcoal)
        head_parts.append(
            _link_mesh_object(f"spot_fin_{i}", mesh, col, location_three=(0.0, 0.0, -0.089))
        )

    # Front muted-brass bezel ring (`z in [+0.117, +0.127]`, outer r=0.058, inner r=0.048)
    bezel_profile = [
        (0.048, 0.117),
        (0.058, 0.117),
        (0.058, 0.124),
        (0.055, 0.127),
        (0.050, 0.127),
        (0.048, 0.124),
    ]
    head_parts.append(
        _add_lathe_profile_along_z(
            "spot_front_bezel_brass",
            bezel_profile,
            segments=24,
            mat=m_brass,
            collection=col,
            closed=True,
            smooth=True,
        )
    )

    # Recessed dark optical baffle sleeve (`z=+0.122, r=0.048` -> `z=+0.102, r=0.043`)
    baffle_profile = [
        (0.048, 0.122),
        (0.043, 0.102),
        (0.0465, 0.102),
        (0.050, 0.122),
    ]
    head_parts.append(
        _add_lathe_profile_along_z(
            "spot_optical_baffle",
            baffle_profile,
            segments=24,
            mat=m_charcoal,
            collection=col,
            closed=True,
            smooth=True,
        )
    )
    head_parts.append(
        _add_cylinder_along_axis(
            "spot_baffle_backing",
            (0.0, 0.0, 0.100),
            radius_a=0.047,
            radius_b=0.047,
            length=0.004,
            axis="z",
            segments=24,
            mat=m_charcoal,
            collection=col,
            smooth_sides=False,
        )
    )

    # Slightly domed emissive glass lens disc at z = +0.104..+0.106 facing +Z
    bm_lens = bmesh.new()
    segments = 24
    r_outer = 0.0435
    r_mid = 0.025
    v_center = bm_lens.verts.new(cu.to_blender(0.0, 0.0, 0.1065))
    ring_mid = [
        bm_lens.verts.new(
            cu.to_blender(
                r_mid * math.cos(2.0 * math.pi * s / segments),
                r_mid * math.sin(2.0 * math.pi * s / segments),
                0.1055,
            )
        )
        for s in range(segments)
    ]
    ring_outer = [
        bm_lens.verts.new(
            cu.to_blender(
                r_outer * math.cos(2.0 * math.pi * s / segments),
                r_outer * math.sin(2.0 * math.pi * s / segments),
                0.104,
            )
        )
        for s in range(segments)
    ]
    for s in range(segments):
        sn = (s + 1) % segments
        # CCW winding when viewed from +Z ensures normals point strictly along +Z
        bm_lens.faces.new((v_center, ring_mid[s], ring_mid[sn]))
        bm_lens.faces.new((ring_mid[s], ring_outer[s], ring_outer[sn], ring_mid[sn]))

    # Validate +Z orientation explicitly
    z_front = Vector(cu.to_blender(0.0, 0.0, 1.0)).normalized()
    for f in bm_lens.faces:
        f.normal_update()
        if f.normal.dot(z_front) < 0.0:
            f.normal_flip()

    lens_mesh = bpy.data.meshes.new("spot_emissive_lens")
    bm_lens.to_mesh(lens_mesh)
    bm_lens.free()
    for p in lens_mesh.polygons:
        p.use_smooth = True
    lens_mesh.materials.append(m_emissive)
    head_parts.append(_link_mesh_object("spot_emissive_lens", lens_mesh, col))

    head_obj = cu.join_objects(head_parts, "TrackSpotlightHead")
    _finalize_at_origin(head_obj)
    head_obj.parent = root

    return root, [mount_obj, head_obj]


def build_gallery_plaque_mount(mats: Dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Build `GalleryPlaqueMount` centered at `(0, 0, 0)`, front stone at `z = +0.020`."""
    col = _ensure_collection("GalleryPlaqueMount")
    m_trav = mats["mat_dark_travertine"]
    m_brass = mats["mat_muted_brass"]

    parts: List[bpy.types.Object] = []

    # Rear standoff cleat creating subtle wall shadow gap (z in [-0.020, -0.008])
    parts.append(
        cu.add_beveled_box(
            "plaque_standoff_cleat",
            (0.0, 0.0, -0.014),
            (2.160, 0.780, 0.012),
            bevel_width=0.003,
            segments=2,
            mat=m_trav,
            collection=col,
        )
    )
    # Main dark stone plaque slab (front face strictly at z = +0.020)
    parts.append(
        cu.add_beveled_box(
            "plaque_stone_slab",
            (0.0, 0.0, 0.006),
            (2.300, 0.920, 0.028),
            bevel_width=0.006,
            segments=2,
            mat=m_trav,
            collection=col,
        )
    )
    # Muted brass perimeter trim frame (proud to z = +0.028)
    for tag, y_pos in (("top", 0.460), ("bottom", -0.460)):
        parts.append(
            cu.add_beveled_box(
                f"plaque_brass_{tag}",
                (0.0, y_pos, 0.016),
                (2.340, 0.024, 0.024),
                bevel_width=0.004,
                segments=2,
                mat=m_brass,
                collection=col,
            )
        )
    for tag, x_pos in (("left", -1.158), ("right", 1.158)):
        parts.append(
            cu.add_beveled_box(
                f"plaque_brass_{tag}",
                (x_pos, 0.0, 0.016),
                (0.024, 0.944, 0.024),
                bevel_width=0.004,
                segments=2,
                mat=m_brass,
                collection=col,
            )
        )
    # Four corner architectural brass mounting pins (outside maxWidth=2.0 text zone)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            parts.append(
                cu.add_beveled_box(
                    f"plaque_pin_{int(sx)}_{int(sy)}",
                    (sx * 1.080, sy * 0.390, 0.021),
                    (0.012, 0.012, 0.004),
                    bevel_width=0.001,
                    segments=1,
                    mat=m_brass,
                    collection=col,
                )
            )

    plaque = cu.join_objects(parts, "GalleryPlaqueMount")
    return _finalize_at_origin(plaque)


def bake_kit_ao_atlas(
    mesh_objects: Sequence[bpy.types.Object],
    bake_stations: Sequence[Tuple[bpy.types.Object, cu.Vec3]],
    ao_name: str = "gallery_kit_ao",
    resolution: int = 1024,
    samples: int = 32,
    ao_strength: float = 0.82,
    tile_meters: float = 2.0,
    tmp_dir: Optional[str] = None,
) -> bpy.types.Image:
    """Create Dual-UV layers across all kit meshes, pack a shared non-overlapping
    UVMap_AO atlas, bake Cycles CPU AO with isolated spatial stations (no cross
    occlusion), and wire occlusionTexture exclusively on non-emissive materials.
    """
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

    # 1. Layer 0 (`UVMap_Tile` -> TEXCOORD_0) while all assets are at origin
    for obj in mesh_objects:
        cu.apply_world_box_uv(obj, uv_name="UVMap_Tile", tile_meters=tile_meters)

    # 2. Layer 1 (`UVMap_AO` -> TEXCOORD_1) on every mesh object
    for obj in mesh_objects:
        uv_ao = obj.data.uv_layers.new(name="UVMap_AO")
        obj.data.uv_layers.active = uv_ao
        uv_ao.active_render = True

    # 3. Shared non-overlapping Smart UV Project + Pack Islands in multi-object EDIT mode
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

    # 4. Prepare shared AO image & temporary active image nodes on every material slot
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

    # 5. Temporarily move roots to isolated stations >= 6 m apart during AO bake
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

    # 6. Floor clamp keeps crevices crisp without pitch-black gutters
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

    # 7. Wire glTF Occlusion on non-emissive materials; keep mat_cove_emissive clean
    gltf_output_group = cu._get_or_create_gltf_material_output_group()
    for mat, bake_node in temp_bake_nodes:
        nt = mat.node_tree

        # Remove procedural bump nodes glTF cannot export
        for node in list(nt.nodes):
            if node.type in ("BUMP", "TEX_NOISE", "TEX_COORD"):
                nt.nodes.remove(node)

        if mat.name == "mat_cove_emissive":
            nt.nodes.remove(bake_node)
            continue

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

    # 8. Restore UVMap_Tile as default active UV layer 0 (TEXCOORD_0)
    for obj in mesh_objects:
        uv_tile = obj.data.uv_layers["UVMap_Tile"]
        obj.data.uv_layers.active = uv_tile
        uv_tile.active_render = True

    return ao_image


def build_gallery_kit(output_path: str) -> None:
    cu.clear_scene()
    mats = cu.create_museum_materials()
    mats["mat_matte_charcoal"] = _create_matte_charcoal_material()

    pillar = build_gallery_bay_pillar(mats)
    _frame_root, frame_children = build_gallery_double_frame(mats)
    spot_root, spot_children = build_track_spotlight_fixture(mats)
    plaque = build_gallery_plaque_mount(mats)

    mesh_objects: List[bpy.types.Object] = [
        pillar,
        *frame_children,
        *spot_children,
        plaque,
    ]
    edge_bar, corner_cap = frame_children

    bake_stations: List[Tuple[bpy.types.Object, cu.Vec3]] = [
        (pillar, (0.0, 0.0, 0.0)),
        (edge_bar, (10.0, 0.0, 0.0)),
        (corner_cap, (16.0, 0.0, 0.0)),
        (spot_root, (22.0, 0.0, 0.0)),
        (plaque, (28.0, 0.0, 0.0)),
    ]

    tmp_dir = os.path.join(SCRIPT_DIR, "tmp")
    bake_kit_ao_atlas(
        mesh_objects=mesh_objects,
        bake_stations=bake_stations,
        ao_name="gallery_kit_ao",
        resolution=1024,
        samples=32,
        ao_strength=0.82,
        tile_meters=2.0,
        tmp_dir=tmp_dir,
    )

    cu.export_glb(output_path)


if __name__ == "__main__":
    build_gallery_kit(cu.parse_output_arg("gallery-kit.glb"))
