import sys
from PIL import Image
f=Image.open('foto_k.jpg').convert('RGB').crop((240,120,840,960)); L=[f.resize((600,840))]
for t in (sys.argv[1:] or ['B_']):
    L.append(Image.open(f'video/stil_{t}ICH_vorn.png').convert('RGB').crop((200,100,800,940)))
o=Image.new('RGB',(600*len(L),840)); [o.paste(m,(i*600,0)) for i,m in enumerate(L)]; o.save('q_3.png')
