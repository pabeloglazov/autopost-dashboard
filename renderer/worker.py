"""Only signed, short-lived access to finished clips. No original media endpoints."""
import os, time, hmac, tempfile, io, subprocess, math, array, sys
from datetime import datetime
from zoneinfo import ZoneInfo
from functools import lru_cache
from threading import Lock
render_lock=Lock()
from flask import Flask, request, abort, send_file
from google.cloud import storage
from PIL import Image, ImageFont, ImageDraw, ImageOps, ImageEnhance
from catalog import day
from carousel import scheduled
from chorus import cue
app=Flask(__name__)
KEY=os.environ['FEED_KEY']
def today():
    return datetime.now(ZoneInfo('Europe/Moscow')).date().isoformat()
def get(obj):
    path,gen=obj
    return storage.Client().bucket('futuredropbot-beta-assets').blob(path,generation=int(gen)).download_as_bytes()
from motion import scene,encode
def poster(x):
    return scene(x,get(x['_cover']))
def clip(x,bg):
    with tempfile.TemporaryDirectory() as tmp:
        def ff(args):
            return subprocess.check_output(['ffmpeg','-loglevel','error','-nostdin']+args,cwd=tmp,timeout=135)

        with open(tmp+'/track','wb') as f:f.write(get(x['_audio']))
        a,b=cue(x,tmp)
        if a<0 or not 3000<=b-a<=45000:raise ValueError('bad timing')
        start,duration=a/1000,(b-a)/1000
        samples=array.array('h',ff(['-ss',str(start),'-i','track','-vn','-ac','1','-ar','2000','-t',str(duration),'-f','s16le','-']))
        if len(samples)<duration*2000-100 or max(samples)<50:raise ValueError('invalid audio')
        encode(tmp,bg,samples,start,duration)
        with open(tmp+'/clip.mp4','rb') as f:return f.read()
def render(date,rid,version):
    with render_lock:return cached_render(date,rid,version)
@lru_cache(maxsize=4)
def cached_render(date,rid,version):
    x=next(i for i in day(date) if i['id']==rid and stamp(i)==version and not i.get('blocked'))
    if not x['artist']:return jpeg(CURRENT[x['file']]),None
    bg=poster(x)
    b=io.BytesIO()
    bg(60,.55).save(b,'JPEG',quality=95,subsampling=0)
    return b.getvalue(),clip(x,bg)
def sign(path):
    return hmac.digest(KEY.encode(),path.encode(),'sha256').hex()
def stamp(x):
    return sign(str(x))[:20]
@app.post('/day')
def queue():
    if not hmac.compare_digest(request.headers.get('X-Feed-Key',''),KEY):abort(403)
    return {'date':today(),'items':[{k:v for k,v in x.items() if not k.startswith('_')} for x in day(today())]+scheduled(today(),sign)}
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

from editorial import weekly,jpeg,CURRENT
from datetime import date
import json,base64
@app.post('/plan')
def plan():
    if not hmac.compare_digest(request.headers.get('X-Feed-Key',''),KEY):abort(403)
    data=request.get_json()
    return weekly(date.fromisoformat(data['start']),data,date.fromisoformat(today()))
@app.post('/editorial')
def edition():
    if not hmac.compare_digest(request.headers.get('X-Feed-Key',''),KEY):abort(403)
    v=request.get_json()['card']
    jpeg(v)
    payload=base64.urlsafe_b64encode(json.dumps(v,ensure_ascii=False).encode()).decode()
    path=f'/edition/{int(time.time())+5400}/{payload}.jpg'
    return {'cover':path+'?sig='+sign(path),'link':''}
@app.get('/edition/<int:expiry>/<payload>.jpg')
def card_image(expiry,payload):
    if expiry<time.time() or not hmac.compare_digest(request.args.get('sig',''),sign(request.path)):abort(403)
    return send_file(io.BytesIO(jpeg(json.loads(base64.urlsafe_b64decode(payload)))),mimetype='image/jpeg')

@app.get('/series/<date>/<int:expiry>/<filename>')
def series(date,expiry,filename):
    if date!=today() or expiry<time.time() or not hmac.compare_digest(request.args.get('sig',''),sign(request.path)):abort(403)
    from flask import send_from_directory
    return send_from_directory('media/carousels/'+date,filename,conditional=True)
