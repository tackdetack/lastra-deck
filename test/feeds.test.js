'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { Feeds } = require('../src/main/feeds');
const { tempDir } = require('./helpers/temp-dir');

test('Gaming skips markets for ten ticks, shares a stale refresh and keeps the last successful rate', async t => {
  const file=path.join(tempDir(t),'feeds.json');
  fs.writeFileSync(file,JSON.stringify({version:1,weather:{latitude:45,longitude:9},quotes:{provider:'stooq',symbols:['AAA']},currencies:{pairs:['EURUSD']}}));
  let now=1_000_000;
  t.mock.method(Date,'now',()=>now);
  const counts={weather:0,quotes:0,currencies:0};
  let offline=false;
  const feeds=new Feeds(file,{fetch:async address=>{
    const url=new URL(address);
    if (url.hostname.includes('meteo') || url.hostname.includes('sunrise')) {
      counts.weather++; return {ok:true,json:async()=>({current:{temperature_2m:18,weather_code:0},results:{}})};
    }
    if(url.hostname.includes('stooq')) {counts.quotes++;return {ok:true,text:async()=>'Symbol,Close\nAAA,5'};}
    counts.currencies++;
    if(offline) throw Error('offline');
    return {ok:true,json:async()=>({chart:{result:[{meta:{regularMarketPrice:1.04}}]}})};
  }});
  for(let i=0;i<10;i++){await feeds.refresh({markets:false,staleOnly:true});now+=60_000;}
  assert.ok(counts.weather>=10);assert.equal(counts.quotes,0);assert.equal(counts.currencies,0);
  await Promise.all([feeds.refresh({staleOnly:true}),feeds.refresh({staleOnly:true}),feeds.refresh({staleOnly:true})]);
  assert.equal(counts.quotes,1);assert.equal(counts.currencies,1);
  const timestamp=feeds.snapshot().updatedAt.currencies;
  now+=60_000;offline=true;
  await feeds.refresh();
  assert.equal(feeds.snapshot().currencies.rows[0].rate,1.04);
  assert.equal(feeds.snapshot().updatedAt.currencies,timestamp);
});

function directory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lastra-feeds-'));
}

