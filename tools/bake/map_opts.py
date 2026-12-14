#!/usr/bin/env python3
# [gi] merge tools/bake/maps.json (defaults + per-map overrides) into <work>/scene.json as "bake"
import json, os, sys
m, work = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(here, 'maps.json')))
o = dict(cfg.get('default', {})); o.update(cfg.get(m, {}))
p = os.path.join(work, 'scene.json'); S = json.load(open(p)); S['bake'] = o; json.dump(S, open(p, 'w'))
print('[gi] options', o)
