"""Procedural architectural builder for the Museum Lobby Hub (`lobby-hub.glb`).

Authored in Hub-LOCAL space matching `<group name="lobby-hub" position={[0, 0, -2]}>`
in `src/components/canvas/rooms/LobbyHub.tsx` (`Z_local = Z_world + 2.0`):
  - Floor slab: x in [-8, 8], z_local in [-8, 8], top face y = 0.0
  - Side walls & ceiling: z_local in [-8.0, 7.65] (meets Exterior facade at world z = 5.65)
  - Front wall (z_local = +7.65): COMPLETELY OPEN to MuseumExterior portal
  - Back wall (z_local = -8.0): x in [-7.25, 7.25], y in [0.0, 3.50] COMPLETELY OPEN
    so dynamic Floor 1 wing portals and Floor 2 stair access are never blocked.
  - Skylight ceiling opening: 5.4m x 4.8m centered at (0, 6.40, -0.5)
  - Gallery benches (Hub-local / World AABBs for roomLayout.ts Step 7.3):
      * West bench: local (-5.40, 0.23, 1.20) | world (-5.40, 0.23, -0.80) | size (0.76, 0.46, 2.60)
        World AABB: minX=-5.78, maxX=-5.02, minY=0.00, maxY=0.46, minZ=-2.10, maxZ=0.50
      * East bench: local (+5.40, 0.23, 1.20) | world (+5.40, 0.23, -0.80) | size (0.76, 0.46, 2.60)
        World AABB: minX=5.02, maxX=5.78, minY=0.00, maxY=0.46, minZ=-2.10, maxZ=0.50
  - Directory map plinth: local (0, 0..0.676, -2.5) | world (0, 0..0.676, -4.5)
    Strictly below y = 0.68 so interactive MuseumDirectoryMap glass/text stays clear.
"""

from __future__ import annotations

import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import common_utils as cu

# Exact dimensions matching src/lib/roomLayout.ts & LobbyHub.tsx
HUB_WIDTH = 16.0
HUB_HEIGHT = 6.4
HUB_DEPTH = 16.0
FRONT_INTERIOR_Z = 7.65
BACK_WALL_Z = -HUB_DEPTH * 0.5  # -8.0
SIDE_WALL_DEPTH = FRONT_INTERIOR_Z - BACK_WALL_Z  # 15.65
SIDE_WALL_CENTER_Z = (FRONT_INTERIOR_Z + BACK_WALL_Z) * 0.5  # -0.175
HUB_PORTAL_HEIGHT = 3.5

SKYLIGHT_WIDTH = 5.4
SKYLIGHT_DEPTH = 4.8
SKYLIGHT_CENTER_Z = -0.5

# Bench placements (symmetrical, well clear of central axis, map, stairs, and portals)
BENCH_POSITIONS_LOCAL = (
    ("west", -5.40, 1.20),
    ("east", 5.40, 1.20),
)
BENCH_WIDTH = 0.76
BENCH_LENGTH = 2.60
BENCH_HEIGHT = 0.46

# Directory Map plinth (world z = -4.5 => local z = -2.5)
MAP_LOCAL_Z = -2.5


