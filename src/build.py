# Assemble l'application : index.html (avec logo intégré) + fichiers hors ligne dans docs/
import os, shutil
from PIL import Image
root=os.path.dirname(os.path.abspath(__file__))
logo=open(os.path.join(root,'src/logo.txt')).read().strip()
import glob
mods=''.join(open(f,encoding='utf-8').read()+'\n' for f in sorted(glob.glob(os.path.join(root,'src/mods/*.js'))))
html=open(os.path.join(root,'src/app.html'),encoding='utf-8').read().replace('/*__MODS__*/',mods).replace('__LOGO__',logo)
open(os.path.join(root,'index.html'),'w',encoding='utf-8').write(html)
out=os.path.join(root,'docs'); os.makedirs(out,exist_ok=True)
shutil.copy(os.path.join(root,'index.html'),out)
icon=Image.open(os.path.join(root,'src/icon512.png')).convert('RGB')
for n,sz in [('icon-512.png',512),('icon-192.png',192),('apple-touch-icon.png',180)]:
    icon.resize((sz,sz),Image.LANCZOS).save(os.path.join(out,n),optimize=True)
for n in ['manifest.webmanifest','sw.js','fb.js','pdf.js','xlsx.js']: shutil.copy(os.path.join(root,'src',n),out)
open(os.path.join(out,'.nojekyll'),'w').close()
print('ok')
