# [b2] old (6.1) FBX -> .blend with Blender's new wm.fbx_import (the classic importer refuses FBX < 7.1). blender -b -P fbx2blend.py -- <in.fbx> <out.blend>
import bpy,sys
a=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.fbx_import(filepath=a[0])
bpy.ops.wm.save_as_mainfile(filepath=a[1])
