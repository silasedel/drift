# [f1] source prep for the 2011 Formula 1 car: rb7.glb -> rb7_uv0.blend for prep.py (tools/cars/cfg/f1.json)
#   blender -b --disable-autoexec --factory-startup -P f1_src.py -- <rb7.glb> <out.blend> [clean/f1_body_class.png]
# Every mesh in the archive's GLB carries four or five UV sets and the textures use the first; prep.py joins the parts
# (Blender merges UV sets by name and the importer's names collide across meshes), so the body came out sampling the
# livery atlas through the wrong set. Keep only TEXCOORD_0 on every mesh. The team-named steering-wheel material is
# renamed (it only names a texture; nothing visible).
import bpy, sys
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
n = 0
for me in {o.data for o in bpy.context.scene.objects if o.type == 'MESH'}:
    while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[len(me.uv_layers) - 1]); n += 1
for m in bpy.data.materials:
    if 'redbull' in m.name.lower(): m.name = 'steeringwheel'
# body faces that sit on bare carbon or on a metal part of the livery atlas (f1_livery.py's class map, sampled at each face's
# UV centre) get their own materials, so they render as clear-coated carbon / metal instead of taking the paint color
if len(a) > 2:
    import numpy as np
    cim = bpy.data.images.load(a[2]); W_, H_ = cim.size; cp = np.empty(W_ * H_ * 4, np.float32); cim.pixels.foreach_get(cp)
    cls = np.rint(cp.reshape(H_, W_, 4)[:, :, 0] * 255 / 100).astype(np.int32)        # Blender rows are bottom-up, like UV v
    extra = {}
    def mat_for(base, tag):
        k = (base.name, tag)
        if k not in extra: extra[k] = base.copy(); extra[k].name = tag + '_body'
        return extra[k]
    counts = [0, 0, 0]
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
        me = o.data
        if not any(m and m.name in ('body', 'body_0') for m in me.materials): continue
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        for p in me.polygons:
            m = me.materials[p.material_index]
            if not m or m.name not in ('body', 'body_0'): continue
            c = uv[list(p.loop_indices)].mean(0) % 1.0
            k = int(cls[min(H_ - 1, int(c[1] * H_)), min(W_ - 1, int(c[0] * W_))]); counts[k] += 1
            if k == 0: continue
            nm = mat_for(m, 'carbon' if k == 1 else 'metal')
            if nm.name not in [x.name for x in me.materials if x]: me.materials.append(nm)
            p.material_index = [x.name if x else '' for x in me.materials].index(nm.name)
    print('[f1_src] body faces paint / carbon / metal', counts)
for im in bpy.data.images: im.pack() if not im.packed_file else None
print('[f1_src] removed uv sets', n)
bpy.ops.wm.save_as_mainfile(filepath=a[1], compress=True)
