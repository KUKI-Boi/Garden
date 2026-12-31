# Gardener head

The editable head is in `portrait.blend`. The web app loads the exported head and its four maps from `public`. Hair, eyeshine, flower crown, clothing, animation and pose are assembled in Three.js. The Blender project contains the fitted head, eye, brow and lash geometry and the blink and smile shape keys. It can be edited without downloading the original assets.

The base mesh, three adult facial targets, expression targets and fitted system assets are from the MakeHuman Community, released under CC0. Sources are [MakeHuman data](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data), the [system asset pack](https://download.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) and its [license information](https://static.makehumancommunity.org/about/license.html).

To regenerate the original geometry and maps, run the following from this directory with Python, curl, Blender and the project's npm dependencies installed. Regenerating replaces the editable Blender file, so save custom edits under another name first.

```powershell
python fetch.py
blender --background --factory-startup --python-exit-code 1 --python build.py
node material.mjs
```

The fetcher selects only the required entries from the upstream archive using HTTP ranges. The Blender script fits and subdivides the meshes and expression targets, exporting only the head and neck. The material step limits the diffuse map to those UV islands. Ordinary builds and tests use the checked-in outputs and do not run these tools.