test('feeds chooses a weather provider, keeps the API key out of the deck snapshot, and can hide optional views', async () => {
  const folder = directory();
  fs.writeFileSync(path.join(folder, 'weather.json'), JSON.stringify({ version: 1, latitude: 45.47, longitude: 9.19 }));
  const feeds = new Feeds(path.join(folder, 'feeds.json'), {
    legacyWeather: path.join(folder, 'weather.json'),
    fetch: async (url) => {
      const address = String(url);
      if (address.includes('open-meteo.com/v1/forecast')) return { ok: true, json: async () => ({
        timezone: 'Europe/Rome',
        current: { temperature_2m: 12.2, weather_code: 0, apparent_temperature: 11, relative_humidity_2m: 76,
          wind_speed_10m: 18.5, wind_direction_10m: 225, pressure_msl: 1012.7, cloud_cover: 4, is_day: 1 },
        daily: { temperature_2m_max: [15], temperature_2m_min: [5], sunrise: [18000], sunset: [55000] },
      }) };
      if (address.includes('api.openweathermap.org')) return { ok: true, json: async () => ({
        main: { temp: 4.2, feels_like: 1.7, temp_min: 2.5, temp_max: 8, humidity: 92, pressure: 1018 },
        weather: [{ main: 'Rain', id: 511, icon: '13n' }], wind: { speed: 4, deg: 210 }, clouds: { all: 89 },
        timezone: 3600, sys: { sunrise: 18000, sunset: 55000 },
      }) };
      if (address.includes('geocoding-api.open-meteo.com')) return { ok: true, json: async () => ({ results: [{ name: 'Milan', admin1: 'Lombardy', country: 'Italy', latitude: 45.46, longitude: 9.19 }] }) };
      if (address.includes('stooq.com')) return { ok: true, text: async () => 'Symbol,Close\nAAPL.US,271.5\n' };
      if (address.includes('frankfurter.app')) return { ok: true, json: async () => ({ rates: { USD: 1.08 } }) };
      if (address.includes('finance/search')) return { ok: true, json: async () => ({ quotes: [{ symbol: 'AAPL', shortname: 'Apple Inc.', exchDisp: 'NASDAQ', quoteType: 'EQUITY' }] }) };
      throw new Error(address);
    },
  });
  assert.equal(feeds.settings().weather.latitude, 45.47);
  feeds.setSettings({
    quotes: { provider: 'stooq', symbols: 'AAPL.US' },
    currencies: { pairs: 'EURUSD' },
  });
  assert.deepEqual(feeds.cycle(), ['keys', 'dashboard', 'stats', 'feeds']);
  const shown = await feeds.refresh();
  assert.equal(shown.weather.line, '12°C · Clear');
  assert.deepEqual([shown.weather.code, shown.weather.feelsLike, shown.weather.humidity, shown.weather.wind, shown.weather.windDirection,
    shown.weather.pressure, shown.weather.cloudCover, shown.weather.isDay, shown.weather.sun.sunrise],
  [0, 11, 76, 19, 225, 1013, 4, true, 18_000_000]);
  const switched = feeds.setSettings({ weather: { ...feeds.settings().weather, temperatureUnit: 'F' } });
  assert.equal(switched.weather.temperature, undefined, 'old Celsius reading is not labelled Fahrenheit');
  const imperial = (await feeds.refresh()).weather;
  assert.equal(imperial.line, '54°F · Clear');
  assert.equal(imperial.temperatureUnit, 'F');
  assert.deepEqual([imperial.temperature, imperial.low, imperial.high, imperial.feelsLike, imperial.wind], [54, 41, 59, 52, 19]);
  assert.deepEqual(imperial.forecast.map(({ low, high }) => [low, high]), [[41, 59]]);
  const restored = new Feeds(path.join(folder, 'feeds.json'));
  assert.equal(restored.settings().weather.temperatureUnit, 'F');
  const { portableFeeds } = require('../src/main/feeds');
  assert.equal(portableFeeds({ weather: { temperatureUnit: 'F' } }).weather.temperatureUnit, 'F');
  assert.equal(portableFeeds({ weather: {} }).weather.temperatureUnit, 'C');
  assert.equal(shown.quotes.rows[0].price, 271.5);
  assert.equal(shown.currencies.rows[0].rate, 1.08);
  assert.equal(JSON.stringify(shown).includes('secret-key'), false);
  const saved = feeds.setSettings({
    enabled: false, views: { dashboard: false, stats: true },
    weather: { provider: 'openweather', apiKey: 'secret-key', latitude: 45, longitude: 9 },
    quotes: { provider: 'stooq', symbols: 'aapl.us, !!!' },
    currencies: { pairs: 'eurusd' },
  });
  assert.equal(saved.enabled, false);
  assert.deepEqual(saved.cycle, ['keys', 'stats']);
  assert.equal(saved.weather.hasKey, true);
  assert.equal(saved.weather.temperature, undefined);
  assert.equal(JSON.stringify(saved).includes('secret-key'), false);
  const localForecast = (await feeds.refresh()).weather;
  assert.deepEqual([localForecast.code, localForecast.isDay, localForecast.wind, localForecast.timezoneOffset], [511, false, 14, 3600]);
  assert.equal(localForecast.temperatureUnit, 'F');
  assert.deepEqual([localForecast.temperature, localForecast.low, localForecast.high, localForecast.feelsLike], [40, 37, 46, 35]);
  assert.equal(localForecast.line, '40°F · Rain');
  const backToC = feeds.setSettings({ weather: { ...feeds.settings().weather, temperatureUnit: 'C' } });
  assert.equal(backToC.weather.temperature, undefined);
  assert.equal((await feeds.refresh()).weather.line, '4°C · Rain');
  assert.deepEqual(saved.quotes.symbols, ['AAPL.US']);
  assert.throws(() => feeds.setSettings({ quotes: { provider: 'finnhub', symbols: 'AAPL' } }), /Finnhub needs an API key/);
  const places = await feeds.searchPlaces('Milan');
  assert.equal(places[0].name, 'Milan, Lombardy, Italy');
  const found = await feeds.searchSymbols('Apple');
  assert.equal(found[0].symbol, 'AAPL.US');
  const capped = feeds.setSettings({ quotes: { provider: 'yahoo', symbols: Array.from({ length: 30 }, (_, index) => `S${index}`), labels: { S0: 'First', S23: 'Last allowed' } } });
  assert.equal(capped.quotes.symbols.length, 24);
  assert.deepEqual(capped.limits, { symbols: 24, pairs: 6 });
  assert.equal(capped.quotes.labels.S23, 'Last allowed');
  assert.equal(new Feeds(path.join(folder, 'feeds.json')).settings().quotes.symbols.length, 24);
  assert.equal(portableFeeds(capped).quotes.symbols.length, 24);
  assert.equal(capped.quotes.labels.S0, 'First');
});

