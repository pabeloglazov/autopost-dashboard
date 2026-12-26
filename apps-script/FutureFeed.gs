// Pavel / Codex. Feed only. Stories and Threads keep their own queues.
const FF_URL='https://fuche-feed-440349530764.us-central1.run.app';
const FF_LOG='fuche-feed-log.json';
const FF_NATIVE=['valsNadezhdy','niVysotaNiGlubina','rozhden'];
function futureConfig_(){
  const it=folder_().getFilesByName('fuche-feed-control.json');
  if(!it.hasNext())throw Error('configuration');
  const cfg=JSON.parse(it.next().getBlob().getDataAsString());
  if(it.hasNext()||cfg.url!==FF_URL||!cfg.key)throw Error('configuration');
  return cfg;
}
function futureCall_(cfg,path,body){
  const r=UrlFetchApp.fetch(FF_URL+path,{method:'post',...(body?{contentType:'application/json',payload:JSON.stringify(body)}:{}),headers:{'X-Feed-Key':cfg.key},followRedirects:false,muteHttpExceptions:true});
  if(r.getResponseCode()!==200)throw Error('renderer '+r.getResponseCode());
  return JSON.parse(r.getContentText());
}
function futureClock_(){return Utilities.formatDate(new Date(),'Europe/Moscow','yyyy-MM-dd HH:mm');}
function futureNorm_(s){return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]/g,'');}
function futureKey_(x){return x.artist?futureNorm_(x.artist)+'/'+futureNorm_(x.title):x.id;}
function futureMatch_(x,m){
  const s=futureNorm_(m.caption);
  if(x.artist)return s.includes(futureNorm_(x.title))&&s.includes(futureNorm_(x.artist.split(/ feat\.|,| & /i)[0]));
  return s.includes(futureNorm_(x.caption).slice(0,42));
}
function futureRecent_(token){
  if(api_('get','/me?fields=username',token).username!=='futurepeoplemusic')throw Error('account');
  const data=api_('get','/me/media?fields=id,caption,permalink,timestamp&limit=100',token).data;
  if(!Array.isArray(data)||!data.length)throw Error('history');
  return data;
}
function futureLive_(url){
  if(!/^https:\/\/band\.link\/[\w.-]+\/?$/.test(url))return false;
  const r=UrlFetchApp.fetch(url,{muteHttpExceptions:true,headers:{'Accept-Language':'ru'}});
  return r.getResponseCode()===200&&/class="el-link__action"[^>]*>\s*(Слушать|Listen)\s*</i.test(r.getContentText());
}
function futureStatus_(){
  const cfg=futureConfig_(), clock=futureClock_();
  const status={version:13,ok:true,enabled:cfg.enabled,clock,last:PROPS.getProperty('FUTURE_FEED_HEALTH'),
    timer:ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='threadsTick'),
    log:readJson_(FF_LOG).slice(-15)};
  try{
    const list=futureCall_(cfg,'/day').items;
    status.today=list.filter(x=>clock.slice(0,10)<FF_START||x.artist||x.carousel).map(x=>[x.title,x.time,x.blocked||'ready']);
  }catch(_){status.renderer='unavailable';}
  try{status.recent=futureRecent_(token_('future')).slice(0,4).map(m=>m.permalink);}catch(_){status.instagram='unavailable';}
  status.linkTest=PROPS.getProperty('FF_LINK_TEST');
  const probe=PROPS.getProperty('FF_PROBE');
  if(probe&&/^\d+$/.test(probe))try{status.test=api_('get','/'+probe+'?fields=status_code',token_('future')).status_code;}catch(_){status.test='expired';}
  const plans=ffPlans_().weeks;
  const ds=clock.slice(0,10),week=plans[ffWeek_(ds)];
  if(week?.version===11&&ds>=FF_START){
    status.today=status.today||[];
    for(const x of week.items.filter(x=>x.date===ds))status.today.push([x.title,x.time,x.steps.length+2]);
  }
  status.plans=Object.keys(plans).sort().slice(-2).map(k=>{
    const p=plans[k];return {start:k,edition:p.edition,at:p.at,releases:p.releases,report:p.report,calendar:p.calendar,signals:p.signals,counts:p.counts,hope:p.hope,preview:p.preview,slots:p.items.map(x=>[x.date,x.title,x.source||'',x.time,(x.steps||[]).length+2])};
  });
  return status;
}
function futureTick_(){
  const now=futureClock_(),date=now.slice(0,10),hm=now.slice(11);
  if(hm<'08:00')return;
  const claimed=withLock_(()=>{
    if(Number(PROPS.getProperty('FUTURE_FEED_BUSY'))>Date.now())return false;
    PROPS.setProperty('FUTURE_FEED_BUSY',String(Date.now()+390000));return true;
  });
  if(!claimed)return;
  let stage='config';
  const health=s=>PROPS.setProperty('FUTURE_FEED_HEALTH',now+' '+s);
  try{
    const cfg=futureConfig_();
    stage='catalog';
    const q=futureCall_(cfg,'/day');
    if(q.date!==date)throw Error('date');
    const log=readJson_(FF_LOG);
    const save=()=>writeJson_(FF_LOG,log);
    try{ffArrange_(cfg,q,log,hm);}catch(_){console.warn('Weekly plan unavailable');}
    const due=q.items.filter(x=>x.date===date&&(x.time<=hm||x.carousel)&&
      (date<FF_START||x.artist||x.card||x.carousel));
    if(cfg.enabled && log.length){
      try{futureInsights_(log,token_('future'),save);}catch(_){console.warn('Insights unavailable');}
    }
    if(!due.length && !(cfg.probe && !cfg.enabled))return health(q.planMissing?'check daily plan':'idle');
    stage='instagram';
    const token=token_('future'),recent=futureRecent_(token);
    // One private, unposted container to verify Meta ingestion during commissioning.
    if(!cfg.enabled && cfg.probe===true && !PROPS.getProperty('FF_PROBE') && date==='2026-12-22'){
      const demo=q.items.find(x=>x.link==='https://band.link/valsNadezhdy');
      if(demo){
        PROPS.setProperty('FF_LINK_TEST',String(futureLive_(demo.link)));
        stage='probe';
        const v=futureCall_(cfg,'/build/'+demo.id);
        PROPS.setProperty('FF_PROBE','started');
        const id=api_('post','/me/media',token,{media_type:'REELS',video_url:FF_URL+v.video,cover_url:FF_URL+v.cover,share_to_feed:'true'}).id;
        PROPS.setProperty('FF_PROBE',String(id));
      }
    }
    let pending=[];
    for(const x of due){
      const key=futureKey_(x);
      let rec=log.find(r=>r.id===x.id||r.key===key||(x.link&&r.link===x.link));
      if(rec&&rec.state==='published')continue;
      const hit=recent.find(m=>(rec&&rec.media&&rec.media===m.id)||futureMatch_(x,m));
      if(!rec){
        rec={id:x.id,key,link:x.link,title:x.title,topic:x.topic||'',source:x.source||'',date,state:'waiting'};
        log.push(rec);save();
      }
      const set=state=>{rec.state=state;rec.at=futureClock_();save();};
      if(hit){rec.publishedAt=hit.timestamp;rec.url=hit.permalink;rec.media=hit.id;set('published');continue;}
      if(FF_NATIVE.includes(x.link.split('/').pop())){set('native');continue;}
      if(rec.state==='sending'||rec.state==='accepted'){pending.push('review '+x.title);continue;}
      if(x.blocked){pending.push(x.blocked+' '+x.title);continue;}
      stage='BandLink';
      if(x.artist&&!futureLive_(x.link)){pending.push('presave '+x.title);continue;}
      if(cfg.enabled!==true)continue;
      if(date>=FF_START){
        if(!ffAllowance_(date,recent,log,q.releases,x.artist)){pending.push('weekly limit '+x.title);continue;}
        if(recent.some(m=>Date.now()-Date.parse(m.timestamp)<45*60000)){pending.push('spacing');continue;}
        if(x.card||x.artist){
          if(x.artist&&x.date>'2027-01-03'&&!rec.design){
            try{x.order=futureCall_(cfg,'/palette',{id:x.id}).order;}catch(_){console.warn('Palette fallback');}
          }
          const design=rec.design&&rec.format&&!log.slice(-14).some(r=>r!==rec&&r.state==='published'&&r.design&&
            (r.design[0]===rec.design[0]||r.design[1]===rec.design[1]))?rec.design:ffDesign_(x,log);
          if(JSON.stringify(rec.design)!==JSON.stringify(design)){
            delete rec.container;delete rec.children;delete rec.revision;
          }
          rec.design=design;rec.format=x.artist?'reel':'carousel';save();
        }
        if(x.card){
          stage='pages';
          x.revision=JSON.stringify([x.caption,x.steps,rec.design]);
          x.carousel=rec.container&&rec.revision===x.revision?[]:
            futureCall_(cfg,'/batch',{design:rec.design,card:x.card,steps:x.steps}).children;
          if(!rec.container&&(!Array.isArray(x.carousel)||(ffGreeting_(x)?x.carousel.length!==2:x.carousel.length!==x.steps.length+2)||x.carousel.length>10))throw Error('slides');
        }
      }
      if(x.carousel){
        if(rec.state==='scheduled'&&rec.revision===x.revision&&hm<x.time)continue;
        stage='carousel';
        if(!ffPrepare_(x,rec,token,save)){set('preparing');continue;}
      }
      if(!rec.container){
        stage='render';
        if(x.card)throw Error('missing carousel');
        const v=futureCall_(cfg,'/build/'+encodeURIComponent(x.id),rec.design?{look:rec.design[0]-100}:null);
        if(v.link!==x.link||!!x.artist!==!!v.video)throw Error('stale');
        const caption=futureCaption_(x);
        const data=x.artist?{media_type:'REELS',share_to_feed:'true',video_url:FF_URL+v.video,cover_url:FF_URL+v.cover,caption}:
          {image_url:FF_URL+v.cover,caption};
        stage='container';
        rec.container=api_('post','/me/media',token,data).id;
        if(!rec.container)throw Error('container');
        set('processing');
      }
      stage='processing';
      let status;
      for(let i=0;i<5;i++){
        status=api_('get','/'+rec.container+'?fields=status_code',token).status_code;
        if(status!=='IN_PROGRESS')break;
        Utilities.sleep(4000);
      }
      if(status==='ERROR'||status==='EXPIRED'){delete rec.container;set('failed');return health('container '+status);}
      if(status==='PUBLISHED'){set('accepted');continue;}
      if(status!=='FINISHED')return health('processing');
      if(x.carousel){
        if(hm<x.time){set('scheduled');continue;}
        if((!x.card&&hm.slice(0,2)!==x.time.slice(0,2))||recent.some(m=>Date.now()-Date.parse(m.timestamp)<45*60000)){
          set('conflict');continue;
        }
      }
      stage='recheck';
      const fresh=futureRecent_(token);
      const dup=fresh.find(m=>futureMatch_(x,m));
      if(dup){rec.publishedAt=dup.timestamp;rec.media=dup.id;rec.url=dup.permalink;set('published');continue;}
      if(date>=FF_START&&(!ffAllowance_(date,fresh,log,q.releases,x.artist)||
        fresh.some(m=>Date.now()-Date.parse(m.timestamp)<45*60000)))return health('limit or spacing');
      if(futureClock_().slice(0,10)!==date||futureConfig_().enabled!==true||
        !ffConfirm_(cfg,x,key))return health('changed');
      // Durable fence BEFORE the only irreversible call. Never replay an ambiguous response.
      set('sending');stage='publish';
      rec.media=api_('post','/me/media_publish',token,{creation_id:rec.container}).id;
      set('accepted');
      stage='verify';
      if(rec.media){
        const post=api_('get','/'+rec.media+'?fields=id,permalink,timestamp',token);
        if(post.id===rec.media&&post.permalink){rec.publishedAt=post.timestamp;rec.url=post.permalink;set('published');}
      }
      return health(rec.state);
    }
    health(cfg.enabled?(pending.join(', ').slice(0,400)||'ok'):'disabled');
  }catch(e){health('check '+stage);throw e;}
  finally{PROPS.deleteProperty('FUTURE_FEED_BUSY');}
}

