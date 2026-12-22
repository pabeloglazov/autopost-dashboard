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
assert.equal(x.ffWeek_('2026-12-28'),'2026-12-29')
assert.equal(x.ffWeek_('2027-01-04'),'2026-12-29')
assert.equal(x.ffWeek_('2027-01-05'),'2027-01-05')
const planItem={id:'editorial-2026-12-29',date:'2026-12-29',card:[0,'test'],caption:'ok',artist:'',link:''}
const plans={weeks:{'2026-12-29':{items:[planItem]}}}
x.ffPlans_=()=>plans
let q={date:planItem.date,items:[]}
x.ffArrange_({enabled:true},q,[],'18:30');assert.equal(q.items.length,1)
q.items=[item];x.ffArrange_({enabled:true},q,[],'18:30');assert.equal(q.items.length,1);assert.equal(q.items[0],item)
x.futureCall_=()=>q
assert.equal(x.ffConfirm_({},planItem),false)
q.items=[]
assert.equal(x.ffConfirm_({},planItem),true)
console.log('PASS week boundary, editorial slot, release takes priority, late release blocks card')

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