test('a refresh started before saving Feeds cannot replace readings for the saved configuration', async (t) => {
  let startOldRequest;
  let finishOldRequest;
  const oldStarted = new Promise((resolve) => { startOldRequest = resolve; });
  const oldResponse = new Promise((resolve) => { finishOldRequest = resolve; });
  const response = (price) => ({ ok: true, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: price } }] } }) });
  const feeds = new Feeds(path.join(tempDir(t, 'lastra-feeds-'), 'feeds.json'), {
    fetch: async (url) => {
      if (url.pathname.includes('EURUSD')) {
        startOldRequest();
        return oldResponse;
      }
      return response(0.84);
    },
  });
  feeds.setSettings({ currencies: { pairs: ['EURUSD'] } });
  const first = feeds.refresh();
  await oldStarted;
  feeds.setSettings({ currencies: { pairs: ['EURGBP'] } });
  await feeds.refresh();
  finishOldRequest(response(1.08));
  await first;
  assert.equal(feeds.snapshot().currencies.rows[0].pair, 'EURGBP');
  assert.equal(feeds.snapshot().currencies.rows[0].rate, 0.84);
});

test('Feeds keeps ticker market caps and currency rates, then removes empty groups immediately', async (t) => {
  let capitalisationRequests = 0;
  let rateRequests = 0;
  const json = (data) => ({ ok: true, json: async () => data });
  const feeds = new Feeds(path.join(tempDir(t, 'lastra-feeds-'), 'feeds.json'), {
    fetch: async (url) => {
      const address = new URL(url);
      if (address.pathname.endsWith('/chart/MSFT')) return json({ chart: { result: [{ meta: { regularMarketPrice: 155 }, indicators: { quote: [{ close: [151, 155] }] } }] } });
      if (address.pathname.includes('fundamentals-timeseries')) {
        capitalisationRequests++;
        return json({ timeseries: { result: [{ meta: { symbol: ['MSFT'] }, trailingMarketCap: [
          { asOfDate: '2026-10-01', currencyCode: 'USD', reportedValue: { raw: 2e12 } },
          { asOfDate: '2026-11-01', currencyCode: 'USD', reportedValue: { raw: 3.2e12 } },
        ] }] } });
      }
      if (address.pathname.includes('finance/chart')) {
        rateRequests++;
        return json({ chart: { result: [{ meta: { regularMarketPrice: 1.1 } }] } });
      }
      throw new Error('Unexpected request in fixture');
    },
  });
  feeds.setSettings({ quotes: { symbols: ['MSFT'] }, currencies: { pairs: ['EURUSD', 'GBPUSD'] } });
  const result = await feeds.refresh();
  assert.equal(result.quotes.rows[0].marketCap, 3.2e12);
  assert.equal(result.quotes.rows[0].marketCapCurrency, 'USD');
  assert.equal(result.quotes.rows[0].marketCapDate, '2026-11-01');
  assert.deepEqual(result.currencies.rows.map(({ pair, rate }) => [pair, rate]), [['EURUSD', 1.1], ['GBPUSD', 1.1]]);
  assert.equal(rateRequests, 2);
  await feeds.refresh();
  assert.equal(capitalisationRequests, 1);
  const withoutQuotes = feeds.setSettings({ quotes: { symbols: [] } });
  assert.deepEqual(withoutQuotes.quotes.rows, []);
  assert.equal(withoutQuotes.currencies.rows.length, 2);
  const withoutMarkets = feeds.setSettings({ currencies: { pairs: [] } });
  assert.deepEqual(withoutMarkets.currencies.rows, []);
  await feeds.refresh();
  assert.equal(rateRequests, 4);
  assert.equal(capitalisationRequests, 1);
});

