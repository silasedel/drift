# Build the user's Narrow Italian Cypress for Vineyard Hills: LOD0 (all foliage cards, lighter branch mesh), LOD1 (a third of the
# cards, scaled up to keep the mass; trunk only) and an impostor (albedo + normal renders from 3 sides) for the far band.
import bpy, bmesh, math, mathutils, random, os
S='/private/tmp/claude-501/s/468825780325/scratchpad/cyp/conv/'; OUT='/private/tmp/claude-501/s/468825780325/scratchpad/cyp/out/'; os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=S+'cyp_raw.glb')
src=[x for x in bpy.context.scene.objects if x.type=='MESH'][0]
bpy.context.view_layer.objects.active=src; src.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me=src.data
# one bark material, one leaves material
mats=me.materials; bark=mats[0]; leaves=[m for m in mats if 'sided' in m.name][0]
bark.name='bark'; leaves.name='leaves'
bm=bmesh.new(); bm.from_mesh(me)
li=[i for i,m in enumerate(mats) if m==leaves][0]
for f in bm.faces: f.material_index = 1 if f.material_index==li else 0
bm.to_mesh(me); bm.free()
me.materials[1]=leaves
while len(me.materials)>2: me.materials.pop(index=len(me.materials)-1)
print('REMAP', sum(1 for p in me.polygons if p.material_index==1))
# units: cm -> m, base at y=0 (glTF y-up = Blender z-up)
src.scale=(0.01,0.01,0.01); bpy.ops.object.transform_apply(scale=True)
zmin=min(v.co.z for v in me.vertices); 
for v in me.vertices: v.co.z-=zmin
H=max(v.co.z for v in me.vertices); print('HEIGHT', H)
for n in leaves.node_tree.nodes:
    if n.type=='TEX_IMAGE' and 'Atlas_Tex' in n.image.name:
        b=[x for x in leaves.node_tree.nodes if x.type=='BSDF_PRINCIPLED'][0]; leaves.node_tree.links.new(n.outputs['Alpha'], b.inputs['Alpha'])
leaves.blend_method='CLIP'; leaves.alpha_threshold=0.4
def parts(bm, mi):
    bm.faces.ensure_lookup_table(); seen=set(); out=[]
    for f in bm.faces:
        if f.material_index!=mi or f.index in seen: continue
        st=[f]; seen.add(f.index); P=[]
        while st:
            g=st.pop(); P.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen and h.material_index==mi: seen.add(h.index); st.append(h)
        out.append(P)
    return out
def dup(name):
    o=src.copy(); o.data=src.data.copy(); o.name=name; bpy.context.scene.collection.objects.link(o); return o
def decimate_bark(o, ratio, trunk_only=False):
    bm=bmesh.new(); bm.from_mesh(o.data)
    if trunk_only:
        P=parts(bm,0); P.sort(key=len); kill=set()
        for p in P[:-1]: kill.update(p)
        bmesh.ops.delete(bm, geom=list(kill), context='FACES')
    bm.to_mesh(o.data); bm.free()
    for x in bpy.context.scene.objects: x.select_set(False)
    bpy.context.view_layer.objects.active=o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT')
    o.active_material_index=0; bpy.ops.object.material_slot_select(); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    b=[x for x in bpy.context.selected_objects if x!=o][0]
    m=b.modifiers.new('dec','DECIMATE'); m.ratio=ratio; m.use_collapse_triangulate=True
    bpy.context.view_layer.objects.active=b; bpy.ops.object.modifier_apply(modifier='dec')
    for x in bpy.context.scene.objects: x.select_set(False)
    o.select_set(True); b.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.join()
def thin_cards(o, keep, grow):
    random.seed(7); bm=bmesh.new(); bm.from_mesh(o.data); P=parts(bm,1); kill=set()
    for p in P:
        if random.random()>keep: kill.update(p); continue
        vs={v for f in p for v in f.verts}; c=sum((v.co for v in vs), mathutils.Vector())/len(vs)
        for v in vs: v.co=c+(v.co-c)*grow
    bmesh.ops.delete(bm, geom=list(kill), context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data); bm.free()
