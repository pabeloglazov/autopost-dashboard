"""Motion artwork for the 15-second release loop."""
import math, colorsys, subprocess, io
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter
PI=math.pi
def font(n,bold=True):
    f=ImageFont.truetype('media/Onest.ttf',n)
    f.set_variation_by_axes([830 if bold else 530])
    return f
def lines(text,size,width,limit,bold=True):
    text=text.strip().rstrip('.').strip()
    for s in range(size,17,-2):
        f=font(s,bold); a=['']
        for w in text.split():
            v=(a[-1]+' '+w).strip()
            if f.getlength(v)>width:a.append(w)
            else:a[-1]=v
        if len(a)<=limit and max(map(f.getlength,a))<=width:
            # Balance neighbouring lines without increasing the row count.
            for _ in range(3):
                for j in range(len(a)-1):
                    if ' ' not in a[j]:continue
                    u,w=a[j].rsplit(' ',1);v=w+' '+a[j+1]
                    if max(f.getlength(u),f.getlength(v))<max(f.getlength(a[j]),f.getlength(a[j+1])):a[j:j+2]=[u,v]
            return f,a
    raise ValueError('text overflow')
def scene(x,source):
    art=ImageOps.exif_transpose(Image.open(io.BytesIO(source))).convert('RGB')
    thumb=art.resize((44,44))
    colors=sorted(thumb.quantize(12).convert('RGB').getcolors(),reverse=True)
    def tint(rgb,l,s):
        h,_,sat=colorsys.rgb_to_hls(*(v/255 for v in rgb))
        return tuple(round(v*255) for v in colorsys.hls_to_rgb(h,l,min(.9,s*sat+.16)))
    main=max(colors,key=lambda p:(max(p[1])-min(p[1])+35)*p[0]**.55)[1]
    # Art direction for this launch week, sampled from the original art.
    main={'1.jpg':(204,110,46),'2.jpg':(69,96,147),'3.jpg':(163,53,49),
          '4.jpg':(113,98,145),'7.jpg':(28,67,98),'8.jpg':(182,132,93),
          '9.jpg':(6,79,94)}.get(x.get('file'),main)
    other=max(colors,key=lambda p:math.dist(p[1],main)*p[0]**.2)[1]
    bg=Image.new('RGB',(1080,1920)); d=ImageDraw.Draw(bg)
    for y in range(1920):
        d.line((0,y,1080,y),fill=tint(main,.12+.21*math.sin(PI*y/1920)**2,1))
    light=tint(main,.81,.85)
    d.ellipse((-125,565,1195,1885),fill=tint(main,.40,1))
    for k in range(5):
        y=1420+95*k
        d.polygon([(0,1920)]+[(i,int(y+85*math.sin(i/270+k))) for i in range(0,1100,4)]+[(1080,1920)],fill=tint(other if k%2 else main,.31-.043*k,.9))
    # Foil-like concentric arcs.
    for r in (578,587,596):
        d.arc((540-r,1185-r,540+r,1185+r),185,353,fill=tint(main,.56,.9),width=2)
    logo=Image.open('media/logo-white.png').convert('RGBA').resize((236,34))
    bg.paste(logo,(776,337),logo)
    d.text((68,329),'новый альбом' if x['album'] else 'новый сингл',font=font(36,False),fill=light)
    f,a=lines(x['title'],92,940,2)
    y=424
    if len(a)>1:f,a=lines(x['title'],79,940,2);y=403
    for line in a:
        d.text((65,y),line,font=f,fill='white',anchor='lt');y+=round(.96*f.size)
    f,a=lines(x['artist'],46,940,2,False)
    for row in a:
        d.text((68,y+20),row,font=f,fill='white',anchor='lt');y+=f.size
    side=750
    sleeve=ImageOps.pad(art,(side,side),method=Image.Resampling.LANCZOS,color=main)
    shadow=Image.new('L',(880,880));ImageDraw.Draw(shadow).rectangle((65,65,814,814),fill=175)
    shadow=shadow.filter(ImageFilter.GaussianBlur(30))
    disc=Image.new('RGBA',(664,664))
    v=ImageDraw.Draw(disc)
    for radius in range(331,0,-1):
        c=17+(radius%5)*3
        v.ellipse((332-radius,332-radius,332+radius,332+radius),fill=(c,c,c+6))
    for j in range(55):
        col=tuple(int(24+v*.28*math.sin(j*PI/55)) for v in light)+(255,)
        for start in [0,180]:
            ImageDraw.Draw(disc,'RGBA').pieslice((4,4,659,659),start+j,start+j+1,fill=col)
    for radius in range(150,330,4):
        v.ellipse((332-radius,332-radius,332+radius,332+radius),outline=(18,17,24,255))
    cover=Image.new('RGBA',(664,664))
    cover.paste(disc,(0,0),disc)
    mask=Image.new('L',(664,664));ImageDraw.Draw(mask).ellipse((1,1,662,662),fill=255)
    def frame(i,level):
        t=i*2*PI/450
        im=bg.copy();dr=ImageDraw.Draw(im)
        for k in range(20):
            cx=(k*307+31)%1080;cy=(k*619+130)%1920+24*math.sin(2*t+k)
            if 295<cy<650:continue
            r=3+10*(.5+.5*math.sin(t*4+k))**2+level*5
            dr.polygon([(cx,cy-r*1.6),(cx+r*.25,cy-r*.22),(cx+r,cy),(cx+r*.25,cy+r*.22),(cx,cy+r*1.6),(cx-r*.25,cy+r*.22),(cx-r,cy),(cx-r*.25,cy-r*.22)],fill=light)
        sy=683
        dx=383+round(29*math.sin(t)-116*(1-min(1,i/38))**3)
        im.paste((15,12,21),(dx,sy+43,dx+664,sy+707),mask)
        rot=cover.rotate(-i*1.6-24*math.sin(t),resample=Image.Resampling.BILINEAR)
        im.paste(rot,(dx,sy+43),rot)
        im.paste((0,0,0),(16,sy-49,896,sy+831),shadow)
        im.paste(sleeve,(73,sy))
        for k in range(66):
            x0=86+k*14
            h=4+round((9+level*35)*(.6+.4*math.cos(k*.27-t*10))*math.sin(k*PI/66)**.5)
            dr.rounded_rectangle((x0,1542-h,x0+6,1542+h),radius=3,fill='white' if k/66<=i/450 else light)
        return im
    return frame
def encode(tmp,frame,samples,start):
    values=[]
    for i in range(450):
        part=samples[start*2000+i*2000//30:start*2000+(i+1)*2000//30]
        values.append(math.sqrt(sum(v*v for v in part)/len(part)))
    peak=max(1,sorted(values)[425])
    args=['ffmpeg','-nostdin','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','pipe:0',
        '-ss',str(start),'-i','track','-map','0:v','-map','1:a','-t','15','-pix_fmt','yuv420p',
        '-af','afade=t=in:d=0.35,afade=t=out:st=14:d=1','-c:v','libx264','-threads','2','-preset','veryfast','-crf','19',
        '-movflags','+faststart','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','clip.mp4']
    with subprocess.Popen(args,cwd=tmp,stdin=subprocess.PIPE) as p:
        amp=0
        for i,v in enumerate(values):
            amp=.75*amp+.25*min(1,v/peak)
            p.stdin.write(frame(i,amp).tobytes())
        p.stdin.close()
        if p.wait(timeout=25):raise RuntimeError('encoding')