test('Yahoo watchlist chart uses genuine intraday closes and filters invalid candles without another quote request', async t => {
  let requests = 0;
  const feeds = new Feeds(path.join(tempDir(t), 'feeds.json'), { fetch: async url => {
    if (url.pathname.endsWith('/chart/AAPL')) {
      requests++;
      assert.equal(url.searchParams.get('range'), '1d');
      assert.equal(url.searchParams.get('interval'), '5m');
      return { ok: true, json: async () => ({ chart: { result: [{
        meta: { regularMarketPrice: 105, chartPreviousClose: 100, marketCap: 10000, currency: 'USD' },
        indicators: { quote: [{ open: [100], high: [103, 106], low: [99, 103], close: [101, null, 103, '104', 105, 0] }] },
      }] } }) };
    }
    throw Error('Unexpected request: ' + url);
  } });
  feeds.setSettings({ quotes: { symbols: ['AAPL'] } });
  const [row] = (await feeds.refresh()).quotes.rows;
  assert.equal(requests, 1);
  assert.equal(row.price, 105);
  assert.deepEqual([row.open, row.high, row.low, row.change], [100, 106, 99, 5]);
  assert.deepEqual(row.trend, { kind: 'session', prices: [101, 103, 105] });
});

test('providers without candle history use only observed prices and clear them on a provider switch', async t => {
  let now = 1_000_000, price = 95;
  t.mock.method(Date, 'now', () => now);
  const feeds = new Feeds(path.join(tempDir(t), 'feeds.json'), { fetch: async url => {
    if (url.hostname === 'stooq.com') return { ok: true, text: async () => 'Symbol,Close\nAAPL.US,' + price };
    if (url.pathname.endsWith('/chart/AAPL')) return { ok: false, status: 503 };
    if (url.pathname.endsWith('/finance/quote')) return { ok: true, json: async () => ({ quoteResponse: { result: [{ regularMarketPrice: 42 }] } }) };
    throw Error('No history');
  } });
  feeds.setSettings({ quotes: { symbols: ['AAPL.US'], provider: 'stooq' } });
  assert.equal((await feeds.refresh()).quotes.rows[0].trend, undefined);
  now += 60_000; price = 97;
  assert.deepEqual((await feeds.refresh()).quotes.rows[0].trend, { kind: 'sampled', prices: [95, 97] });
  now += 86_400_001; price = 99;
  assert.equal((await feeds.refresh()).quotes.rows[0].trend, undefined);
  feeds.setSettings({ quotes: { provider: 'yahoo' } });
  assert.deepEqual(feeds.snapshot().quotes.rows, []);
  assert.equal((await feeds.refresh()).quotes.rows[0].trend, undefined);
});
