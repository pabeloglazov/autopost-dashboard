"""Hand-edited RU exercises. Six frames per issue, including the exact footer."""
from datetime import date,timedelta
from statistics import median
import hashlib, re, json
from editorial import BANK,news,topic,TOPICS
SIGN='ФЬЮЧЕ — это христианский музыкальный лейбл, цель которого помогать взращивать известность христианских артистов и качество их контента'
FIRST='2026-12-28'
# date, Moscow time, motif, topic, tag, headline, short premise, four actions, closing question
SPECIAL="""2026-12-26|13:00|7|video|apple music|Как оживить обложку для сторис?|Сделай короткое приглашение послушать песню|Открой Promote в Apple Music for Artists и выбери релиз|Посмотри, какие варианты оформления доступны для этой песни|Выбери вертикальный вариант и проверь, видно ли название|Сохрани результат и открой на телефоне перед публикацией|Какой кадр ты оставишь первым?
2026-12-27|17:00|0|church|воршип-лидерам|Зал молчит из-за тональности?|Сравни два варианта одного припева на репетиции|Выбери отрывок с самой высокой нотой|Спойте его в обычной тональности вместе с тем, кто слушает из зала|Повторите на тон ниже, сохранив темп|Спроси, где было удобно петь и верхние, и нижние ноты|На какой ноте зал обычно замолкает?
2026-12-28|14:00|4|launch|перед релизом|Куда ведёт ссылка на премьеру?|Проверь страницу BandLink глазами слушателя|Открой ссылку в приватной вкладке телефона без входа в свой кабинет|Сверь имя артиста, обложку, название версии и дату|Проверь каждую видимую кнопку до перехода на нужную площадку|Отправь ссылку другу и попроси назвать действие, которое он увидел первым|Что оказалось сложнее всего найти?
2026-12-29|18:30|12|launch|авторам|Кто ещё звучит в песне?|Собери титры сингла до публикации|Выпиши всех участников, включая приглашённых музыкантов и бэк-вокалистов|Рядом с именем укажи, что именно сделал человек|Дай каждому проверить написание своего имени и роль|Сохрани шаблон для описания клипа. Имя на площадках • вклад в песню • профиль|Чей вклад чаще всего забывают указать?
2026-12-30|18:30|13|church|воршип-лидерам|Вся команда знает песню. А зал?|Научи людей одной строке до первого куплета|Выбери самую короткую фразу припева без сложного распева|Спой её один раз под тихий аккорд|Дай понятный знак рукой и оставь паузу для ответа|Верни эту фразу в припеве и послушай, слышно ли зал без бэк-вокала|Как ты показываешь залу момент вступления?
2026-12-31|16:30|14|words|итоги года|Кому ты посвятишь последний припев?|Сними короткое спасибо человеку, который был рядом в этом году|Вспомни один момент, когда кто-то помог закончить песню|Назови поступок. Например, человек остался после репетиции и помог с финалом|Спой ему фрагмент, который тогда получился|Отправь запись лично и спроси разрешение, прежде чем делиться ей публично|Кому ты отправишь это видео?
2027-01-01|18:30|15|church|новый год|Как начнётся ваш первый сет года?|Попробуй собрать его вокруг одной мысли|Запиши одним предложением, о чём хочется спеть вместе в начале года|Подбери две песни, которые по-разному раскрывают эту мысль|Проговори вслух последнюю строку первой и начало второй песни|Убери длинное объяснение и проверь, понятен ли переход без него|Какую песню вы споёте первой?
2027-01-02|18:30|3|voice|вокал|Третий дубль или первый?|Спрячь номера дублей перед прослушиванием|Попроси друга обозначить две записи буквами А и Б в случайном порядке|Выровняй громкость и включи один и тот же куплет|Отметь, где слова слышны яснее, а где больше веришь голосу|Запиши свой выбор до того, как узнаешь номер дубля|Ты хоть раз возвращался к первому дублю?
2027-01-03|11:00|16|studio|репетиция|Если останется десять минут?|Сохрани короткий план проверки перед выходом|Две минуты на начало. Договоритесь, кто даёт первый знак|Три минуты на переход между самыми непохожими песнями|Три минуты на сложное вступление после паузы|Две минуты на финал. Пройдите последний аккорд и общую остановку|Что ты проверишь первым?
2027-01-03|18:30|17|video|короткие видео|Где обрезать припев?|Попробуй закончить ролик на вдохе перед повтором|Начни чуть раньше первого слова, чтобы сохранить первую согласную|Дослушай последнюю гласную и оставь её целиком|Первый вариант закончи перед вдохом, второй сразу после него|Включи каждый вариант три раза подряд. В каком меньше слышен стык?|Ты обычно оставляешь вдох или убираешь?
2027-01-04|18:30|18|launch|доступная афиша|Если закрыть картинку, куда идти?|Ко Всемирному дню азбуки Брайля проверь приглашение на концерт|Собери в первую строку название группы, дату, время и город|Укажи адрес, с какой улицы зайти и на каком этаже зал|Включи чтение с экрана. Понятно ли, где зарегистрироваться?|Добавь контакт для вопросов и проверь, что он есть в самой подписи|Удастся найти зал по одной подписи?"""
SOURCES={'2026-12-26':'https://artists.apple.com/support/3392-make-most-promote','2026-12-28':'https://band.link/info/presave-page','2027-01-04':'https://www.un.org/en/observances/braille-day'}
FIXED=[r.split('|') for r in SPECIAL.splitlines()]
def score(data):
    # Compare like formats within one observation window. Limit tiny-base influence.
    groups={};results={}; weights={k:0 for k in TOPICS}
    for r in data.get('own',[]):
        if r.get('format')!='carousel' or not r.get('reach') or any(r.get(k) is None for k in ('saved','comments')):continue
        groups.setdefault(r['window'],[]).append(r)
    for age,rows in groups.items():
        for key in ('comments','saved'):
            rates=[1000*r[key]/r['reach'] for r in rows]
            mid=median(rates)
            results[age+key]=dict(n=len(rows),median=round(mid,2),examples=[
                [rows[i].get('id'),rows[i][key],rows[i]['reach'],round(rates[i],2)]
                for i in (rates.index(max(rates)),rates.index(min(rates)))])
            if len(rows)<3:continue
            for r,v in zip(rows,rates):
                k=r.get('topic')
                if k in weights:weights[k]+=max(-2,min(2,(v-mid)/(mid+2)))*min(1,r['reach']/300)/len(rows)
    for row in data.get('other',[]):
        k=topic(row.get('text',''))
        if k:weights[k]+=min(.04,row['comments']/max(1000,row.get('followers') or 0))
    for age in ('24','72'):
        for metric in ('saved','comments'):
            short=[1000*r[metric]/r['reach'] for r in groups.get(age,[]) if r.get('ageDays',99)<7]
            if short:results['week'+age+metric]=dict(n=len(short),median=round(median(short),2))
    for low,high in ((0,24),(24,72),(72,84)):
        rows=[r for r in data.get('threads',[]) if low<=r['age']<high and r['views']>0]
        if len(rows)<3:continue
        rates=[r['replies']*1000/r['views'] for r in rows]
        mid=median(rates)
        results['threads'+str(low)]=dict(n=len(rows),median=round(mid,2))
        for r,v in zip(rows,rates):
            k=topic(r['text'])
            if k:weights[k]+=max(-1,min(1,(v-mid)/(mid+5)))*min(1,r['views']/300)*.15/len(rows)
    return weights,results

