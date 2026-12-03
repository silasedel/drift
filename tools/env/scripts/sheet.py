import sys, os, math
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS=None
out=sys.argv[1]; T=int(sys.argv[2]); paths=sys.argv[3:]
cols=min(len(paths), 6 if T<=256 else 5); rows=math.ceil(len(paths)/cols)
sh=Image.new('RGB',(cols*T, rows*(T+14)),(30,30,30)); d=ImageDraw.Draw(sh)
for i,p in enumerate(paths):
    try:
        im=Image.open(p); 
        info=f"{im.size[0]}x{im.size[1]} {im.mode}"
        if im.mode in('RGBA','LA','P'):
            im=im.convert('RGBA'); bg=Image.new('RGBA',im.size,(255,0,255,255)); im=Image.alpha_composite(bg,im)
        im=im.convert('RGB'); im.thumbnail((T,T))
    except Exception as e:
        im=Image.new('RGB',(T,T),(80,0,0)); info=str(e)[:30]
    x=(i%cols)*T; y=(i//cols)*(T+14)
    sh.paste(im,(x,y)); 
    name=os.path.basename(p); par=os.path.basename(os.path.dirname(p))
    d.text((x+2,y+T+1),(name[:34]+' '+info)[:int(T/5.6)],fill=(255,255,255))
sh.save(out,quality=85); print(out, sh.size)