def build_lobby_hub(output_path: str) -> None:
    cu.clear_scene()
    mats = cu.create_museum_materials()

    m_travertine = mats["mat_dark_travertine"]
    m_plaster = mats["mat_warm_plaster"]
    m_brass = mats["mat_muted_brass"]
    m_bench = mats["mat_stone_bench"]
    m_emissive = mats["mat_cove_emissive"]

    arch_parts = []
    emissive_parts = []

    half_w = HUB_WIDTH * 0.5
    sky_front_z = SKYLIGHT_CENTER_Z + SKYLIGHT_DEPTH * 0.5  # 1.9
    sky_back_z = SKYLIGHT_CENTER_Z - SKYLIGHT_DEPTH * 0.5   # -2.9

    # 1. Dark Travertine Hub Floor Slab (top face at y = 0.0)
    arch_parts.append(
        cu.add_beveled_box(
            "hub_floor_slab",
            (0.0, -0.10, 0.0),
            (HUB_WIDTH, 0.20, HUB_DEPTH),
            bevel_width=0.015,
            segments=1,
            mat=m_travertine,
        )
    )

    # Brushed muted brass floor inlays framing skylight pool & axial approach
    for z_line in (sky_front_z, sky_back_z):
        arch_parts.append(
            cu.add_beveled_box(
                f"hub_floor_inlay_sky_{int(z_line * 10)}",
                (0.0, 0.004, z_line),
                (SKYLIGHT_WIDTH + 0.80, 0.008, 0.028),
                bevel_width=0.002,
                segments=1,
                mat=m_brass,
            )
        )
    for x_runner in (-1.6, 1.6):
        arch_parts.append(
            cu.add_beveled_box(
                f"hub_floor_runner_{'L' if x_runner < 0 else 'R'}",
                (x_runner, 0.004, 4.8),
                (0.026, 0.008, 5.2),
                bevel_width=0.002,
                segments=1,
                mat=m_brass,
            )
        )

    # 2. West & East Panelled Architectural Side Walls
    for sign in (-1.0, 1.0):
        tag = "west" if sign < 0 else "east"
        wall_cx = sign * (half_w + 0.18)

        # Solid wall backing (inner face sits flush at x = +/- 8.0)
        arch_parts.append(
            cu.add_beveled_box(
                f"hub_wall_{tag}",
                (wall_cx, HUB_HEIGHT * 0.5, SIDE_WALL_CENTER_Z),
                (0.36, HUB_HEIGHT, SIDE_WALL_DEPTH),
                bevel_width=0.010,
                segments=1,
                mat=m_plaster,
            )
        )
        # Beveled dark travertine baseboard & brass reveal line
        arch_parts.append(
            cu.add_beveled_box(
                f"hub_baseboard_{tag}",
                (sign * (half_w - 0.045), 0.11, SIDE_WALL_CENTER_Z),
                (0.09, 0.22, SIDE_WALL_DEPTH),
                bevel_width=0.010,
                segments=1,
                mat=m_travertine,
            )
        )
        arch_parts.append(
            cu.add_beveled_box(
                f"hub_baseboard_brass_{tag}",
                (sign * (half_w - 0.092), 0.228, SIDE_WALL_CENTER_Z),
                (0.018, 0.018, SIDE_WALL_DEPTH - 0.12),
                bevel_width=0.003,
                segments=1,
                mat=m_brass,
            )
        )
        # Beveled crown cornice
        arch_parts.append(
            cu.add_beveled_box(
                f"hub_crown_{tag}",
                (sign * (half_w - 0.06), HUB_HEIGHT - 0.13, SIDE_WALL_CENTER_Z),
                (0.12, 0.26, SIDE_WALL_DEPTH),
                bevel_width=0.012,
                segments=1,
                mat=m_travertine,
            )
        )

        # Two recessed architectural wall panel bays per side
        for p_idx, local_offset_z in enumerate((-3.6, 3.2)):
            pz = SIDE_WALL_CENTER_Z + local_offset_z
            panel_h = 3.4
            panel_d = 4.4
            panel_y = 2.75
            frame_w = 0.16

            # Recessed back panel face
            arch_parts.append(
                cu.add_beveled_box(
                    f"hub_panel_back_{tag}_{p_idx}",
                    (sign * (half_w - 0.015), panel_y, pz),
                    (0.03, panel_h - frame_w, panel_d - frame_w),
                    bevel_width=0.005,
                    segments=1,
                    mat=m_travertine,
                )
            )
            # Vertical framing stiles
            for dz_sign in (-1.0, 1.0):
                arch_parts.append(
                    cu.add_beveled_box(
                        f"hub_panel_stile_{tag}_{p_idx}_{int(dz_sign)}",
                        (sign * (half_w - 0.055), panel_y, pz + dz_sign * (panel_d * 0.5 - frame_w * 0.5)),
                        (0.09, panel_h, frame_w),
                        bevel_width=0.008,
                        segments=1,
                        mat=m_plaster,
                    )
                )
            # Horizontal framing rails
            for dy_sign in (-1.0, 1.0):
                arch_parts.append(
                    cu.add_beveled_box(
                        f"hub_panel_rail_{tag}_{p_idx}_{int(dy_sign)}",
                        (sign * (half_w - 0.055), panel_y + dy_sign * (panel_h * 0.5 - frame_w * 0.5), pz),
                        (0.09, frame_w, panel_d),
                        bevel_width=0.008,
                        segments=1,
                        mat=m_plaster,
                    )
                )
            # Thin brushed brass top & bottom reveal lines
            for dy_sign in (-1.0, 1.0):
                arch_parts.append(
                    cu.add_beveled_box(
                        f"hub_panel_brass_{tag}_{p_idx}_{int(dy_sign)}",
                        (sign * (half_w - 0.105), panel_y + dy_sign * (panel_h * 0.5), pz),
                        (0.022, 0.024, panel_d + 0.04),
                        bevel_width=0.003,
                        segments=1,
                        mat=m_brass,
                    )
                )

    # 3. Four Symmetrical Beveled Corner Pilasters (fits inside 0.58 x 0.58 colliders)
    pilaster_x = half_w - 0.45
    pilaster_coords = (
        (-pilaster_x, FRONT_INTERIOR_Z - 0.50),
        (pilaster_x, FRONT_INTERIOR_Z - 0.50),
        (-pilaster_x, BACK_WALL_Z + 0.55),
        (pilaster_x, BACK_WALL_Z + 0.55),
    )
    for idx, (px, pz) in enumerate(pilaster_coords):
        arch_parts.extend(
            cu.add_fluted_pillar(
                f"hub_pilaster_{idx}",
                (px, 0.0, pz),
                width=0.44,
                height=HUB_HEIGHT,
                depth=0.44,
                mat_shaft=m_plaster,
                mat_trim=m_travertine,
                mat_brass=m_brass,
                flutes_per_side=2,
            )
        )

    # 4. Recessed Coffered Skylight Ceiling (5.4m x 4.8m central opening kept OPEN)
    slab_t = 0.24
    slab_y = HUB_HEIGHT + slab_t * 0.5
    front_depth = FRONT_INTERIOR_Z - sky_front_z
    back_depth = sky_back_z - BACK_WALL_Z
    side_w = (HUB_WIDTH - SKYLIGHT_WIDTH) * 0.5

    arch_parts.append(
        cu.add_beveled_box(
            "hub_ceiling_front",
            (0.0, slab_y, sky_front_z + front_depth * 0.5),
            (HUB_WIDTH, slab_t, front_depth),
            bevel_width=0.015,
            segments=1,
            mat=m_travertine,
        )
    )
    arch_parts.append(
        cu.add_beveled_box(
            "hub_ceiling_back",
            (0.0, slab_y, BACK_WALL_Z + back_depth * 0.5),
            (HUB_WIDTH, slab_t, back_depth),
            bevel_width=0.015,
            segments=1,
            mat=m_travertine,
        )
    )
    for sign in (-1.0, 1.0):
        tag = "west" if sign < 0 else "east"
        arch_parts.append(
            cu.add_beveled_box(
                f"hub_ceiling_{tag}",
                (sign * (SKYLIGHT_WIDTH * 0.5 + side_w * 0.5), slab_y, SKYLIGHT_CENTER_Z),
                (side_w, slab_t, SKYLIGHT_DEPTH),
                bevel_width=0.015,
                segments=1,
                mat=m_travertine,
            )
        )

    # Coffer well walls rising around the open skylight aperture (y in [6.40, 6.96])
    well_h = 0.56
    well_y = HUB_HEIGHT + well_h * 0.5
    well_t = 0.16
    for sign in (-1.0, 1.0):
        tag = "S" if sign > 0 else "N"
        arch_parts.append(
            cu.add_beveled_box(
                f"skylight_well_{tag}",
                (0.0, well_y, SKYLIGHT_CENTER_Z + sign * (SKYLIGHT_DEPTH * 0.5 + well_t * 0.5)),
                (SKYLIGHT_WIDTH + well_t * 2.0, well_h, well_t),
                bevel_width=0.012,
                segments=1,
                mat=m_plaster,
            )
        )
        arch_parts.append(
            cu.add_beveled_box(
                f"skylight_brass_trim_{tag}",
                (0.0, HUB_HEIGHT + 0.015, SKYLIGHT_CENTER_Z + sign * (SKYLIGHT_DEPTH * 0.5)),
                (SKYLIGHT_WIDTH + 0.04, 0.03, 0.04),
                bevel_width=0.004,
                segments=1,
                mat=m_brass,
            )
        )
        emissive_parts.append(
            cu.add_beveled_box(
                f"skylight_cove_{tag}",
                (0.0, HUB_HEIGHT + 0.045, SKYLIGHT_CENTER_Z + sign * (SKYLIGHT_DEPTH * 0.5 - 0.04)),
                (SKYLIGHT_WIDTH - 0.16, 0.025, 0.03),
                bevel_width=0.002,
                segments=1,
                mat=m_emissive,
            )
        )
    for sign in (-1.0, 1.0):
        tag = "W" if sign < 0 else "E"
        arch_parts.append(
            cu.add_beveled_box(
                f"skylight_well_{tag}",
                (sign * (SKYLIGHT_WIDTH * 0.5 + well_t * 0.5), well_y, SKYLIGHT_CENTER_Z),
                (well_t, well_h, SKYLIGHT_DEPTH),
                bevel_width=0.012,
                segments=1,
                mat=m_plaster,
            )
        )
        arch_parts.append(
            cu.add_beveled_box(
                f"skylight_brass_trim_{tag}",
                (sign * (SKYLIGHT_WIDTH * 0.5), HUB_HEIGHT + 0.015, SKYLIGHT_CENTER_Z),
                (0.04, 0.03, SKYLIGHT_DEPTH + 0.04),
                bevel_width=0.004,
                segments=1,
                mat=m_brass,
            )
        )
        emissive_parts.append(
            cu.add_beveled_box(
                f"skylight_cove_{tag}",
                (sign * (SKYLIGHT_WIDTH * 0.5 - 0.04), HUB_HEIGHT + 0.045, SKYLIGHT_CENTER_Z),
                (0.03, 0.025, SKYLIGHT_DEPTH - 0.16),
                bevel_width=0.002,
                segments=1,
                mat=m_emissive,
            )
        )

    # Skylight cross-mullions & upper diffuser panel
    arch_parts.append(
        cu.add_beveled_box(
            "skylight_mullion_x",
            (0.0, HUB_HEIGHT + well_h - 0.04, SKYLIGHT_CENTER_Z),
            (SKYLIGHT_WIDTH, 0.08, 0.08),
            bevel_width=0.008,
            segments=1,
            mat=m_travertine,
        )
    )
    arch_parts.append(
        cu.add_beveled_box(
            "skylight_mullion_z",
            (0.0, HUB_HEIGHT + well_h - 0.04, SKYLIGHT_CENTER_Z),
            (0.08, 0.08, SKYLIGHT_DEPTH),
            bevel_width=0.008,
            segments=1,
            mat=m_travertine,
        )
    )
    emissive_parts.append(
        cu.add_beveled_box(
            "skylight_diffuser_cap",
            (0.0, HUB_HEIGHT + well_h + 0.04, SKYLIGHT_CENTER_Z),
            (SKYLIGHT_WIDTH + 0.08, 0.05, SKYLIGHT_DEPTH + 0.08),
            bevel_width=0.004,
            segments=1,
            mat=m_emissive,
        )
    )

    # 5. Back Wall Upper Entablature & Outer Returns
    #    (Lower span x in [-7.25, 7.25], y in [0, 3.50] stays 100% OPEN for dynamic wing portals!)
    upper_h = HUB_HEIGHT - HUB_PORTAL_HEIGHT
    arch_parts.append(
        cu.add_beveled_box(
            "hub_back_entablature",
            (0.0, HUB_PORTAL_HEIGHT + upper_h * 0.5, BACK_WALL_Z),
            (HUB_WIDTH, upper_h, 0.36),
            bevel_width=0.015,
            segments=1,
            mat=m_plaster,
        )
    )
    arch_parts.append(
        cu.add_beveled_box(
            "hub_back_datum_brass",
            (0.0, HUB_PORTAL_HEIGHT + 0.02, BACK_WALL_Z + 0.19),
            (HUB_WIDTH - 0.80, 0.026, 0.024),
            bevel_width=0.003,
            segments=1,
            mat=m_brass,
        )
    )
    for sign in (-1.0, 1.0):
        tag = "west" if sign < 0 else "east"
        arch_parts.append(
            cu.add_beveled_box(
                f"hub_back_return_{tag}",
                (sign * 7.625, HUB_PORTAL_HEIGHT * 0.5, BACK_WALL_Z),
                (0.75, HUB_PORTAL_HEIGHT, 0.36),
                bevel_width=0.012,
                segments=1,
                mat=m_plaster,
            )
        )

    # 6. Two Minimalist Travertine Stone Gallery Benches (Symmetrical West & East)
    for side, bx, bz in BENCH_POSITIONS_LOCAL:
        seat_h = 0.14
        pier_h = BENCH_HEIGHT - seat_h - 0.01  # 0.31m
        # Cantilevered beveled monolith seat slab (top at y = 0.46)
        arch_parts.append(
            cu.add_beveled_box(
                f"bench_{side}_seat",
                (bx, BENCH_HEIGHT - seat_h * 0.5, bz),
                (BENCH_WIDTH, seat_h, BENCH_LENGTH),
                bevel_width=0.025,
                segments=3,
                mat=m_bench,
            )
        )
        # Twin recessed stone monolith support piers with brass shadow-gap collars
        for p_idx, z_off in enumerate((-0.84, 0.84)):
            arch_parts.append(
                cu.add_beveled_box(
                    f"bench_{side}_pier_{p_idx}",
                    (bx, pier_h * 0.5, bz + z_off),
                    (0.54, pier_h, 0.44),
                    bevel_width=0.014,
                    segments=2,
                    mat=m_travertine,
                )
            )
            arch_parts.append(
                cu.add_beveled_box(
                    f"bench_{side}_collar_{p_idx}",
                    (bx, pier_h + 0.008, bz + z_off),
                    (0.56, 0.016, 0.46),
                    bevel_width=0.003,
                    segments=1,
                    mat=m_brass,
                )
            )
        # Subtle recessed under-seat warm cove accent strip
        emissive_parts.append(
            cu.add_beveled_box(
                f"bench_{side}_cove",
                (bx, pier_h + 0.003, bz),
                (0.04, 0.012, 1.20),
                bevel_width=0.002,
                segments=1,
                mat=m_emissive,
            )
        )

    # 7. Monumental 3D Directory Map Plinth (strictly y in [0.0, 0.676])
    arch_parts.append(
        cu.add_beveled_box(
            "map_plinth_base",
            (0.0, 0.06, MAP_LOCAL_Z),
            (2.60, 0.12, 0.72),
            bevel_width=0.016,
            segments=2,
            mat=m_travertine,
        )
    )
    arch_parts.append(
        cu.add_beveled_box(
            "map_plinth_step_brass",
            (0.0, 0.132, MAP_LOCAL_Z),
            (2.42, 0.024, 0.56),
            bevel_width=0.004,
            segments=1,
            mat=m_brass,
        )
    )
    arch_parts.append(
        cu.add_beveled_box(
            "map_plinth_body",
            (0.0, 0.389, MAP_LOCAL_Z),
            (2.28, 0.490, 0.46),
            bevel_width=0.014,
            segments=2,
            mat=m_bench,
        )
    )
    # Inset horizontal brass reveal accent around pedestal waist
    arch_parts.append(
        cu.add_beveled_box(
            "map_plinth_waist_brass",
            (0.0, 0.389, MAP_LOCAL_Z),
            (2.30, 0.018, 0.48),
            bevel_width=0.003,
            segments=1,
            mat=m_brass,
        )
    )
    # Upper brushed muted brass cradle lip stopping cleanly below glass frame at y = 0.68
    arch_parts.append(
        cu.add_beveled_box(
            "map_plinth_cradle_brass",
            (0.0, 0.655, MAP_LOCAL_Z),
            (2.34, 0.042, 0.50),
            bevel_width=0.006,
            segments=1,
            mat=m_brass,
        )
    )

    arch_obj = cu.join_objects(arch_parts, "LobbyHub_Architecture")
    emissive_obj = cu.join_objects(emissive_parts, "LobbyHub_Emissive")
    cu.apply_world_box_uv(emissive_obj, uv_name="UVMap_Tile", tile_meters=2.0)

    tmp_dir = os.path.join(SCRIPT_DIR, "tmp")
    cu.bake_ao_to_mesh(
        arch_obj,
        ao_name="lobby_hub_ao",
        resolution=1024,
        samples=40,
        tile_meters=2.0,
        tmp_dir=tmp_dir,
        hide_during_bake=[emissive_obj],
    )

    cu.export_glb(output_path)


if __name__ == "__main__":
    build_lobby_hub(cu.parse_output_arg("lobby-hub.glb"))
