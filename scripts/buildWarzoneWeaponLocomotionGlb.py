#!/usr/bin/env python3
"""
Builds animation-only `public/assets/warzone-weapon-locomotion-anim.glb`
from the uploaded Mixamo Pistol Handgun Locomotion Pack and Rifle 8-Way Locomotion Pack.

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background \
    --python scripts/buildWarzoneWeaponLocomotionGlb.py -- \
    --pistol-dir /tmp/cerria_inspect_loco/pistol \
    --rifle-dir /tmp/cerria_inspect_loco/rifle \
    --out public/assets/warzone-weapon-locomotion-anim.glb
"""

import argparse
import math
import os
import sys
import bpy
import mathutils

# Exact 22 main body bones matching `public/assets/mixamo-locomotion-anim.glb`
# (Hips keeps translation + rotation; all 21 other main body bones keep rotation only).
KEEP_BONES = {
    "mixamorig:Hips",
    "mixamorig:Spine",
    "mixamorig:Spine1",
    "mixamorig:Spine2",
    "mixamorig:Neck",
    "mixamorig:Head",
    "mixamorig:LeftShoulder",
    "mixamorig:LeftArm",
    "mixamorig:LeftForeArm",
    "mixamorig:LeftHand",
    "mixamorig:RightShoulder",
    "mixamorig:RightArm",
    "mixamorig:RightForeArm",
    "mixamorig:RightHand",
    "mixamorig:LeftUpLeg",
    "mixamorig:LeftLeg",
    "mixamorig:LeftFoot",
    "mixamorig:LeftToeBase",
    "mixamorig:RightUpLeg",
    "mixamorig:RightLeg",
    "mixamorig:RightFoot",
    "mixamorig:RightToeBase",
}

# (source_subpack, fbx_filename, output_clip_name, neutralize_yaw_drift)
CLIP_MANIFEST = [
    # --- Pistol Handgun Locomotion Pack (18 clips) ---
    ("pistol", "pistol idle.fbx", "wz_pistol_idle.001", False),
    ("pistol", "pistol kneeling idle.fbx", "wz_pistol_kneeling_idle.001", False),
    ("pistol", "pistol walk.fbx", "wz_pistol_walk.001", False),
    ("pistol", "pistol run.fbx", "wz_pistol_run.001", False),
    ("pistol", "pistol walk backward.fbx", "wz_pistol_walk_backward.001", False),
    ("pistol", "pistol run backward.fbx", "wz_pistol_run_backward.001", False),
    ("pistol", "pistol strafe.fbx", "wz_pistol_strafe_left.001", False),
    ("pistol", "pistol strafe (2).fbx", "wz_pistol_strafe_right.001", False),
    ("pistol", "pistol walk arc (2).fbx", "wz_pistol_walk_arc_left.001", True),
    ("pistol", "pistol walk arc.fbx", "wz_pistol_walk_arc_right.001", True),
    ("pistol", "pistol run arc (2).fbx", "wz_pistol_run_arc_left.001", True),
    ("pistol", "pistol run arc.fbx", "wz_pistol_run_arc_right.001", True),
    ("pistol", "pistol walk backward arc (2).fbx", "wz_pistol_walk_backward_arc_left.001", True),
    ("pistol", "pistol walk backward arc.fbx", "wz_pistol_walk_backward_arc_right.001", True),
    ("pistol", "pistol run backward arc (2).fbx", "wz_pistol_run_backward_arc_left.001", True),
    ("pistol", "pistol run backward arc.fbx", "wz_pistol_run_backward_arc_right.001", True),
    ("pistol", "pistol jump.fbx", "wz_pistol_jump_idle.001", False),
    ("pistol", "pistol jump (2).fbx", "wz_pistol_jump_run.001", False),

    # --- Rifle 8-Way Locomotion Pack (34 clips) ---
    ("rifle", "idle.fbx", "wz_rifle_idle.001", False),
    ("rifle", "idle aiming.fbx", "wz_rifle_idle_aiming.001", False),
    ("rifle", "walk forward.fbx", "wz_rifle_walk_forward.001", False),
    ("rifle", "walk forward left.fbx", "wz_rifle_walk_forward_left.001", False),
    ("rifle", "walk forward right.fbx", "wz_rifle_walk_forward_right.001", False),
    ("rifle", "walk left.fbx", "wz_rifle_walk_left.001", False),
    ("rifle", "walk right.fbx", "wz_rifle_walk_right.001", False),
    ("rifle", "walk backward.fbx", "wz_rifle_walk_backward.001", False),
    ("rifle", "walk backward left.fbx", "wz_rifle_walk_backward_left.001", False),
    ("rifle", "walk backward right.fbx", "wz_rifle_walk_backward_right.001", False),
    ("rifle", "run forward.fbx", "wz_rifle_run_forward.001", False),
    ("rifle", "run forward left.fbx", "wz_rifle_run_forward_left.001", False),
    ("rifle", "run forward right.fbx", "wz_rifle_run_forward_right.001", False),
    ("rifle", "run left.fbx", "wz_rifle_run_left.001", False),
    ("rifle", "run right.fbx", "wz_rifle_run_right.001", False),
    ("rifle", "run backward.fbx", "wz_rifle_run_backward.001", False),
    ("rifle", "run backward left.fbx", "wz_rifle_run_backward_left.001", False),
    ("rifle", "run backward right.fbx", "wz_rifle_run_backward_right.001", False),
    ("rifle", "sprint forward.fbx", "wz_rifle_sprint_forward.001", False),
    ("rifle", "sprint forward left.fbx", "wz_rifle_sprint_forward_left.001", False),
    ("rifle", "sprint forward right.fbx", "wz_rifle_sprint_forward_right.001", False),
    ("rifle", "sprint left.fbx", "wz_rifle_sprint_left.001", False),
    ("rifle", "sprint right.fbx", "wz_rifle_sprint_right.001", False),
    ("rifle", "sprint backward.fbx", "wz_rifle_sprint_backward.001", False),
    ("rifle", "sprint backward left.fbx", "wz_rifle_sprint_backward_left.001", False),
    ("rifle", "sprint backward right.fbx", "wz_rifle_sprint_backward_right.001", False),
    ("rifle", "turn 90 left.fbx", "wz_rifle_turn_left.001", False),
    ("rifle", "turn 90 right.fbx", "wz_rifle_turn_right.001", False),
    ("rifle", "jump up.fbx", "wz_rifle_jump_up.001", False),
    ("rifle", "jump loop.fbx", "wz_rifle_jump_loop.001", False),
    ("rifle", "jump down.fbx", "wz_rifle_jump_down.001", False),
    ("rifle", "death from the front.fbx", "wz_rifle_death_front.001", False),
    ("rifle", "death from right.fbx", "wz_rifle_death_right.001", False),
    ("rifle", "death from back headshot.fbx", "wz_rifle_death_back_headshot.001", False),
]


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--pistol-dir", required=True)
    parser.add_argument("--rifle-dir", required=True)
    parser.add_argument("--out", required=True)
    return parser.parse_args(argv)


