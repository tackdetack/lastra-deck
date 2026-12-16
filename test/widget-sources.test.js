'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { WidgetSources, normalizeSources, entries, extractValue } = require('../src/main/widget-sources');
const { normalizeWidgetInstances } = require('../src/main/widgets');
const { readForecast } = require('../src/main/weather');
const { catalog, defaultSettings } = require('../src/shared/widget-layout');

const rss = { slot: 1, kind: 'rss', label: 'News', url: 'https://example.org/rss', filter: 'release' };
const json = { slot: 2, kind: 'json', label: 'CPU', url: 'https://example.org/api', field: 'status.0.load', format: 'percent' };

function fixture(t, fetcher) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lastra-widgets-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'sources.json');
  const configure = sources => fs.writeFileSync(file, JSON.stringify({ version: 1, sources }));
  const opened = [];
  let now = 100;
  const weather = { provider: 'open-meteo', latitude: 0, longitude: 1 };
  const host = new WidgetSources(file, { fetcher, now: () => now, openFile: () => {}, weather: () => weather,
    openExternal: url => opened.push(url) });
  return { host, configure, opened, advance: ms => { now += ms; }, weather };
}

test('information settings survive validation without accepting endpoints or unknown zones in profiles', () => {
  for (const [type, info] of Object.entries(catalog)) {
    if (!info.information) continue;
    const widget = { type, id: 'one', settings: defaultSettings(type) };
    assert.deepEqual(normalizeWidgetInstances([widget])[0].settings, widget.settings);
    widget.settings.url = 'https://example.org/';
    assert.throws(() => normalizeWidgetInstances([widget]));
  }
  assert.throws(() => normalizeWidgetInstances([{ id: 'one', type: 'world-clock', settings: { zone: 'Here' } }]));
  for (const sources of [[rss, rss], [{ ...rss, url: 'file:///local' }], [{ ...json, url: 'https://key@example.org/' }],
    [{ ...json, slot: 13 }], [{ ...json, field: 'a[1]' }]]) assert.throws(() => normalizeSources({ version: 1, sources }));
});

test('JSON paths use own fields, finite numbers and bounded plain text', () => {
  assert.equal(extractValue({ status: [{ load: 0.402 }] }, json), '40.2%');
  assert.equal(extractValue({ n: 1572864 }, { field: 'n', format: 'bytes' }), '1.5 MiB');
  assert.equal(extractValue({ n: '<b>ok</b>' }, { field: 'n', format: 'text' }), '<b>ok</b>');
  assert.throws(() => extractValue({}, { field: 'constructor', format: 'text' }));
  assert.throws(() => extractValue({ status: [{ load: null }] }, json));
});

test('RSS and Atom filter links, discard duplicates and reject DTDs', () => {
  const item = '<item><title><![CDATA[New Release]]></title><link>/original</link></item>';
  const list = entries('<rss><channel>' + item + item + item.replace('/original', 'javascript:void(0)') +
    item.replace('New Release', 'Missing') + '</channel></rss>', rss);
  assert.deepEqual(list.map(r => r.url), ['https://example.org/original']);
  assert.throws(() => entries('<!DOCTYPE rss><rss/>', rss));
  assert.throws(() => entries('<rss>'.repeat(60), rss));
  assert.throws(() => entries('<html/>', rss));
});

