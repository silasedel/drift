# Asset pipeline scripts

The Blender / Python scripts that turned the source models and textures into what the game loads.
They are kept for reference: paths inside them point at the folders they were run from, so adjust before reuse.

- `cars/scripts`, `cars/cfg` — car prep (wheel pivots, paint materials, decimation, GLB export) and per-car settings
- `env/scripts` — texture sets (`build_tex.py`, `texlib.py`) and props (`build_props.py`, `gen_props.py`, `prop_specs.py`)
