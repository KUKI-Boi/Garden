import os,sys,bpy,copy,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from shape import *
out=Path('../../public').resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
blink=copy.deepcopy(v)
for side in ('left','right'):morph(blink,'eye-'+side+'-closure')
smile=copy.deepcopy(v)
morph(smile,'mouth-corner-puller',.48)
morph(smile,'mouth-elevation',.1)
def convert(p):
 x,y,z=p
 return (-.113*x,.113*(z-.34),.635+.113*(y-6.69))
for name in ('base','high-poly','eyebrow005','eyelashes02'):
 _,tex,polys=obj(name)
 if name=='base':
  polys=[f for f in polys if min(v[i][1] for i,t in f)>4.97]
  Path('uv.json').write_text(json.dumps([[tex[t] for i,t in face] for face in polys]))
 indices=sorted(set(i for face in polys for i,t in face))
 table={n:i for i,n in enumerate(indices)}
 def get(vs):
  vs=vs if name=='base' else fit(name,vs)
  return [convert(vs[i]) for i in indices]
 mesh=bpy.data.meshes.new(name)
 mesh.from_pydata(get(v),[],[[table[i] for i,t in f] for f in polys])
 mesh.update()
 uvmap=mesh.uv_layers.new(name="UV")
 for loop,uv in zip(uvmap.data,[tex[t] for face in polys for i,t in face]):loop.uv=uv
 ob=bpy.data.objects.new(name,mesh)
 bpy.context.collection.objects.link(ob)
 if name in ['base','eyelashes02']:
  mod=ob.modifiers.new("Sculpt smooth",'SUBSURF')
  mod.levels=1
  def smooth(shape):
   for p,pos in zip(mesh.vertices,get(shape)):p.co=pos
   mesh.update()
   bpy.context.view_layer.update()
   deps=bpy.context.evaluated_depsgraph_get()
   return bpy.data.meshes.new_from_object(ob.evaluated_get(deps))
  basis=smooth(v)
  poses=[(key,smooth(shape)) for key,shape in [('blink',blink),('smile',smile)]]
  ob.modifiers.clear();ob.data=basis;ob.shape_key_add(name='Basis')
  for k,m in poses:
   sh=ob.shape_key_add(name=k)
   for p,a in zip(sh.data,m.vertices):p.co=a.co
 for p in ob.data.polygons:p.use_smooth=True
 print(name, len(ob.data.vertices))
bpy.ops.wm.save_as_mainfile(filepath=str(Path('portrait.blend').resolve()))
bpy.ops.export_scene.gltf(filepath=str(out/'portrait.glb'),export_format='GLB',export_morph=True,export_morph_normal=True,export_materials='NONE')
