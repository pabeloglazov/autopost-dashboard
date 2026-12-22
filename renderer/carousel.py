"""Private, date-specific Instagram carousel. Never include assets in git."""
from pathlib import Path
import hashlib,json,re,time
def scheduled(date,sign):
    folder=Path('media/carousels')/date
    if not folder.is_dir():return []
    info=json.loads((folder/'post.json').read_text())
    files=sorted(f for f in folder.iterdir() if re.fullmatch(r'\d\d\.(jpg|mp4)',f.name))
    assert 2<=len(files)<=10 and [int(f.stem) for f in files]==list(range(1,len(files)+1))
    caption=(folder/'Caption.txt').read_text().strip()
    ident=hashlib.sha256(caption.encode())
    children=[]
    expires=int(time.time())+36000
    for f in files:
        ident.update(f.name.encode())
        with f.open('rb') as stream:ident.update(hashlib.file_digest(stream,'sha256').digest())
        path=f'/series/{date}/{expires}/{f.name}'
        children.append(dict(video=f.suffix=='.mp4',url=path+'?sig='+sign(path)))
    return [dict(date=date,id='series-'+date,artist='',title=info['title'],time=info['time'],link='',caption=caption,carousel=children,revision=ident.hexdigest())]
