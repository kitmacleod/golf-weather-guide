// Each weather service asks for its own wording beside its data.
const CREDITS = {
  metOffice: 'Powered by Met Office data. ',
  metOfficeLate:
    '*Met Office forecast through Open-Meteo, which arrives about four hours late (<a href="https://open-meteo.com/en/docs/ukmo-api">CC BY-SA 4.0</a>). ',
  openWeather:
    'Weather data provided by <a href="https://openweathermap.org/">OpenWeather</a>.<br>' +
    '<a href="https://openweathermap.org/"><picture>' +
    '<source srcset="images/openweather-dark.png" media="(prefers-color-scheme: dark)">' +
    '<img src="images/openweather.png" alt="OpenWeather" width="93" height="40" style="margin-top:8px">' +
    '</picture></a>',
};

export const creditsHtml = (comparisons) => comparisons.map(({ source }) => CREDITS[source]).join('');