def iter_action_fcurves(action):
    """Compat helper for both Blender 4.x (action.fcurves) and Blender 5.x (slotted channelbags)."""
    if hasattr(action, "fcurves") and action.fcurves is not None:
        return list(action.fcurves)
    curves = []
    for layer in getattr(action, "layers", []):
        for strip in getattr(layer, "strips", []):
            for bag in getattr(strip, "channelbags", []):
                curves.extend(list(bag.fcurves))
    return curves


def remove_fcurve(action, fc):
    if hasattr(action, "fcurves") and action.fcurves is not None:
        action.fcurves.remove(fc)
        return
    for layer in getattr(action, "layers", []):
        for strip in getattr(layer, "strips", []):
            for bag in getattr(strip, "channelbags", []):
                if fc in bag.fcurves:
                    bag.fcurves.remove(fc)
                    return


def main():
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # 1. Import base skeleton from `pistol idle.fbx`
    base_fbx = os.path.join(args.pistol_dir, "pistol idle.fbx")
    bpy.ops.import_scene.fbx(filepath=base_fbx)
    base_arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    base_arm.name = "Armature"

    # Strip all meshes, materials, images, and initial action
    for o in list(bpy.data.objects):
        if o != base_arm:
            bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

    # Measure original rest-pose world Hips Z vs feet Z and bake arm transform (scale=1, rot=0)
    # so the exported GLB skeleton has scale=(1,1,1), rot=(0,0,0), and rest Hips at world Y≈0.526m
    # (100% matching `public/assets/mixamo-locomotion-anim.glb` and `createPelvisRootMixamoRetargetContext`).
    orig_arm_world = base_arm.matrix_world.copy()
    orig_hips_world = orig_arm_world @ base_arm.data.bones["mixamorig:Hips"].head_local
    target_hips_world_z = 0.52604288
    world_shift_z = target_hips_world_z - orig_hips_world.z  # ~ +0.5235m

    # Bake object matrix + vertical ground lift into Edit Mode bones so Armature has identity transform
    bpy.context.view_layer.objects.active = base_arm
    base_arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    lift_mat = mathutils.Matrix.Translation((0.0, 0.0, world_shift_z)) @ orig_arm_world
    for eb in base_arm.data.edit_bones:
        eb.head = lift_mat @ eb.head
        eb.tail = lift_mat @ eb.tail
        # Recompute roll cleanly from transformed bone axes
    # Better: transform each edit bone matrix directly so roll is preserved 100% accurately!
    bpy.ops.object.mode_set(mode="OBJECT")

    # Wait: re-import cleanly and use `transform(lift_mat)` on Armature data, which preserves exact bone rolls!
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=base_fbx)
    base_arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    base_arm.name = "Armature"
    for o in list(bpy.data.objects):
        if o != base_arm:
            bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

    orig_arm_world = base_arm.matrix_world.copy()
    orig_hips_world = orig_arm_world @ base_arm.data.bones["mixamorig:Hips"].head_local
    world_shift_z = target_hips_world_z - orig_hips_world.z
    lift_mat = mathutils.Matrix.Translation((0.0, 0.0, world_shift_z)) @ orig_arm_world
    base_arm.data.transform(lift_mat)
    base_arm.matrix_world = mathutils.Matrix.Identity(4)

    base_hips_rest_world = base_arm.data.bones["mixamorig:Hips"].head_local.copy()
    print(
        f"[WarzoneBuild] Baked base Armature: scale={tuple(round(v,4) for v in base_arm.scale)} "
        f"rot={tuple(round(v,4) for v in base_arm.rotation_euler)} "
        f"rest_Hips={tuple(round(v,4) for v in base_hips_rest_world)}"
    )

    # Ensure animation_data + NLA container exists on base_arm
    if base_arm.animation_data is None:
        base_arm.animation_data_create()

    baked_actions = []

    for subpack, filename, out_name, neutralize_yaw in CLIP_MANIFEST:
        src_dir = args.pistol_dir if subpack == "pistol" else args.rifle_dir
        fbx_path = os.path.join(src_dir, filename)
        if not os.path.exists(fbx_path):
            raise FileNotFoundError(f"Missing FBX: {fbx_path}")

        before_objs = set(bpy.data.objects)
        before_acts = set(bpy.data.actions)
        bpy.ops.import_scene.fbx(filepath=fbx_path)
        new_objs = [o for o in bpy.data.objects if o not in before_objs]
        new_acts = [a for a in bpy.data.actions if a not in before_acts]

        src_arm = next(o for o in new_objs if o.type == "ARMATURE")
        src_act = new_acts[0]
        f0 = int(round(src_act.frame_range[0]))
        f1 = int(round(src_act.frame_range[1]))

        # Sample world-space bone poses from src_arm and bake directly onto base_arm!
        # This guarantees 100% exact scale/roll/orientation parity with base_arm and zero FBX transform artifacts.
        bpy.context.scene.frame_start = f0
        bpy.context.scene.frame_end = f1

        new_act = bpy.data.actions.new(name=out_name)
        base_arm.animation_data.action = new_act

        # Precompute reference Hips horizontal position & initial yaw at frame f0
        bpy.context.scene.frame_set(f0)
        bpy.context.view_layer.update()
        src_hips_pb = src_arm.pose.bones["mixamorig:Hips"]
        hips_world_f0 = src_arm.matrix_world @ src_hips_pb.matrix
        f0_hips_pos = hips_world_f0.to_translation().copy()
        f0_hips_yaw = hips_world_f0.to_euler("XYZ").z

        # For neutralizing arc yaw drift: measure linear yaw progression from f0 to f1
        bpy.context.scene.frame_set(f1)
        bpy.context.view_layer.update()
        hips_world_f1 = src_arm.matrix_world @ src_hips_pb.matrix
        f1_hips_yaw = hips_world_f1.to_euler("XYZ").z
        total_yaw_delta = math.atan2(
            math.sin(f1_hips_yaw - f0_hips_yaw),
            math.cos(f1_hips_yaw - f0_hips_yaw),
        )

        # Sample every 2nd frame (15 fps equivalent on 30 fps Mixamo clips, always including f0 and f1)
        # for compact GLB size while keeping buttery-smooth slerp playback.
        sample_frames = list(range(f0, f1, 2))
        if not sample_frames or sample_frames[-1] != f1:
            sample_frames.append(f1)

        # Ordered bone hierarchy (parents before children)
        ordered_bones = []
        for b in base_arm.data.bones:
            if b.name in KEEP_BONES:
                ordered_bones.append(b.name)

        for frame in sample_frames:
            bpy.context.scene.frame_set(frame)
            bpy.context.view_layer.update()

            # Compute yaw un-twist matrix for arc clips so the character loops in-place without spinning
            if neutralize_yaw and f1 > f0:
                t = (frame - f0) / float(f1 - f0)
                untwist_yaw = -total_yaw_delta * t
                untwist_rot = mathutils.Matrix.Rotation(untwist_yaw, 4, "Z")
            else:
                untwist_rot = mathutils.Matrix.Identity(4)

            # Evaluate each kept bone from root to leaves
            for bname in ordered_bones:
                src_pb = src_arm.pose.bones.get(bname)
                tgt_pb = base_arm.pose.bones.get(bname)
                if not src_pb or not tgt_pb:
                    continue

                # World rotation (pure unit quaternion, stripping 0.01 FBX armature scale!)
                src_world_mat = src_arm.matrix_world @ src_pb.matrix
                pure_rot = src_world_mat.to_quaternion().to_matrix().to_4x4()
                if neutralize_yaw:
                    # Rotate around Hips pivot by untwist_rot
                    src_rot = untwist_rot @ pure_rot
                else:
                    src_rot = pure_rot

                if bname == "mixamorig:Hips":
                    # Lock X/Y horizontal root motion to rest bind X/Y (in-place!), preserve Z vertical bob/jump
                    pos = src_world_mat.to_translation().copy()
                    pos.x = base_hips_rest_world.x
                    pos.y = base_hips_rest_world.y
                    # Apply matrix in armature space (base_arm.matrix_world is Identity)
                    desired_mat = mathutils.Matrix.Translation(pos) @ src_rot
                    tgt_pb.matrix = desired_mat
                    bpy.context.view_layer.update()
                    tgt_pb.keyframe_insert(data_path="location", frame=frame)
                    tgt_pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
                else:
                    # Keep bone head attached to parent (rotation-only tracks!)
                    tgt_pb.location = (0.0, 0.0, 0.0)
                    cur_head = tgt_pb.matrix.to_translation().copy()
                    desired_mat = mathutils.Matrix.Translation(cur_head) @ src_rot
                    tgt_pb.matrix = desired_mat
                    bpy.context.view_layer.update()
                    tgt_pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)

        # Normalize action start frame to 0 so every clip starts cleanly at t = 0.0s
        if f0 != 0:
            for fc in iter_action_fcurves(new_act):
                for kp in fc.keyframe_points:
                    kp.co.x -= f0
                    kp.handle_left.x -= f0
                    kp.handle_right.x -= f0
                fc.update()

        # Verify Hips pose on frame 0 for diagnostics
        if out_name in ("wz_pistol_idle.001", "wz_rifle_run_forward.001"):
            bpy.context.scene.frame_set(0)
            bpy.context.view_layer.update()
            hp = base_arm.pose.bones["mixamorig:Hips"].head
            lf = base_arm.pose.bones["mixamorig:LeftFoot"].head
            rh = base_arm.pose.bones["mixamorig:RightHand"].head
            print(
                f"  Verified {out_name}: Hips={tuple(round(v,3) for v in hp)} "
                f"LeftFoot={tuple(round(v,3) for v in lf)} "
                f"RightHand={tuple(round(v,3) for v in rh)}"
            )

        # Push action onto NLA track so glTF exporter exports all actions
        track = base_arm.animation_data.nla_tracks.new()
        track.name = out_name
        strip = track.strips.new(out_name, 0, new_act)
        strip.name = out_name
        baked_actions.append(out_name)

        # Clean up imported temporary objects & action
        base_arm.animation_data.action = None
        for o in new_objs:
            bpy.data.objects.remove(o, do_unlink=True)
        for a in new_acts:
            if a.name != out_name:
                bpy.data.actions.remove(a)

    # Reset pose to rest pose before export
    for pb in base_arm.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()

    # Select only base_arm and export animation-only GLB
    bpy.ops.object.select_all(action="DESELECT")
    base_arm.select_set(True)
    bpy.context.view_layer.objects.active = base_arm

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=args.out,
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_nla_strips_merged_animation_name="",
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=False,
        export_optimize_animation_keep_anim_object=False,
        export_anim_single_armature=True,
        export_skins=False,
        export_materials="NONE",
        export_cameras=False,
        export_lights=False,
    )
    size_kb = os.path.getsize(args.out) / 1024.0
    print(f"[WarzoneBuild] Exported {len(baked_actions)} clips to {args.out} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
