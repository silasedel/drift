# [c3] M4 Competition (G82) source step for prep.py: the front wheels are modelled steered 20 deg (tire / rim / disc / cap /
# caliper objects at z-rot 70 / -110 instead of 90 / -90). Each front corner's parts turn together about world Z through that
# corner's tire centre; animation data cleared (the FBX's keys would put them back); saved as a .blend for prep.py.
#   blender -b --disable-autoexec --factory-startup -P pre_m4.py -- <BMW M4 2021 v1.fbx> <out.blend>
import bpy, sys, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=a[0])
sc = bpy.context.scene
for o_ in sc.objects: o_.animation_data_clear()
bpy.context.view_layer.update()
def bbc(o):
    vs = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
    return sum(vs, mathutils.Vector()) / 8
for tire, parts in (('tire07', ['tire07', 'Rim', 'tire06', 'brake disc', 'Brake']), ('tire013', ['tire013', 'Rim002', 'tire012', 'brake disc002', 'Brake002'])):
    c = bbc(sc.objects[tire]); R = mathutils.Matrix.Translation(c) @ mathutils.Matrix.Rotation(math.radians(20), 4, 'Z') @ mathutils.Matrix.Translation(-c)
    for n in parts:
        o = sc.objects[n]; o.matrix_world = R @ o.matrix_world
        print('UNSTEER', n, [round(math.degrees(v), 2) for v in o.rotation_euler])
bpy.ops.wm.save_as_mainfile(filepath=a[1])