def issue(row,source='',lead=''):
    ds,hm,art,k,tag,h,b,*steps,q=row
    steps=[v.rstrip('.') for v in steps]
    text='\n\n'.join(filter(None,[h,lead,b.rstrip('.')+'.','\n'.join(f'{j}. {s}' for j,s in enumerate(steps,1)),q]))
    return dict(id='edition-'+ds+'-'+hm.replace(':',''),date=ds,time=hm,artist='',link='',title=h,
        card=[int(art),tag.lower(),h,b.rstrip('.')],steps=steps,caption=text,topic=k,source=source,
        goal='comments' if k in ('church','words') else 'saved')

def plan(start,data,today):
    weights,report=score(data)
    used=set(v for v in data.get('used',[]) if v.startswith('https://'))
    titles=[v for v in data.get('used',[]) if not v.startswith('https://')]
    used.update(titles[-110:])
    avoid={v.split(' · ')[-1] for v in titles[-15:]}
    headlines=news(today)
    recent=[s for s in headlines if 0<=(today-s[0]).days<=3 and s[2] not in used]
    items=[]; selected=set()
    for i in range(7):
        day=start+timedelta(days=i);ds=day.isoformat()
        fixed=[r for r in FIXED if r[0]==ds]
        if day<today and not fixed:continue
        if fixed:
            items.extend(issue(r,SOURCES.get(ds,'')) for r in fixed)
            continue
        lead=url=''
        event=calendar_event(day)
        if event:
            k,lead,url=event
        elif day>=today and day<=today+timedelta(days=2) and recent:
            match=next((v for v in recent if topic(v[1]) and re.search('song|music|artist|релиз|музык|артист|worship|gospel',v[1],re.I) and not re.search('death|dies|dead|trag|war |attack|смерт|трагед|погиб',v[1],re.I)),None)
            if match:
                d,t,url,platform=match;recent.remove(match)
                lead=f'{platform} · {d:%d.%m.%Y}\n{url}'
                k=topic(t)
        bank=[]
        for raw in (BANK+'\n'+EXTRA).splitlines():
            row=raw.split('|')
            if row[3] in avoid:continue
            if row[3] in used:
                for variant,assignment in TESTS:
                    name=variant+' · '+row[3]
                    if name not in used:
                        row[3]=name
                        row[5]+=' '+assignment
                        break
                else:continue
            bank.append(row)
        if not bank:continue
        if lead and not any(r[0]==k for r in bank):lead=url=''
        def rank(r):
            return (int(bool(lead) and r[0]==k),r[0] not in selected,weights[r[0]],hashlib.sha256((ds+r[3]).encode()).hexdigest())
        cat,art,tag,h,b,tip,q=max(bank,key=rank)
        if lead and cat!=k:lead=url=''
        used.add(h);avoid.add(h.split(' · ')[-1]);selected.add(cat)
        tips=re.split(r'(?<=[.!?]) +',tip)
        steps=[b]+tips
        if len(steps)<3:steps.append('Попроси друга сравнить оба варианта и записать первое впечатление')
        item=issue([ds,'18:30',art,cat,tag,h,q,*steps,q],url,lead)
        if not lead:
            lead={'church':'Попробуй на ближайшей репетиции с командой прославления','launch':'Проверь перед тем, как делиться музыкой','video':'Для следующего короткого видео','words':'Упражнение для автора песни','voice':'Попробуй на вокальной репетиции','studio':'Сравни два варианта звучания'}[cat]
        item['caption']=h+'\n\n'+lead+'\n\n'+item['caption'].split('\n\n')[-2]+'\n\n'+q
        items.append(item)
    return dict(start=start.isoformat(),items=items,counts=dict(own=len(data.get('own',[])),competitors=len(data.get('other',[])),headlines=len(headlines)),scores=weights,report=report,
        calendar=[(str(today+timedelta(days=i)),calendar_event(today+timedelta(days=i))) for i in range(14) if calendar_event(today+timedelta(days=i))],
        signals=[[str(d),platform,t,url] for d,t,url,platform in recent[:8]])