// Isolate measurement failures from publication. Never backfill a missed 24h window with a 72h sample.
function futureInsights_(log,token,save){
  let remaining=3;
  for(const r of log){
    if(r.state!=='published'||!r.publishedAt||!r.media)continue;
    const hours=(Date.now()-Date.parse(r.publishedAt))/3600000;
    const slot=hours>=72&&hours<84?'h72':hours>=24&&hours<36?'h24':null;
    if(!slot||r[slot])continue;
    if(remaining--<=0)break;
    try{
      const m=metricValues_(api_('get','/'+r.media+'/insights?metric=reach,comments,saved',token));
      if(!m.reach||m.comments==null||m.saved==null)continue;
      r[slot]={at:new Date().toISOString(),reach:m.reach,comments:m.comments,saved:m.saved,
        commentsPer1000:Math.round(m.comments*10000/m.reach)/10,savedPer1000:Math.round(m.saved*10000/m.reach)/10};
      save();
    }catch(_){console.warn('Feed metrics unavailable');}
  }
}

function futureCaption_(x){
  if(!x.artist){
    const body=x.caption.split(FF_SIGNATURE).join('').trim();
    return body+'\n\n'+FF_SIGNATURE;
  }
  if(!Array.isArray(x.verse)||x.verse.length!==4||x.verse.some(s=>typeof s!=='string'||!s.trim()||/[\r\n]/.test(s)))throw Error('lyrics');
  const header=(x.artist+' - '+x.title).replace(/\s+/g,' ').trim().toUpperCase();
  return ['НОВЫЙ РЕЛИЗ',header,x.verse.join('\n'),FF_SIGNATURE].join('\n\n');
}

