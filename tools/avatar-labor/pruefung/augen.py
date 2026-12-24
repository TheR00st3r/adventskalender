from PIL import Image
L=Image.LANCZOS
f=Image.open('foto_k.jpg').convert('RGB'); s=f.width/1050; F=f.crop([int(v*s) for v in (40,20,1040,1020)])
J=Image.open('video/stil_B_ICH_vorn.png').convert('RGB')
o=Image.new('RGB',(1640,1600),'white')
for i,(im,b) in enumerate([(F,(300,240,750,680)),(J,(255,210,765,700))]):
    b=[int(v*im.width/1000) for v in b]; c=im.crop(b); o.paste(c.resize((810,int(810*c.height/c.width)),L),(i*830,0))
for i,im in enumerate((F,J)): o.paste(im.resize((780,780),L),(i*830,810))
o.save('q_augen.png')
