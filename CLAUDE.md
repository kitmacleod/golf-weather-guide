# Golf weather guide

A public page that suggests which golf course to play in north-east Scotland, and when. The README covers the layout, commands and data sources.

## Language

- Write all code in TypeScript, never JavaScript: the app, the scheduled jobs and the tests. The only `.js` files are `eslint.config.js` and the built `dist/app.js`.
- Types are strict. Avoid `any`, and use a type assertion only for data from outside the app, such as a reply or saved settings. Shapes that several files use go in `src/types.ts`.
- Node runs the `.ts` files directly, so use only syntax that can be stripped (no enums or parameter properties), and give imports their `.ts` extension.

## Before you commit

1. `npm run build`, and commit `dist/app.js` with the change. The page loads that file, and a push to `main` publishes it.
2. `npm run lint` (types, mistakes and formatting) and `npm test`.
3. `npm run test:browser` if the page could be affected. It needs Chrome, or `CHROME_PATH` set to one.

## Rules for this project

- The repository and page are public. Never commit API keys, or anyone's location or club membership. Keys are GitHub Actions secrets, and people's settings stay on their own device.
- A change to the points in `src/scoring.ts` needs the same change in `methodology.html`.
- Keep the page's current look, and keep the footer short: explanations go in `methodology.html`.
- The free weather services have daily limits, so keep forecasts for at least two hours.
