"""Read the effective admin fields, including corrections after submission."""
import os, re, json, psycopg
from pathlib import Path
from urllib.parse import urlsplit,unquote
WEEK=json.loads(Path("media/week.json").read_text())
SQL="""
with cells as (
 select sheet,row_number+j-1 r,col_number+i-1 n,event_id,
 v->'effectiveValue'->>'stringValue' s
 from beta_gas_events
 cross join lateral jsonb_array_elements(cells::jsonb) with ordinality a(rowdata,j)
 cross join lateral jsonb_array_elements(rowdata) with ordinality b(v,i)
 where sheet in ('Сингл','Альбомы / EP') and kind='cells'
 and col_number<=52 and col_number+i-1 in (4,6,10,14,15,16,25,32,35,45,52)
), latest as (
 select distinct on(sheet,r,n) sheet,r,n,s from cells order by sheet,r,n,event_id desc
)
select sheet,jsonb_object_agg(n,s) from latest group by sheet,r
having max(s) filter(where n=10)=%s and max(s) filter(where n=25) in ('Отгружен','Релиз доступен')
"""
def day(date):
    u=urlsplit(os.environ['DATABASE_URL'])
    with psycopg.connect(host=os.getenv('PGHOST',u.hostname),port=u.port or 5432,
            user=unquote(u.username),password=unquote(u.password),dbname=u.path[1:],
            options='-c default_transaction_read_only=on -c statement_timeout=12000') as db:
        out=[{**p,'id':'post-'+p['date']} for p in WEEK if not p['artist'] and p['date']==date]
        for sheet,c in db.execute(SQL,(date,)).fetchall():
            album=sheet!='Сингл'
            rid=c.get('45' if album else '52') or ''
            artist,title=(c.get('4') or '').strip(),(c.get('6') or '').strip()
            link=(c.get('35' if album else '32') or '').strip()
            if not (artist and title and re.fullmatch('[0-9a-f-]{36}',rid)):continue
            p=next((w for w in WEEK if w['link']==link and link and w['date']==date),{})
            item=dict(date=date,artist=artist,title=title,link=link,id=rid,album=album,
                   time=p.get('time','12:00'))
            item['verse']=excerpt(c.get('16') or '',album)
            if not item['verse']:item['blocked']='lyrics'
            if not re.fullmatch(r'https://band\.link/[\w.-]+/?',link):item['blocked']='link'
            for n,kind in [('14','audio'),('15','cover')]:
                match=re.search(r'/files/([a-f0-9-]{36})/download',c.get(n) or '')
                edited=re.search(r'/release-files/([a-f0-9.]{36})',c.get(n) or '')
                if edited and kind=='cover':
                    row=db.execute('''select object_key,generation from beta_admin_release_files
                     where id=%s and release_id=%s and attached_at is not null and field='Загрузите вашу обложку'
                     and mime like 'image%%' and size<50000000''',(edited[1].replace('.','-'),rid)).fetchone()
                    if row:item['_cover']=row
                    else:item['blocked']='edited cover'
                    continue
                if not match:
                    item['blocked']='attachment'
                    continue
                row=db.execute("""select object_key,generation from beta_draft_files f join cabinet_drafts d on d.id=f.draft_id
                  where f.id=%s and d.submitted_release_id=%s and d.state='submitted' and f.attached_at is not null
                  and f.field_key=%s and f.size<300000000""",(match[1],rid,kind+'File')).fetchone()
                if row:item['_'+kind]=row
                else:item['blocked']='source'
            out.append(item)
        return sorted(out,key=lambda x:x['time'])

def excerpt(text,album):
    """Use the first track only. Never fill a short lyric with another song."""
    if album:
        parts=re.split(r'(?m)^[ \t]*\d+[.)][^\n]*(?:\n|$)',text.strip())
        if len(parts)<2 or parts[0].strip():return []
        text=parts[1]
    blocks=[[]]
    for raw in text.splitlines():
        line=raw.strip()
        if not line or re.fullmatch(r'\[.*?\]|(?:припев|куплет|бридж|вступление|проигрыш|chorus|verse|bridge|intro)\s*\d*[:.]?',line,re.I):
            if blocks[-1]:blocks.append([])
            continue
        if len(line)>240 or re.search(r'https?://|www\.',line,re.I):return []
        blocks[-1].append(line)
    return next((b[:4] for b in blocks if len(b)>=4),[])
