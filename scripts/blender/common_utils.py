"""Shared procedural modeling, material, Cycles CPU AO baking, and glTF 2.0
export utilities for the `our-story` museum architecture pipeline.

Compatible with Blender 4.5 LTS.
Coordinate mapping (with export_yup=True):
  Three.js (x, y, z) -> Blender (x, -z, y)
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

Vec3 = Tuple[float, float, float]
RGBA = Tuple[float, float, float, float]


def parse_output_arg(default_filename: str) -> str:
    """Parse `--output <path>` after `--` in Blender CLI args."""
    argv = sys.argv
    script_args = argv[argv.index("--") + 1 :] if "--" in argv else []
    for i, token in enumerate(script_args):
        if token == "--output" and i + 1 < len(script_args):
            return os.path.abspath(script_args[i + 1])
        if token.startswith("--output="):
            return os.path.abspath(token.split("=", 1)[1])

    script_dir = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(script_dir, "tmp", default_filename)


def srgb_to_linear(channel: float) -> float:
    if channel <= 0.04045:
        return channel / 12.92
    return ((channel + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_color: str, alpha: float = 1.0) -> RGBA:
    cleaned = hex_color.strip().lstrip("#")
    if len(cleaned) != 6:
        raise ValueError(f"Expected 6-digit hex color, got '{hex_color}'")
    r = int(cleaned[0:2], 16) / 255.0
    g = int(cleaned[2:4], 16) / 255.0
    b = int(cleaned[4:6], 16) / 255.0
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def to_blender(x: float, y: float, z: float) -> Vec3:
    """Convert Three.js Y-up coordinates (x, y, z) to Blender Z-up (x, -z, y)."""
    return (float(x), float(-z), float(y))


def size_to_blender(sx: float, sy: float, sz: float) -> Vec3:
    """Convert Three.js box size (width X, height Y, depth Z) to Blender (X, Z, Y)."""
    return (float(sx), float(sz), float(sy))


def clear_scene() -> None:
    """Reset the Blender scene to a clean empty state ready for procedural build."""
    bpy.ops.wm.read_factory_settings(use_empty=True)

    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    world = bpy.data.worlds.new("MuseumAOWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    bg.inputs["Strength"].default_value = 1.0
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Constrain AO ray reach so enclosed interiors keep crisp corner darkening
    # instead of occluding completely to black.
    world.light_settings.distance = 2.4


def _add_micro_bump(
    nt: bpy.types.NodeTree,
    bsdf: bpy.types.Node,
    scale: float,
    detail: float,
    roughness: float,
    strength: float,
    distance: float = 0.004,
) -> None:
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-720, -240)

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-500, -240)
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = detail
    noise.inputs["Roughness"].default_value = roughness

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (-260, -240)
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance

    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def _make_principled_material(
    name: str,
    hex_color: str,
    roughness: float,
    metallic: float = 0.0,
    emission_hex: Optional[str] = None,
    emission_strength: float = 0.0,
    bump_cfg: Optional[Dict[str, float]] = None,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (320, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (0, 0)

    base_rgba = hex_to_linear_rgba(hex_color)
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    mat["base_linear_rgba"] = list(base_rgba)

    if emission_hex is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_to_linear_rgba(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if bump_cfg is not None:
        _add_micro_bump(
            nt,
            bsdf,
            scale=bump_cfg["scale"],
            detail=bump_cfg["detail"],
            roughness=bump_cfg["roughness"],
            strength=bump_cfg["strength"],
            distance=bump_cfg.get("distance", 0.004),
        )

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_museum_materials() -> Dict[str, bpy.types.Material]:
    """Create the shared museum PBR material palette."""
    return {
        "mat_dark_travertine": _make_principled_material(
            name="mat_dark_travertine",
            hex_color="#1C1B19",
            roughness=0.58,
            metallic=0.06,
            bump_cfg={
                "scale": 38.0,
                "detail": 6.0,
                "roughness": 0.60,
                "strength": 0.08,
                "distance": 0.005,
            },
        ),
        "mat_warm_plaster": _make_principled_material(
            name="mat_warm_plaster",
            hex_color="#22201E",
            roughness=0.88,
            metallic=0.02,
            bump_cfg={
                "scale": 65.0,
                "detail": 8.0,
                "roughness": 0.65,
                "strength": 0.06,
                "distance": 0.004,
            },
        ),
        "mat_muted_brass": _make_principled_material(
            name="mat_muted_brass",
            hex_color="#A68A64",
            roughness=0.32,
            metallic=0.82,
        ),
        "mat_stone_bench": _make_principled_material(
            name="mat_stone_bench",
            hex_color="#2A2724",
            roughness=0.52,
            metallic=0.05,
            bump_cfg={
                "scale": 28.0,
                "detail": 5.0,
                "roughness": 0.58,
                "strength": 0.06,
                "distance": 0.004,
            },
        ),
        "mat_cove_emissive": _make_principled_material(
            name="mat_cove_emissive",
            hex_color="#E8C99B",
            roughness=0.30,
            metallic=0.0,
            emission_hex="#E8C99B",
            emission_strength=1.8,
        ),
    }


def _link_object(
    obj: bpy.types.Object,
    collection: Optional[bpy.types.Collection] = None,
) -> bpy.types.Object:
    target = collection if collection is not None else bpy.context.scene.collection
    if obj.name not in target.objects:
        target.objects.link(obj)
    return obj


def add_beveled_box(
    name: str,
    center_three: Vec3,
    size_three: Vec3,
    bevel_width: float = 0.015,
    segments: int = 2,
    mat: Optional[bpy.types.Material] = None,
    collection: Optional[bpy.types.Collection] = None,
) -> bpy.types.Object:
    """Create a box built at exact metric scale with clean beveled edges.

    Geometry is authored at final dimensions directly inside `bmesh` so object
    scale remains (1, 1, 1), preventing non-uniform bevel distortion.
    """
    sx, sy, sz = size_to_blender(*size_three)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))

    min_dim = min(sx, sy, sz)
    clamped_bevel = min(bevel_width, min_dim * 0.35)
    if clamped_bevel > 1e-4 and segments >= 1:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=clamped_bevel,
            offset_type="OFFSET",
            segments=segments,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    # Keep flat shading on crisp architectural planar boxes unless high-segment rounded
    use_smooth = segments >= 3 and clamped_bevel >= 0.02
    for poly in mesh.polygons:
        poly.use_smooth = use_smooth

    if mat is not None:
        mesh.materials.append(mat)

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(to_blender(*center_three))
    return _link_object(obj, collection)


def add_fluted_pillar(
    name: str,
    base_center_three: Vec3,
    width: float,
    height: float,
    depth: Optional[float] = None,
    mat_shaft: Optional[bpy.types.Material] = None,
    mat_trim: Optional[bpy.types.Material] = None,
    mat_brass: Optional[bpy.types.Material] = None,
    flutes_per_side: int = 3,
    collection: Optional[bpy.types.Collection] = None,
) -> List[bpy.types.Object]:
    """Create a chamfered/fluted architectural pillar with pedestal & brass collars.

    Anchored at `base_center_three = (x, y_bottom, z)` in Three.js coordinates.
    Outer pedestal/capital footprint stays within ~1.21x shaft width so it fits
    cleanly inside existing spatial colliders.
    """
    bx, by, bz = base_center_three
    w = float(width)
    d = float(depth if depth is not None else width)
    h = float(height)

    ped_h = min(0.28, h * 0.06)
    cap_h = min(0.26, h * 0.055)
    collar_h = 0.026
    shaft_h = max(0.4, h - ped_h - cap_h - collar_h * 2.0)

    parts: List[bpy.types.Object] = []

    # Stepped beveled base pedestal
    ped_w = w * 1.18
    ped_d = d * 1.18
    parts.append(
        add_beveled_box(
            f"{name}_pedestal",
            (bx, by + ped_h * 0.5, bz),
            (ped_w, ped_h, ped_d),
            bevel_width=0.016,
            segments=2,
            mat=mat_trim,
            collection=collection,
        )
    )

    # Lower brass collar ring
    collar_y0 = by + ped_h + collar_h * 0.5
    parts.append(
        add_beveled_box(
            f"{name}_collar_low",
            (bx, collar_y0, bz),
            (w * 1.11, collar_h, d * 1.11),
            bevel_width=0.006,
            segments=1,
            mat=mat_brass,
            collection=collection,
        )
    )

    # Recessed chamfered shaft core
    shaft_y_center = by + ped_h + collar_h + shaft_h * 0.5
    core_w = w * 0.92
    core_d = d * 0.92
    parts.append(
        add_beveled_box(
            f"{name}_shaft_core",
            (bx, shaft_y_center, bz),
            (core_w, shaft_h, core_d),
            bevel_width=min(0.032, min(core_w, core_d) * 0.08),
            segments=1,
            mat=mat_shaft,
            collection=collection,
        )
    )

    # Raised architectural flutes/ribs on all 4 vertical faces
    rib_depth = w * 0.042
    rib_depth_z = d * 0.042
    if flutes_per_side >= 1:
        rib_count = flutes_per_side + 1
        span_x = core_w * 0.78
        rib_w = max(0.035, (span_x / max(1, rib_count)) * 0.52)
        for i in range(rib_count):
            t = i / (rib_count - 1) if rib_count > 1 else 0.5
            ox = (t - 0.5) * span_x
            for sign_z in (-1.0, 1.0):
                parts.append(
                    add_beveled_box(
                        f"{name}_rib_z{int(sign_z)}_{i}",
                        (bx + ox, shaft_y_center, bz + sign_z * (core_d * 0.5 + rib_depth_z * 0.45)),
                        (rib_w, shaft_h - 0.04, rib_depth_z),
                        bevel_width=0.007,
                        segments=1,
                        mat=mat_shaft,
                        collection=collection,
                    )
                )

        span_z = core_d * 0.78
        rib_d = max(0.035, (span_z / max(1, rib_count)) * 0.52)
        for i in range(rib_count):
            t = i / (rib_count - 1) if rib_count > 1 else 0.5
            oz = (t - 0.5) * span_z
            for sign_x in (-1.0, 1.0):
                parts.append(
                    add_beveled_box(
                        f"{name}_rib_x{int(sign_x)}_{i}",
                        (bx + sign_x * (core_w * 0.5 + rib_depth * 0.45), shaft_y_center, bz + oz),
                        (rib_depth, shaft_h - 0.04, rib_d),
                        bevel_width=0.007,
                        segments=1,
                        mat=mat_shaft,
                        collection=collection,
                    )
                )

    # Upper brass collar ring
    collar_y1 = by + ped_h + collar_h + shaft_h + collar_h * 0.5
    parts.append(
        add_beveled_box(
            f"{name}_collar_high",
            (bx, collar_y1, bz),
            (w * 1.11, collar_h, d * 1.11),
            bevel_width=0.006,
            segments=1,
            mat=mat_brass,
            collection=collection,
        )
    )

    # Thin stepped abacus capital
    cap_y = by + ped_h + collar_h * 2.0 + shaft_h + cap_h * 0.5
    parts.append(
        add_beveled_box(
            f"{name}_capital",
            (bx, cap_y, bz),
            (w * 1.20, cap_h, d * 1.20),
            bevel_width=0.016,
            segments=2,
            mat=mat_trim,
            collection=collection,
        )
    )

    return parts


def join_objects(objects: Sequence[bpy.types.Object], name: str) -> bpy.types.Object:
    """Join multiple mesh objects into a single multi-material object."""
    valid = [obj for obj in objects if obj is not None and obj.type == "MESH"]
    if not valid:
        raise ValueError(f"No mesh objects supplied to join_objects('{name}')")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in valid:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]

    if len(valid) > 1:
        bpy.ops.object.join()

    joined = bpy.context.view_layer.objects.active
    joined.name = name
    if joined.data is not None:
        joined.data.name = f"{name}_Mesh"

    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return joined


def _ensure_principled_bsdf(mat: bpy.types.Material) -> Optional[bpy.types.Node]:
    if not mat.use_nodes or mat.node_tree is None:
        return None
    for node in mat.node_tree.nodes:
        if node.type == "BSDF_PRINCIPLED":
            return node
    return None


def _get_mix_socket(node: bpy.types.Node, identifier: str, is_output: bool = False):
    sockets = node.outputs if is_output else node.inputs
    for sock in sockets:
        if sock.identifier == identifier:
            return sock
    raise KeyError(f"Socket '{identifier}' not found on node '{node.name}'")


def apply_world_box_uv(
    obj: bpy.types.Object,
    uv_name: str = "UVMap_Tile",
    tile_meters: float = 2.0,
) -> bpy.types.MeshUVLoopLayer:
    """Apply world-scale cubic/box UV projection onto UV layer 0 (`TEXCOORD_0`).

    1.0 UV unit maps directly to `tile_meters` (default 2.0 m) so stone veining
    and plaster texture density stays identical across walls, pillars, steps,
    and benches without stretching.
    """
    mesh = obj.data
    inv_scale = 1.0 / max(1e-4, float(tile_meters))

    # Guarantee `uv_name` is UV layer index 0 by removing any other layers first
    while len(mesh.uv_layers) > 0:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    uv_layer = mesh.uv_layers.new(name=uv_name)

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm_uv = bm.loops.layers.uv.get(uv_name) or bm.loops.layers.uv.new(uv_name)

    world_mat = obj.matrix_world
    normal_mat = world_mat.to_3x3()

    for face in bm.faces:
        wn = (normal_mat @ face.normal).normalized()
        ax, ay, az = abs(wn.x), abs(wn.y), abs(wn.z)

        for loop in face.loops:
            wp = world_mat @ loop.vert.co
            if az >= ax and az >= ay:
                u = wp.x * inv_scale
                v = wp.y * inv_scale
            elif ax >= ay:
                u = wp.y * inv_scale
                v = wp.z * inv_scale
            else:
                u = wp.x * inv_scale
                v = wp.z * inv_scale
            loop[bm_uv].uv = (u, v)

    bm.to_mesh(mesh)
    bm.free()

    uv_layer = mesh.uv_layers[uv_name]
    mesh.uv_layers.active = uv_layer
    uv_layer.active_render = True
    return uv_layer


def _get_or_create_gltf_material_output_group() -> bpy.types.NodeTree:
    group_name = "glTF Material Output"
    existing = bpy.data.node_groups.get(group_name)
    if existing is not None:
        return existing

    group = bpy.data.node_groups.new(group_name, "ShaderNodeTree")
    group.interface.new_socket("Occlusion", socket_type="NodeSocketFloat")
    thickness = group.interface.new_socket("Thickness", socket_type="NodeSocketFloat")
    thickness.default_value = 0.0
    group.nodes.new("NodeGroupOutput")
    node_input = group.nodes.new("NodeGroupInput")
    node_input.location = (-200, 0)
    return group


def bake_ao_to_mesh(
    obj: bpy.types.Object,
    ao_name: str,
    resolution: int = 1024,
    samples: int = 40,
    ao_strength: float = 0.85,
    tile_meters: float = 2.0,
    tmp_dir: Optional[str] = None,
    hide_during_bake: Optional[Sequence[bpy.types.Object]] = None,
) -> bpy.types.Image:
    """Build Dual-UV layers, bake Cycles CPU AO onto UV layer 1, and export it
    through the official glTF Material Output `Occlusion` socket.

    UV Layer 0 (`UVMap_Tile` -> `TEXCOORD_0`): world-scale box projection
      (1.0 UV = `tile_meters` meters), kept active by default so Three.js can
      attach real scanned CC0 PBR albedo/normal/roughness maps cleanly.
    UV Layer 1 (`UVMap_AO` -> `TEXCOORD_1`): non-overlapping Smart UV Project
      dedicated to the baked `occlusionTexture` (`aoMap` on `texCoord: 1`).
    """
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = True
    scene.render.bake.target = "IMAGE_TEXTURES"

    mesh = obj.data

    # UV Layer 0: world-scale cubic/box tiling (TEXCOORD_0)
    apply_world_box_uv(obj, uv_name="UVMap_Tile", tile_meters=tile_meters)

    # UV Layer 1: non-overlapping AO atlas (TEXCOORD_1)
    uv_ao = mesh.uv_layers.new(name="UVMap_AO")
    mesh.uv_layers.active = uv_ao
    uv_ao.active_render = True

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66.0),
        island_margin=0.02,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=True,
    )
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

    # Hide emissive strips or non-occluding helpers so they never darken bake rays
    hidden_prev: List[Tuple[bpy.types.Object, bool, bool]] = []
    if hide_during_bake:
        for helper in hide_during_bake:
            if helper is not None:
                hidden_prev.append((helper, helper.hide_render, helper.hide_viewport))
                helper.hide_render = True
                helper.hide_viewport = True

    try:
        bpy.ops.object.bake(type="AO")
    finally:
        for helper, prev_render, prev_viewport in hidden_prev:
            helper.hide_render = prev_render
            helper.hide_viewport = prev_viewport

    # Gentle floor clamp prevents pitch-black gutters while preserving rich crevices
    pixels = np.empty(resolution * resolution * 4, dtype=np.float32)
    ao_image.pixels.foreach_get(pixels)
    rgba = pixels.reshape((-1, 4))
    blended = np.clip((1.0 - ao_strength) + ao_strength * rgba[:, :3], 0.0, 1.0)
    rgba[:, :3] = blended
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

    gltf_output_group = _get_or_create_gltf_material_output_group()

    # Wire AO exclusively to glTF Material Output `Occlusion` on TEXCOORD_1 (`UVMap_AO`)
    # so `Base Color` stays clean for runtime Three.js CC0 PBR maps on TEXCOORD_0.
    for mat, bake_node in temp_bake_nodes:
        nt = mat.node_tree
        bsdf = _ensure_principled_bsdf(mat)
        if bsdf is None:
            nt.nodes.remove(bake_node)
            continue

        # Remove procedural bump nodes that glTF cannot export natively
        for node in list(nt.nodes):
            if node.type in ("BUMP", "TEX_NOISE", "TEX_COORD"):
                nt.nodes.remove(node)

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
    uv_tile = mesh.uv_layers["UVMap_Tile"]
    mesh.uv_layers.active = uv_tile
    uv_tile.active_render = True

    return ao_image


def export_glb(filepath: str) -> None:
    """Export the scene as a glTF 2.0 Binary (.glb) aligned to Three.js Y-up."""
    parent = os.path.dirname(os.path.abspath(filepath))
    if parent:
        os.makedirs(parent, exist_ok=True)

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[blender] Exported {filepath} ({size_kb:.1f} KB)")
