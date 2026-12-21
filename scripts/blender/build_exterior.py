"""Procedural architectural builder for the Museum Exterior (`museum-exterior.glb`).

World-space coordinates match `src/lib/roomLayout.ts` and
`src/components/canvas/rooms/MuseumExterior.tsx`:
  - Forecourt plaza top: y = -0.36, x in [-14, 14], z in [6, 22]
  - Facade wall plane: z = 6.0, width = 22.0, height = 7.3, thickness = 0.70
  - Grand entrance portal opening: x in [-2.3, 2.3], y in [0.0, 4.2] (kept clear)
  - 4 main pillars: x in [-6.8, -3.1, 3.1, 6.8], z = 6.68, height = 6.66
"""

from __future__ import annotations

import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import common_utils as cu

# Exact constants matching src/lib/roomLayout.ts & MuseumExterior.tsx
EXTERIOR_WIDTH = 28.0
FACADE_Z = 6.0
FACADE_WIDTH = 22.0
FACADE_HEIGHT = 7.3
FACADE_THICKNESS = 0.70
PORTAL_WIDTH = 4.6
PORTAL_HEIGHT = 4.2
PILLAR_X_POSITIONS = (-6.8, -3.1, 3.1, 6.8)
PILLAR_Z = FACADE_Z + 0.68
PILLAR_HEIGHT = 6.66

# Entrance steps: (y_bottom, y_top, z_center, width, depth)
ENTRANCE_STEPS = (
    (-0.36, -0.24, FACADE_Z + 2.40, 10.4, 0.95),
    (-0.24, -0.12, FACADE_Z + 1.55, 9.4, 0.95),
    (-0.12, 0.00, FACADE_Z + 0.65, 8.4, 1.30),
)


