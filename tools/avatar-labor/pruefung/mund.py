from PIL import Image
L=Image.LANCZOS
f=Image.open('foto_k.jpg').convert('RGB'); s=f.width/1050; F=f.crop([int(v*s) for v in (40,20,1040,1020)])
J=Image.open('video/stil_B_ICH_vorn.png').convert('RGB'); print(f.size,F.size,J.size)
o=Image.new('RGB',(1640,1500),'white')
# Unteres Gesicht: Foto-Ausschnitt / Figur-Ausschnitt gleich breit skaliert (Gesichtsbreite Bartkante)
for i,(im,b) in enumerate([(F,(330,560,720,1000)),(J,(280,560,740,1020))]):
    b=[int(v*im.width/1000) for v in b]; c=im.crop(b); o.paste(c.resize((810,int(810*c.height/c.width)),L),(i*830,0))
fr=Image.open('video/frames/f_013.jpg').convert('RGB'); q=fr.width/294
A=fr.crop([int(a*q) for a in (150,235,285,369)]).resize((560,556),L); o.paste(A,(0,930))
R=Image.open('video/stil_B_ICH_re.png').convert('RGB'); o.paste(R.crop((420,540,820,940)).resize((560,560),L),(830,930))
o.save('q_mund.png')
