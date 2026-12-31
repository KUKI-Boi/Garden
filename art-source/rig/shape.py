import math,os
def obj(name):
 v=[];uv=[];faces=[];group=''
 for l in open(name+'.obj',encoding='utf8'):
  a=l.split()
  if not a:continue
  if a[0]=='g':
   if name=='base' and group=='body':break
   group=a[1]
  if a[0]=='v':v.append(list(map(float,a[1:4])))
  if a[0]=='vt':uv.append(list(map(float,a[1:3])))
  if a[0]=='f':faces.append([[int(n)-1 for n in pair.split('/')[:2]] for pair in a[1:]])
 return v,uv,faces
def morph(v,shape,factor=1):
 for l in open(shape+'.target'):
  if l[0].isdigit():
   i,*delta=l.split()
   for j,d in enumerate(delta):v[int(i)][j]+=factor*float(d)
v,uv,faces=obj('base')
for k,f in [('caucasian',.62),('asian',.21),('african',.17)]:morph(v,k+'-female-young',f)
def fit(name,vs):
 coords=[]
 for l in open(name+'.mhclo',encoding='utf8'):
  l=l.strip()
  if not l or not l[0].isdigit():continue
  a=list(map(float,l.split()))
  if len(a)==1:coords.append(vs[int(a[0])]);continue
  if len(a)!=9:continue
  coords.append([sum(vs[int(a[k])][j]*a[3+k] for k in range(3))+a[6+j] for j in range(3)])
 return coords
if __name__=='__main__':
 for name in ['high-poly','eyelashes02','eyebrow005']:
  points=fit(name,v);print(name,len(points),len(obj(name)[0]),[(min(z),max(z)) for z in zip(*points)])
 for i in range(53,87):
  row=[(x,z) for x,y,z in v[:13380] if abs(y-i/10)<.051]
  if row:print(i,*[round(n,3) for n in [max(x for x,z in row),min(z for x,z in row),max(z for x,z in row)]])
 print([(min(p),max(p)) for p in zip(*[uv[t] for face in faces for i,t in face if v[i][1]>5.45])])