def build_museum_exterior(output_path: str) -> None:
    cu.clear_scene()
    mats = cu.create_museum_materials()

    m_travertine = mats["mat_dark_travertine"]
    m_plaster = mats["mat_warm_plaster"]
    m_brass = mats["mat_muted_brass"]
    m_bench = mats["mat_stone_bench"]
    m_emissive = mats["mat_cove_emissive"]

    arch_parts = []
    emissive_parts = []

    # 1. Forecourt Plaza Base Slab (top face at y = -0.36)
    arch_parts.append(
        cu.add_beveled_box(
            "plaza_base_slab",
            (0.0, -0.48, 14.0),
            (EXTERIOR_WIDTH, 0.24, 16.0),
            bevel_width=0.02,
            segments=2,
            mat=m_travertine,
        )
    )

    # Subtle beveled travertine paving slab modules (4x4 grid, expansion joints)
    grid_cols = 4
    grid_rows = 4
    grid_x0, grid_x1 = -12.0, 12.0
    grid_z0, grid_z1 = 9.0, 21.0
    joint_gap = 0.045
    tile_w = (grid_x1 - grid_x0 - joint_gap * (grid_cols - 1)) / grid_cols
    tile_d = (grid_z1 - grid_z0 - joint_gap * (grid_rows - 1)) / grid_rows
    for row in range(grid_rows):
        tz = grid_z0 + tile_d * 0.5 + row * (tile_d + joint_gap)
        for col in range(grid_cols):
            tx = grid_x0 + tile_w * 0.5 + col * (tile_w + joint_gap)
            arch_parts.append(
                cu.add_beveled_box(
                    f"plaza_tile_{row}_{col}",
                    (tx, -0.360, tz),
                    (tile_w, 0.010, tile_d),
                    bevel_width=0.004,
                    segments=1,
                    mat=m_travertine,
                )
            )

    # Twin brushed muted brass walkway inlays framing the axial approach
    for x in (-2.4, 2.4):
        arch_parts.append(
            cu.add_beveled_box(
                f"plaza_brass_inlay_{'L' if x < 0 else 'R'}",
                (x, -0.353, 14.0),
                (0.048, 0.014, 10.0),
                bevel_width=0.003,
                segments=1,
                mat=m_brass,
            )
        )

    # Perimeter low stone curb walls with brushed muted brass coping
    for x in (-12.5, 12.5):
        side = "L" if x < 0 else "R"
        arch_parts.append(
            cu.add_beveled_box(
                f"plaza_curb_{side}",
                (x, -0.135, FACADE_Z + 7.0),
                (0.55, 0.45, 14.0),
                bevel_width=0.018,
                segments=2,
                mat=m_travertine,
            )
        )
        arch_parts.append(
            cu.add_beveled_box(
                f"plaza_curb_brass_{side}",
                (x, 0.100, FACADE_Z + 7.0),
                (0.57, 0.020, 14.02),
                bevel_width=0.004,
                segments=1,
                mat=m_brass,
            )
        )

    # 2. Three Wide Entrance Steps with Overhanging Beveled Treads & Cove Strips
    for idx, (y_bot, y_top, z_center, width, depth) in enumerate(ENTRANCE_STEPS):
        riser_h = 0.065
        tread_h = (y_top - y_bot) - riser_h
        z_front = z_center + depth * 0.5

        arch_parts.append(
            cu.add_beveled_box(
                f"step_riser_{idx}",
                (0.0, y_bot + riser_h * 0.5, z_center - 0.03),
                (width - 0.08, riser_h, depth - 0.06),
                bevel_width=0.006,
                segments=1,
                mat=m_travertine,
            )
        )
        arch_parts.append(
            cu.add_beveled_box(
                f"step_tread_{idx}",
                (0.0, y_top - tread_h * 0.5, z_center),
                (width, tread_h, depth),
                bevel_width=0.012,
                segments=2,
                mat=m_bench,
            )
        )
        arch_parts.append(
            cu.add_beveled_box(
                f"step_nosing_{idx}",
                (0.0, y_top - 0.002, z_front - 0.016),
                (width + 0.02, 0.014, 0.032),
                bevel_width=0.003,
                segments=1,
                mat=m_brass,
            )
        )
        # Recessed thin step cove emissive strip under front tread overhang
        emissive_parts.append(
            cu.add_beveled_box(
                f"step_cove_{idx}",
                (0.0, y_top - tread_h - 0.008, z_front - 0.042),
                (width - 0.36, 0.014, 0.020),
                bevel_width=0.002,
                segments=1,
                mat=m_emissive,
            )
        )

    # 3. Layered Monumental Facade Wall (Grand Portal x in [-2.3, 2.3], y in [0, 4.2] OPEN)
    side_wing_w = (FACADE_WIDTH - PORTAL_WIDTH) * 0.5
    side_wing_cx = PORTAL_WIDTH * 0.5 + side_wing_w * 0.5
    front_face_z = FACADE_Z + FACADE_THICKNESS * 0.5

    for sign in (-1.0, 1.0):
        tag = "L" if sign < 0 else "R"
        wx = sign * side_wing_cx

        # Main facade wing body
        arch_parts.append(
            cu.add_beveled_box(
                f"facade_wing_{tag}",
                (wx, FACADE_HEIGHT * 0.5, FACADE_Z),
                (side_wing_w, FACADE_HEIGHT, FACADE_THICKNESS),
                bevel_width=0.020,
                segments=2,
                mat=m_plaster,
            )
        )

        # Architectural dark stone base plinth band
        arch_parts.append(
            cu.add_beveled_box(
                f"facade_base_band_{tag}",
                (wx, 0.11, front_face_z + 0.025),
                (side_wing_w - 0.08, 0.22, 0.06),
                bevel_width=0.008,
                segments=1,
                mat=m_travertine,
            )
        )

        # Layered recessed relief bay framing pilasters & panel
        bay_cx = wx + sign * 0.40
        bay_w = side_wing_w - 2.2
        bay_h = 4.2
        bay_cy = 2.75
        frame_t = 0.20

        arch_parts.append(
            cu.add_beveled_box(
                f"facade_relief_back_{tag}",
                (bay_cx, bay_cy, front_face_z + 0.015),
                (bay_w - frame_t * 1.4, bay_h - frame_t * 1.4, 0.04),
                bevel_width=0.006,
                segments=1,
                mat=m_travertine,
            )
        )
        for dx_sign in (-1.0, 1.0):
            arch_parts.append(
                cu.add_beveled_box(
                    f"facade_relief_stiles_{tag}_{int(dx_sign)}",
                    (bay_cx + dx_sign * (bay_w * 0.5 - frame_t * 0.5), bay_cy, front_face_z + 0.05),
                    (frame_t, bay_h, 0.10),
                    bevel_width=0.010,
                    segments=1,
                    mat=m_plaster,
                )
            )
        for dy_sign in (-1.0, 1.0):
            arch_parts.append(
                cu.add_beveled_box(
                    f"facade_relief_rail_{tag}_{int(dy_sign)}",
                    (bay_cx, bay_cy + dy_sign * (bay_h * 0.5 - frame_t * 0.5), front_face_z + 0.05),
                    (bay_w, frame_t, 0.10),
                    bevel_width=0.010,
                    segments=1,
                    mat=m_plaster,
                )
            )

        # Horizontal brushed muted brass reveal lines
        for line_y in (0.24, 4.20):
            arch_parts.append(
                cu.add_beveled_box(
                    f"facade_brass_reveal_{tag}_{int(line_y * 100)}",
                    (wx, line_y, front_face_z + 0.02),
                    (side_wing_w - 0.36, 0.026, 0.025),
                    bevel_width=0.003,
                    segments=1,
                    mat=m_brass,
                )
            )

    # Upper entablature frieze above grand portal (front plane kept clean for Three.js text)
    frieze_h = FACADE_HEIGHT - PORTAL_HEIGHT
    arch_parts.append(
        cu.add_beveled_box(
            "facade_upper_frieze",
            (0.0, PORTAL_HEIGHT + frieze_h * 0.5, FACADE_Z),
            (PORTAL_WIDTH, frieze_h, FACADE_THICKNESS),
            bevel_width=0.018,
            segments=2,
            mat=m_plaster,
        )
    )

    # Top cornice coping & brushed brass fascia trim
    arch_parts.append(
        cu.add_beveled_box(
            "facade_top_cornice",
            (0.0, FACADE_HEIGHT + 0.12, FACADE_Z + 0.06),
            (FACADE_WIDTH + 0.50, 0.24, FACADE_THICKNESS + 0.24),
            bevel_width=0.020,
            segments=2,
            mat=m_travertine,
        )
    )
    arch_parts.append(
        cu.add_beveled_box(
            "facade_top_cornice_brass",
            (0.0, FACADE_HEIGHT + 0.01, FACADE_Z + FACADE_THICKNESS * 0.5 + 0.19),
            (FACADE_WIDTH + 0.52, 0.024, 0.024),
            bevel_width=0.004,
            segments=1,
            mat=m_brass,
        )
    )

    # 4. Double-Stepped Muted Brass Grand Portal Frame (keeps opening clear!)
    # Outer brass step
    for sign in (-1.0, 1.0):
        tag = "L" if sign < 0 else "R"
        arch_parts.append(
            cu.add_beveled_box(
                f"portal_brass_outer_jamb_{tag}",
                (sign * (PORTAL_WIDTH * 0.5), PORTAL_HEIGHT * 0.5 + 0.02, FACADE_Z),
                (0.14, PORTAL_HEIGHT + 0.04, FACADE_THICKNESS + 0.10),
                bevel_width=0.008,
                segments=1,
                mat=m_brass,
            )
        )
    arch_parts.append(
        cu.add_beveled_box(
            "portal_brass_outer_lintel",
            (0.0, PORTAL_HEIGHT + 0.04, FACADE_Z),
            (PORTAL_WIDTH + 0.14, 0.12, FACADE_THICKNESS + 0.10),
            bevel_width=0.008,
            segments=1,
            mat=m_brass,
        )
    )

    # Inner recessed brass step lining the reveal
    for sign in (-1.0, 1.0):
        tag = "L" if sign < 0 else "R"
        arch_parts.append(
            cu.add_beveled_box(
                f"portal_brass_inner_jamb_{tag}",
                (sign * (PORTAL_WIDTH * 0.5 - 0.08), (PORTAL_HEIGHT - 0.02) * 0.5, FACADE_Z),
                (0.06, PORTAL_HEIGHT - 0.02, FACADE_THICKNESS + 0.02),
                bevel_width=0.005,
                segments=1,
                mat=m_brass,
            )
        )
    arch_parts.append(
        cu.add_beveled_box(
            "portal_brass_inner_lintel",
            (0.0, PORTAL_HEIGHT - 0.04, FACADE_Z),
            (PORTAL_WIDTH - 0.10, 0.06, FACADE_THICKNESS + 0.02),
            bevel_width=0.005,
            segments=1,
            mat=m_brass,
        )
    )

    # Warm recessed soffit cove strip inside portal head
    emissive_parts.append(
        cu.add_beveled_box(
            "portal_soffit_cove",
            (0.0, PORTAL_HEIGHT - 0.078, FACADE_Z),
            (PORTAL_WIDTH - 0.40, 0.015, 0.040),
            bevel_width=0.002,
            segments=1,
            mat=m_emissive,
        )
    )

    # 5. Four Fluted / Chamfered Architectural Pillars + Base Uplight Fixtures
    for idx, px in enumerate(PILLAR_X_POSITIONS):
        arch_parts.extend(
            cu.add_fluted_pillar(
                f"facade_pillar_{idx}",
                (px, 0.0, PILLAR_Z),
                width=0.66,
                height=PILLAR_HEIGHT,
                depth=0.66,
                mat_shaft=m_plaster,
                mat_trim=m_travertine,
                mat_brass=m_brass,
                flutes_per_side=3,
            )
        )

        # Architectural uplight housing at base front
        arch_parts.append(
            cu.add_beveled_box(
                f"pillar_uplight_box_{idx}",
                (px, 0.035, PILLAR_Z + 0.40),
                (0.42, 0.07, 0.16),
                bevel_width=0.008,
                segments=1,
                mat=m_travertine,
            )
        )
        emissive_parts.append(
            cu.add_beveled_box(
                f"pillar_uplight_lens_{idx}",
                (px, 0.074, PILLAR_Z + 0.40),
                (0.34, 0.015, 0.09),
                bevel_width=0.002,
                segments=1,
                mat=m_emissive,
            )
        )

    # 6. Flat Cantilevered Canopy with Brushed Brass Perimeter Trim & Soffit Cove
    canopy_y = 6.72
    canopy_z = FACADE_Z + 1.20
    canopy_w = 16.8
    canopy_d = 2.40
    canopy_h = 0.26

    arch_parts.append(
        cu.add_beveled_box(
            "canopy_slab",
            (0.0, canopy_y, canopy_z),
            (canopy_w, canopy_h, canopy_d),
            bevel_width=0.020,
            segments=2,
            mat=m_travertine,
        )
    )
    # Recessed brass perimeter trim strips on front and sides
    arch_parts.append(
        cu.add_beveled_box(
            "canopy_brass_front",
            (0.0, canopy_y, canopy_z + canopy_d * 0.5 + 0.012),
            (canopy_w + 0.04, 0.072, 0.028),
            bevel_width=0.004,
            segments=1,
            mat=m_brass,
        )
    )
    for sign in (-1.0, 1.0):
        tag = "L" if sign < 0 else "R"
        arch_parts.append(
            cu.add_beveled_box(
                f"canopy_brass_side_{tag}",
                (sign * (canopy_w * 0.5 + 0.012), canopy_y, canopy_z),
                (0.028, 0.072, canopy_d + 0.04),
                bevel_width=0.004,
                segments=1,
                mat=m_brass,
            )
        )
    # Subtle soffit frame battens under canopy
    for sign in (-1.0, 1.0):
        arch_parts.append(
            cu.add_beveled_box(
                f"canopy_soffit_rib_{'L' if sign < 0 else 'R'}",
                (sign * 4.95, canopy_y - canopy_h * 0.5 - 0.015, canopy_z),
                (0.18, 0.03, canopy_d - 0.36),
                bevel_width=0.006,
                segments=1,
                mat=m_plaster,
            )
        )
    emissive_parts.append(
        cu.add_beveled_box(
            "canopy_soffit_cove",
            (0.0, canopy_y - canopy_h * 0.5 - 0.009, canopy_z + 0.45),
            (14.4, 0.018, 0.08),
            bevel_width=0.002,
            segments=1,
            mat=m_emissive,
        )
    )

    arch_obj = cu.join_objects(arch_parts, "MuseumExterior_Architecture")
    emissive_obj = cu.join_objects(emissive_parts, "MuseumExterior_Emissive")
    cu.apply_world_box_uv(emissive_obj, uv_name="UVMap_Tile", tile_meters=2.0)

    tmp_dir = os.path.join(SCRIPT_DIR, "tmp")
    cu.bake_ao_to_mesh(
        arch_obj,
        ao_name="museum_exterior_ao",
        resolution=1024,
        samples=40,
        tile_meters=2.0,
        tmp_dir=tmp_dir,
        hide_during_bake=[emissive_obj],
    )

    cu.export_glb(output_path)


if __name__ == "__main__":
    build_museum_exterior(cu.parse_output_arg("museum-exterior.glb"))
