import cv2,numpy as np,glob,os
D=cv2.FaceDetectorYN.create('modelle_gesicht/yunet.onnx','',(320,320),.5); R=cv2.FaceRecognizerSF.create('modelle_gesicht/sface.onnx','')
def emb(p):
    a=cv2.imread(p)
    if a is None: return None
    k=640/max(a.shape[:2]); a=cv2.resize(a,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); D.setInputSize((a.shape[1],a.shape[0])); f=D.detect(a)[1]
    if f is None: return None
    f=max(f,key=lambda v:v[2]*v[3]); return R.feature(R.alignCrop(a,f)).copy()
L={'Foto':'foto_k.jpg','Video 1':'video/frames/f_001.jpg','Video 13':'video/frames/f_013.jpg','Video 31':'video/frames/f_031.jpg','Figur jetzt':'video/stil_B_ICH_vorn.png','Figur vorher':'video/vor29_vorn.png','Figur frueher':None}
from PIL import Image
a=Image.open('avatar-stil-b-du.png').convert('RGB'); k=a.width/2040; a.crop([int(v*k) for v in (630,40,1250,660)]).save('video/frueher_vorn.png'); L['Figur frueher']='video/frueher_vorn.png'
for p in sorted(glob.glob('video/stil_[A-Z]*_kopf.png')+glob.glob('video/alt*_kopf.png')): L['andere '+os.path.basename(p)]=p
E={n:emb(p) for n,p in L.items()}
ref=E['Foto']; c=lambda a,b:R.match(a,b,cv2.FaceRecognizerSF_FR_COSINE)
print('Schwelle gleiche Person laut OpenCV: .363')
for n,e in E.items(): print(f'{n:34s}','kein Gesicht gefunden' if e is None else f'{c(ref,e):.3f}')
