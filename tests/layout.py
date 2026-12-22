"""Run with renderer in PYTHONPATH from the private build directory."""
from motion import lines
from editorial import BANK,CURRENT,jpeg,weekly
import editorial
from datetime import date
from unittest.mock import patch
from PIL import Image
import io
def check(card):
    for s,size,limit in [(card[2],90,2),(card[3],48,3)]:
        f,rows=lines(s,size,954,limit,limit==2)
        assert 1<=len(rows)<=limit and not rows[-1].endswith('.')
        assert all(f.getlength(row)<=954 for row in rows)
    assert Image.open(io.BytesIO(jpeg(card))).size==(1080,1350)
for row in BANK.splitlines():
    _,i,tag,h,deck,*_=row.split('|')
    check([int(i),tag,h,deck])
for card in CURRENT.values():check(card)
with patch.object(editorial,'news',return_value=[]):
    p=weekly(date(2026,12,29),{'own':[dict(topic='voice',saved=50,comments=10,reach=1000)]},date(2026,12,28))
    assert p['items'][0]['topic']=='voice'
    assert len(set(x['id'] for x in p['items']))==len(p['items'])
    for x in p['items']:check(x['card'])
print('PASS tight typesetting, all current cards, original exercises and no-news fallback')
for text in ['Небо на земле (Acoustic)', 'Как прекрасен этот мир, когда рождается надежда и наступает утро', 'НеразрывноеНазвание'*4, 'Без названия.']:
    f,rows=lines(text,92,880,2)
    assert len(rows)<=2 and all(f.getlength(s)<=880 for s in rows)
    assert ''.join(rows).replace(' ','')==text.replace(' ','').rstrip('.')
    print(f.size,len(rows),round(max(map(f.getlength,rows))))

from chorus import selection,bounds
assert selection("1. First\na\nb\n2. Second\nc\nd\ne\nf",True) is None
assert selection("1. Song\n[Припев]\na\nb\nc\nd\ne",True)['index']==0
assert selection("Припев:\na\nb\nc\nd",False)['index']==0
assert selection("a\nb\nc\nd",False) is None
for sep in ['\n','\n\n']:
    text=sep.join(['A little road','a\nb\nc\nd','A little river','a\nb\nc\nd'])
    chosen=selection(text,False)
    assert chosen['lines'][chosen['index']:chosen['index']+4]==list('abcd')
words=[dict(start=i*1000,end=i*1000+900,line=i,review=False) for i in range(6)]
assert bounds(words,1)==(900,5000)
for row in (words[:4],[dict(w,review=True) for w in words]):
    try:bounds(row,1)
    except ValueError:pass
    else:raise AssertionError('unsafe cue')
print('PASS chorus selection, album boundary, adjacent lines, low confidence')

from motion import draw_rows,font
from unittest.mock import Mock
for title in (False,True):
    f=font(38,title)
    rows=['ФЬЮЧЕ и музыка','цель группы','христианских артистов']
    d=Mock()
    end=draw_rows(d,10,200,f,rows,'black',title)
    calls=d.text.call_args_list
    assert all(c.kwargs['anchor']=='ls' for c in calls)
    y=[c.args[0][1] for c in calls]
    assert y[2]-y[1]==y[1]-y[0]
    boxes=[f.getbbox(s,anchor='ls') for s in rows]
    assert y[0]+boxes[0][1]==200 and y[2]+boxes[2][3]==end
    assert all(y[j]+boxes[j][3]+3<=y[j+1]+boxes[j+1][1] for j in range(2))
print('PASS equal baseline intervals and glyph clearance')
