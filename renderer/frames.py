from motion import font,lines,draw_rows
from PIL import Image,ImageDraw,ImageOps
import io,math
from issues import SIGN
ink='#19182f';cream='#fff8df'
def base(bg,tag,title,sub,fg=ink,release=False):
 im=Image.new('RGB',(1080,1440),bg);d=ImageDraw.Draw(im)
 l=Image.open('media/logo-'+('white' if fg=='white' else 'dark')+'.png').convert('RGBA').resize((224,33))
 im.paste(l,(722,107),l)
 d.text((86,99),tag,font=font(36,False),fill=fg)
 y=180 if release else 276
 for t,n,m in [(title,88,2),(sub,43 if release else 48,2 if release else 3)]:
  f,a=lines(t,n,904,m,n==88)
  y=draw_rows(d,85,y,f,a,fg,n==88)+(29 if n==88 else 0)
 assert y<(540 if release else 763),y
 return im,d
def post(idx,color,tag,title,sub):
 im,d=base(color,tag,title,sub)
 if idx in (12,14,15,16,18):
  if idx==12:
   d.rounded_rectangle((183,785,897,1530),70,ink)
   d.rounded_rectangle((212,817,868,1500),55,cream)
   d.rounded_rectangle((388,785,692,837),20,ink)
   for i,c in enumerate(['#ff6040','#88c9ef','#ffcd2d']):
    y=940+182*i
    d.ellipse((280,y-48,378,y+50),c)
    d.rounded_rectangle((422,y-32,770,y-8),10,ink)
    d.rounded_rectangle((422,y+14,644,y+33),9,ink)
  if idx==14:
   d.polygon([(88,950),(540,1250),(992,950),(992,1490),(88,1490)],ink)
   d.rounded_rectangle((212,780,868,1340),38,cream)
   for x in (452,628):d.ellipse((x-108,858,x+108,1074),'#fc4935')
   d.polygon([(361,1024),(540,1197),(719,1024)],'#fc4935')
   d.polygon([(88,950),(990,1490),(88,1490)],'#9764ed')
   d.polygon([(992,950),(90,1490),(992,1490)],'#6143ad')
  if idx==15:
   for i in range(12):
    a=i*math.pi/6; x,y=math.cos(a),math.sin(a)
    d.line((540+x*311,1150+y*311,540+x*395,1150+y*395),cream,22)
   d.ellipse((266,876,814,1424),'#ff6841')
   for i,c in enumerate([ink,'#6951c7',cream]):
    y=1110+107*i
    d.polygon([(0,y),(320,y+46),(680,y+157),(1080,y+45),(1080,1460),(0,1460)],c)
  if idx==16:
   d.rounded_rectangle((454,757,626,831),18,ink)
   d.ellipse((193,815,887,1509),cream,outline=ink,width=36)
   for i in range(12):
    a=i*math.pi/6;x,y=math.cos(a),math.sin(a)
    d.line((540+x*260,1162+y*260,540+x*291,1162+y*291),ink,16)
   d.pieslice((294,916,786,1408),-90,-30,'#ff623d')
   d.line((540,1162,753,1039),ink,24);d.ellipse((504,1126,576,1198),ink)
  if idx==18:
   for i in range(12):
    x=127+165*(i%6);y=880+169*(i//6)
    d.ellipse((x-59,y-59,x+59,y+59),ink if i in (0,2,5,6,9) else cream)
 elif idx==4:
  cal=Image.new('RGBA',(860,670));f=ImageDraw.Draw(cal)
  f.rounded_rectangle((0,64,854,660),55,ink)
  f.rounded_rectangle((22,44,834,628),48,cream)
  f.rounded_rectangle((22,44,834,222),48,'#fa542e');f.rectangle((22,153,834,223),'#fa542e')
  for x in [128,660]:
   f.rounded_rectangle((x,0,x+52,129),23,ink)
  for i in range(12):
   x=87+i%4*184;y=270+i//4*133
   f.rounded_rectangle((x,y,x+122,y+86),14,'#e3d6bf')
  f.ellipse((434,382,598,546),'#ff542a');f.line([(472,464),(505,497),(565,431)],cream,18,joint='curve')
  cal=cal.rotate(7,expand=True,resample=Image.Resampling.BICUBIC);im.paste(cal,(76,795),cal)
 elif idx in (0,2,3,7,8,9,11):
  art=Image.open('media/art%d.png'%idx).convert('RGBA');im.paste(art,(0,792),art)
 if idx==13:
  d.ellipse((196,766,884,1454),'#ff8854')
  for x in [170,910]:
   d.polygon([(x-38,800),(x+38,800),(750 if x<540 else 330,1440),(100 if x<540 else 980,1440)],'#ffeaaa')
   d.rounded_rectangle((x-57,777,x+57,840),14,ink)
  for i,(x,y) in enumerate([(542,966),(248,1050),(832,1040),(16,1110),(1064,1110)]):
   d.ellipse((x-66,y-66,x+66,y+66),ink)
   d.rounded_rectangle((x-119,y+72,x+119,1590),110,ink)
   for s in (-1,1):
    xx=x+s*185
    d.line([(x+s*57,y+163),(x+s*151,y+70),(xx,y-80)],ink,48)
    d.ellipse((xx-25,y-119,xx+25,y-46),ink)
  for x,y in [(360,1406),(711,1372)]:
   d.ellipse((x-93,y-100,x+93,y+92),'#704ac2')
 if idx==17:
  film=Image.new('RGBA',(1400,316));f=ImageDraw.Draw(film);f.rectangle((0,0,1400,316),ink)
  for i in range(30):
   for y in (14,275):f.rounded_rectangle((i*49,y,i*49+27,y+25),4,cream)
  for i in range(6):f.rounded_rectangle((i*263,55,i*263+243,260),9,['#8dcaf6','#ffc837','#ff7051'][i%3])
  film=film.rotate(13,expand=True,resample=Image.Resampling.BICUBIC);im.paste(film,(-150,836),film)
  for s in [-1,1]:
   x=530+s*161
   d.polygon([(530-s*205,770),(530-s*78,860),(x+35,1310),(x-33,1310)],cream)
   d.ellipse((x-117,1210,x+117,1444),outline='#6a40c0',width=54)
  d.ellipse((500,1037,560,1097),ink)
 return im

# Each cover style is reserved in the durable publication log.
ART=[0,2,3,4,7,8,9,11,12,13,14,15,16,17,18,19,20,21]
COLORS=['#ffb9c9','#ffd033','#bbaaef','#8ed3fe','#ff9665','#b9e586','#ffcc9c','#8ce6d8','#ede5cc','#89aff2','#f59ad3','#b9cfbb','#ef8979','#cec6c0','#dfed54','#91dbfe','#ebbd74','#e9aff5']
def slide(v,i):
    art,color,tag,h,sub,n,body=v
    if not 0<=i<n<=10:raise ValueError('index')
    if i==0:
        im=post(art,color,tag,h,sub)
        if art in (19,20,21):
            d=ImageDraw.Draw(im)
            if art==19:
                for j in range(6):
                    x=108+j*170
                    d.rounded_rectangle((x-32,795,x+32,1500),32,ink)
                    y=875+107*(j%4)
                    d.rounded_rectangle((x-67,y,x+67,y+130),24,cream,outline=ink,width=15)
            elif art==20:
                d.rounded_rectangle((115,840,965,1510),70,ink)
                d.rectangle((175,913,905,1380),cream)
                for j in range(5):d.rectangle((252+146*j,913,308+146*j,1193),ink)
            else:
                d.polygon([(64,1210),(992,767),(725,1440),(528,1282),(353,1438),(341,1248)],cream)
                d.polygon([(992,767),(341,1248),(353,1438),(472,1278)],ink)
    elif i==n-1:
        im,d=base(color,tag,'Кто мы?',SIGN)
        logo=Image.open('media/logo-dark.png').convert('RGBA').resize((832,122))
        im.paste(logo,(124,948),logo)
    else:
        im=Image.new('RGB',(1080,1440),color)
        d=ImageDraw.Draw(im)
        logo=Image.open('media/logo-dark.png').convert('RGBA').resize((224,33))
        im.paste(logo,(722,107),logo)
        d.text((88,99),tag.lower(),font=font(36,False),fill=ink)
        d.text((74,201),str(i).zfill(2),font=font(218),fill=ink)
        f,a=lines(body,79,902,3,True)
        draw_rows(d,86,538,f,a,ink,True)
        for j in range(n-2):
            w=900/(n-2)
            d.rounded_rectangle((90+j*w,1280,90+(j+1)*w-14,1301),10,ink if j<i else cream)
        if art==17:
            d.rounded_rectangle((88,914,990,1180),36,ink)
            for j in range(76):
                x=124+j*11;r=round((.7+.3*math.cos(j*2.4))*(9+90*sum(math.exp(-((j-k)/w)**2) for k,w in [(21,6),(38,9),(54,9)])))
                d.rounded_rectangle((x,1047-r,x+6,1047+r),3,color if 10<=j<=67 else '#777387')
            for j in ([10],[67],[63,69],[10,67])[min(i-1,3)]:
                x=124+j*11;d.line((x,895,x,1203),cream,8)
        else:
            for j in range(9):
                x=138+100*j;y=1050+round(math.sin((i+j)*.88)*88)
                d.ellipse((x-41,y-41,x+41,y+41),cream if j%3 else ink)
    # Instagram 4:5 with the inner 3:4 profile crop protected.
    canvas=Image.new('RGB',(1080,1350),color)
    canvas.paste(im,(0,-45))
    b=io.BytesIO();canvas.save(b,'JPEG',quality=94,subsampling=0);return b.getvalue()
