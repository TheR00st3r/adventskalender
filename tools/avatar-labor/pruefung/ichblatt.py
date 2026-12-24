import sys
from PIL import Image
# Reihe: Foto | vorn | 3/4 ; darunter Video re | re | Video li | li ; gleiche Kopfhoehe
c=560; T=sys.argv[1] if len(sys.argv)>1 else ''
def ren(n): return Image.open(f'video/stil_{T}ICH_{n}.png').convert('RGB').resize((c,c))
f=Image.open('foto_k.jpg').convert('RGB'); s=f.width/1050
f=f.crop([int(v*s) for v in (40,20,1040,1020)]).resize((c,c))
def fr(k,b): 
    im=Image.open(f'video/frames/f_{k:03d}.jpg').convert('RGB'); s=im.width/294; return im.crop([int(v*s) for v in b]).resize((c,c))
o=Image.new('RGB',(c*4,c*2),'white')
for i,im in enumerate([f,ren('vorn'),ren('kopf'),ren('seite'),fr(13,(20,95,294,369)),ren('re'),fr(31,(20,95,294,369)),ren('li')]): o.paste(im,(i%4*c,i//4*c))
o.save(f'q_i{T}.png')
