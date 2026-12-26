// Run with: node --test
import {test} from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('./index.html',import.meta.url),'utf8').match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const {COURSES,scoreRound,rank,startHours,frost,reason,outlook,clock,lastTee}=new Function(src+';return {COURSES,scoreRound,rank,startHours,frost,reason,outlook,clock,lastTee}')();
export function make(over={}){
  const time=[],days=['2026-12-23','2026-12-24','2026-12-25'];
  for(const d of days)for(let h=0;h<24;h++)time.push(d+'T'+String(h).padStart(2,'0')+':00');
  const v={temperature_2m:12,apparent_temperature:10,precipitation:0,snow_depth:0,wind_speed_10m:8,wind_gusts_10m:15,wind_direction_10m:350,cloud_cover:80,visibility:20000,weather_code:2,soil_temperature_0cm:8,is_day:1,...over};
  const hourly={time};for(const k in v)hourly[k]=time.map((_,i)=>typeof v[k]==='function'?v[k](i):v[k]);
  return {hourly,daily:{time:days,sunrise:days.map(d=>d+'T08:47'),sunset:days.map(d=>d+'T15:28')}};
}
const S=48+10, links=COURSES[1], park=COURSES[0], pts=(r,id)=>r.factors.find(f=>f.id===id)?.pts;
test('calm mild dry day scores 100',()=>assert.equal(scoreRound(links,make(),S,4,20).score,100));
test('average wind and gusts both cost, by the wind you are happy with',()=>{const d=make({wind_speed_10m:25,wind_gusts_10m:40});const at=m=>scoreRound(links,d,S,4,m).score;assert.equal(at(20),45);assert.ok(at(30)>at(20)&&at(20)>at(10))});
test('rain the day before hurts parkland more than links',()=>{const d=make({precipitation:i=>i>=36&&i<48?1.5:0});assert.ok(pts(scoreRound(park,d,S,4,20),'wet')>pts(scoreRound(links,d,S,4,20),'wet'));assert.equal(pts(scoreRound(park,d,S,4,20),'rain'),0)});
test('rain stamped at tee-off fell before the round; the finish stamp is in it',()=>{assert.equal(pts(scoreRound(links,make({precipitation:i=>i===S?5:0}),S,4,20),'rain'),0);assert.equal(pts(scoreRound(links,make({precipitation:i=>i===S+4?5:0}),S,4,20),'rain'),35)});
test('frost states',()=>{const f=g=>frost(make({soil_temperature_0cm:g}).hourly,S,4).text;
 assert.equal(f(-3),'Ground frozen for a day or more');
 assert.equal(f(i=>i>=48&&i<=S?-3:5),'Hard frost at tee off');
 assert.equal(f(i=>i>=S-2&&i<=S?-1:5),'Frost at tee off');
 assert.equal(f(i=>i>=48&&i<S-2?-1:5),'Overnight frost, thawed');
 assert.equal(f(i=>i>=24&&i<S-3?-3:5),'Hard frost, still thawing');
 assert.equal(f(8),'None')});
test('missing ground temperature is estimated',()=>assert.equal(frost(make({soil_temperature_0cm:null,temperature_2m:2,is_day:i=>i>=S-2&&i<=S?0:1,cloud_cover:10,wind_speed_10m:3}).hourly,S,4).pts,28));
test('daylight limits start times and past hours are dropped',()=>{assert.deepEqual(startHours(make(),'2026-12-25',4,'2026-12-24T21:00'),[9,10]);assert.deepEqual(startHours(make(),'2026-12-25',4,'2026-12-25T09:20'),[10]);assert.ok(pts(scoreRound(links,make(),48+14,4,20),'dark'))});
test('ranks the calmer course first and says why',()=>{const r=rank([make(),make({wind_speed_10m:30}),make({wind_speed_10m:20})],'2026-12-25','any',4,20,'2026-12-24T21:00');assert.deepEqual(r.map(x=>x.course.name),['Peterculter','Moray, Lossiemouth','Cruden Bay']);assert.match(reason(r),/less wind/)});
test('missing data gives no score rather than a wrong one',()=>assert.equal(scoreRound(links,make({wind_gusts_10m:null}),S,4,20),null));
test('30 mph average is never better than tough, just under it can be',()=>{const at=w=>scoreRound(links,make({wind_speed_10m:w,wind_gusts_10m:w}),S,4,30).score;assert.ok(at(30)<=54);assert.ok(at(29)>54)});
test('rounds finish at least half an hour before sunset',()=>{const d=make();assert.equal(clock(lastTee(d,'2026-12-25',4)),'10:58');
 assert.equal(scoreRound(links,d,48+10,4,20).late,false);assert.equal(scoreRound(links,d,48+11,4,20).late,true);
 d.daily.sunset=d.daily.sunset.map(x=>x.slice(0,11)+'15:30');assert.equal(scoreRound(links,d,48+11,4,20).late,false);assert.deepEqual(startHours(d,'2026-12-25',4,'2026-12-24T21:00'),[9,10,11])});
test('outlook gives every course each day and leaves out rounds that end too late',()=>{const all=[make(),make({wind_speed_10m:30}),make({wind_speed_10m:20})],days=['2026-12-24','2026-12-25'];
 const o=outlook(all,days,'any',4,20,'2026-12-24T12:00');assert.deepEqual(o[0].cells,[null,null,null]);assert.equal(o[1].best.course.name,'Peterculter');assert.ok(o[1].cells.every((q,i)=>q.course===COURSES[i]));
 assert.equal(outlook(all,days,'13',4,20,'2026-12-24T12:00')[1].best,null)});
test('round length sets the latest tee time and which weather counts',()=>{const d=make({precipitation:i=>i===S+3?4:0});
 assert.equal(clock(lastTee(d,'2026-12-25',2.5)),'12:28');assert.equal(clock(lastTee(d,'2026-12-25',5)),'09:58');
 assert.deepEqual(startHours(d,'2026-12-25',2.5,'2026-12-24T21:00'),[9,10,11,12]);assert.deepEqual(startHours(d,'2026-12-25',5,'2026-12-24T21:00'),[9]);
 assert.ok(pts(scoreRound(links,d,S,2.5,20),'rain')>0);assert.equal(pts(scoreRound(links,d,S,2,20),'rain'),0)});
