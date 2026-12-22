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

from catalog import excerpt
assert excerpt("1. First\na\nb\n2. Second\nc\nd\ne\nf",True)==[]
assert excerpt("1. Song\n[Припев]\na\nb\nc\nd\ne",True)==list("abcd")
assert excerpt("Припев:\na\nb\nc\nd",False)==list("abcd")
assert not excerpt("",False)
