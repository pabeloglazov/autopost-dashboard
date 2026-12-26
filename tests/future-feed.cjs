const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const props=new Map(),out=[]
let log=[],posts=[{caption:'old post'}],enabled=true,fail=false
const x={PROPS:{getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v),deleteProperty:k=>props.delete(k)},
 withLock_:fn=>fn(),token_:()=>1,writeJson_:(_,v)=>{log=structuredClone(v)},readJson_:()=>structuredClone(log),
 api_:(m,path,t,data)=>{
 if(path==='/me/media'){out.push(data);return {id:'container'}}
 if(path==='/me/media_publish'){if(fail)throw Error('timeout');return {id:'published'}}
 if(path==='/published?fields=id,permalink,timestamp')return {id:'published',permalink:'url'}
 return {status_code:'FINISHED'}
 }}
vm.createContext(x);vm.runInContext(fs.readFileSync('apps-script/Editorial.gs','utf8')+'\n'+fs.readFileSync('apps-script/FutureFeed.gs','utf8'),x)
const item={artist:'Group',title:'Song',verse:['a','b','c','d'],caption:'hello',id:'id',date:'2026-12-23',time:'12:00',link:'https://band.link/test'}
let rows=[item]
Object.assign(x,{futureClock_:()=>item.date+' 12:05',futureConfig_:()=>({enabled}),futureRecent_:()=>posts,futureLive_:()=>true,
 futureCall_:(_,path)=>path==='/day'?{date:item.date,items:rows}:{link:rows[0].link,video:rows[0].artist?'/v':null,cover:'/jpg'}})
