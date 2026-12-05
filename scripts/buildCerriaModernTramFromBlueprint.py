#!/usr/bin/env python3
"""
Builds a high-detail, 1:1 blueprint-textured, ultra-low-drawcall Modern Urban Street Tram
(100% Low-Floor LRV — NO pantograph) in Blender 5.4 matching Cerria's `CITY_TRAM_SPEC`:
  - 2 articulated car modules (`TramCar_Front` & `TramCar_Rear`), each 10.50m x 4.10m x 5.25m
  - Smooth compound-curved aerodynamic cab nose/tail & tumblehome panoramic shell
  - 3D sculpted integrated rearview electronic camera pods, front windshield wiper,
    low-profile rooftop HVAC fairings (NO pantograph), flush low-floor bogie trucks & rail wheels
  - 1:1 PBR BaseColor + Metallic/Roughness + Emissive atlas baked directly from the
    uploaded Front, Rear, Left Side, and Right Side LRV elevation blueprint
  - Only 2-3 drawcalls per car (Draco + WebP compressed GLB)

Cerria Tram Coordinate Convention (glTF Y-up -> Three.js):
  - Forward along +X (Blender +X -> glTF +X)
  - Up along +Y in glTF (Blender +Z -> glTF +Y), rail top at Y = 0
  - Lateral along Z in glTF (Blender -Y -> glTF +Z)
"""

import argparse
import math
import os
import sys
import bpy
import bmesh
import mathutils
import numpy as np


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    p = argparse.ArgumentParser()
    p.add_argument("--blueprint", required=True)
    p.add_argument("--out-glb", required=True)
    p.add_argument("--render-dir", required=True)
    return p.parse_args(argv)


# Exact Cerria `CITY_TRAM_SPEC` dimensions (meters)
CAR_LEN = 10.50
CAR_WID = 4.10
CAR_HEIGHT = 5.25
JOINT_LEN = 1.50
BASE_BOT_Z = 0.24   # Low-floor skirt bottom clearance above rail head (z=0)
ROOF_TOP_Z = 5.02   # Main aerodynamic roof crown (HVAC fairing reaches 5.24m)


# ==============================================================================
# NUMPY IMAGE EXTRACTION & 1:1 BLUEPRINT TEXTURE ATLAS BUILDER
# ==============================================================================
def load_image_rgb(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size[0], img.size[1]
    arr = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1, :, :3].copy()
    bpy.data.images.remove(img)
    return arr


def resize_bilinear(arr, out_h, out_w):
    in_h, in_w = arr.shape[:2]
    ys = np.linspace(0, in_h - 1, out_h)
    xs = np.linspace(0, in_w - 1, out_w)
    y0 = np.floor(ys).astype(np.int32)
    x0 = np.floor(xs).astype(np.int32)
    y1 = np.minimum(y0 + 1, in_h - 1)
    x1 = np.minimum(x0 + 1, in_w - 1)
    wy = (ys - y0)[:, None, None]
    wx = (xs - x0)[None, :, None]
    top = arr[y0[:, None], x0[None, :]] * (1 - wx) + arr[y0[:, None], x1[None, :]] * wx
    bot = arr[y1[:, None], x0[None, :]] * (1 - wx) + arr[y1[:, None], x1[None, :]] * wx
    return top * (1 - wy) + bot * wy


def morph_erode(mask, radius):
    out = mask.copy()
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if dx == 0 and dy == 0 or dx * dx + dy * dy > radius * radius + 1:
                continue
            s = np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
            if dy > 0: s[:dy, :] = False
            elif dy < 0: s[dy:, :] = False
            if dx > 0: s[:, :dx] = False
            elif dx < 0: s[:, dx:] = False
            out &= s
    return out


def morph_dilate(mask, radius):
    out = mask.copy()
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if dx == 0 and dy == 0 or dx * dx + dy * dy > radius * radius + 1:
                continue
            s = np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
            if dy > 0: s[:dy, :] = False
            elif dy < 0: s[dy:, :] = False
            if dx > 0: s[:, :dx] = False
            elif dx < 0: s[:, dx:] = False
            out |= s
    return out


def keep_largest_cc(mask):
    h, w = mask.shape
    vis = np.zeros_like(mask, dtype=bool)
    best = None
    best_n = 0
    for y in range(h):
        for x in np.flatnonzero(mask[y] & ~vis[y]):
            if vis[y, x]:
                continue
            stack = [(int(y), int(x))]
            vis[y, x] = True
            pts = []
            while stack:
                cy, cx = stack.pop()
                pts.append((cy, cx))
                if cy > 0 and mask[cy - 1, cx] and not vis[cy - 1, cx]:
                    vis[cy - 1, cx] = True; stack.append((cy - 1, cx))
                if cy + 1 < h and mask[cy + 1, cx] and not vis[cy + 1, cx]:
                    vis[cy + 1, cx] = True; stack.append((cy + 1, cx))
                if cx > 0 and mask[cy, cx - 1] and not vis[cy, cx - 1]:
                    vis[cy, cx - 1] = True; stack.append((cy, cx - 1))
                if cx + 1 < w and mask[cy, cx + 1] and not vis[cy, cx + 1]:
                    vis[cy, cx + 1] = True; stack.append((cy, cx + 1))
            if len(pts) > best_n:
                best_n = len(pts); best = pts
    out = np.zeros_like(mask, dtype=bool)
    if best:
        out[[p[0] for p in best], [p[1] for p in best]] = True
    return out


def box_blur_2d(arr, passes=3):
    """Fast pure-NumPy 3x3 separable box blur for smooth anti-aliased roughness/metallic masks."""
    out = arr.astype(np.float32, copy=True)
    for _ in range(passes):
        p = np.pad(out, ((1, 1), (1, 1)), mode="edge")
        out = (
            p[0:-2, 0:-2] + p[0:-2, 1:-1] + p[0:-2, 2:]
            + p[1:-1, 0:-2] + p[1:-1, 1:-1] + p[1:-1, 2:]
            + p[2:, 0:-2] + p[2:, 1:-1] + p[2:, 2:]
        ) / 9.0
    return out