def calendar_event(d):
    days={'12-31':('words','В последний день года вспомни, кто помог тебе закончить песню.'),
          '01-01':('church','С чего начнётся первое служение года?'),
          '01-04':('launch','4 января — Всемирный день азбуки Брайля. Проверь, понятен ли анонс без картинки.'),
          '02-13':('studio','Во Всемирный день радио послушай свою песню через маленький динамик.'),
          '02-21':('words','В Международный день родного языка проверь, легко ли произнести текст песни.'),
          '03-21':('words','Во Всемирный день поэзии прочитай куплет без мелодии.'),
          '04-30':('studio','В Международный день джаза оставь в репетиции место для импровизации.'),
          '06-21':('voice','В День музыки попробуй спеть одну песню во дворе.'),
          '10-01':('voice','К Международному дню музыки приготовь короткий акустический сет.'),
          '12-25':('church','Если ваша община отмечает Рождество сегодня, попробуйте спеть вместе с залом.'),
          '01-07':('church','Если ваша община празднует Рождество сегодня, начните со знакомого припева.')}
    v=days.get(d.strftime('%m-%d'))
    if v:return (*v,'https://www.un.org/en/observances/international-days-and-weeks' if d.strftime('%m-%d') in ('01-04','02-13','02-21','03-21','04-30') else '')

