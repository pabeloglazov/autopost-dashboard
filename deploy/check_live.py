"""Не даёт затереть правки, сделанные в редакторе Apps Script мимо GitHub.
Живой код должен совпадать с одной из версий apps-script/Code.gs в истории репозитория."""
import subprocess, sys
F = 'apps-script/Code.gs'
live = open(sys.argv[1], encoding='utf-8').read().strip()
revs = subprocess.run(['git', 'log', '--format=%H', '--', F], capture_output=True, text=True, check=True).stdout.split()
for r in revs:
    old = subprocess.run(['git', 'show', f'{r}:{F}'], capture_output=True, text=True).stdout.strip()
    if old == live:
        print('Живой код совпадает с версией', r[:7]); sys.exit(0)
print('::error::Живой скрипт меняли мимо GitHub. Сначала перенесите эти правки в apps-script/Code.gs.')
sys.exit(1)
