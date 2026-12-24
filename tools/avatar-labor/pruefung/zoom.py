from PIL import Image
o=Image.new('RGB',(2100,1400))
B=[('seite',(130,560,430,860)),('re',(330,340,680,690)),('li',(300,340,650,690)),('vorn',(240,380,640,780)),('re',(180,350,480,650)),('vorn',(150,100,850,800))]
for i,(n,b) in enumerate(B): o.paste(Image.open(f'video/stil_B_ICH_{n}.png').convert('RGB').crop(b).resize((700,700),3),(i%3*700,i//3*700))
o.save('q_z.png')