EXTRA="""church|13|воршип-лидерам|Кто даст знак после паузы?|Пройдите конец молитвы и первое вступление без слов.|Договоритесь об одном видимом жесте. Попроси музыканта в дальнем углу повторить его в ответ.|Без какого сигнала тебе сложнее всего вступить?
launch|18|афиша|Что видно издалека?|Покажи приглашение на маленьком экране на три секунды.|Спроси друга, где будет концерт и во сколько начало. Увеличь только то, что он не успел заметить.|Какое слово первым бросилось в глаза?
voice|20|вокал|Когда вступать второму голосу?|Спойте первый куплет в унисон.|Добавьте гармонию только на последней фразе. Послушайте, где в тексте появился новый акцент.|На каком слове хочется услышать второй голос?
words|12|авторам|Кому ты это поёшь?|Подчеркни все обращения в первом куплете.|Проверь, кому адресован припев. Если адресат сменился, найди строчку, которая объясняет этот переход.|В какой момент рассказ становится молитвой?
studio|19|аранжировка|Что будет, если убрать бас?|Отключи бас на два такта перед припевом.|Верни его на первую долю. Сравни с версией, в которой бас играет всё время.|Где сильнее ощущается начало припева?
video|21|съёмка|Где оставить место для текста?|Открой камеру и включи вертикальный формат.|Сними два кадра, оставив свободное место слева и справа по очереди. Наложи самую длинную фразу и проверь, видно ли лицо.|Какой кадр ты выбрал?
launch|14|после концерта|Как поблагодарить площадку?|Выбери один живой момент вечера.|Уточни у команды имена тех, кто помог. Напиши, что именно получилось благодаря им.|Кто остался за кадром?
church|16|служение|Хватит ли времени на финал?|Посчитай время переходов вместе с песнями.|Оставь минуту на неожиданную паузу. Отметь повтор, который можно пропустить по сигналу ведущего.|Как вы договариваетесь о короткой версии?
studio|11|сведение|Пропадает голос на телефоне?|Послушай куплет на небольшой громкости.|Приглуши инструмент, который играет одновременно с вокалом. Проверь на том же устройстве и на той же громкости.|Какое слово стало слышно яснее?
words|15|авторам|О чём спеть во втором куплете?|Представь, что действие перенеслось на следующее утро.|Запиши три детали, которые изменились. Выбери одну и начни с неё следующую строфу.|Какая деталь изменила всю историю?"""
# Rotate real assignments along with their evaluation method, even between news cycles.
TESTS=[
 ('В паре','Попроси друга показать точный момент, который он запомнил'),
 ('На репетиции','Попроси двух участников по отдельности описать, что изменилось'),
 ('До и после','Сохрани первый вариант и сравни его с результатом в конце дня'),
 ('Свежий взгляд','Покажи результат человеку вне команды и запиши первую реакцию'),
 ('На следующий день','Вернись к результату завтра и запиши одну вещь, которую хочется оставить'),
 ('За пять минут','Поставь таймер на пять минут и выбери одно изменение для следующей попытки')]
