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
        for x in plan['items']:
            body=['']+x['steps']+['']
            assert 5<=len(body)<=10,(x['title'],len(body))
            for i,v in enumerate(body):
                a=frames.slide([x['card'][0],frames.COLORS[0],*x['card'][1:],len(body),v],i)
                assert Image.open(io.BytesIO(a)).size==(1080,1350)
    print('PASS cloud layouts and calendar')
