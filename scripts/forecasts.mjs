// Fetches the Met Office and OpenWeather forecasts, whose keys must stay private, and writes them for the app to compare.
// node scripts/forecasts.mjs <output file>   Keys: MET_OFFICE_KEY and OPENWEATHER_KEY in the environment. Either can be missing.
import {writeFileSync, readFileSync, existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const PLACES = {'Peterculter':[57.0886,-2.2676], 'Cruden Bay':[57.4185,-1.8590], 'Moray, Lossiemouth':[57.7190,-3.3160]};
const MPH=2.236936, HOUR=36e5, round=x=>Number.isFinite(x)?Math.round(x*100)/100:null;
const uk=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function ukTime(ms){const p=Object.fromEntries(uk.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`}

// points: {at (ms), hours (length of the period that rain and gust cover, ending at `at`), temp, wind, gust, rain}, in time order.
// Gives hourly values stamped like Open-Meteo: temperature and wind at the hour, rain and gust for the hour before it.
export function hourly(points){
  const out={time:[],temp:[],wind:[],gust:[],rain:[]};
  points.forEach((p,i)=>{
    const prev=points[i-1], n=prev?Math.round((p.at-prev.at)/HOUR):1; if(n<1||n>6) return;
    for(let k=1;k<=n;k++){
      const f=k/n, mix=key=>prev?prev[key]+(p[key]-prev[key])*f:p[key];
      out.time.push(ukTime(p.at-(n-k)*HOUR)); out.temp.push(round(mix('temp'))); out.wind.push(round(mix('wind')));
      out.gust.push(round(p.gust)); out.rain.push(round(p.rain/p.hours));
    }
  });
  return out;
}
export function readMetOffice(hourlyJson,threeHourlyJson){
  const read=(j,hours)=>(j?.features?.[0]?.properties?.timeSeries||[]).map(t=>({at:Date.parse(t.time),hours,
    temp:t.screenTemperature??(t.maxScreenAirTemp+t.minScreenAirTemp)/2, wind:t.windSpeed10m*MPH, gust:(t.max10mWindGust??t.windGustSpeed10m)*MPH, rain:t.totalPrecipAmount??0}));
  const a=read(hourlyJson,1), end=a.length?a[a.length-1].at:-Infinity;
  return hourly([...a,...read(threeHourlyJson,3).filter(p=>p.at>end)]);
}
export const readOpenWeather=j=>hourly((j?.list||[]).map(t=>({at:t.dt*1000,hours:3,temp:t.main.temp,wind:t.wind.speed*MPH,gust:(t.wind.gust??t.wind.speed)*MPH,rain:(t.rain?.['3h']||0)+(t.snow?.['3h']||0)})));

async function get(url,headers={}){
  const r=await fetch(url,{headers,signal:AbortSignal.timeout(30000)});
  if(!r.ok) throw new Error('HTTP '+r.status); // never print the address: it can hold a key
  return r.json();
}
const SOURCES={
  metoffice:{key:'MET_OFFICE_KEY',load:async([lat,lon],key)=>{
    const u=k=>`https://data.hub.api.metoffice.gov.uk/sitespecific/v0/point/${k}?latitude=${lat}&longitude=${lon}&excludeParameterMetadata=true`;
    return readMetOffice(await get(u('hourly'),{apikey:key}),await get(u('three-hourly'),{apikey:key}));
  }},
  openweather:{key:'OPENWEATHER_KEY',load:async([lat,lon],key)=>readOpenWeather(await get(`https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${key}`))},
};
if (import.meta.url===pathToFileURL(process.argv[1]||'').href) {
  const file=process.argv[2]||'forecasts.json', out=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{sources:{}};
  for (const [name,s] of Object.entries(SOURCES)) {
    const key=(process.env[s.key]||'').trim();
    if (!key) { console.log(name,'has no key yet'); continue; }
    try {
      const courses={};
      for (const [place,at] of Object.entries(PLACES)) { courses[place]=await s.load(at,key); if(!courses[place].time.length) throw new Error('empty forecast'); }
      out.sources[name]={fetched:new Date().toISOString(),courses}; console.log(name,'ok',Object.values(courses).map(c=>c.time.length+' hours to '+c.time.at(-1)).join(', '));
    } catch (e) { console.log(name,'failed:',e.message); process.exitCode=1; }
  }
  if (Object.keys(out.sources).length) writeFileSync(file,JSON.stringify(out)+'\n');
}