const tick=x.futureTick_
tick();tick();assert.equal(out.length,1);assert.equal(log[0].url,'url');assert.equal(out[0].media_type,'REELS');assert.equal(out[0].share_to_feed,'true')
log=[];posts=[{caption:'GROUP • SONG'}];tick();assert.equal(out.length,1)
log=[];posts=[];enabled=false;tick();enabled=true;rows=[{...item,link:'https://band.link/valsNadezhdy'}];log=[];tick();assert.equal(out.length,1)
log=[];rows=[item];fail=true;assert.throws(tick);fail=false;tick();assert.equal(out.length,2);assert.equal(log[0].state,'sending')
rows=[{...item,id:'post',artist:'',link:''}];tick();assert.ok(out[2].image_url);assert.ok(!out[2].video_url)
console.log('PASS single publish, manual duplicate, pause, native schedule, ambiguous timeout, photo')
const record={publishedAt:new Date(Date.now()-73*3600000).toISOString(),state:'published',media:'sample'}
x.metricValues_=()=>({reach:500,saved:12,comments:3})
x.futureInsights_([record],1,()=>{})
assert.equal(record.h72.savedPer1000,24);assert.equal(record.h24,undefined)
assert.equal(x.ffWeek_('2026-12-28'),'2026-12-28')
assert.equal(x.ffWeek_('2027-01-03'),'2026-12-28')
assert.equal(x.ffWeek_('2027-01-04'),'2027-01-04')
const day='2026-12-29',planItem={id:'edition-'+day+'-1830',date:day,time:'18:30',steps:['a','b','c'],card:[0,'test'],caption:'ok',artist:'',link:''}
const plans={weeks:{'2026-12-28':{edition:'ny17',items:[planItem],at:day,version:11,releases:[]},'2027-01-04':{at:day}}}
x.ffPlans_=()=>plans
let q={date:day,items:[]}
x.ffArrange_({enabled:true},q,[],'18:30');assert.equal(q.items.length,1)
q.items=[item];x.ffArrange_({enabled:true},q,[],'18:30');assert.equal(q.items.length,2);assert.equal(q.items[0],item)
x.futureCall_=()=>q
q.items=[{...item,time:'18:30'}];assert.equal(x.ffConfirm_({},planItem),false)
q.items=[];assert.equal(x.ffConfirm_({},planItem),true)
const history=Array.from({length:20},(_,i)=>({id:String(i),timestamp:'2026-12-27T21:00:00Z'}))
assert.equal(x.ffAllowance_(day,history,[],[],true),false)
assert.equal(x.ffAllowance_(day,history.slice(1),[],[{id:'a',date:day}],false),false)
assert.equal(x.ffAllowance_(day,history.slice(1),[],[{id:'a',date:day}],true),true)
assert.equal(x.ffAllowance_(day,history.slice(1),[{media:'1',state:'published',publishedAt:history[0].timestamp}],[],true),true)
assert.equal(x.ffAllowance_(day,history.slice(1),[{id:'amb',date:day,state:'sending'}],[],true),false)
assert.equal(x.ffAllowance_('2027-01-04',history,[],[],true),true)
let hist=[]
for(let i=0;i<100;i++){
 const design=x.ffDesign_(i%3?planItem:{...item,date:day},hist)
 assert.ok(hist.slice(-14).every(r=>r.design[0]!==design[0]&&r.design[1]!==design[1]))
 hist.push({state:'published',design})
}
console.log('PASS 20/week, Moscow, uncertain submissions, reserved releases, multiple daily posts, rolling 15')
assert.equal(out[0].caption,'НОВЫЙ РЕЛИЗ\n\nGROUP - SONG\n\na\nb\nc\nd\n\nФЬЮЧЕ — это христианский музыкальный лейбл, цель которого помогать взращивать известность христианских артистов и качество их контента')
assert.equal(out[2].caption,'hello\n\nФЬЮЧЕ — это христианский музыкальный лейбл, цель которого помогать взращивать известность христианских артистов и качество их контента')
assert.throws(()=>x.futureCaption_({...item,verse:['a','b','c']}))
const series={...item,artist:'',link:'',caption:'Carousel\n\n'+out[2].caption.slice(7),time:'18:30',carousel:Array.from({length:7},(_,i)=>({video:i>0&&i<6,url:'/file'+i})),revision:'1'}
let time='13:00',wakes=[],sent=0
x.ScriptApp={newTrigger:()=>({timeBased:()=>({at:d=>({create:()=>({getUniqueId:()=>wakes.push(d.toISOString())})})})})}
log=[];posts=[];out.length=0
const mock=x.api_
x.api_=(m,path,t,d)=>{if(path==='/me/media_publish')sent++;return mock(m,path,t,d)}
x.futureCall_=()=>({date:series.date,items:[series]})
x.futureClock_=()=>series.date+' '+time
tick();tick();assert.equal(sent,0);assert.equal(log[0].state,'scheduled')
assert.deepEqual(wakes,['2026-12-23T15:30:00.000Z'])
assert.equal(out.length,8);assert.equal(out[7].caption,series.caption)
assert.equal(out[7].media_type,'CAROUSEL');assert.equal(out.filter(p=>p.video_url).length,5)
time='18:30';posts=[{caption:'other',timestamp:new Date().toISOString()}];tick();assert.equal(sent,0)
posts=[];tick();tick();assert.equal(sent,1)
console.log('PASS seven slides, single footer, Moscow timer, recent post guard and single publish')
log=[];posts=[];out.length=0;sent=0
x.futureClock_=()=>day+' 18:35'
x.futureCall_=(_,path)=>path==='/day'?{date:day,items:[]}:{children:Array.from({length:5},(_,i)=>({url:'/page/'+i}))}
tick();tick()
assert.equal(sent,1);assert.equal(out.length,6);assert.equal(out[5].media_type,'CAROUSEL')
log=[];posts=history;tick();assert.equal(sent,1)
console.log('PASS real editorial path mocked, retry and limit')
const ny={...planItem,date:'2026-12-31',id:'edition-2026-12-31-2100',time:'21:00',steps:[],design:[22,'#bf123e'],card:[22,'NY'],caption:'NY greeting'}
assert.equal(x.ffGreeting_(ny),true)
assert.equal(x.ffGreeting_({...ny,id:'other'}),false)
assert.equal(x.ffCurrent_({at:day},'2026-12-28',day),false)
assert.deepEqual(x.ffDesign_(ny,[]),ny.design)
plans.weeks['2026-12-28']={items:[ny],version:11,edition:'ny17',at:ny.date,releases:[]}
plans.weeks['2027-01-04'].at=ny.date
x.futureClock_=()=>ny.date+' 21:01'
x.futureCall_=(_,path)=>path==='/day'?{date:ny.date,items:[]}:{children:[{url:'/1'},{url:'/2'}]}
log=[];posts=[];out.length=0;sent=0
tick();tick()
assert.equal(sent,1);assert.equal(out.length,3);assert.equal(out[2].media_type,'CAROUSEL')
console.log('PASS replacement guard and single two-page greeting')
