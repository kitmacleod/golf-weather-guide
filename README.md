# Where to play golf

Suggests which golf course to play in north-east Scotland, and when to tee off, from the weather on the day and the two days before.

Open it at https://kitmacleod.github.io/golf-weather-guide/

- Courses: Peterculter, Cruden Bay and Moray (Lossiemouth). To add or swap one, edit the `COURSES` list in `index.html`.
- Scores average wind, gusts, temperature, rain during the round, rain beforehand and frost. The points are a starting judgement, not yet checked against real rounds.
- Average wind is banded at 10, 20 and 30 mph, tee times finish at least half an hour before sunset for the round length you set (2 to 5 hours), and the outlook covers today and the next five days.
- Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), fetched live in the browser with no key. The free service is for non-commercial use.

Run the scoring tests with `node --test`.
