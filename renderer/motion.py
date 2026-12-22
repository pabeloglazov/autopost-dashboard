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
    for s in range(size,33 if ' ' not in text else 17,-2):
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
    # Emergency character wrap for unbroken titles. Never silently crop the name.
    for s in range(min(size,64),9,-1):
        f=font(s,bold)
        step=math.ceil(len(text)/limit)
        rows=[text[j:j+step].strip() for j in range(0,len(text),step)]
        if max(map(f.getlength,rows))<=width:return f,rows
    raise ValueError('text overflow')
def title_step(f,rows,normal):
    if len(rows)<2:return normal
    # Check the actual glyphs, including accents and descenders, before tightening.
    from PIL import ImageChops
    masks=[]
    for line in rows:
        mask=Image.new('L',(1080,2*f.size))
        ImageDraw.Draw(mask).text((0,0),line,font=f,anchor='lt',fill=255)
        masks.append(mask)
    upper=masks[0].filter(ImageFilter.MaxFilter(7))
    for gap in range(round(.90*f.size),normal+12):
        lower=Image.new('L',upper.size)
        lower.paste(masks[1],(0,gap))
        if not ImageChops.multiply(upper,lower).getbbox():return gap
    return normal+12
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
    style={'1.jpg':2,'2.jpg':1,'3.jpg':0,'4.jpg':0,'7.jpg':1,'8.jpg':2,'9.jpg':0}.get(x.get('file'),sum(x['id'].encode())%3 if 'id' in x else 0)
    bg=Image.new('RGB',(1080,1920)); d=ImageDraw.Draw(bg)
    for y in range(1920):
        d.line((0,y,1080,y),fill=tint(main,.12+.21*math.sin(PI*y/1920)**2,1))
    light=tint(main,.81,.85)
    if style==0:
        for k in range(6):
            r=660-20*k
            d.ellipse((540-r,1295-r,540+r,1295+r),fill=tint(main,.27+k*.024,1))
    elif style==1:
        for k in range(10):
            r=670-k*25
            d.ellipse((540-r,1265-r,540+r,1265+r),outline=tint(main,.39+.04*math.cos(k),1),width=3)
    else:
        for k in range(10):
            r=530-k*24
            d.rounded_rectangle((540-r,660+12*k,540+r,2040),radius=r,fill=tint(main,.34+.032*k,.84))
    logo=Image.open('media/logo-white.png').convert('RGBA').resize((236,34))
    bg.paste(logo,(748,366),logo)
    d.text((96,357),'новый альбом' if x['album'] else 'новый сингл',font=font(36,False),fill=light)
    f,a=lines(x['title'],92,880,2)
    y=460
    if len(a)>1:f,a=lines(x['title'],78,880,2);y=432
    gap=title_step(f,a,round(.96*f.size))
    for j,line in enumerate(a):
        d.text((94,y+j*gap),line,font=f,fill='white',anchor='lt')
    y+=len(a)*round(.96*f.size)
    f,a=lines(x['artist'],44,880,2,False)
    for row in a:
        d.text((96,y+16),row,font=f,fill='white',anchor='lt');y+=f.size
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
            if 285<cy<705:continue
            r=3+10*(.5+.5*math.sin(t*4+k))**2+level*5
            dr.polygon([(cx,cy-r*1.6),(cx+r*.25,cy-r*.22),(cx+r,cy),(cx+r*.25,cy+r*.22),(cx,cy+r*1.6),(cx-r*.25,cy+r*.22),(cx-r,cy),(cx-r*.25,cy-r*.22)],fill=light)
        sy=743
        sx=165
        if style==0:
            sx=95
            dx=376+round(26*math.sin(t)-132*(1-min(1,i/38))**3)
            im.paste((15,12,21),(dx,sy+43,dx+664,sy+707),mask)
            rot=cover.rotate(-i*1.6-24*math.sin(t),resample=Image.Resampling.BILINEAR)
            im.paste(rot,(dx,sy+43),rot)
        elif style==1:
            # A constellation of highlights follows the engraved rings.
            for k in range(14):
                angle=t*(1 if k%2 else -1)+2*PI*k/14
                radius=445+25*(k%4)
                u=540+radius*math.cos(angle)
                v=1265+radius*math.sin(angle)
                r=4+(k%4)*2+4*level
                dr.ellipse((u-r,v-r,u+r,v+r),fill=light)
        else:
            for k in range(10):
                r=530-k*24
                a=180+180*((.5+.42*math.sin(t+k*.43)))
                dr.arc((540-r,660+12*k,540+r,660+12*k+2*r),a-11,a+11,fill=light,width=4)
            sy+=16
        im.paste((0,0,0),(sx-65,sy-49,sx+815,sy+831),shadow)
        im.paste(sleeve,(sx,sy))
        return im
    return frame
def encode(tmp,frame,samples,start,duration):
    values=[]
    for i in range(math.ceil(duration*30)):
        part=samples[i*2000//30:(i+1)*2000//30]
        values.append(math.sqrt(sum(v*v for v in part)/max(1,len(part))))
    peak=max(1,sorted(values)[int(len(values)*.94)])
    args=['ffmpeg','-nostdin','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','pipe:0',
        '-ss',str(start),'-i','track','-map','0:v','-map','1:a','-t',str(duration),'-pix_fmt','yuv420p',
        '-af',f'afade=t=in:d=0.16,afade=t=out:st={duration-.23}:d=0.23','-c:v','libx264','-threads','2','-preset','veryfast','-crf','19',
        '-movflags','+faststart','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','clip.mp4']
    with subprocess.Popen(args,cwd=tmp,stdin=subprocess.PIPE) as p:
        amp=0
        for i,v in enumerate(values):
            amp=.75*amp+.25*min(1,v/peak)
            p.stdin.write(frame(i,amp).tobytes())
        p.stdin.close()
        if p.wait(timeout=25):raise RuntimeError('encoding')
