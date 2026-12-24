import json,numpy as np
from PIL import Image
ims=[]
for n in ('own','photo','video'):
    P=json.load(open(f'video/kit2_{n}_profil.json')); b=P['beard']; print(n,{k:(v if not isinstance(v,list) else len(v)) for k,v in b.items()},'eyeY',P['eyeY'],'mund',P['M'][13],P['M'][14],'ecken',P['M'][61],P['M'][291],'kinn',P['M'][152],'nase',P['M'][2])
    m=np.array([np.nan if v is None else v for v in b['map']],float).reshape(b['ny'],b['nx']); print(np.nanmin(m),np.nanmax(m))
    np.set_printoptions(linewidth=220,precision=1,suppress=True); print(m[::2,::2])
    a=np.nan_to_num(m,nan=-.5); a=np.hstack([a[:,::-1],a]); ims.append(Image.fromarray(np.uint8(np.clip(255-a*150,0,255))).resize((a.shape[1]*12,a.shape[0]*12)))
W=sum(i.width for i in ims)+40; o=Image.new('L',(W,max(i.height for i in ims)),255); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width+20
o.save('q_karte.png')