const FF_SIGNATURE='ФЬЮЧЕ — это христианский музыкальный лейбл, цель которого помогать взращивать известность христианских артистов и качество их контента';
function ffWake_(){futureTick_();}
function ffPrepare_(x,rec,token,save){
  if(rec.revision!==x.revision){
    rec.children=[];delete rec.container;rec.revision=x.revision;save();
  }
  if(!rec.wake&&x.time>futureClock_().slice(11)){
    const when=new Date(x.date+'T'+x.time+':00+03:00');
    rec.wake=ScriptApp.newTrigger('ffWake_').timeBased().at(when).create().getUniqueId();save();
  }
  if(rec.container)return true;
  for(let i=0;i<x.carousel.length;i++){
    if(rec.children[i])continue;
    const part=x.carousel[i];
    const data=part.video?{media_type:'VIDEO',video_url:FF_URL+part.url}:{image_url:FF_URL+part.url};
    const id=api_('post','/me/media',token,{...data,is_carousel_item:'true'}).id;
    if(!id)throw Error('child');
    rec.children[i]=id;save();
  }
  for(const id of rec.children){
    const st=api_('get','/'+id+'?fields=status_code',token).status_code;
    if(st==='ERROR'||st==='EXPIRED'){rec.children[rec.children.indexOf(id)]=null;save();return false;}
    if(st!=='FINISHED')return false;
  }
  rec.container=api_('post','/me/media',token,{media_type:'CAROUSEL',children:rec.children.join(','),caption:futureCaption_(x)}).id;
  if(!rec.container)throw Error('parent');
  save();return true;
}
