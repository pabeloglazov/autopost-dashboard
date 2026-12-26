"""Run from the private design studio with PYTHONPATH pointing at renderer/."""
import sys
from pathlib import Path
from frames import slide,proof_path
from issues import FIRST,FIXED,approved_issue,SIGN
source,target=map(Path,sys.argv[1:])
target.mkdir(exist_ok=False)
for row in FIXED:
    if not FIRST<=row[0]<='2027-01-03':continue
    x=approved_issue(row)
    folder=source/(x['date']+' '+x['time'].replace(':','-'))
    if not x['steps']:
        assert (folder/'Подпись.txt').read_text()==x['caption']+'\n\n'+SIGN
    for i,b in enumerate(['']+x['steps']+['']):
        v=[*x['design'],*x['card'][1:],2+len(x['steps']),b]
        data=(folder/f'{i+1:02}.jpg').read_bytes()
        assert data==slide(v,i), (x['id'],i)
        (target/proof_path(v,i).name).write_bytes(data)
assert len(list(target.glob('*.jpg')))==74
