# [garage] covered_scan repair (run after garage_props.py builds covered_scan.glb). The scan only caught one side of the car
# well: its +x side (the one the garage camera faces) had a hole from the roofline to the sill and blobs of scan junk. This
# keeps the good -x half, mirrors it across the centre line (seam welded), closes the small holes that are left (never the
# open hem at the floor), and makes every face point outward. The photo texture is dropped (garage.js gives it one fabric color).
#   Blender -b --factory-startup -P tools/env/scripts/garage_cover_fix.py -- in.glb out.glb
import bpy, bmesh, sys, mathutils
argv = sys.argv[sys.argv.index('--') + 1:]; src, dst = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = ob.data
bm = bmesh.new(); bm.from_mesh(me)
def stats(tag):
    bnd = [e for e in bm.edges if e.is_boundary]
    hi = [e for e in bnd if min(v.co.z for v in e.verts) > 0.06]
    print(tag, 'verts', len(bm.verts), 'faces', len(bm.faces), 'boundary', len(bnd), 'above floor', len(hi),
          'near seam', len([e for e in hi if abs(sum(v.co.x for v in e.verts) / 2) < 0.12]), 'nonmanifold', len([e for e in bm.edges if not e.is_manifold and not e.is_boundary]))
stats('in')
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
# keep the good (-x) half: cut at x = 0 and drop everything on +x
geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_outer=True, clear_inner=False, dist=1e-5)
# loose scan junk: keep only the big connected pieces
bm.verts.ensure_lookup_table(); seen = set(); parts = []
for f in bm.faces:
    if f in seen: continue
    st = [f]; comp = []; seen.add(f)
    while st:
        g = st.pop(); comp.append(g)
        for e in g.edges:
            for h in e.link_faces:
                if h not in seen: seen.add(h); st.append(h)
    parts.append(comp)
parts.sort(key=lambda c: -sum(x.calc_area() for x in c)); print('parts', [round(sum(x.calc_area() for x in c), 3) for c in parts[:6]], len(parts))
kill = [f for c in parts[1:] if sum(x.calc_area() for x in c) < 0.05 for f in c]
bmesh.ops.delete(bm, geom=kill, context='FACES')
stats('half')
bm.to_mesh(me); bm.free()
# mirror the half across x = 0 (seam welded), then close the scan's holes (not the open hem at the floor)
mod = ob.modifiers.new('m', 'MIRROR'); mod.use_axis[0] = True; mod.use_clip = True; mod.use_mirror_merge = True; mod.merge_threshold = 0.004
bpy.ops.object.modifier_apply(modifier='m')
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
stats('mirrored')
for it in range(3):
    loops = []
    bnd = set(e for e in bm.edges if e.is_boundary)
    # holes = boundary loops that do not touch the floor
    vis = set()
    for e in list(bnd):
        if e in vis: continue
        comp = []; st = [e]; vis.add(e)
        while st:
            x = st.pop(); comp.append(x)
            for v in x.verts:
                for y in v.link_edges:
                    if y in bnd and y not in vis: vis.add(y); st.append(y)
        if min(v.co.z for x in comp for v in x.verts) > 0.06: loops.append(comp)
    if not loops: break
    print('holes', len(loops), [len(l) for l in loops][:12])
    for l in loops:
        try: bmesh.ops.holes_fill(bm, edges=l, sides=0)
        except Exception as ex: print('fill', ex)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
stats('filled')
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
# outward check: face normal vs direction from the car's centre line
bad = 0; tot = 0
for f in bm.faces:
    c = f.calc_center_median(); ref = mathutils.Vector((0, max(-1.6, min(1.6, c.y)), max(0.3, min(0.7, c.z)))); d = (c - ref)
    a = f.calc_area(); tot += a
    if d.length > 1e-6 and f.normal.dot(d.normalized()) < -0.2: bad += a
print('inward area %', round(100 * bad / tot, 2))
if bad / tot > 0.5:
    bmesh.ops.reverse_faces(bm, faces=bm.faces); print('flipped all')
bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth = True
try: me.set_sharp_from_angle(angle=3.14159)
except Exception: pass
if me.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
for m in me.materials:   # no photo texture: garage.js shades it as one charcoal fabric
    if m and m.use_nodes:
        for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']: m.node_tree.nodes.remove(n)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_yup=True, export_apply=True, export_image_format='AUTO', export_normals=True, export_texcoords=True, export_materials='EXPORT', export_extras=False)
print('RESULT ok')
