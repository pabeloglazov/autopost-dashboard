from datetime import date
from unittest.mock import patch
import issues,frames,motion
from PIL import Image
import io
with patch.object(issues,'news',return_value=[]):
    for ds in ['2026-12-26','2026-12-28','2027-01-04','2027-02-08','2027-03-15']:
        start=date.fromisoformat(ds)
        plan=issues.plan(start,{},start)
        assert len(plan['items'])>=7
        if ds=='2026-12-28':
            assert plan['edition']=='ny17' and len(plan['items'])==13
            assert len({x['id'] for x in plan['items']})==13
            assert sum(len(x['steps'])+2 for x in plan['items'])==74
            for i in range(2):assert len({x['design'][i] for x in plan['items']})==13
        for x in plan['items']:
            body=['']+x['steps']+['']
            assert (len(body)==2 if x['id']=='edition-2026-12-31-2100' else 5<=len(body)<=10),(x['title'],len(body))
            for i,v in enumerate(body):
                a=frames.slide([x['card'][0],x.get('design',[0,frames.COLORS[0]])[1],*x['card'][1:],len(body),v],i)
                assert Image.open(io.BytesIO(a)).size==(1080,1350)
    print('PASS cloud layouts and calendar')
rows=[dict(format='carousel',window='24',reach=500,comments=c,saved=s,topic=t,id=i,ageDays=2)
      for i,(c,s,t) in enumerate([(10,1,'launch'),(1,7,'church'),(4,2,'voice')])]
weights,metrics=issues.score({'own':rows})
assert metrics['24comments']['median']==8 and metrics['24saved']['median']==4
assert weights['voice']==0 and weights['launch']>0
assert issues.score({'own':rows[:2]})[0]['launch']==0
with patch.object(issues,'news',return_value=[]):
    history=[]
    for n in range(25):
        day=date(2027,1,11)+issues.timedelta(days=7*n)
        week=issues.plan(day,{'used':history},day)
        assert len(week['items'])==7
        for post in week['items']:
            assert post['title'] not in history[-104:]
            history.append(post['title'])
            assert 3<=len(post['steps'])<=8
            frames.slide([post['card'][0],frames.COLORS[0],*post['card'][1:],len(post['steps'])+2,''],0)
print('PASS independent metrics, small sample guard, 25 future plans')
for look in range(16):
    src=io.BytesIO()
    Image.new('RGB',(500,500),'#ac4650').save(src,'PNG')
    frame=motion.scene(dict(look=look,title='Длинное название песни для проверки',artist='Исполнитель',album=False),src.getvalue())
    assert frame(60,.5).size==(1080,1920)
print('PASS 16 styles')