def tris(o):
    from collections import Counter; c=Counter(); [c.update({p.material_index: len(p.vertices)-2}) for p in o.data.polygons]; return dict(c), [m.name for m in o.data.materials]
def export(o, fn):
    for x in bpy.context.scene.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.export_scene.gltf(filepath=OUT+fn, use_selection=True, export_format='GLB', export_image_format='NONE', export_apply=True, export_yup=True, export_normals=True, export_tangents=False, export_materials='EXPORT')
print('SRC', tris(src)); l0=dup('cyp_lod0'); decimate_bark(l0, 0.3); print('LOD0 tris', tris(l0))
l1=dup('cyp_lod1'); decimate_bark(l1, 0.25, trunk_only=True); thin_cards(l1, 0.3, 1.55); print('LOD1 tris', tris(l1))
export(l0,'vine_cypress5.glb'); export(l1,'vine_cypress5_lod.glb')
# ---- impostor renders: orthographic, transparent, albedo (DiffCol) and world normals, 3 views 60 deg apart
for x in (l0,l1): x.hide_render=True
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.render.film_transparent=True
sc.cycles.filter_width=0.8
W=(max(abs(v.co.x) for v in me.vertices)*2+0.4, max(abs(v.co.y) for v in me.vertices)*2+0.4); half=max(W)/2
RY=1024; sc.render.resolution_y=RY; sc.render.resolution_x=int(RY*2*half/H/4+1)*4; print('IMP', half, sc.render.resolution_x, RY)
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=H; cam.data.sensor_fit='VERTICAL'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0.0
sc.view_settings.view_transform='Standard'; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
def setmode(mode):
    for m in (bark, leaves):
        nt=m.node_tree; out=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0]; b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
        for n in [n for n in nt.nodes if n.name.startswith('IMP_')]: nt.nodes.remove(n)
        em=nt.nodes.new('ShaderNodeEmission'); em.name='IMP_em'; tr=nt.nodes.new('ShaderNodeBsdfTransparent'); tr.name='IMP_tr'; mx=nt.nodes.new('ShaderNodeMixShader'); mx.name='IMP_mx'
        if mode=='col':
            lk=b.inputs['Base Color'].links
            if lk: nt.links.new(lk[0].from_socket, em.inputs['Color'])
            else: em.inputs['Color'].default_value=b.inputs['Base Color'].default_value
        else:
            g=nt.nodes.new('ShaderNodeNewGeometry'); g.name='IMP_g'; vm=nt.nodes.new('ShaderNodeVectorMath'); vm.name='IMP_vm'; vm.operation='MULTIPLY_ADD'
            vm.inputs[1].default_value=(0.5,0.5,0.5); vm.inputs[2].default_value=(0.5,0.5,0.5); nt.links.new(g.outputs['Normal'], vm.inputs[0]); nt.links.new(vm.outputs[0], em.inputs['Color'])
        al=b.inputs['Alpha'].links
        if al: nt.links.new(al[0].from_socket, mx.inputs[0])
        else: mx.inputs[0].default_value=1.0
        nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs['Surface'])
for k in range(3):
    a=math.radians(60*k); d=mathutils.Vector((math.sin(a), -math.cos(a), 0))
    cam.location=mathutils.Vector((0,0,H/2))-d*40; cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    for mode in ('col','nrm'):
        setmode(mode); sc.render.filepath=OUT+f'imp_{mode}{k}.png'; bpy.ops.render.render(write_still=True)
    print('CAMDIR',k,tuple(round(c,4) for c in d), 'RIGHT', tuple(round(c,4) for c in cam.matrix_world.to_3x3()@mathutils.Vector((1,0,0))))
