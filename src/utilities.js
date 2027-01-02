const QRCode = require('qrcode');
const { evaluate } = require('mathjs');
const { fancy } = require('./style');

async function calculate(expression) {
  if (!expression || expression.length > 120) return '💡 *භාවිතය:* .calc 125*4';
  try {
    const result = evaluate(expression);
    if (typeof result !== 'number' || !Number.isFinite(result)) return '⚠️ වලංගු සංඛ්‍යාත්මක ගණනයක් දෙන්න.';
    return '🧮 ' + fancy('Result') + ': *' + result + '*';
  } catch {
    return '⚠️ ගණනය තේරුණේ නැහැ. උදා: .calc (25+5)*4';
  }
}

async function makeQR(text) {
  if (!text.trim()) throw new Error('*භාවිතය:* .qr ඔබේ text හෝ URL එක');
  return QRCode.toBuffer(text.slice(0, 1500), { type: 'png', width: 700, margin: 2 });
}

async function weather(city) {
  if (!city.trim()) return '💡 *භාවිතය:* .weather Colombo';
  const geoUrl = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1&language=en&format=json';
  const geoRes = await fetch(geoUrl);
  if (!geoRes.ok) throw new Error('Weather lookup failed');
  const geo = await geoRes.json();
  const place = geo.results?.[0];
  if (!place) return '📍 ඒ නමට ගැළපෙන නගරයක් හමු වුණේ නැහැ.';
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + place.latitude + '&longitude=' + place.longitude + '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&timezone=auto';
  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather service unavailable');
  const data = await res.json();
  const c = data.current;
  const descriptions = {0:'Clear sky',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',45:'Fog',48:'Rime fog',51:'Light drizzle',53:'Drizzle',55:'Heavy drizzle',61:'Slight rain',63:'Moderate rain',65:'Heavy rain',71:'Slight snow',73:'Moderate snow',75:'Heavy snow',80:'Rain showers',81:'Moderate showers',82:'Violent showers',95:'Thunderstorm',96:'Thunderstorm with hail',99:'Severe thunderstorm'};
  return '🌦️ ' + fancy('Weather') + ' — *' + place.name + (place.country ? ', ' + place.country : '') + '*\n' +
    '🌡️ Temperature: ' + c.temperature_2m + '°C\n' +
    '🤔 Feels like: ' + c.apparent_temperature + '°C\n' +
    '☁️ ' + (descriptions[c.weather_code] || 'Weather conditions') + '\n' +
    '💧 Humidity: ' + c.relative_humidity_2m + '%\n' +
    '🌧️ Precipitation: ' + c.precipitation + ' mm\n' +
    '💨 Wind: ' + c.wind_speed_10m + ' km/h\n' +
    '🕒 Local time: ' + c.time;
}
module.exports = { calculate, makeQR, weather };
