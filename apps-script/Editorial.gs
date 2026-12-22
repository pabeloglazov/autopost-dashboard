// Tuesday through Monday, Europe/Moscow. Only local topic signals leave Apps Script.
const FF_START='2026-12-29';
function ffWeek_(day){
  const d=Date.parse(day),start=Date.parse(FF_START);
  return new Date(start+Math.max(0,Math.floor((d-start)/604800000))*604800000).toISOString().slice(0,10);
}
function ffShift_(day,n){return new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);}
function ffPlans_(){return readJsonSafe_('fuche-editorial.json',{weeks:{}});}
function ffInputs_(start,log){
  const other=[],own=[],tracks=[],used=[];
  const cut=Date.now()-42*86400000;
  function add(text,comments,followers){
    if(text&&comments>0)other.push({text:String(text).slice(0,240),comments,followers});
  }
  for(const x of readJsonSafe_('comp_feed.json',{items:[]}).items){
    if(x.group==='future'&&Date.parse(x.at)>=cut&&x.username!=='hope.music.production')add(x.caption,x.comments,x.followers);
  }
  let hope=0;
  try{
    const h=compFetch_('hope.music.production');
    for(const x of h.media.data){
      if(Date.parse(x.timestamp)>=cut){add(x.caption,x.comments_count,h.followers_count);hope++;}
    }
  }catch(_){console.warn('Hope feed unavailable');}
  for(const r of log){
    if(r.state!=='published')continue;
    if(r.link&&r.title)tracks.push({title:r.title});
    if(r.title)used.push(r.title);
    if(r.source)used.push(r.source);
    const m=r.h72||r.h24;
    if(m&&Date.parse(r.publishedAt)>=cut)own.push({text:r.title,topic:r.topic,comments:m.comments,saved:m.saved,reach:m.reach});
  }
  if(own.length<10){
    try{
      const token=token_('future');
      for(const x of futureRecent_(token).slice(0,12)){
        if(log.some(r=>r.media===x.id)||Date.parse(x.timestamp)<cut)continue;
        try{
          const m=metricValues_(api_('get','/'+x.id+'/insights?metric=reach,comments,saved',token));
          if(m.reach)own.push({text:(x.caption||'').slice(0,240),comments:m.comments,saved:m.saved,reach:m.reach});
        }catch(_){}
      }
    }catch(_){}
  }
  return {start,own,other:other.slice(0,160),used:used.slice(-240),tracks:tracks.reverse().slice(0,30),hope};
}
function ffGenerate_(cfg,start,plans,log,preview){
  const data=ffInputs_(start,log);
  const week=futureCall_(cfg,'/plan',data);
  if(week.start!==start||!week.items.length||week.items.length>7||
     week.items.some((x,i)=>x.date!==ffShift_(start,i)||x.id!=='editorial-'+x.date||x.artist||x.link||!x.card||!x.caption))throw Error('invalid plan');
  week.hope=data.hope;week.preview=preview;week.at=futureClock_();
  plans.weeks[start]=week;
  for(const k of Object.keys(plans.weeks))if(k<ffShift_(start,-90))delete plans.weeks[k];
  writeJson_('fuche-editorial.json',plans);
}
function ffArrange_(cfg,q,log,hm){
  if(!cfg.enabled)return;
  const plans=ffPlans_(),start=ffWeek_(q.date);
  let target=q.date<FF_START?FF_START:start;
  if(q.date>=FF_START&&q.date===ffShift_(start,6)&&hm>='18:00')target=ffShift_(start,7);
  const preview=q.date<FF_START&&ffShift_(q.date,1)<FF_START;
  const old=plans.weeks[target];
  if(!old||(old.preview&&!preview)){
    const key='FF_PLAN_ATTEMPT';
    if(Number(PROPS.getProperty(key)||0)<Date.now()){
      PROPS.setProperty(key,String(Date.now()+8*60000));
      ffGenerate_(cfg,target,plans,log,preview);
      PROPS.deleteProperty(key);
    }
  }
  const item=plans.weeks[start]?.items.find(x=>x.date===q.date);
  if(item&&!q.items.length)q.items.push(item);
}
function ffConfirm_(cfg,x,key){
  const q=futureCall_(cfg,'/day');
  if(x.carousel)return q.date===x.date&&q.items.some(y=>y.id===x.id&&y.revision===x.revision&&y.time===x.time)
    && !q.items.some(y=>y.id!==x.id&&y.time===x.time);
  if(x.card){
    const p=ffPlans_().weeks[ffWeek_(x.date)]?.items.find(y=>y.id===x.id);
    return q.date===x.date&&!q.items.length&&p&&p.caption===x.caption;
  }
  return q.items.some(y=>!y.blocked&&y.id===x.id&&y.link===x.link&&futureKey_(y)===key);
}
