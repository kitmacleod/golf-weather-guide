import {test} from 'node:test'; import assert from 'node:assert/strict'; import {readMetOffice,readOpenWeather,ukTime} from './forecasts.mjs';
const T=Date.parse('2026-12-27T09:00Z'), iso=h=>new Date(T+h*36e5).toISOString().slice(0,16)+'Z';
test('times are UK local, summer included',()=>{assert.equal(ukTime(T),'2026-12-27T09:00');assert.equal(ukTime(Date.parse('2027-07-01T09:00Z')),'2027-07-01T10:00')});
test('OpenWeather three-hour steps become hours, in mph, with rain shared out',()=>{const f=readOpenWeather({list:[{dt:T/1000,main:{temp:4},wind:{speed:4,gust:8}},{dt:T/1000+10800,main:{temp:7},wind:{speed:10,gust:15},rain:{'3h':3}}]});
 assert.deepEqual(f.time,['2026-12-27T09:00','2026-12-27T10:00','2026-12-27T11:00','2026-12-27T12:00']);assert.deepEqual(f.rain,[0,1,1,1]);assert.deepEqual(f.temp,[4,5,6,7]);assert.equal(f.wind[3],22.37);assert.equal(f.gust[1],33.55)});
test('Met Office hourly runs on into three-hourly without overlap',()=>{const t=(h,x)=>({time:iso(h),windSpeed10m:5,max10mWindGust:9,totalPrecipAmount:0,...x}), j=s=>({features:[{properties:{timeSeries:s}}]});
 const f=readMetOffice(j([t(0,{screenTemperature:5}),t(1,{screenTemperature:6})]),j([t(-2,{maxScreenAirTemp:9,minScreenAirTemp:9}),t(1,{maxScreenAirTemp:9,minScreenAirTemp:9}),t(4,{maxScreenAirTemp:10,minScreenAirTemp:8,totalPrecipAmount:6})]));
 assert.equal(f.time.length,5);assert.deepEqual(f.temp,[5,6,7,8,9]);assert.deepEqual(f.rain,[0,0,2,2,2])});
