import numpy as np
from PIL import Image
a=np.asarray(Image.open('q_mund.png').convert('RGB')).astype(float)
P=(420,392); F=(1217,372)
Z={'Wange(Bezug)':(200,-185),'Schnurrbart Mitte':(35,-85),'Schnurrbart Seite':(130,-65),'Strang Mundwinkel':(205,5),'Strang unten':(195,85),'kahl u. Winkel':(125,72),'unter Lippe':(20,95),'Kinn':(30,190),'Kinn Seite':(130,185),'Wangenbart':(295,-20),'Kiefer':(265,85),'Oberlippe':(50,-14),'Unterlippe':(50,30),'Lippe aussen':(125,8)}
def z(c,d,r=16):
    v=[a[c[1]+d[1]-r//(2 if 'x' else 1):c[1]+d[1]+r//2, c[0]+s*d[0]-r:c[0]+s*d[0]+r].reshape(-1,3).mean(0) for s in(-1,1)]
    return np.mean(v,0)
rp,rf=z(P,Z['Wange(Bezug)']),z(F,Z['Wange(Bezug)'])
for k,d in Z.items():
    p,f=z(P,d)/rp,z(F,d)/rf
    print(f'{k:18s} Foto {p.round(2)} hell {p.mean():.2f} | Figur {f.round(2)} hell {f.mean():.2f} | Diff {f.mean()-p.mean():+.2f}')
