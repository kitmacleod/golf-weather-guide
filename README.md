# Where to play golf

Suggests which golf course to play in north-east Scotland, and when to tee off, from the weather on the day and the two days before.

Open it at https://kitmacleod.github.io/golf-weather-guide/

- Courses: Peterculter, Cruden Bay and Moray (Lossiemouth). These are the `BUILT_IN` list in `index.html`. Anyone can hide them or add up to three UK courses of their own in the app, kept on their device.
- Scores average wind, gusts, temperature, rain during the round, rain beforehand and frost. The points are a starting judgement, not yet checked against real rounds.
- Average wind is banded at 10, 20 and 30 mph, tee times finish at least half an hour before sunset for the round length you set (2 to 5 hours), and the outlook covers today and the next five days.
- Visitor tee times and green fees are typed into `BUILT_IN` from the clubs' own pages, and need checking each season. Two fees marked `about` come from other listings.
- Course status is read from the Peterculter and Cruden Bay websites four times a day by the "Course status" workflow, which writes `status.json` to the `status` branch. It also notices when a club's fees page changes.
- Forecasts are kept in the browser for two hours, separately for each course.
- `coast.js` is the coastline of the UK and Ireland, simplified from Natural Earth (public domain).
- The comparison shows the Met Office forecast through Open-Meteo. The "Forecast comparison" workflow adds the direct Met Office and OpenWeather feeds once the repository secrets `MET_OFFICE_KEY` and `OPENWEATHER_KEY` exist. Never put a key in a file here.
- Confidence compares the 51 members of the ECMWF ensemble. Drive times come from OSRM at routing.openstreetmap.de and postcodes from postcodes.io. A golfer's choices stay on their own device.
- Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), fetched live in the browser with no key. The free service is for non-commercial use.

Run the scoring tests with `node --test`.
