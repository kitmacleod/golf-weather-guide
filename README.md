# Where to play golf

Suggests which golf course to play in north-east Scotland, and when to tee off, from the weather on the day and the two days before.

Open it at https://kitmacleod.github.io/golf-weather-guide/

## What it does

- Covers Peterculter, Cruden Bay and Moray (Lossiemouth). Anyone can hide these or add up to three UK courses of their own, kept on their device.
- Scores average wind, gusts, temperature, rain during the round, rain beforehand and frost. The points are a starting judgement, not yet checked against real rounds.
- Bands average wind at 10, 20 and 30 mph, and finishes every round at least half an hour before sunset for the round length you set (2 to 5 hours).
- Shows today and the next five days, how confident the forecast is, and how other weather services compare.
- Keeps forecasts in the browser for two hours, separately for each course.

## How the code is organised

The page is plain HTML and CSS, with code in TypeScript and no framework. Browsers cannot run TypeScript, so `npm run build` turns `src/` into one file, `dist/app.js`. GitHub Pages serves the files on `main` as they are, so commit that file with every change to `src/`.

| Path               | What it holds                                                                    |
| ------------------ | -------------------------------------------------------------------------------- |
| `index.html`       | The page's structure and fixed text                                              |
| `methodology.html` | How the score works, for golfers                                                 |
| `styles/main.css`  | All styles                                                                       |
| `src/main.ts`      | Starts the app and loads the weather                                             |
| `src/courses.ts`   | The courses, their visitor times and fees                                        |
| `src/scoring.ts`   | The score, confidence and comparison for one round                               |
| `src/planner.ts`   | Tee times, the best round at each course and the outlook                         |
| `src/forecasts.ts` | Fetches and keeps forecasts and course status                                    |
| `src/places.ts`    | Postcodes, place names and drive times                                           |
| `src/state.ts`     | What the page is showing, and the settings kept on the device                    |
| `src/types.ts`     | The shapes of courses, forecasts, rounds and settings                            |
| `src/ui/`          | Draws each part of the page                                                      |
| `dist/app.js`      | The built app that the page loads. Never edit it by hand                         |
| `scripts/`         | Jobs that GitHub runs on a schedule, the build and a local server                |
| `tests/`           | Tests for the logic and jobs, with browser tests of the page in `tests/browser/` |

`src/scoring.ts`, `src/planner.ts`, `src/courses.ts`, `src/numbers.ts` and `src/time.ts` never touch the page or the network, so they can be tested on their own.

## Working on it

You need Node 22.18 or later, and Chrome for the browser tests.

```
npm install           # the tools for building and checking the code
npm start             # builds and serves the page at http://localhost:8000
npm run build         # writes dist/app.js: commit it with your change
npm test              # logic tests
npm run test:browser  # drives the page in Chrome with made-up weather
npm run lint          # checks types, mistakes and formatting
npm run format        # fixes formatting
```

GitHub runs the same checks on every push to `main` and on pull requests. A failed check does not stop the page being published.

Common changes:

- **Fees, visitor times or a course:** edit `BUILT_IN` in `src/courses.ts`. They come from the clubs' own pages and need checking each season. Fees marked `about` come from other listings.
- **How much something costs in points:** edit the tables at the top of `src/scoring.ts`, then the same tables in `methodology.html`. A test fails if they differ.
- **Anything in `src/`:** run `npm run build` and commit `dist/app.js` too. A test fails if it is out of date.

## Scheduled jobs

Both write to the `status` branch, which the page reads.

- **Course status** reads the Peterculter and Cruden Bay websites four times a day into `status.json`. It also notices when a club's fees page changes.
- **Forecast comparison** fetches the Met Office and OpenWeather forecasts once after 4 am and once after 12 noon, UK time, into `forecasts.json`. GitHub can start scheduled jobs hours late, so it tries several times and skips the rest. It needs the repository secrets `MET_OFFICE_KEY` and `OPENWEATHER_KEY`. Never put a key in a file here.

## Data

- Weather by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), fetched in the browser with no key. The free service is for non-commercial use. Confidence compares the 51 members of the ECMWF ensemble.
- Comparisons by the Met Office and [OpenWeather](https://openweathermap.org/).
- Drive times by OSRM at routing.openstreetmap.de, and places by postcodes.io.
- The coastline in `src/coast.ts` is simplified from Natural Earth (public domain).

## Licence

The code is under the [MIT licence](LICENSE). The licence does not cover the OpenWeather logos in `images/` or any weather, map or place data, which stay under their providers' own terms.
