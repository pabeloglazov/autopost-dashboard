"""Score original exercises, not competitor copy. Fetch only first-party news."""
from datetime import date,datetime,timedelta
import html, re, random, io, json, base64, time, concurrent.futures
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
import requests
from PIL import Image, ImageDraw
from motion import font,lines,draw_rows

SOURCES={'VK Музыка':'https://vk.company/ru/press/releases/',
 'Яндекс Музыка':'https://yandex.ru/company/news','Spotify':'https://newsroom.spotify.com/feed/',
 'Apple Music':'https://www.apple.com/newsroom/rss-feed.rss','YouTube':'https://blog.youtube/'}
PRESS={'CCM':'https://www.ccmmagazine.com/feed/','Music Business Worldwide':'https://www.musicbusinessworldwide.com/feed/','UN News':'https://news.un.org/feed/subscribe/ru/news/all/rss.xml'}
SOURCES.update(PRESS)
def headlines(k):
    base=SOURCES[k]
    r=requests.get(base,timeout=7);r.raise_for_status()
    if urlsplit(r.url).hostname!=urlsplit(base).hostname:raise ValueError('host')
    s=r.content.decode('utf8')
    if k in PRESS:
        from email.utils import parsedate_to_datetime
        for v in ET.fromstring(s).findall('.//item'):
            t=v.findtext('title') or ''
            url=v.findtext('link') or ''
            if urlsplit(url).hostname!=urlsplit(base).hostname or not url.startswith('https://'):continue
            if k=='UN News' and not re.search('музык|культур|фестивал|искусств',t,re.I):continue
            yield parsedate_to_datetime(v.findtext('pubDate')).date(),t,url
    elif k=='VK Музыка':
        for url,d,m,y,t in re.findall(r'<a href="(/press/releases/\d+/)"[^>]*>(?:(?!</a>).)*?Subtitle__[^"]+">(\d+) (\w+) (\d+)</div>\s*<div class="Publications_publicationTitle__[^"]+">([^<]+)',s,re.S):
            if 'VK Музык' in t:yield date(int(y),'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split().index(m)+1,int(d)),t,'https://vk.company/ru'+url
    elif k=='Яндекс Музыка':
        for path,d,m,y,t in re.findall(r'href="(/company/news/(\d+)-(\d+)-(\d+)[^"]*)"><h2[^>]*>([^<]+)',s):
            if 'Музык' in t:yield date(int(y),int(m),int(d)),t,'https://yandex.ru'+path
    elif k=='YouTube':
        for url,t,dt in re.findall(r'overview__title">\s*<a href="(https://blog.youtube/[^"]+)"[^>]*>([^<]+)</a>.*?overview__info__date">([^<]+)',s,re.S):
            yield datetime.strptime(dt,'%b %d, %Y').date(),t,url
    else:
        for v in ET.fromstring(s).findall('.//item' if k=='Spotify' else '{*}entry'):
            t=v.findtext('{*}title') or ''
            if k=='Apple Music' and k not in t:continue
            a=v.find('{*}link');url=a.get('href') or a.text
            if urlsplit(url).hostname!=urlsplit(base).hostname:continue
            day=url.split('/')[3] if k=='Spotify' else v.findtext('{*}updated')[:10]
            yield date.fromisoformat(day),t,url

TOPICS={
 'voice':r'вокал|голос|пою|спеть|спо[йю]|singing|vocal',
 'church':r'молит|поклон|служен|церк|хвал|worship|church',
 'words':r'припев|куплет|слов|текст|lyrics|songwriting',
 'video':r'клип|сня[лт]|видео|reels|shorts|video',
 'studio':r'запис|студи|гитар|звук|studio|sound',
 'launch':r'релиз|премьер|площад|плейлист|spotify|музык|release|playlist'}
def topic(s):
    return next((k for k,v in TOPICS.items() if re.search(v,s.lower())),None)

# Each row has independent experiments with the same objective.
BANK="""church|0|Воршип-лидерам|Кто начинает петь первым?|Попробуй оставить начало припева залу.|После куплета дай один аккорд и убери голос на первую фразу. Запиши, где люди уверенно подхватили мелодию.|Какую песню у вас начинают петь ещё до вступления?
church|0|Репетиция|Что услышит человек в последнем ряду?|Отдай телефон тому, кто сидит дальше всех от сцены.|Попроси записать один припев. Послушай его вместе с командой. Выпиши слова, которые потерялись за инструментами.|Что пропало первым?
church|0|Воршип-лидерам|Вся команда знает песню. А зал?|Научи людей одной строке до первого куплета.|Спой короткую фразу и попроси повторить её без музыки. Если люди теряют ноту в одном месте, упрости этот ход.|Какая мелодия далась вашей церкви с первого раза?
voice|3|Два голоса|Нужен ли бэк на каждом слове?|Оставь второй голос только в конце фразы.|Запиши два дубля с разной плотностью бэков. Включи оба с телефона на тихой громкости и сравни, где лучше слышна мысль.|Где у тебя вступает второй голос?
voice|3|Вокал|Где ты берёшь воздух?|Пометь вдохи прямо в тексте песни.|Пройди припев вместе с бэк-вокалистом. Попробуйте взять воздух в разных местах на длинной ноте и послушайте стык.|Есть фраза, на которую тебе вечно не хватает дыхания?
voice|3|Вокал|Третий дубль или первый?|Спрячь номера дублей перед прослушиванием.|Попроси друга включить записи в случайном порядке. Сначала выбери ту, в которой веришь словам. Потом проверь интонацию.|Оставлял в финале голос из демо?
words|4|Авторам|Эта строка могла быть в любой песне?|Замени одно общее слово деталью из своей жизни.|Вспомни, где ты был, когда появилась песня. Запиши три детали этого места. Одну попробуй вплести в первый куплет.|Что ты видишь, когда поёшь первую строку?
words|4|Авторам|Как назовут песню без тебя?|Спой припев другу и попроси придумать название.|Не показывай рабочее название. Спроси через день, какие слова он ввёл бы в поиск, чтобы найти твою песню.|Тебе когда-нибудь переименовывали песню слушатели?
words|4|Авторам|Зачем здесь второй куплет?|Перескажи каждый куплет одним предложением.|Если получились одинаковые предложения, попробуй поменять точку зрения. Что случилось после молитвы из первого куплета?|С чего ты обычно начинаешь второй куплет?
video|2|Съёмка|Кто досмотрит вступление?|Начни один монтаж со строки, другой с лица.|Покажи оба варианта по одному разу разным друзьям. Спроси, о чём песня, пока они ещё не успели прочитать подпись.|Что первым появляется в твоём клипе?
video|2|Короткие видео|Где обрезать припев?|Попробуй закончить ролик на вдохе перед повтором.|Склей конец с первым кадром. Включи три повтора подряд и послушай, в каком месте хочется поправить ритм.|У какой песни ты не сразу заметил повтор?
video|2|Съёмка|Слышно ли песню без звука?|Посмотри свой ролик в полной тишине.|Проверь первый кадр и субтитры на маленьком экране. Попроси человека вслух прочитать припев в темпе ролика.|Какую строчку пришлось задержать на экране?
studio|11|Домашняя запись|Слышишь комнату в записи?|Запиши одну фразу в двух местах с одинакового расстояния.|Сравни запись у окна и у шкафа с одеждой. Для сравнения выровняй громкость и дослушай тишину после последнего слова.|Где у тебя дома самый приятный звук?
studio|11|Аранжировка|Кто спорит с голосом?|Убери один инструмент на весь первый куплет.|Верни его только в припеве. Попроси музыканта послушать обе версии и сказать, где впервые захотелось подпеть.|Какую партию было жалко выключать?
studio|11|Запись|Зачем сохранять репетицию?|Оставь диктофон включённым между дублями с согласия команды.|Переслушай переходы и короткие импровизации. Найди один удачный ход и сыграй его как вступление.|Что случайно попало в финальную запись?
launch|8|Перед релизом|Сможешь рассказать о песне за 10 секунд?|Запиши голосовое так, будто отправляешь его одному другу.|Скажи, почему написал песню и кому она может пригодиться сегодня. Самую живую фразу поставь первой в анонсе.|Кому ты первым отправишь ссылку?
launch|9|После релиза|Что показать через неделю после премьеры?|Найди самый ранний набросок песни.|Поставь рядом десять секунд демо и тот же момент из релиза. В подписи объясни одно решение, которое изменило звучание.|Что осталось от первой версии?
launch|7|Промо|Как попросить о репосте?|Собери маленький набор для тех, кто хочет поддержать релиз.|Отправь обложку, короткий вертикальный фрагмент и одну проверенную ссылку. Оставь человеку возможность написать о песне своими словами.|Что тебе самому удобнее переслать другу?"""
ART={0:'#F7C531',2:'#D92F16',3:'#19B5A5',4:'#C5B2FA',7:'#FCA9AE',8:'#C4DE78',9:'#FF9F7A',11:'#19B5A5'}
def jpeg(v):
    idx,tag,title,deck=v
    im=Image.new('RGB',(1080,1350),ART[idx]);d=ImageDraw.Draw(im)
    fg='white' if idx==2 else '#171624'
    logo=Image.open('media/logo-'+('white' if idx==2 else 'dark')+'.png').convert('RGBA').resize((232,34))
    im.paste(logo,(788,66),logo)
    d.text((62,58),tag.lower(),font=font(36,False),fill=fg)
    y=270
    for text,size,n in [(title,90,2),(deck,48,3)]:
        f,a=lines(text,size,954,n,n==2)
        normal=round(f.size*(.97 if n==2 else 1.01))
        bottom=draw_rows(d,60,y,f,a,fg,n==2)
        y=max(y+len(a)*normal,bottom)+26
    if y>725:raise ValueError('overflow')
    art=Image.open(f'media/art{idx}.png').convert('RGBA')
    im.paste(art,(0,702),art)
    b=io.BytesIO();im.save(b,'JPEG',quality=94,subsampling=0)
    return b.getvalue()

def news(today):
    def load(k):
        try:return [(d,' '.join(html.unescape(t).split()),url,k) for d,t,url in headlines(k)
                    if 0<=(today-d).days<=20 and len(t.strip())<=154 and not re.search('[<>@#]',t)]
        except Exception:return []
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        return sorted([a for group in pool.map(load,SOURCES) for a in group],reverse=True)
def weekly(start,data,today):
    rng=random.Random(start.isoformat())
    own=data.get('own',[])
    scores={k:[0,0] for k in TOPICS}
    for a in own:
        k=a.get('topic') or topic(a.get('text',''))
        if k in scores and a.get('reach') and a.get('saved') is not None and a.get('comments') is not None:
            scores[k][0]+=min(30,1000*(a['saved']+a['comments'])/max(100,a['reach']))
            scores[k][1]+=1
    weight={k:s/(n+2) for k,(s,n) in scores.items()}
    for a in data.get('other',[]):
        k=topic(a.get('text',''))
        if k:weight[k]+=min(2,1000*a['comments']/max(1000,a.get('followers') or 0))*.25
    used=set(data.get('used',[])); picks=[]; chosen=set()
    # Discuss a verified announcement with a related exercise, never infer platform features from a trend.
    stories=news(today)
    for d,t,url,platform in sorted(stories,key=lambda a: a[3] not in ('VK Музыка','Яндекс Музыка')):
        if url in used or (start-d).days>21:continue
        options=[
            ('итоги|replay|wrapped','Какую цифру ты бы показал слушателям?','Выбери один город из своей статистики. Спой припев для людей, которые слушают тебя там.'),
            ('selfie sing|karaoke|караоке','Сможешь спеть свою песню без подсказки?','Убери основной голос в своей записи. Проверь, где хочется вступить раньше времени.'),
            ('playlist|плейлист','С какой песни начать плейлист?','Поставь свой трек между двумя близкими по настроению песнями и послушай оба перехода.'),
            ('ии-компаньон|рекомендац|discovery','Как описать песню без жанра?','Назови момент, когда твой трек хочется включить. Попроси слушателя сделать то же самое.'),
            ('shorts|short-form','Как начать короткое видео?','Сними три разных первых кадра на один припев и сравни, какой лучше передаёт его смысл.'),
            ('on stage|live performance|music nights|концерт','Что останется от песни на живом концерте?','Сыграй припев без фонограммы. Оставь только то, что сможешь повторить на маленькой сцене.')]
        pair=next(((h,b) for pattern,h,b in options if re.search(pattern,t,re.I) and h not in used),None)
        if not pair:continue
        h,b=pair
        art={'VK Музыка':9,'Яндекс Музыка':4,'Apple Music':7,'YouTube':2,'Spotify':8}[platform]
        picks.append(dict(title=h,card=[art,platform,h,b],caption=f'{h}\n\n{platform} • {d:%d.%m.%Y}\n«{t}»\n\n{b}\n\n{url}',source=url,topic='launch'))
        break
    candidates=[]
    for row in BANK.splitlines():
        k,i,tag,h,b,tip,q=row.split('|')
        candidates.append((weight[k]+rng.random()*3,k,int(i),tag,h,b,tip,q))
    releases=[a['title'] for a in data.get('tracks',[]) if 1<len(a.get('title',''))<=45]
    for variation in range(3):
        for _,k,i,tag,h,b,tip,q in sorted(candidates,reverse=True):
            if k in chosen or (picks and picks[-1]['card'][0]==i):continue
            if variation==1:h,q=q,h
            if variation==2:
                if not releases:continue
                name=rng.choice(releases)
                h=f'«{name}» • {tag.lower()}'
                tip=f'Включи «{name}» и послушай, как звучит припев. Теперь возьми свою песню. '+tip
            if h in used:continue
            card=[i,tag,h,b]
            try:jpeg(card)
            except ValueError:continue
            picks.append(dict(title=h,card=card,caption=h+'\n\n'+b+' '+tip+'\n\n'+q,topic=k))
            chosen.add(k)
            if len(picks)==7:break
        if len(picks)==7:break
    # Last slot without news, or after exhausting the initial headlines.
    prompts=[
     ('Попробуй спеть без гитары','Запиши голос в тишине. Слышна ли смена куплета и припева без аккордов?'),
     ('Пятнадцать секунд на песню','Оставь только одну фразу и один музыкальный ответ. Что ты выберешь?'),
     ('Песня глазами новичка','Дай послушать демо человеку вне команды. Попроси пересказать его одной фразой.'),
     ('Проверка на одном аккорде','Спой мелодию под одну ноту баса. В каком месте хочется сменить гармонию?'),
     ('Два темпа для одного припева','Запиши строчку чуть медленнее и чуть быстрее. Где лучше слышны слова?'),
     ('Сними один дубль','Поставь телефон на уровне глаз. Спой куплет одному человеку за камерой.'),
     ('Пауза вместо барабанов','Оставь один такт тишины перед припевом. Захотелось вступить раньше?')]
    rng.shuffle(prompts)
    for name in releases:
        if len(picks)>=7:break
        for h,b in prompts:
            title=f'{h} • «{name}»'
            if title in used:continue
            card=[3,'Творческое задание',title,b]
            try:jpeg(card)
            except ValueError:continue
            picks.append(dict(title=title,card=card,caption=title+'\n\nВозьми для разбора «'+name+'» или свою песню. '+b+'\n\nЧто изменилось в звучании?',topic='voice'))
            break
    for n,p in enumerate(picks):
        ds=(start+timedelta(days=n)).isoformat()
        p.update(id='editorial-'+ds,date=ds,artist='',link='',time='18:30')
    return dict(start=start.isoformat(),items=picks,counts=dict(own=len(own),competitors=len(data.get('other',[])),headlines=len(stories)),scores=weight)

# Current-week cards share the same typography as automatically selected cards.
CURRENT={
 '5.jpg':[3,'instagram','С кем ты споёшь второй куплет?','Запиши первый куплет один, а для второго позови в соавторы вокалиста'],
 '6.jpg':[2,'youtube','Как из Shorts перейти к полной песне?','В Студии YouTube открой «Видео по теме» и выбери полную запись с канала'],
 '10.jpg':[7,'apple music','Как оживить обложку для сторис?','Открой Promote в Apple Music for Artists и сделай короткое видео из обложки'],
 '11.jpg':[0,'воршип-лидерам','Зал молчит из-за тональности?','Спойте припев на тон ниже и попросите подпеть того, кто обычно за пультом'],
 '12.jpg':[4,'яндекс музыка','Где включить анонс до премьеры?','В BandLink открой кабинет Яндекс Музыки и выбери «Новые и будущие релизы»']}
