"""Не даёт затереть правки, сделанные в редакторе Apps Script мимо GitHub.
Каждый живой файл скрипта должен совпадать с одной из версий в истории репозитория."""
import glob, os, subprocess, sys
def run(*a): return subprocess.run(a, capture_output=True, text=True).stdout
bad = 0
files = [f for f in glob.glob(sys.argv[1] + '/*') if f.endswith(('.js', '.gs'))]
if not files: print('::error::Живой код не скачался'); sys.exit(1)
for f in files:
    repo = 'apps-script/' + os.path.splitext(os.path.basename(f))[0] + '.gs'
    live = open(f, encoding='utf-8').read().strip()
    revs = run('git', 'log', '--format=%H', '--', repo).split()
    hit = next((r for r in revs if run('git', 'show', f'{r}:{repo}').strip() == live), None)
    print(repo, 'совпадает с', hit[:7]) if hit else print(f'::error::{repo} меняли мимо GitHub. Сначала перенесите правки в репозиторий.')
    bad += not hit
sys.exit(1 if bad else 0)