test('visible instances share requests, stale results expire and only cached links can open', async t => {
  let calls = 0;
  const { host, configure, opened, advance } = fixture(t, async (_, options) => {
    assert.equal(options.redirect, 'error');
    if (calls++) throw Error('private');
    return new Response('<feed><entry><link rel="alternate" href="/1"/><title>Release &amp; notes</title></entry></feed>');
  });
  assert.equal((await host.read('rss', 1)).status, 'setup');
  configure([rss]);
  const read = () => host.read('rss', 1);
  const [a, b] = await Promise.all([read(), read()]);
  assert.deepEqual(a, b);
  assert.equal(calls, 1);
  const [{ title, token }] = a.rows;
  assert.equal(title, 'Release & notes');
  assert.ok(!JSON.stringify(a).includes('example.org'));
  assert.equal(await host.open(1, 'https://example.org/1'), false);
  assert.equal(await host.open(1, token), true);
  configure([]);
  assert.equal(await host.open(1, token), false);
  configure([rss]);
  advance(600000);
  assert.equal((await read()).status, 'stale');
  assert.equal(await host.open(1, token), false);
  advance(3000001);
  assert.deepEqual(await read(), { status: 'unavailable', error: 'Source unavailable' });
  assert.deepEqual(opened, ['https://example.org/1']);
});

test('source changes invalidate caches and errors never echo raw payloads', async t => {
  const { host, configure } = fixture(t, async url => new Response(url.endsWith('/big') ? 'a'.repeat(524289) : '{}'));
  configure([json]);
  assert.equal((await host.read('json', 2)).error, 'Field unavailable');
  configure([{ ...json, url: 'https://example.org/big' }]);
  assert.equal((await host.read('json', 2)).error, 'Response too large');
  configure([null]);
  assert.equal((await host.read('json', 2)).status, 'invalid');
});

test('air quality is limited to the configured Open-Meteo location, forecasts skip missing days', async t => {
  const urls = [];
  const { host, weather } = fixture(t, async url => {
    urls.push(new URL(url));
    return Response.json({ current: { us_aqi: 0, european_aqi: 12 } });
  });
  assert.equal((await host.read('air', 0)).us, 0);
  assert.equal(urls[0].searchParams.get('latitude'), '0');
  weather.provider = 'openweather';
  assert.equal((await host.read('air', 0)).status, 'setup');
  assert.equal(urls.length, 1);
  const sample = await readForecast(weather, async url => {
    assert.equal(url.searchParams.get('forecast_days'), '3');
    return Response.json({ current: { temperature_2m: 12, weather_code: 0 },
      daily: { weather_code: [1, 2, 3], temperature_2m_min: [0, null, 2], temperature_2m_max: [5, 6, 8] } });
  });
  assert.deepEqual(sample.forecast.map(day => day.index), [0, 2]);
});

test('subscriptions share timers, release on last hide and discard late replies', async () => {
  const window = {};
  const timers = new Set();
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/renderer/widget-providers'), 'utf8'), {
    window, setTimeout: fn => { timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn),
  });
  const topic = window.LastraWidgetProviders.information;
  const readings = [];
  let calls = 0;
  const listen = () => topic('clock', () => ++calls).subscribe(value => readings.push(value));
  const stop = listen(), hide = listen();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 1);
  stop();
  assert.equal(timers.size, 1);
  hide();
  assert.equal(timers.size, 0);
  listen()();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(readings, [1, 1]);
  assert.equal(timers.size, 0);
});

test('graphical source editing preserves media slots, validates and refuses stale overwrites', t => {
  const { host } = fixture(t, async () => { throw Error('not fetched during setup'); });
  const original = host.settings();
  assert.deepEqual(original.sources, []);
  const raw = { version: 1, sources: [], frames: [{ slot: 1, file: 'existing.png' }], cameras: [] };
  fs.writeFileSync(host.file, JSON.stringify(raw));
  assert.throws(() => host.setSources({ revision: original.revision, sources: [json] }), /changed on disk/);
  const saved = host.setSources({ revision: host.settings().revision, sources: [json,rss] });
  assert.equal(saved.sources.length, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(host.file, 'utf8')).frames, raw.frames);
  const bytes = fs.readFileSync(host.file, 'utf8');
  assert.throws(() => host.setSources({ revision: saved.revision, sources: [json,json] }), /Check source/);
  assert.equal(fs.readFileSync(host.file, 'utf8'), bytes);
});
