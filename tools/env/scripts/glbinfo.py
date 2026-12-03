import sys, json, struct, os
def info(p):
    with open(p,'rb') as f:
        hdr=f.read(12); magic,ver,length=struct.unpack('<III',hdr)
        clen,ctype=struct.unpack('<II',f.read(8)); j=json.loads(f.read(clen))
    acc=j.get('accessors',[]); tris=0; 
    def nodeinst():
        # count mesh instances via scene traversal
        cnt={}
        nodes=j.get('nodes',[])
        def walk(i):
            n=nodes[i]
            if 'mesh' in n: cnt[n['mesh']]=cnt.get(n['mesh'],0)+1
            for c in n.get('children',[]): walk(c)
        for s in j.get('scenes',[]):
            for r in s.get('nodes',[]): walk(r)
        return cnt
    cnt=nodeinst()
    mn=[1e9]*3; mx=[-1e9]*3
    for mi,m in enumerate(j.get('meshes',[])):
        for pr in m['primitives']:
            if 'indices' in pr: t=acc[pr['indices']]['count']//3
            else: t=acc[pr['attributes']['POSITION']]['count']//3
            tris+=t*cnt.get(mi,0)
    imgs=[(im.get('mimeType','?').split('/')[-1]) for im in j.get('images',[])]
    mats=[(m.get('name','?'), m.get('alphaMode','OPAQUE'), 'DS' if m.get('doubleSided') else '') for m in j.get('materials',[])]
    print(f"{os.path.basename(p):28s} {os.path.getsize(p)/1e6:6.2f}MB tris={tris:7d} meshes={len(j.get('meshes',[]))} nodes={len(j.get('nodes',[]))} mats={len(mats)} imgs={len(imgs)}{set(imgs) if imgs else ''} ext={j.get('extensionsUsed',[])}")
    if '-v' in sys.argv:
        for m in mats: print('    mat',m)
        for n in j.get('nodes',[])[:40]: print('    node',n.get('name'),'mesh' if 'mesh' in n else '', n.get('translation',''), n.get('scale',''))
for p in sys.argv[1:]:
    if p.startswith('-'): continue
    try: info(p)
    except Exception as e: print(p,'ERR',e)
