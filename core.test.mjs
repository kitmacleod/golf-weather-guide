// Run with: node --test
import {test} from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('./index.html',import.meta.url),'utf8').match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const {COURSES,scoreRound,rank,startHours,frost,reason}=new Function(src+';return {COURSES,scoreRound,rank,startHours,frost,reason}')();
export function make(over={}){
  const time=[],days=['2026-12-23','2026-12-24','2026-12-25'];
  for(const d of days)for(let h=0;h<24;h++)time.push(d+'T'+String(h).padStart(2,'0')+':00');
  const v={temperature_2m:12,apparent_temperature:10,precipitation:0,snow_depth:0,wind_speed_10m:8,wind_gusts_10m:15,wind_direction_10m:350,cloud_cover:80,visibility:20000,weather_code:2,soil_temperature_0cm:8,is_day:1,...over};
  const hourly={time};for(const k in v)hourly[k]=time.map((_,i)=>typeof v[k]==='function'?v[k](i):v[k]);
  return {hourly,daily:{time:days,sunrise:days.map(d=>d+'T08:47'),sunset:days.map(d=>d+'T15:28')}};
}
const S=48+10, links=COURSES[1], park=COURSES[0], pts=(r,id)=>r.factors.find(f=>f.id===id)?.pts;
test('calm mild dry day scores 100',()=>assert.equal(scoreRound(links,make(),S,4,1).score,100));
test('average wind and gusts both cost, scaled by tolerance',()=>{const d=make({wind_speed_10m:25,wind_gusts_10m:40});assert.equal(scoreRound(links,d,S,4,1).score,47);assert.ok(scoreRound(links,d,S,4,.65).score>47)});
test('rain the day before hurts parkland more than links',()=>{const d=make({precipitation:i=>i>=36&&i<48?1.5:0});assert.ok(pts(scoreRound(park,d,S,4,1),'wet')>pts(scoreRound(links,d,S,4,1),'wet'));assert.equal(pts(scoreRound(park,d,S,4,1),'rain'),0)});
test('rain stamped at tee-off fell before the round; the finish stamp is in it',()=>{assert.equal(pts(scoreRound(links,make({precipitation:i=>i===S?5:0}),S,4,1),'rain'),0);assert.equal(pts(scoreRound(links,make({precipitation:i=>i===S+4?5:0}),S,4,1),'rain'),35)});
test('frost states',()=>{const f=g=>frost(make({soil_temperature_0cm:g}).hourly,S,4).text;
 assert.equal(f(-3),'Ground frozen for a day or more');
 assert.equal(f(i=>i>=48&&i<=S?-3:5),'Hard frost at tee off');
 assert.equal(f(i=>i>=S-2&&i<=S?-1:5),'Frost at tee off');
 assert.equal(f(i=>i>=48&&i<S-2?-1:5),'Overnight frost, thawed');
 assert.equal(f(i=>i>=24&&i<S-3?-3:5),'Hard frost, still thawing');
 assert.equal(f(8),'None')});
test('missing ground temperature is estimated',()=>assert.equal(frost(make({soil_temperature_0cm:null,temperature_2m:2,is_day:i=>i>=S-2&&i<=S?0:1,cloud_cover:10,wind_speed_10m:3}).hourly,S,4).pts,28));
test('daylight limits start times and past hours are dropped',()=>{assert.deepEqual(startHours(make(),'2026-12-25',4,'2026-12-24T21:00'),[9,10,11]);assert.deepEqual(startHours(make(),'2026-12-25',4,'2026-12-25T10:20'),[11]);assert.ok(pts(scoreRound(links,make(),48+14,4,1),'dark'))});
test('ranks the calmer course first and says why',()=>{const r=rank([make(),make({wind_speed_10m:30}),make({wind_speed_10m:20})],'2026-12-25','any',4,1,'2026-12-24T21:00');assert.deepEqual(r.map(x=>x.course.name),['Peterculter','Moray, Lossiemouth','Cruden Bay']);assert.match(reason(r),/less wind/)});
test('missing data gives no score rather than a wrong one',()=>assert.equal(scoreRound(links,make({wind_gusts_10m:null}),S,4,1),null));