def clean_paper_and_dilate(rgb, mask, erode_px=4, iters=28):
    """Replaces cream blueprint paper & outer 2D black ink contour with clean outward-dilated pearl/glass colors."""
    out = rgb.copy()
    filled = morph_erode(mask, erode_px)
    if not filled.any():
        filled = mask.copy()
    for _ in range(iters):
        need = ~filled
        if not need.any():
            break
        acc = np.zeros_like(out)
        cnt = np.zeros(mask.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            sf = np.roll(np.roll(filled, dy, axis=0), dx, axis=1)
            sr = np.roll(np.roll(out, dy, axis=0), dx, axis=1)
            if dy > 0: sf[:dy, :] = False
            elif dy < 0: sf[dy:, :] = False
            if dx > 0: sf[:, :dx] = False
            elif dx < 0: sf[:, dx:] = False
            v = need & sf
            acc[v] += sr[v]
            cnt[v] += 1.0
        upd = cnt > 0
        out[upd] = acc[upd] / cnt[upd, None]
        filled[upd] = True
    return out


def extract_clean_elevation(full_rgb, box, is_side=False, trim_top_frac=0.0):
    x0, y0, x1, y1 = box
    sub = full_rgb[y0:y1, x0:x1].copy()
    # Cream paper has warm high R > B and high luminance; LRV tram body is cool pearl-silver/white + charcoal glass!
    r, g, b = sub[:, :, 0], sub[:, :, 1], sub[:, :, 2]
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    warmth = r - b
    # Cream parchment background: warm (R-B > 0.045) & bright (luma > 0.78)
    is_paper = (warmth > 0.045) & (luma > 0.78)
    raw = ~is_paper
    # Remove 1-3px callout leader lines & dimension arrows
    opened = morph_dilate(morph_erode(raw, 4), 4)
    main = keep_largest_cc(opened)
    grown = morph_dilate(main, 2) & raw
    mask = keep_largest_cc(main | grown)

    ys, xs = np.nonzero(mask)
    by0, by1 = int(ys.min()), int(ys.max()) + 1
    bx0, bx1 = int(xs.min()), int(xs.max()) + 1
    crop_rgb = sub[by0:by1, bx0:bx1]
    crop_mask = mask[by0:by1, bx0:bx1]

    # For Front/Rear views, crop out the flat horizontal rail line at the very bottom (bottom ~7% of mask)
    if not is_side:
        ch = crop_rgb.shape[0]
        row_widths = np.sum(crop_mask, axis=1)
        max_w = np.max(row_widths)
        body_rows = np.flatnonzero(row_widths > max_w * 0.52)
        if len(body_rows) > 10:
            y_end = min(ch, int(body_rows[-1]) + 2)
            crop_rgb = crop_rgb[:y_end, :]
            crop_mask = crop_mask[:y_end, :]

    # Trim rooftop HVAC silhouette above rear cab crown so rear forehead stays clean pearl white
    if trim_top_frac > 0.0:
        y_start = int(crop_rgb.shape[0] * trim_top_frac)
        crop_rgb = crop_rgb[y_start:, :]
        crop_mask = crop_mask[y_start:, :]

    # Erode 4px on outer perimeter so 2D black blueprint ink outlines don't bleed onto 3D curved cheeks!
    clean = clean_paper_and_dilate(crop_rgb, crop_mask, erode_px=4, iters=30)
    return clean, crop_mask


def clean_end_fascia(rgb, pearl_col, is_front=True):
    """
    Produces a 100% clean, symmetrical, CAD-grade Front or Rear central fascia texture:
      1. Crops laterally to [14.5%..85.5%] (solid pearl-white A-pillars, zero foreshortened side windows).
      2. Mirrors the callout-free half (left->right on Front, right->left on Rear) while preserving
         the un-mirrored amber LED destination sign text in the upper center!
      3. Cleans the top brow on BOTH front and rear cars to pure pearl_col (eliminating any dark
         grey roof cap on the rear car!) and feathers outer edges softly into pearl_col.
    """
    h, w, _ = rgb.shape
    c0 = int(w * (0.145 if is_front else 0.150))
    c1 = int(w * (0.855 if is_front else 0.850))
    sub = rgb[:, c0:c1, :].copy()
    sh, sw, _ = sub.shape
    mid = sw // 2

    # Preserve original un-mirrored amber LED destination sign text before bilateral symmetry mirror
    led_y0 = int(sh * (0.16 if is_front else 0.12))
    led_y1 = int(sh * (0.34 if is_front else 0.32))
    led_x0 = int(sw * 0.18)
    led_x1 = int(sw * 0.82)
    led_orig = sub[led_y0:led_y1, led_x0:led_x1, :].copy()

    sym = sub.copy()
    if is_front:
        left_half = sub[:, :mid, :]
        sym[:, sw - mid :, :] = left_half[:, ::-1, :]
    else:
        right_half = sub[:, sw - mid :, :]
        sym[:, :mid, :] = right_half[:, ::-1, :]

    sym[led_y0:led_y1, led_x0:led_x1, :] = led_orig

    # On Rear car, clean the dark grey top roof cap (top 14%) cleanly to pure pearl white so no grey helmet appears!
    if not is_front:
        cap_h = max(4, int(sh * 0.13))
        top_a = np.linspace(1.0, 0.0, cap_h)[:, None, None]
        sym[:cap_h, :, :] = sym[:cap_h, :, :] * (1.0 - top_a) + pearl_col * top_a
    else:
        brow_h = max(4, int(sh * 0.09))
        top_a = np.linspace(1.0, 0.0, brow_h)[:, None, None]
        sym[:brow_h, :, :] = sym[:brow_h, :, :] * (1.0 - top_a) + pearl_col * top_a

    # Feather outermost 9% left & right vertical borders to exact pearl_col
    edge_w = max(6, int(sw * 0.095))
    ea_l = np.linspace(1.0, 0.0, edge_w)[None, :, None]
    ea_r = np.linspace(0.0, 1.0, edge_w)[None, :, None]
    sym[:, :edge_w, :] = sym[:, :edge_w, :] * (1.0 - ea_l) + pearl_col * ea_l
    sym[:, -edge_w:, :] = sym[:, -edge_w:, :] * (1.0 - ea_r) + pearl_col * ea_r

    # Feather very bottom 4.5% bumper rim to clean pearl/light-silver
    bot_h = max(4, int(sh * 0.045))
    bot_a = np.linspace(0.0, 1.0, bot_h)[:, None, None]
    sym[-bot_h:, :, :] = sym[-bot_h:, :, :] * (1.0 - bot_a) + (pearl_col * 0.92) * bot_a

    return sym


def build_moncong_wrap_texture(fascia_rgb, pearl_col, zn_bot_saloon=0.355, zn_top_saloon=0.735, out_w=840, out_h=512, is_front=True):
    """
    Composites ONE 100% SEAMLESS continuous wrap-around texture for the ENTIRE 3D curved moncong
    (phi in [-pi/2 .. +pi/2] -> u in [0..1], zn in [0..1] -> v in [0..1]):
      - Outer wings u in [0.00..0.21] & [0.79..1.00]: sleek rounded swept side cab windows
        matched pixel-for-pixel to the saloon's exact (zn_bot_saloon..zn_top_saloon) black band!
      - Clean sculpted pure-white A-pillars at u in [0.21..0.25] & [0.75..0.79]
      - Center panoramic visor u in [0.215..0.785]: 1:1 blueprint Front/Rear fascia softly alpha-blended
        onto the uniform showroom-white moncong body!
    """
    canvas = np.full((out_h, out_w, 3), pearl_col, dtype=np.float32)

    uu = np.linspace(0.0, 1.0, out_w)[None, :]
    zz = np.linspace(1.0, 0.0, out_h)[:, None]  # top row = zn=1.0, bottom row = zn=0.0

    # Subtle clean dark under-skirt edge at very bottom
    skirt_shade = np.where(zz < 0.040, 0.30 + (zz / 0.040) * 0.68, 1.0)
    canvas *= skirt_shade[:, :, None]

    # 1. SLEEK ROUNDED SWEPT SIDE CAB WINDOWS (0-pixel step with saloon door band + generous smooth automotive fillet!)
    #    Matches real Utsunomiya HU300 & LRV blueprint:
    #    - At d_side = 0 (saloon edge): spans EXACTLY [zn_bot_saloon .. zn_top_saloon] with horizontal tangents!
    #    - Sweeps forward smoothly to win_w = 0.195 with a curved descending top brow, taut slightly-rising lower sill,
    #      and a large smooth rounded front nose corner (ZERO saggy belly, ZERO sharp 90-deg corner point!).
    d_side = np.minimum(uu, 1.0 - uu)
    win_w = 0.195
    xw = d_side / win_w  # 0 at saloon seam -> 1 at front edge of side cab window
    win_h = max(0.18, zn_top_saloon - zn_bot_saloon)
    # Normalized vertical coordinate yw in [0..1] across the saloon band height
    yw = (zz - zn_bot_saloon) / win_h

    # Construct a C2-smooth rounded swept teardrop SDF in (xw, yw) space:
    # - Horizontal tangent at top-left (0, 1) and bottom-left (0, 0) so it flows seamlessly out of the saloon band!
    # - Smooth rounded front-bottom nose curve around (xw=0.86, yw=0.22) with zero sharp corner!
    # Transform yw slightly upward as xw increases so the lower sill sweeps gracefully upward like a modern LRV!
    sill_lift = 0.14 * (np.clip(xw, 0.0, 1.2) ** 1.75)
    y_shifted = (yw - sill_lift) / np.maximum(0.25, 1.0 - sill_lift)
    # Smooth rounded super-ellipse centered at (cx=0.0, cy=0.28) with upper arch radius 0.72 & lower belly radius 0.28:
    # At xw=0: upper arch hits y_shifted=1.0 (exact zn_top_saloon!) and lower curve hits y_shifted=0.0 (exact zn_bot_saloon!)
    # For xw>0: top & bottom curves smoothly converge to a ROUNDED vertical-tangent front nose at (xw=1.0, y_shifted=0.28)!
    cy_n = 0.28
    dy_n = np.where(y_shifted >= cy_n, (y_shifted - cy_n) / (1.0 - cy_n), (cy_n - y_shifted) / cy_n)
    # Exponent 2.35 gives sleek automotive straighter top/bottom run + silky-smooth rounded nose fillet (ZERO point!)
    sdf_val = (np.clip(xw, 0.0, 2.0) ** 2.35) + (np.clip(dy_n, 0.0, 2.0) ** 2.35)

    in_mask = (sdf_val <= 1.00) & (d_side <= win_w)
    in_glass = (sdf_val <= 0.80) & (d_side <= win_w - 0.014)

    mask_alpha = box_blur_2d(in_mask.astype(np.float32), passes=2)
    glass_alpha = box_blur_2d(in_glass.astype(np.float32), passes=2)

    # Rich glossy piano-black frit frame + mirror-clean deep jet-black tinted glass (ZERO olive/grey dust!)
    frit_col = np.array([0.040, 0.050, 0.070], dtype=np.float32)
    glass_grad = np.clip((zz - zn_bot_saloon) / win_h, 0.0, 1.0)
    diag_band = np.exp(-(((d_side * 5.2 - (zz - 0.44)) / 0.085) ** 2)) * 0.13
    glass_col = np.stack([
        0.042 + 0.036 * glass_grad + diag_band * 0.85,
        0.058 + 0.050 * glass_grad + diag_band * 0.92,
        0.090 + 0.070 * glass_grad + diag_band * 1.00,
    ], axis=-1).astype(np.float32)

    canvas = canvas * (1.0 - mask_alpha[:, :, None]) + frit_col * mask_alpha[:, :, None]
    canvas = canvas * (1.0 - glass_alpha[:, :, None]) + glass_col * glass_alpha[:, :, None]

    # Subtle crisp cool-silver lower body crease line continuing smoothly from the saloon skirt
    crease_y = 0.165 + 0.010 * np.clip(xw, 0.0, 1.0)
    in_crease = (d_side <= 0.15) & (np.abs(zz - crease_y) < 0.0038)
    canvas[in_crease] *= 0.88

    # 2. COMPOSITE 1:1 BLUEPRINT FRONT / REAR PANORAMIC FASCIA SEAMLESSLY IN THE CENTER [u = 0.215 .. 0.785]!
    #    Notice the wide clean pearl-white A-pillar buffer between side cab glass (u=0.174) and fascia glass (~u=0.25)!
    fx0 = int(out_w * 0.215)
    fx1 = int(out_w * 0.785)
    fw = fx1 - fx0
    # Place fascia from zn=0.025 (bottom bumper) to zn=0.905 (upper forehead below roof crown!)
    # Top 9.5% of moncong (zn=0.905..1.00) stays 100% pure pearl white matching the flat roof seamlessly!
    fy0 = int(out_h * 0.095)
    fy1 = int(out_h * 0.975)
    fh = fy1 - fy0
    fascia_rs = resize_bilinear(fascia_rgb, fh, fw)

    # Smooth elliptical edge alpha so fascia pearl-white merges invisibly into the moncong pearl-white canvas
    fu = np.linspace(-1.0, 1.0, fw)[None, :]
    fv = np.linspace(-1.0, 1.0, fh)[:, None]
    ax_a = np.clip((1.0 - np.abs(fu)) / 0.14, 0.0, 1.0)
    ay_top = np.clip((1.0 + fv) / 0.12, 0.0, 1.0)
    ay_bot = np.clip((1.0 - fv) / 0.08, 0.0, 1.0)
    f_alpha = (ax_a * ay_top * ay_bot).astype(np.float32)[:, :, None]

    canvas[fy0:fy1, fx0:fx1, :] = canvas[fy0:fy1, fx0:fx1, :] * (1.0 - f_alpha) + fascia_rs * f_alpha
    return np.clip(canvas, 0.0, 1.0)


def build_tram_pbr_atlas(blueprint_path):
    """
    Packs a crisp 2048x1024 1:1 PBR atlas directly from the LRV blueprint (NO pantograph!):
      UV Layout (top-down image rows -> glTF V=1 at top, V=0 at bottom):
      - Top-Left     U=[0.00..0.50], V=[0.50..1.00] : Front Car Straight Saloon Side (Double Door + 3 Windows + LED + Front Door)
      - Top-Right    U=[0.50..1.00], V=[0.50..1.00] : Rear Car Straight Saloon Side  (Rear Door + 3 Windows + Double Door)
      - Bottom-Left  U=[0.00..0.41], V=[0.00..0.50] : Seamless Wrap-Around Front Moncong (Side Cab Glass + A-Pillars + Windshield + Headlights)
      - Bottom-Mid   U=[0.41..0.82], V=[0.00..0.50] : Seamless Wrap-Around Rear Moncong  (Side Cab Glass + Pillars + Rear Glass + Taillights)
      - Bottom-Right U=[0.82..1.00], V=[0.00..0.50] : Clean Pearl-Silver Metallic Roof + Subtle Panel Seams
    """
    full_rgb = load_image_rgb(blueprint_path)
    # Pure crisp showroom glossy white (cool balanced — ZERO warm/dusty cream sepia tint!)
    pearl_col = np.array([0.975, 0.986, 1.000], dtype=np.float32)

    # Extract all clean blueprint elevations (pantograph strictly excluded above y=444!)
    front_raw, _ = extract_clean_elevation(full_rgb, (148, 88, 355, 336), is_side=False)
    rear_raw, _ = extract_clean_elevation(full_rgb, (715, 92, 906, 326), is_side=False, trim_top_frac=0.105)
    left_side_rgb, _ = extract_clean_elevation(full_rgb, (72, 444, 954, 598), is_side=True)

    # STRAIGHT SALOON SIDES (strictly excluding the curved nose/tail cab tip! Starts right at the vertical door post!):
    sw = left_side_rgb.shape[1]
    sh = left_side_rgb.shape[0]
    pillar_strip = left_side_rgb[:, int(sw * 0.326) : int(sw * 0.335)].copy()
    pillar_strip[: int(sh * 0.18), :, :] = pearl_col

    front_saloon_part = left_side_rgb[:, int(sw * 0.094) : int(sw * 0.334)].copy()
    mid_door_left = left_side_rgb[:, int(sw * 0.416) : int(sw * 0.478)].copy()
    mid_door_left[: int(sh * 0.16), :, :] = pearl_col
    front_car_side = np.concatenate([front_saloon_part, mid_door_left, pillar_strip], axis=1)
    # Flip horizontally so u=0 is Rear (Articulation Joint, -5.25m) and u=1 is Front Saloon Post (+2.85m)!
    front_car_side_aligned = front_car_side[:, ::-1, :].copy()

    mid_door_right = left_side_rgb[:, int(sw * 0.522) : int(sw * 0.584)].copy()
    mid_door_right[: int(sh * 0.16), :, :] = pearl_col
    rear_saloon_part = left_side_rgb[:, int(sw * 0.666) : int(sw * 0.906)].copy()
    rear_car_side = np.concatenate([pillar_strip, mid_door_right, rear_saloon_part], axis=1)
    # Flip horizontally so u=0 is Rear Saloon Post (-2.85m) and u=1 is Articulation Joint (+5.25m)!
    rear_car_side_aligned = rear_car_side[:, ::-1, :].copy()

    # Clean top 5.5% roof trim, joint corner chamfer, AND erase the half-cut 2D side-mirror bracket above the cab door!
    top_trim = max(2, int(sh * 0.055))
    front_car_side_aligned[:top_trim, :, :] = pearl_col
    rear_car_side_aligned[:top_trim, :, :] = pearl_col
    front_car_side_aligned[: int(sh * 0.18), : int(front_car_side_aligned.shape[1] * 0.08), :] = pearl_col
    rear_car_side_aligned[: int(sh * 0.18), -int(rear_car_side_aligned.shape[1] * 0.08) :, :] = pearl_col
    # Clean above-window white header right at the cab seam (removes half-cut blueprint mirror bracket!)
    front_car_side_aligned[: int(sh * 0.255), -int(front_car_side_aligned.shape[1] * 0.05) :, :] = pearl_col
    rear_car_side_aligned[: int(sh * 0.255), : int(rear_car_side_aligned.shape[1] * 0.05), :] = pearl_col

    # Measure EXACT vertical black window-band bounds at the saloon-to-moncong seam (0-pixel step guarantee!)
    def measure_seam_band(side_arr, col_idx):
        col = side_arr[:, col_idx, :]
        lum = 0.299 * col[:, 0] + 0.587 * col[:, 1] + 0.114 * col[:, 2]
        # Window band lives in middle vertical range [15%..72%] from top (zn in [0.28..0.85])
        y_lo, y_hi = int(sh * 0.15), int(sh * 0.72)
        dark_rows = np.flatnonzero(lum[y_lo:y_hi] < 0.48) + y_lo
        if len(dark_rows) > 8:
            zn_top = 1.0 - (float(dark_rows[0]) / float(sh))
            zn_bot = 1.0 - (float(dark_rows[-1]) / float(sh))
            return zn_bot, zn_top
        return 0.355, 0.735

    f_zbot, f_ztop = measure_seam_band(front_car_side_aligned, -3)
    r_zbot, r_ztop = measure_seam_band(rear_car_side_aligned, 2)

    # Symmetrical callout-free Front & Rear fascias -> seamless full wrap-around moncong textures!
    front_fascia = clean_end_fascia(front_raw, pearl_col, is_front=True)
    rear_fascia = clean_end_fascia(rear_raw, pearl_col, is_front=False)
    front_moncong_wrap = build_moncong_wrap_texture(front_fascia, pearl_col, zn_bot_saloon=f_zbot, zn_top_saloon=f_ztop, out_w=840, out_h=512, is_front=True)
    rear_moncong_wrap = build_moncong_wrap_texture(rear_fascia, pearl_col, zn_bot_saloon=r_zbot, zn_top_saloon=r_ztop, out_w=840, out_h=512, is_front=False)

    # Build 2048 x 1024 atlas
    W, H = 2048, 1024
    half_h = H // 2
    atlas = np.full((H, W, 3), pearl_col, dtype=np.float32)

    # Top-Left: Front Car Saloon Side (u: 0..1024, y: 0..512)
    atlas[0:half_h, 0:1024] = resize_bilinear(front_car_side_aligned, half_h, 1024)
    # Top-Right: Rear Car Saloon Side (u: 1024..2048, y: 0..512)
    atlas[0:half_h, 1024:2048] = resize_bilinear(rear_car_side_aligned, half_h, 1024)

    # Bottom-Left: Seamless Wrap-Around Front Moncong (u: 0..840, y: 512..1024)
    atlas[half_h:H, 0:840] = front_moncong_wrap
    # Bottom-Mid: Seamless Wrap-Around Rear Moncong (u: 840..1680, y: 512..1024)
    atlas[half_h:H, 840:1680] = rear_moncong_wrap

    # Bottom-Right: Clean Pure Showroom Glossy White Roof with Crisp Cool Panel Seams (u: 1680..2048)
    roof_w = W - 1680
    roof_patch = np.full((half_h, roof_w, 3), pearl_col, dtype=np.float32)
    yy = np.linspace(-1.0, 1.0, half_h)[:, None]
    shade = 1.0 - 0.03 * (yy ** 2)
    roof_patch *= shade[:, :, None]
    roof_patch[int(half_h * 0.30) : int(half_h * 0.70), :] *= 0.97
    for frac in (0.20, 0.50, 0.80):
        c = int(roof_w * frac)
        roof_patch[:, max(0, c - 1) : min(roof_w, c + 1)] *= 0.88
    atlas[half_h:H, 1680:W] = roof_patch

    atlas = np.clip(atlas, 0.0, 1.0)

    # Derive Paired Emissive Map FIRST (from original blueprint colors before showroom color-regrade!)
    R, G, B = atlas[:, :, 0], atlas[:, :, 1], atlas[:, :, 2]
    luma = 0.299 * R + 0.587 * G + 0.114 * B
    chroma = np.maximum(np.maximum(R, G), B) - np.minimum(np.minimum(R, G), B)

    emissive = np.zeros_like(atlas)
    # 1. Warm Amber LED destination sign pixels (golden/orange pixels inside dark upper windshield / side sign)
    is_amber_led = (R > 0.45) & (G > 0.28) & ((R - B) > 0.16) & (B < 0.48)
    emissive[is_amber_led] = np.stack([
        np.clip(R[is_amber_led] * 1.45, 0, 1),
        np.clip(G[is_amber_led] * 1.08, 0, 1),
        np.clip(B[is_amber_led] * 0.22, 0, 1),
    ], axis=-1)

    # 2. Rear Swept Crimson Taillights (strictly inside Bottom-Mid Rear Moncong quadrant [840..1680]!)
    rear_zone = np.zeros((H, W), dtype=bool)
    rear_zone[half_h + int(half_h * 0.52) : H - int(half_h * 0.12), 840:1680] = True
    is_taillight = rear_zone & (R > 0.40) & ((R - G) > 0.15) & ((R - B) > 0.15)
    emissive[is_taillight] = np.stack([
        np.full(np.sum(is_taillight), 1.0, dtype=np.float32),
        np.full(np.sum(is_taillight), 0.12, dtype=np.float32),
        np.full(np.sum(is_taillight), 0.08, dtype=np.float32),
    ], axis=-1)

    # 3. Front Swept LED Teardrop Headlights (strictly inside the bright white lens bulbs inside [0..840]!)
    yy_grid, xx_grid = np.mgrid[0:H, 0:W]
    hl_cy = half_h + int(half_h * 0.695)
    hl_l = (((xx_grid - 265.0) / 48.0) ** 2 + ((yy_grid - hl_cy) / 42.0) ** 2) <= 1.0
    hl_r = (((xx_grid - 575.0) / 48.0) ** 2 + ((yy_grid - hl_cy) / 42.0) ** 2) <= 1.0
    is_headlight = (hl_l | hl_r) & (luma > 0.88)
    emissive[is_headlight] = np.stack([
        np.full(np.sum(is_headlight), 0.92, dtype=np.float32),
        np.full(np.sum(is_headlight), 0.97, dtype=np.float32),
        np.full(np.sum(is_headlight), 1.00, dtype=np.float32),
    ], axis=-1)

    # ==========================================================================
    # SHOWROOM GLOSSY FINISH REGRADE:
    #   - Eliminates 100% of dusty cream/sepia blueprint paper tint & olive glass grain!
    #   - White Paint -> Pure crisp showroom white (#f9fbff .. #ffffff)
    #   - Windows & Panoramic Glazing -> Clean deep glossy piano-black (#080d16 .. #131e2e)
    #     with subtle crisp diagonal showroom glass reflection streaks!
    #   - Preserves Amber LED signs, Crimson Taillights, Headlights, and Front Silver Chin!
    # ==========================================================================
    keep_accent = morph_dilate(is_amber_led | is_taillight | is_headlight, 2)

    # Smooth continuous classification between Glossy Jet-Black Glass (luma < 0.50) and Pure Showroom White Paint (luma >= 0.64)
    # Zero hard rectangular overrides -> buttery-smooth automotive transition across windshield, silver chin, and bumper!
    white_t = np.clip((luma - 0.50) / 0.16, 0.0, 1.0)
    # Clean showroom pure white target (lifting dusty 0.66..0.90 blueprint whites to 0.94..1.00 cool white!)
    white_lum = 0.92 + 0.08 * np.clip((luma - 0.50) / 0.44, 0.0, 1.0)
    clean_white = np.stack([
        white_lum * 0.985,
        white_lum * 0.993,
        np.minimum(1.0, white_lum * 1.005),
    ], axis=-1).astype(np.float32)

    # Clean deep glossy piano-black glass target (replacing dusty olive-grey watercolor glass!)
    u_norm = xx_grid / float(W)
    v_norm = yy_grid / float(H)
    sheen = (
        np.exp(-(((np.mod(u_norm * 5.5 + v_norm * 1.8, 1.0) - 0.35) / 0.075) ** 2)) * 0.085
        + np.exp(-(((np.mod(u_norm * 5.5 + v_norm * 1.8, 1.0) - 0.49) / 0.032) ** 2)) * 0.060
    ).astype(np.float32)
    pane_mask = np.clip((luma - 0.15) / 0.14, 0.0, 1.0).astype(np.float32)
    glass_base_l = 0.035 + 0.055 * np.clip((luma - 0.14) / 0.36, 0.0, 1.0)
    clean_glass = np.stack([
        glass_base_l * 0.88 + sheen * pane_mask * 0.85,
        glass_base_l * 1.02 + sheen * pane_mask * 0.93,
        glass_base_l * 1.32 + sheen * pane_mask * 1.05,
    ], axis=-1).astype(np.float32)

    regraded = clean_glass * (1.0 - white_t[:, :, None]) + clean_white * white_t[:, :, None]

    # Keep vivid emissive accents (amber LED signs, crimson taillights, diamond-white headlights) crisp & punchy
    regraded[keep_accent] = atlas[keep_accent]
    # Keep roof quadrant pure clean white
    regraded[half_h:H, 1680:W] = roof_patch
    atlas = np.clip(regraded, 0.0, 1.0)

    # Smooth Anti-Aliased Glossy ORM (Mirror piano-black glass rough=0.05, Wet showroom white clearcoat rough=0.14!)
    paint_t = np.clip((luma - 0.50) / 0.16, 0.0, 1.0).astype(np.float32)
    roughness = (0.05 * (1.0 - paint_t) + 0.14 * paint_t).astype(np.float32)
    metallic = (0.18 * (1.0 - paint_t) + 0.08 * paint_t).astype(np.float32)
    roughness = box_blur_2d(roughness, passes=3)
    metallic = box_blur_2d(metallic, passes=3)
    roughness[half_h:H, 1680:W] = 0.14
    metallic[half_h:H, 1680:W] = 0.08
    orm = np.stack([np.ones_like(roughness), roughness, metallic], axis=-1)

    def make_bl_img(name, rgb_topdown, colorspace="sRGB"):
        old = bpy.data.images.get(name)
        if old:
            bpy.data.images.remove(old)
        img = bpy.data.images.new(name, width=W, height=H, alpha=False)
        img.colorspace_settings.name = colorspace
        rgba = np.ones((H, W, 4), dtype=np.float32)
        rgba[:, :, :3] = rgb_topdown[::-1, :, :]
        img.pixels.foreach_set(rgba.ravel())
        img.pack()
        return img

    img_col = make_bl_img("Tex_CityTramLRV_BaseColor", atlas, "sRGB")
    img_orm = make_bl_img("Tex_CityTramLRV_ORM", orm, "Non-Color")
    img_em = make_bl_img("Tex_CityTramLRV_Emissive", emissive, "sRGB")

    mat = bpy.data.materials.new(name="Mat_CityTramLRV_Body")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    n_col = nt.nodes.new("ShaderNodeTexImage")
    n_col.image = img_col
    nt.links.new(n_col.outputs["Color"], bsdf.inputs["Base Color"])

    n_orm = nt.nodes.new("ShaderNodeTexImage")
    n_orm.image = img_orm
    n_sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(n_orm.outputs["Color"], n_sep.inputs["Color"])
    nt.links.new(n_sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(n_sep.outputs["Blue"], bsdf.inputs["Metallic"])

    n_em = nt.nodes.new("ShaderNodeTexImage")
    n_em.image = img_em
    if "Emission Color" in bsdf.inputs:
        nt.links.new(n_em.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 2.8

    return mat


def make_simple_pbr(name, color, metallic=0.45, roughness=0.42):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return m


# ==============================================================================
# COMPOUND-CURVED AERODYNAMIC LRV CAR SHELL (True Horizontal-Waterline U-Arch Moncong!)
# ==============================================================================
# Right-half vertical cross-section profile (zn in [0..1], lat_w in [0..1]) from low-floor
# skirt bottom (z=0.24m) up to smooth aerodynamic roof crown (z=5.02m) — 16 smooth waterlines!
WATERLINE_PROFILE = [
    (0.000, 0.740),
    (0.028, 0.900),
    (0.075, 0.962),
    (0.145, 0.992),
    (0.225, 1.000),
    (0.320, 1.000),
    (0.425, 0.994),
    (0.535, 0.980),
    (0.645, 0.956),
    (0.745, 0.918),
    (0.830, 0.862),
    (0.895, 0.785),
    (0.945, 0.665),
    (0.978, 0.485),
    (0.994, 0.250),
    (1.000, 0.000),
]

CAB_START_X = 2.85  # Exact vertical pillar immediately ahead of the front/rear single passenger door!


def eval_nose_curves(zn):
    """
    Returns (x_base, x_nose, lat_w) at normalized height zn in [0..1] for the horizontal-waterline U-arch moncong:
      - x_base == CAB_START_X (strictly vertical join at 2.85m -> ZERO tilted mesh crease or lip!)
      - x_nose(zn): Smooth convex elliptical bullet-tram silhouette (4.91m tucked chin -> 5.25m apex -> 2.85m roof!)
    """
    lat_w = 0.0
    for i in range(len(WATERLINE_PROFILE) - 1):
        z0, w0 = WATERLINE_PROFILE[i]
        z1, w1 = WATERLINE_PROFILE[i + 1]
        if z0 <= zn <= z1:
            f = (zn - z0) / max(1e-6, z1 - z0)
            lat_w = w0 + f * (w1 - w0)
            break

    half_len = CAR_LEN * 0.5  # 5.25m
    apex_zn = 0.145           # Leading aerodynamic bumper apex (~0.93m above rail head)
    if zn < apex_zn:
        u = (apex_zn - zn) / apex_zn
        x_nose = half_len - 0.34 * (u ** 1.85)  # Clean aerodynamic chin tuck under bumper (5.25m -> 4.91m)
    else:
        u = (zn - apex_zn) / (1.0 - apex_zn)
        # True convex elliptical bullet-tram arc: tangent smoothly horizontal into the roof crown (ZERO roof crease!)
        x_nose = CAB_START_X + (half_len - CAB_START_X) * (max(0.0, 1.0 - u) ** 0.60)

    # Strictly vertical join at CAB_START_X = 2.85m -> smooth C1 tangent wrap (+2.40m protruding curved moncong!)
    return CAB_START_X, x_nose, lat_w


def eval_moncong_pt(zn, phi, is_front_car=True):
    """
    Evaluates a point on the curved horizontal-waterline U-arch moncong:
      - zn in [0..1] (height from BASE_BOT_Z to ROOF_TOP_Z)
      - phi in [-pi/2 .. +pi/2] (-pi/2 = right cheek, 0 = front centerline prow, +pi/2 = left cheek)
    """
    half_wid = CAR_WID * 0.5
    sign = 1.0 if is_front_car else -1.0
    x_base, x_nose, lat_w = eval_nose_curves(zn)
    sin_p = math.sin(phi)
    cos_p = max(0.0, math.cos(phi))
    # Smooth C1 superellipse U-arch:
    # At |phi| = pi/2: dy/dphi = 0, dx/dphi != 0 -> tangentially merges into the flat vertical saloon walls (ZERO crease!)
    # At phi = 0: protrudes full +2.40m forward into a sleek curved bullet moncong!
    ax = x_base + (x_nose - x_base) * (cos_p ** 1.04)
    py = math.copysign(abs(sin_p) ** 0.92, sin_p) * half_wid * lat_w
    pz = BASE_BOT_Z + zn * (ROOF_TOP_Z - BASE_BOT_Z)
    return mathutils.Vector((sign * ax, py, pz))


def build_lrv_car_shell(parent, name, is_front_car, body_mat):
    """
    Builds a single smooth watertight compound-curved LRV car monocoque shell (10.50m x 4.10m x 5.02m)
    combining:
      1. Strictly vertical straight passenger saloon (-5.25m .. +2.85m)
      2. Seamlessly welded Horizontal-Waterline U-Arch 3D aerodynamic moncong (+2.85m .. +5.25m)
         mapped onto ONE SINGLE CONTINUOUS WRAP-AROUND TEXTURE (ZERO UV seam anywhere on the nose!)
    Total: 1 single mesh, 1 single material = 1 drawcall per car!
    """
    half_len = CAR_LEN * 0.5   # 5.25 m
    half_wid = CAR_WID * 0.5   # 2.05 m
    saloon_len = CAB_START_X + half_len  # 8.10 m straight saloon length (-5.25 .. +2.85)
    sign = 1.0 if is_front_car else -1.0
    n_z = len(WATERLINE_PROFILE)

    # Full closed perimeter cross-section for the straight saloon
    saloon_prof = []
    for k in range(n_z):
        zn, w = WATERLINE_PROFILE[k]
        saloon_prof.append((-w, zn))
    for k in range(n_z - 2, -1, -1):
        zn, w = WATERLINE_PROFILE[k]
        saloon_prof.append((w, zn))
    n_prof = len(saloon_prof)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    def saloon_side_uv_co(co):
        # Maps straight saloon [-5.25 .. +2.85] (front car) or [-2.85 .. +5.25] (rear car) onto Top-Left/Top-Right!
        if is_front_car:
            u_local = max(0.0, min(1.0, (co.x + half_len) / saloon_len))
        else:
            u_local = max(0.0, min(1.0, (co.x + CAB_START_X) / saloon_len))
        v_local = max(0.0, min(1.0, (co.z - BASE_BOT_Z) / (ROOF_TOP_Z - BASE_BOT_Z)))
        if is_front_car:
            return (0.003 + u_local * 0.494, 0.505 + v_local * 0.490)
        else:
            return (0.503 + u_local * 0.494, 0.505 + v_local * 0.490)

    def moncong_wrap_uv(phi, zn):
        # ONE SINGLE CONTINUOUS UV PROJECTION for the ENTIRE curved 3D moncong (phi in [-pi/2 .. +pi/2])!
        # Zero seam between side cab window, A-pillar, panoramic windshield, headlights/taillights, and bumper!
        u_wrap = max(0.0, min(1.0, (phi / math.pi) + 0.5))
        if not is_front_car:
            u_wrap = 1.0 - u_wrap
        v_local = max(0.0, min(1.0, zn))
        # Atlas Bottom-Left: 0..840 / 2048 = [0.000..0.410]; Bottom-Mid: 840..1680 / 2048 = [0.410..0.820]
        if is_front_car:
            return (0.002 + u_wrap * 0.406, 0.004 + v_local * 0.492)
        else:
            return (0.412 + u_wrap * 0.406, 0.004 + v_local * 0.492)

    def roof_uv_co(co):
        u_local = max(0.0, min(1.0, (co.x + half_len) / CAR_LEN))
        v_lat = max(0.0, min(1.0, (co.y / half_wid) * 0.5 + 0.5))
        return (0.824 + u_local * 0.172, 0.008 + v_lat * 0.484)

    def make_quad(vs, uvs):
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return
        f.smooth = True
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv

    # --------------------------------------------------------------------------
    # PART 1: Strictly Vertical Straight Passenger Saloon (-5.25m .. +2.85m)
    # --------------------------------------------------------------------------
    saloon_axes = list(np.linspace(-half_len, CAB_START_X, 15))
    saloon_rings = []
    for ax in saloon_axes:
        ring = []
        for yn, zn in saloon_prof:
            px = sign * ax
            py = yn * half_wid
            pz = BASE_BOT_Z + zn * (ROOF_TOP_Z - BASE_BOT_Z)
            ring.append(bm.verts.new((px, py, pz)))
        saloon_rings.append(ring)

    for s in range(len(saloon_rings) - 1):
        for p in range(n_prof):
            pn = (p + 1) % n_prof
            v00 = saloon_rings[s][p]
            v10 = saloon_rings[s + 1][p]
            v11 = saloon_rings[s + 1][pn]
            v01 = saloon_rings[s][pn]
            zn_mid = 0.5 * (saloon_prof[p][1] + saloon_prof[pn][1])
            yn_mid = 0.5 * (saloon_prof[p][0] + saloon_prof[pn][0])
            is_roof = (zn_mid > 0.93 and abs(yn_mid) < 0.68)
            is_floor = (p == n_prof - 1)
            uv_fn = roof_uv_co if (is_roof or is_floor) else saloon_side_uv_co
            quad_vs = (v00, v10, v11, v01) if is_front_car else (v00, v01, v11, v10)
            make_quad(quad_vs, [uv_fn(v.co) for v in quad_vs])

    # Cap inner articulation bulkhead (at s=0, ax = -half_len)
    vc_in = bm.verts.new((sign * (-half_len), 0.0, 2.55))
    for p in range(n_prof):
        pn = (p + 1) % n_prof
        va = saloon_rings[0][p]
        vb = saloon_rings[0][pn]
        tri_vs = (vc_in, vb, va) if is_front_car else (vc_in, va, vb)
        try:
            f = bm.faces.new(tri_vs)
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = roof_uv_co(loop.vert.co)
        except ValueError:
            pass

    # --------------------------------------------------------------------------
    # PART 2: SEAMLESS 3D HORIZONTAL-WATERLINE U-ARCH MONCONG (Welded directly onto vertical saloon_rings[-1]!)
    # --------------------------------------------------------------------------
    n_phi = 32  # Ultra-smooth 32 angular segments around the 180-deg moncong arc!
    phis = list(np.linspace(-math.pi * 0.5, math.pi * 0.5, n_phi + 1))

    last_ring = saloon_rings[-1]
    u_grid = []
    for k in range(n_z - 1):
        zn, _ = WATERLINE_PROFILE[k]
        row = []
        v_right_seam = last_ring[k]
        v_left_seam = last_ring[n_prof - 1 - k]
        for j in range(n_phi + 1):
            if j == 0:
                row.append(v_right_seam)
            elif j == n_phi:
                row.append(v_left_seam)
            else:
                row.append(bm.verts.new(eval_moncong_pt(zn, phis[j], is_front_car=is_front_car)))
        u_grid.append(row)

    v_roof_apex = last_ring[n_z - 1]

    # Map EVERY quad of the moncong with ONE SINGLE CONTINUOUS `moncong_wrap_uv` (ZERO UV seams!)
    for k in range(n_z - 2):
        zn0 = WATERLINE_PROFILE[k][0]
        zn1 = WATERLINE_PROFILE[k + 1][0]
        for j in range(n_phi):
            v00 = u_grid[k][j]
            v01 = u_grid[k][j + 1]
            v11 = u_grid[k + 1][j + 1]
            v10 = u_grid[k + 1][j]
            phi0 = phis[j]
            phi1 = phis[j + 1]

            if is_front_car:
                quad_vs = (v00, v01, v11, v10)
                uvs = [moncong_wrap_uv(phi0, zn0), moncong_wrap_uv(phi1, zn0), moncong_wrap_uv(phi1, zn1), moncong_wrap_uv(phi0, zn1)]
            else:
                quad_vs = (v00, v10, v11, v01)
                uvs = [moncong_wrap_uv(phi0, zn0), moncong_wrap_uv(phi0, zn1), moncong_wrap_uv(phi1, zn1), moncong_wrap_uv(phi1, zn0)]
            make_quad(quad_vs, uvs)

    # Close smooth rounded roof crown cap (connecting top waterline k=n_z-2 to welded v_roof_apex)
    zn_top = WATERLINE_PROFILE[n_z - 2][0]
    for j in range(n_phi):
        va = u_grid[n_z - 2][j]
        vb = u_grid[n_z - 2][j + 1]
        tri_vs = (va, vb, v_roof_apex) if is_front_car else (va, v_roof_apex, vb)
        try:
            f = bm.faces.new(tri_vs)
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = roof_uv_co(loop.vert.co)
        except ValueError:
            pass

    # Close bottom under-chin floor panel
    v_floor_mid = bm.verts.new((sign * (CAB_START_X + 0.90), 0.0, BASE_BOT_Z))
    for j in range(n_phi):
        va = u_grid[0][j]
        vb = u_grid[0][j + 1]
        tri_vs = (v_floor_mid, vb, va) if is_front_car else (v_floor_mid, va, vb)
        try:
            f = bm.faces.new(tri_vs)
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = roof_uv_co(loop.vert.co)
        except ValueError:
            pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.data.materials.append(body_mat)
    return obj


# ==============================================================================
# 3D SCULPTED HARDWARE DETAILS (Merged into 1 Mesh per Car = +2 Drawcalls max!)
#   - Low-Profile Rooftop HVAC Fairing (NO Pantograph!)
#   - Integrated Rearview Electronic Camera Pods (Front Car)
#   - 3D Front Windshield Wiper Arm (Front Car)
#   - Recessed Low-Floor Bogie Trucks & Steel Rail Wheels
#   - Coupled-End Articulation Bulkhead Frame
# ==============================================================================
def add_box_to_list(parts, name, size, loc, rot, mat, bevel=0.04):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        b_amt = min(bevel, min(size) * 0.35)
        if b_amt > 1e-4:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b_amt, offset_type="OFFSET", segments=2, profile=0.5, affect="EDGES")
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    parts.append(obj)
    return obj


def add_cyl_to_list(parts, name, radius, depth, loc, rot, mat, segs=20):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    parts.append(obj)
    return obj


def build_lrv_car_hardware(parent, name, is_front_car):
    """Builds all 3D mechanical exterior trim (HVAC, camera pods, wiper, wheels, bogies) joined into 1 mesh."""
    m_pearl = make_simple_pbr("Mat_LRV_HvacPearl", (0.97, 0.985, 1.00), metallic=0.08, roughness=0.14)
    m_dark = make_simple_pbr("Mat_LRV_HardwareDark", (0.06, 0.08, 0.12), metallic=0.22, roughness=0.18)

    parts = []
    # 1. SLEEK LOW-PROFILE ROOFTOP HVAC FAIRING (NO PANTOGRAPH!)
    hvac_x = -0.85 if is_front_car else 0.85
    add_box_to_list(parts, "HVAC_Shroud", (5.40, 2.35, 0.24), (hvac_x, 0.0, 5.10), (0, 0, 0), m_pearl, bevel=0.07)
    add_box_to_list(parts, "HVAC_VentCore", (4.70, 1.85, 0.14), (hvac_x, 0.0, 5.17), (0, 0, 0), m_dark, bevel=0.03)
    # Recessed rooftop AC louver slats
    for dx in (-1.6, -0.8, 0.0, 0.8, 1.6):
        add_box_to_list(parts, f"HVAC_Rib_{dx}", (0.14, 1.80, 0.06), (hvac_x + dx, 0.0, 5.23), (0, 0, 0), m_pearl, bevel=0.015)

    # 2. INTEGRATED REARVIEW ELECTRONIC CAMERA PODS (Front Car upper pearl A-pillars, evaluated on U-arch moncong!)
    if is_front_car:
        for side in (-1.0, 1.0):
            base_pt = eval_moncong_pt(0.73, side * 0.31 * math.pi, is_front_car=True)
            add_box_to_list(parts, f"CamPod_Arm_{side}", (0.34, 0.42, 0.085), (base_pt.x + 0.04, base_pt.y + side * 0.14, base_pt.z - 0.04), (0, 0.12, side * -0.22), m_dark, bevel=0.022)
            add_box_to_list(parts, f"CamPod_Head_{side}", (0.28, 0.16, 0.22), (base_pt.x + 0.10, base_pt.y + side * 0.36, base_pt.z - 0.09), (0, 0.10, 0), m_pearl, bevel=0.045)
            add_box_to_list(parts, f"CamPod_Lens_{side}", (0.08, 0.11, 0.15), (base_pt.x - 0.04, base_pt.y + side * 0.36, base_pt.z - 0.09), (0, 0, 0), m_dark, bevel=0.015)

        # 3. CRISP 3D PANORAMIC WINDSHIELD WIPER (Evaluated directly on `eval_moncong_pt(zn, phi)`!)
        def windshield_pt(zn, phi_rad, offset=0.055):
            pt = eval_moncong_pt(zn, phi_rad, is_front_car=True)
            nx = math.cos(phi_rad)
            ny = math.sin(phi_rad)
            return pt + mathutils.Vector((offset * nx, offset * ny * 0.55, offset * 0.42))

        def add_rod_between(name_rod, p0, p1, thickness):
            mid = (p0 + p1) * 0.5
            vec = p1 - p0
            length = vec.length
            rot = vec.to_track_quat("Z", "X").to_euler()
            add_box_to_list(parts, name_rod, (thickness, thickness * 1.15, length), mid, rot, m_dark, bevel=thickness * 0.22)

        p_pivot = windshield_pt(0.365, 0.025 * math.pi, offset=0.05)
        p_elbow = windshield_pt(0.495, 0.135 * math.pi, offset=0.06)
        p_blade_bot = windshield_pt(0.455, 0.142 * math.pi, offset=0.055)
        p_blade_top = windshield_pt(0.655, 0.150 * math.pi, offset=0.055)
        add_box_to_list(parts, "Wiper_Pivot", (0.09, 0.10, 0.09), p_pivot, (0, 0, 0), m_dark, bevel=0.02)
        add_rod_between("Wiper_Arm", p_pivot, p_elbow, 0.036)
        add_rod_between("Wiper_Blade", p_blade_bot, p_blade_top, 0.032)

    # 4. LOW-FLOOR BOGIE TRUCKS & STEEL RAIL WHEELS (tucked cleanly inside under-skirt)
    for bogie_x in (-2.95, 2.25) if is_front_car else (-2.25, 2.95):
        add_box_to_list(parts, f"BogieFrame_{bogie_x}", (2.20, 2.25, 0.42), (bogie_x, 0.0, 0.40), (0, 0, 0), m_dark, bevel=0.05)
        for axle_dx in (-0.72, 0.72):
            for rail_y in (-0.90, 0.90):
                add_cyl_to_list(
                    parts,
                    f"Wheel_{bogie_x}_{axle_dx}_{rail_y}",
                    0.34,
                    0.18,
                    (bogie_x + axle_dx, rail_y, 0.34),
                    (math.pi / 2, 0, 0),
                    m_dark,
                    segs=18,
                )

    # (Coupled-end articulation bulkhead is already cleanly capped by the car shell at +/-5.25m;
    #  omitting any protruding collar box/drum guarantees ZERO roof-shoulder poke-through!)

    # Join all hardware trim into ONE single mesh object (only 2 drawcalls: pearl + dark hardware!)
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    hw = bpy.context.view_layer.objects.active
    hw.name = name
    hw.data.name = name + "_Mesh"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    hw.parent = parent
    hw.select_set(False)
    return hw


def build_preview_bellows(parent):
    """Temporary studio-preview accordion articulation bellows bridging Car 1 & Car 2 (not exported into car GLB)."""
    m_rib = make_simple_pbr("Mat_PreviewBellows", (0.065, 0.072, 0.085), metallic=0.12, roughness=0.72)
    parts = []
    num_pleats = 7
    for i in range(num_pleats):
        t = (i + 0.5) / num_pleats
        x = -JOINT_LEN * 0.5 + t * JOINT_LEN
        sc = 1.0 if i % 2 == 0 else 0.955
        add_box_to_list(parts, f"Pleat_{i}", (JOINT_LEN / num_pleats * 0.85, CAR_WID * 0.94 * sc, (ROOF_TOP_Z - BASE_BOT_Z) * 0.95 * sc), (x, 0.0, (BASE_BOT_Z + ROOF_TOP_Z) * 0.5), (0, 0, 0), m_rib, bevel=0.18)
    for p in parts:
        p.parent = parent
    return parts


def collect_hierarchy(root):
    out = [root]
    for c in root.children:
        out.extend(collect_hierarchy(c))
    return out


def setup_studio_lighting():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = (
        "AgX"
        if "AgX" in [e.identifier for e in scene.view_settings.bl_rna.properties["view_transform"].enum_items]
        else "Filmic"
    )
    scene.view_settings.exposure = 0.20

    world = bpy.data.worlds.new("TramStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.065, 0.085, 0.125, 1.0)
    bg.inputs["Strength"].default_value = 0.95

    def add_area(name, loc, rot_deg, energy, size, color):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)

    # Studio 3-point automotive lighting rig scaled for 22.5m LRV tram
    add_area("KeySun", (16.0, -20.0, 20.0), (50, 0, 38), 16000, 16.0, (1.0, 0.97, 0.92))
    add_area("CoolFill", (-18.0, -18.0, 14.0), (58, 0, -44), 9500, 18.0, (0.80, 0.90, 1.0))
    add_area("RimBack", (0.0, 22.0, 16.0), (62, 0, 180), 11000, 22.0, (0.90, 0.95, 1.0))
    add_area("FrontGlow", (24.0, 0.0, 7.0), (75, 0, 90), 5500, 12.0, (1.0, 0.99, 0.97))

    # Subtle dark reflective asphalt display plinth with flush tram rails
    m_ground = make_simple_pbr("Mat_StudioRoad", (0.045, 0.052, 0.066), metallic=0.15, roughness=0.45)
    m_rail = make_simple_pbr("Mat_SteelRail", (0.35, 0.38, 0.42), metallic=0.92, roughness=0.22)
    dummy = []
    add_box_to_list(dummy, "StudioPlinth", (34.0, 12.0, 0.20), (0.0, 0.0, -0.10), (0, 0, 0), m_ground, bevel=0.05)
    for ry in (-0.90, 0.90):
        add_box_to_list(dummy, f"Rail_{ry}", (32.0, 0.09, 0.04), (0.0, ry, 0.01), (0, 0, 0), m_rail, bevel=0.005)


def point_camera(cam, eye, target):
    cam.location = eye
    direction = mathutils.Vector(target) - mathutils.Vector(eye)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def main():
    args = parse_args()
    os.makedirs(os.path.dirname(os.path.abspath(args.out_glb)), exist_ok=True)
    os.makedirs(args.render_dir, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    body_mat = build_tram_pbr_atlas(args.blueprint)

    # Create clean 2-car export hierarchy (each centered at local origin 0,0,0 for independent spline articulation!)
    car_front = bpy.data.objects.new("TramCar_Front", None)
    bpy.context.collection.objects.link(car_front)
    build_lrv_car_shell(car_front, "TramCar_Front_Shell", True, body_mat)
    build_lrv_car_hardware(car_front, "TramCar_Front_Hardware", True)

    car_rear = bpy.data.objects.new("TramCar_Rear", None)
    bpy.context.collection.objects.link(car_rear)
    build_lrv_car_shell(car_rear, "TramCar_Rear_Shell", False, body_mat)
    build_lrv_car_hardware(car_rear, "TramCar_Rear_Hardware", False)

    # Export clean GLB containing ONLY `TramCar_Front` and `TramCar_Rear` at local origin (0,0,0)
    bpy.ops.object.select_all(action="DESELECT")
    export_objs = collect_hierarchy(car_front) + collect_hierarchy(car_rear)
    for o in export_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = car_front

    bpy.ops.export_scene.gltf(
        filepath=args.out_glb,
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_normals=True,
        export_texcoords=True,
        export_yup=True,
    )

    tris = 0
    for o in export_objs:
        if o.type == "MESH":
            o.data.calc_loop_triangles()
            tris += len(o.data.loop_triangles)
    size_kb = os.path.getsize(args.out_glb) / 1024.0
    print(f"[TramLRV] Exported {args.out_glb} | {size_kb:.1f} KB | {tris} tris total (2 articulated cars, NO pantograph)")

    # ==========================================================================
    # RENDER 3 CRISP STUDIO PREVIEW ANGLES OF THE ASSEMBLED 2-CAR LRV TRAM
    # ==========================================================================
    setup_studio_lighting()
    # Position Front Car at +6.00m and Rear Car at -6.00m (exact 12.00m `carCenterSpacing`!) + Accordion Bellows at 0
    car_front.location = (6.00, 0.0, 0.0)
    car_rear.location = (-6.00, 0.0, 0.0)
    bellows_root = bpy.data.objects.new("PreviewBellows", None)
    bpy.context.collection.objects.link(bellows_root)
    build_preview_bellows(bellows_root)

    cam_data = bpy.data.cameras.new("TramCam")
    cam = bpy.data.objects.new("TramCam", cam_data)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam

    scene = bpy.context.scene
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    # 1. Hero 3/4 Front Perspective (Full 2-Car Consist on Rails — generous balanced framing)
    cam_data.type = "PERSP"
    cam_data.lens = 42
    point_camera(cam, (22.0, -16.8, 7.6), (0.0, 0.0, 2.35))
    out1 = os.path.join(args.render_dir, "preview_tram_lrv_hero_front.png")
    scene.render.filepath = out1
    bpy.ops.render.render(write_still=True)
    print(f"[TramLRV] Rendered 3/4 Front Hero -> {out1}")

    # 2. Hero 3/4 Rear Perspective (Shows Rear Windshield, Red Taillights & Clean Roof HVAC — NO Pantograph!)
    point_camera(cam, (-22.0, 16.8, 7.6), (0.0, 0.0, 2.35))
    out2 = os.path.join(args.render_dir, "preview_tram_lrv_hero_rear.png")
    scene.render.filepath = out2
    bpy.ops.render.render(write_still=True)
    print(f"[TramLRV] Rendered 3/4 Rear Hero -> {out2}")

    # 3. Crisp Full Side Elevation (Shows exact 1:1 proportions, doors, windows, wheels, NO Pantograph!)
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 26.0
    point_camera(cam, (0.0, -24.0, 2.75), (0.0, 0.0, 2.75))
    out3 = os.path.join(args.render_dir, "preview_tram_lrv_side.png")
    scene.render.filepath = out3
    bpy.ops.render.render(write_still=True)
    print(f"[TramLRV] Rendered Side Elevation -> {out3}")

    # 4. Front Cab 3/4 Moncong Closeup (Same low dramatic angle as reference photo to showcase curved 3D prow!)
    cam_data.type = "PERSP"
    cam_data.lens = 45
    point_camera(cam, (19.6, -6.2, 2.5), (9.2, 0.0, 2.35))
    out4 = os.path.join(args.render_dir, "preview_tram_lrv_front_closeup.png")
    scene.render.filepath = out4
    bpy.ops.render.render(write_still=True)
    print(f"[TramLRV] Rendered Front Cab Closeup -> {out4}")


if __name__ == "__main__":
    main()
