from PIL import Image; import numpy as np,sys
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int); H,W,_=a.shape
fg=np.abs(a-a[5,5]).sum(2)>60; x=np.array([np.argmax(r) if r.any() else W for r in fg]); lo,hi=int(H*.45),int(H*.72)
tip=lo+int(np.argmin(x[lo:hi])); top=tip
while a[top-1,min(x[top-1]+3,W-1)].sum()>330 and top>lo: top-=1
ys=np.arange(top+3,tip+1); xs=x[top+3:tip+1].astype(float); hull=[]
for p in zip(ys,xs):
    while len(hull)>1 and (hull[-1][0]-hull[-2][0])*(p[1]-hull[-2][1])-(hull[-1][1]-hull[-2][1])*(p[0]-hull[-2][0])<=0: hull.pop()
    hull.append(p)
d=xs-np.interp(ys,*zip(*hull)); print('Nase: Spitze y',tip,'ab y',top,'Kerbe max %.1f px bei y %d;'%(d.max(),ys[d.argmax()]),'Rundung: %d Zeilen innerhalb 8 px'%(x[lo:hi]<x[tip]+8).sum())
print('Silhouette x ab Nasenspitze (kleiner = weiter vorn):',' '.join('%d:%d'%(y,x[y]) for y in range(tip,min(tip+270,H),15)))
