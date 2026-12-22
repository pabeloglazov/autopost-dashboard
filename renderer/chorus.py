"""One lyric range drives both the caption and the audio edit."""
import re, base64, json, subprocess, hashlib
from pathlib import Path

def selection(raw,album):
    if album:
        parts=re.split(r'(?m)^[ \t]*\d+[.)][^\n]*(?:\n|$)',raw.strip())
        if len(parts)<2 or parts[0].strip():return None
        raw=parts[1]
    rows=[];starts={};mode=''
    for line in raw.splitlines():
        line=line.strip()
        label=line.strip(' []():').lower()
        if re.fullmatch(r'(?:припев|chorus|рефрен|refrain|bridge|verse|куплет|бридж|intro|проигрыш|вступление)\s*\d*',label):
            mode='hook' if re.match('припев|chorus|рефрен|refrain',label) else 'other'
            starts[len(rows)]=mode
        elif not line or re.fullmatch(r'\[.*?\]',line):
            starts.setdefault(len(rows),'')
        else:rows.append(line)
    starts.setdefault(0,'')
    norm=[re.sub(r'[^\w]','',s.lower().replace('ё','е')) for s in rows]
    # Some lyric sheets have no blank lines between verse and chorus.
    if len(starts)==1:
        for j in range(len(rows)-3):
            if any(norm[j:j+4]==norm[k:k+4] for k in range(j+4,len(rows)-3)):
                return {'lines':rows,'index':j} if all(norm[j:j+4]) and all(len(s)<=240 and '://' not in s for s in rows[j:j+4]) else None
    choices=[]
    for i,kind in starts.items():
        if i+4>len(rows) or any(j in starts for j in range(i+1,i+4)):continue
        repetitions=sum(norm[j:j+4]==norm[i:i+4] for j in starts if abs(j-i)>=4)
        if kind=='hook' or (kind!='other' and repetitions):
            choices.append((kind=='hook',repetitions,-i))
    if not choices:return None
    i=-max(choices)[2]
    if any(not norm[j] or len(rows[j])>240 or re.search('https?://|www\\.',rows[j],re.I) for j in range(i,i+4)):return None
    return {'lines':rows,'index':i}

def bounds(words,i):
    selected=[w for w in words if i<=w['line']<i+4]
    if {w['line'] for w in selected}!=set(range(i,i+4)):raise ValueError('missing chorus')
    a,b=selected[0]['start'],selected[-1]['end']
    before=max((w['end'] for w in words if w['line']<i),default=0)
    after=min((w['start'] for w in words if w['line']>=i+4),default=b+900)
    if (not 3000<=b-a<=45000 or sum(bool(w['review']) for w in selected)>.25*len(selected)
        or before>a or after<b or any(y['start']-x['end']>5000 for x,y in zip(selected,selected[1:]))):
        raise ValueError('uncertain chorus')
    return max(before,a-480),min(after,b+800)

def cue_id(x):
    return hashlib.sha256(json.dumps([x['_audio'],x['_hook']]).encode()).hexdigest()

def cue(x,tmp):
    cache=Path('media/choruses.json')
    times=json.loads(cache.read_text()).get(cue_id(x)) if cache.exists() else None
    if times:return times
    from google.auth.transport.requests import Request
    from google.oauth2.id_token import fetch_id_token
    import requests,os
    url=os.environ['ALIGN_URL']
    subprocess.run(['ffmpeg','-loglevel','error','-nostdin','-i','track','-ac','1','-ar','16000','-t','600','align.wav'],cwd=tmp,check=True,timeout=45)
    payload={'lyrics':'\n'.join(x['_hook']['lines']),'audio':base64.b64encode(Path(tmp,'align.wav').read_bytes()).decode()}
    r=requests.post(url,json=payload,headers={'Authorization':'Bearer '+fetch_id_token(Request(),url)},timeout=130)
    r.raise_for_status()
    return bounds(r.json()['words'],x['_hook']['index'])
