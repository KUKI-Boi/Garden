import zipfile,subprocess,struct,zlib,concurrent.futures,pathlib
pack="https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip"
repo="https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/"
def fetch(url,*args):return subprocess.check_output(['curl.exe','-fsSL','--retry','2',*args,url])
def target(path):
 pathlib.Path(path.split('/')[-1]).write_bytes(fetch(repo+path))
size=int(next(l.split(':')[1] for l in fetch(pack,'-I').decode().splitlines() if l.lower().startswith('content-length:')))
tail=pathlib.Path("tail.zip")
if not tail.exists():tail.write_bytes(fetch(pack,'--range',f'{size-300000}-{size-1}'))
z=zipfile.ZipFile(tail)
def extract(f):
 off=f.header_offset+size-300000
 data=fetch(pack,'--range',f'{off}-{off+f.compress_size+350}')
 assert data[:4]==b'PK\x03\x04'
 start=30+sum(struct.unpack_from('<HH',data,26))
 raw=zlib.decompress(data[start:start+f.compress_size],-15)
 assert zlib.crc32(raw)==f.CRC
 pathlib.Path(f.filename.split('/')[-1]).write_bytes(raw)
files=[f for f in z.infolist() if f.filename.endswith(('young_caucasian_female/young_lightskinned_female_diffuse.png','brown_eye.png')) or f.filename.startswith(('eyes/high-poly/','eyelashes/eyelashes02/','eyebrows/eyebrow005/')) and f.filename.endswith(('.obj','.mhclo','.png'))]
with concurrent.futures.ThreadPoolExecutor(5) as ex:
 list(ex.map(target,['3dobjs/base.obj']+['targets/macrodetails/'+s+'-female-young.target' for s in ['caucasian','asian','african']]))
 list(ex.map(target,['targets/expression/units/caucasian/'+s+'.target' for s in ['eye-left-closure','eye-right-closure','mouth-corner-puller','mouth-elevation']]))
 list(ex.map(extract,files))
