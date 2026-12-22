"""Only signed, short-lived access to finished clips. No original media endpoints."""
import os, time, hmac, tempfile, io, subprocess, math, array, sys
from datetime import datetime
from zoneinfo import ZoneInfo
from functools import lru_cache
from flask import Flask, request, abort, send_file
from google.cloud import storage
from PIL import Image, ImageFont, ImageDraw, ImageOps, ImageEnhance
from catalog import day
app=Flask(__name__)
KEY=os.environ['FEED_KEY']
def today():
    return datetime.now(ZoneInfo('Europe/Moscow')).date().isoformat()
def get(obj):
    path,gen=obj
    return storage.Client().bucket('futuredropbot-beta-assets').blob(path,generation=int(gen)).download_as_bytes()
def poster(x):
    if x.get('file'):
        card=Image.open('media/'+x['file']).convert('RGB')
    else:
        art=ImageOps.exif_transpose(Image.open(io.BytesIO(get(x['_cover'])))).convert('RGB')
        color=ImageEnhance.Brightness(art.resize((1,1))).enhance(.54).getpixel((0,0))
        card=Image.new('RGB',(1080,1350),color)
        d=ImageDraw.Draw(card)
        def label(text,y,size,width):
            while size>20:
                f=ImageFont.truetype('media/Onest.ttf',size)
                if d.textlength(text,font=f)<width:break
                size-=2
            d.text((58,y),text,font=f,fill='white',stroke_width=1)
        label('Новый альбом' if x['album'] else 'Новый сингл',51,34,640)
        label(x['title'],139,72,956)
        label(x['artist'],241,44,956)
        logo=Image.open('media/logo-white.png').convert('RGBA').resize((234,34))
        card.paste(logo,(790,62),logo)
        card.paste(ImageOps.pad(art,(900,900),color=color,method=Image.Resampling.LANCZOS),(90,345))
    bg=Image.new('RGB',(1080,1920))
    bg.paste(card.crop((0,0,1080,1)).resize((1080,285)))
    bg.paste(card,(0,285))
    bg.paste(card.crop((0,1349,1080,1350)).resize((1080,285)),(0,1635))
    return bg
def clip(x,bg):
    with tempfile.TemporaryDirectory() as tmp:
        def ff(args):
            return subprocess.check_output(['ffmpeg','-loglevel','error','-nostdin']+args,cwd=tmp,timeout=135)
        bg.save(tmp+'/card.png')
        with open(tmp+'/track','wb') as f:f.write(get(x['_audio']))
        samples=array.array('h',ff(['-i','track','-vn','-ac','1','-ar','2000','-t','180','-f','s16le','-']))
        energy=[math.sqrt(sum(v*v for v in samples[i:i+2000])/2000) for i in range(0,len(samples)-1999,2000)]
        if len(energy)<15 or max(energy)<50:raise ValueError('invalid audio')
        start=max(range(min(12,len(energy)-15),len(energy)-14),key=lambda i:sum(energy[i:i+15]))
        ff(['-i','card.png','-ss',str(start),'-i','track','-map','0:v','-map','1:a','-t','15',
            '-vf',"scale=2160:-1,zoompan=z='1.0+0.032*on/449':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=450:s=1080x1920:fps=30,format=yuv420p",
            '-af','afade=t=in:d=0.35,afade=t=out:st=14:d=1','-c:v','libx264','-threads','2','-preset','veryfast','-crf','19',
            '-movflags','+faststart','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','clip.mp4'])
        with open(tmp+'/clip.mp4','rb') as f:return f.read()
@lru_cache(maxsize=4)
def render(date,rid,version):
    x=next(i for i in day(date) if i['id']==rid and stamp(i)==version and not i.get('blocked'))
    if not x['artist']:return open('media/'+x['file'],'rb').read(),None
    bg=poster(x)
    b=io.BytesIO()
    bg.save(b,'JPEG',quality=95,subsampling=0)
    return b.getvalue(),clip(x,bg)
def sign(path):
    return hmac.digest(KEY.encode(),path.encode(),'sha256').hex()
def stamp(x):
    return sign(str(x))[:20]
@app.post('/day')
def queue():
    if not hmac.compare_digest(request.headers.get('X-Feed-Key',''),KEY):abort(403)
    return {'date':today(),'items':[{k:v for k,v in x.items() if not k.startswith('_')} for x in day(today())]}
@app.post('/build/<rid>')
def build(rid):
    if not hmac.compare_digest(request.headers.get('X-Feed-Key',''),KEY):abort(403)
    date=today()
    x=next((i for i in day(date) if i['id']==rid and not i.get('blocked')),None)
    if not x:abort(404)
    version=stamp(x)
    _,video=render(date,rid,version)
    def url(ext):
        path=f'/media/{date}/{rid}/{version}/{int(time.time())+5400}/card.{ext}'
        return path+'?sig='+sign(path)
    return {'cover':url('jpg'),'video':url('mp4') if video else None,'link':x['link']}
@app.get('/media/<date>/<rid>/<version>/<int:expiry>/card.<ext>')
def media(date,rid,version,expiry,ext):
    if ext not in ('mp4','jpg') or expiry<time.time() or not hmac.compare_digest(request.args.get('sig',''),sign(request.path)):abort(403)
    image,video=render(date,rid,version)
    data=image if ext=='jpg' else video
    if not data:abort(404)
    return send_file(io.BytesIO(data),mimetype='image/jpeg' if ext=='jpg' else 'video/mp4',conditional=True)
