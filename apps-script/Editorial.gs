// Moscow civil dates. Only the Instagram feed counts towards this quota.
const FF_START='2026-12-26';
function ffWeek_(day){
  return ffShift_(day,-((new Date(day+'T00:00:00Z').getUTCDay()+6)%7));
}
function ffShift_(day,n){return new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);}
function ffPlans_(){return readJsonSafe_('fuche-editorial.json',{weeks:{}});}
function ffInputs_(start,log){
  const other=[],own=[],tracks=[],used=[];
  const cut=Date.now()-30*86400000;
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
    if(r.title&&!r.link)used.push(r.title);
    if(r.source)used.push(r.source);
    for(const window of ['24','72']){
      const m=r['h'+window];
      if(m&&Date.parse(r.publishedAt)>=cut)own.push({id:r.media,format:r.format,window,
        ageDays:Math.floor((Date.now()-Date.parse(r.publishedAt))/86400000),
        text:r.title,topic:r.topic,comments:m.comments,saved:m.saved,reach:m.reach});
    }
  }
  const threads=[];
  try{
    for(const r of readJson_('analytics.json')){
      const age=(Date.parse(r.metrics_at)-Date.parse(r.at))/3600000;
      if(r.account==='future'&&r.platform==='threads'&&r.media==='text'&&!r.deleted_at&&
         Date.parse(r.at)>=cut&&r.metrics?.views>0&&r.metrics.replies!=null&&age>=0&&age<=84)
        threads.push({id:r.id,text:String(r.text||'').slice(0,130),age,views:r.metrics.views,replies:r.metrics.replies});
    }
  }catch(_){console.warn('Threads insights unavailable');}
  return {start,threads,own,other:other.slice(0,160),used:used.slice(-240),tracks:tracks.reverse().slice(0,30),hope};
}
const FF_NY_WEEK='2026-12-28';
function ffGreeting_(x){
  return x.id==='edition-2026-12-31-2100'&&x.card?.[0]===22&&x.steps?.length===0;
}
function ffCurrent_(week,start,day){
  return week?.at===day&&(start!==FF_NY_WEEK||week.edition==='ny17');
}
function ffGenerate_(cfg,start,plans,log,day){
  const data=ffInputs_(start,log);
  const week=futureCall_(cfg,'/schedule',data);
  if(start===FF_NY_WEEK&&(week.edition!=='ny17'||week.items.length!==13||
      !week.items.some(ffGreeting_)||week.items.some(x=>!x.design||x.design[0]!==x.card[0])))
    throw Error('incomplete approved edition');
  if(week.version!==11||week.start!==start||!Array.isArray(week.releases)||
     !week.items.length||week.items.length>20||new Set(week.items.map(x=>x.id)).size!==week.items.length||
     week.items.some(x=>ffWeek_(x.date)!==start||x.id!=='edition-'+x.date+'-'+x.time.replace(':','')||
       x.artist||x.link||!x.card||!x.caption||!Array.isArray(x.steps)||(x.steps.length<3&&!ffGreeting_(x))||x.steps.length>8))
    throw Error('invalid plan');
  const old=plans.weeks[start];
  week.items=week.items.filter(x=>x.date>=FF_START).map(x=>{
    const prior=old?.items.find(y=>y.id===x.id);
    return prior&&(x.date<day||log.some(r=>r.id===x.id))?prior:x;
  });
  week.hope=data.hope;week.preview=start>day;week.at=day;
  plans.weeks[start]=week;
  for(const k of Object.keys(plans.weeks))if(k<ffShift_(start,-90)||ffWeek_(k)!==k)delete plans.weeks[k];
  writeJson_('fuche-editorial.json',plans);
  return week;
}
function ffArrange_(cfg,q,log,hm){
  if(!cfg.enabled||q.date<FF_START)return;
  const plans=ffPlans_(),start=ffWeek_(q.date),next=ffShift_(start,7);
  // The old single images must never compete with a carousel.
  q.items=q.items.filter(x=>x.artist||x.carousel);
  const current=plans.weeks[start];
  const target=!ffCurrent_(current,start,q.date)?start:!ffCurrent_(plans.weeks[next],next,q.date)?next:null;
  if(target&&Number(PROPS.getProperty('FF_PLAN_ATTEMPT')||0)<Date.now()){
    PROPS.setProperty('FF_PLAN_ATTEMPT',String(Date.now()+8*60000));
    try{
      ffGenerate_(cfg,target,plans,log,q.date);
      if(target===start&&hm<'11:00'&&!ffCurrent_(plans.weeks[next],next,q.date))
        ffGenerate_(cfg,next,plans,log,q.date);
      PROPS.deleteProperty('FF_PLAN_ATTEMPT');
    }
    catch(e){console.warn('Daily editorial refresh unavailable');}
  }
  const week=plans.weeks[start];
  if(week?.version!==11||!ffCurrent_(week,start,q.date)){q.planMissing=true;return;}
  q.releases=week.releases;
  for(const item of week.items){
    if(item.date!==q.date||item.time>hm)continue;
    if(q.items.some(y=>y.time===item.time))continue;
    q.items.push(item);
  }
}
function ffConfirm_(cfg,x,key){
  const q=futureCall_(cfg,'/day');
  if(q.date!==x.date)return false;
  if(x.card){
    const week=ffPlans_().weeks[ffWeek_(x.date)];
    const p=week?.items.find(y=>y.id===x.id);
    return ffCurrent_(week,ffWeek_(x.date),x.date)&&p&&p.caption===x.caption&&
      !q.items.some(y=>(y.artist||y.carousel)&&y.time===x.time);
  }
  if(x.carousel)return q.items.some(y=>y.id===x.id&&y.revision===x.revision&&y.time===x.time)
    && !q.items.some(y=>y.id!==x.id&&y.time===x.time);
  return q.items.some(y=>!y.blocked&&y.id===x.id&&y.link===x.link&&futureKey_(y)===key);
}
function ffAllowance_(date,media,log,releases,artist){
  const monday=ffWeek_(date),a=Date.parse(monday+'T00:00:00+03:00'),b=a+604800000;
  const ids=new Set(),inside=t=>Date.parse(t)>=a&&Date.parse(t)<b;
  for(const m of media){
    if(!m.id||!Number.isFinite(Date.parse(m.timestamp)))return false;
    if(inside(m.timestamp))ids.add(String(m.id));
  }
  if(media.length>=100&&media.every(m=>Date.parse(m.timestamp)>=a))return false;
  for(const r of log){
    if(r.state==='published'&&inside(r.publishedAt||r.date+'T00:00:00+03:00'))ids.add(String(r.media||r.id));
    if(['accepted','sending'].includes(r.state)&&ffWeek_(r.date)===monday)ids.add(String(r.media||r.id));
  }
  if(!artist){
    if(!Array.isArray(releases))return false;
    for(const x of releases)if(x.date>=date&&!log.some(r=>r.id===x.id&&['published','accepted','sending'].includes(r.state)))ids.add('reserve:'+x.id);
  }
  return ids.size<20;
}
const FF_ART=[0,2,3,4,7,8,9,11,12,13,14,15,16,17,18,19,20,21];
const FF_COLORS=['#ffb9c9','#ffd033','#bbaaef','#8ed3fe','#ff9665','#b9e586','#ffcc9c','#8ce6d8','#ede5cc','#89aff2','#f59ad3','#b9cfbb','#ef8979','#cec6c0','#dfed54','#91dbfe','#ebbd74','#e9aff5'];
function ffDesign_(x,log){
  const history=log.filter(r=>['published','accepted','sending'].includes(r.state)).sort((a,b)=>String(a.publishedAt||a.at||'').localeCompare(String(b.publishedAt||b.at||''))).slice(-14);
  const used=history.map(r=>r.design).filter(Boolean);
  const usedColors=new Set(used.map(v=>v[1])),usedArt=new Set(used.map(v=>v[0]));
  // Legacy covers in the transition window.
  if(history.some(r=>!r.design)){usedArt.add(2);usedArt.add(3);usedColors.add('#ef8979');usedColors.add('#8ce6d8');}
  if(x.artist){
    const preferred={'2026-12-29':0,'2026-12-31':1,'2027-01-01':2,'2027-01-02':3}[x.date]??x.preferred??0;
    const order=x.order||Array.from({length:16},(_,i)=>(preferred+i)%16);
    const look=order.find(i=>Number.isInteger(i)&&i>=0&&i<16&&!usedArt.has(100+i));
    if(look==null)throw Error('no release design');
    return [100+look,'release-'+look];
  }
  if(x.design&&ffWeek_(x.date)===FF_NY_WEEK)return x.design;
  const art=[x.card[0],...FF_ART].find(i=>!usedArt.has(i));
  const desired=({7:0,0:1,4:2,12:3,13:4,14:10,15:8,3:7,16:9,17:5})[art]??art%FF_COLORS.length;
  const color=FF_COLORS.map((_,i)=>FF_COLORS[(desired+i)%FF_COLORS.length]).find(c=>!usedColors.has(c));
  if(art==null||!color)throw Error('no cover design');
  return [art,color];
}
