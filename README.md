# Where to play golf

Suggests which golf course to play in north-east Scotland, and when to tee off, from the weather on the day and the two days before.

Open it at https://kitmacleod.github.io/golf-weather-guide/

- Courses: Peterculter, Cruden Bay and Moray (Lossiemouth). To add or swap one, edit the `COURSES` list in `index.html`.
- Scores average wind, gusts, temperature, rain during the round, rain beforehand and frost. The points are a starting judgement, not yet checked against real rounds.
- Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), fetched live in the browser with no key. The free service is for non-commercial use.

Run the scoring tests with `node --test`.
