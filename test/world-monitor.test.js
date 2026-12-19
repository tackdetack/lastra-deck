'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { tempDir } = require('./helpers/temp-dir');
const { WorldMonitor, normalizeWorld, scoreboard, bloombergVideo } = require('../src/main/world-monitor');
const { WorldVideoHost, videoBounds } = require('../src/main/world-video-host');
const { Feeds } = require('../src/main/feeds');

const game = (team = 'NYK', state = 'in') => ({
  date: '2026-12-16T23:00:00Z',
  competitions: [{ status: { type: { state, shortDetail: 'Q3' } }, competitors: [
    { homeAway: 'home', team: { abbreviation: team }, score: '86' },
    { homeAway: 'away', team: { abbreviation: 'BOS' }, score: '82' },
  ] }],
});
const channel = 'UCIALMKvObZNtJ6AmdCLP7Lg';
const directory = (videoId, resolvedAt) => ({ data: { liveVideoResolved: { channels: { [channel]: { videoId, resolvedAt } } } } });
const url = 'https://example.org/feed.xml';

test('settings validate external sources and persist configurable boards', t => {
  const file = path.join(tempDir(t), 'world-monitor.json');
  const world = new WorldMonitor(file);
  assert.equal(world.settings().boards.video, true);
  const settings = world.set({ boards: { video: false, news: true }, leagues: ['NBA'], teams: ['nyk'],
    news: [{ label: 'News', url }], video: { source: 'youtube', url: 'https://youtu.be/QB5BNdBFujE', autoplay: true } });
  assert.deepEqual(settings.teams, ['NYK']);
  assert.equal(settings.video.url, 'https://www.youtube.com/watch?v=QB5BNdBFujE');
  assert.deepEqual(new WorldMonitor(file).settings(), settings);
  assert.throws(() => normalizeWorld({ news: [{ label: 'Local', url: 'https://127.0.0.1/feed' }] }), /public HTTPS/);
  assert.throws(() => normalizeWorld({ leagues: ['OTHER'] }), /supported/);
  assert.throws(() => normalizeWorld({ video: { source: 'youtube', url: 'https://example.org' } }));
});

test('scoreboard filters favorites, prioritizes live games, and hides scheduled scores', () => {
  const result = scoreboard({ events: [game('NYK', 'pre'), game('NYK'), game('LAL')] }, ['NYK']);
  assert.equal(result.length, 2);
  assert.equal(result[0].state, 'in');
  assert.equal(result[0].home.score, '86');
  assert.equal(result[1].home.score, '');
});

test('scores and RSS fetch only enabled sources, share in-flight requests, cache failures and authorize news links', async t => {
  let now = 1_000_000, count = 0, offline = false;
  const opened = [];
  const world = new WorldMonitor(path.join(tempDir(t), 'world-monitor.json'), { now: () => now, openExternal: async address => opened.push(address),
    fetcher: async address => {
      count++;
      if (offline) throw Error('offline');
      if (address === url) return new Response('<rss version="2.0"><channel><item><title>Test headline</title><link>https://example.org/story</link></item></channel></rss>');
      assert.match(address, /basketball\/nba/);
      return new Response(JSON.stringify({ events: [game()] }));
    } });
  world.set({ leagues: ['NBA'], teams: ['NYK'], sports: { mode: 'scores' }, news: [{ label: 'News', url }], boards: { video: false } });
  const [data] = await Promise.all([world.snapshot(), world.snapshot()]);
  assert.equal(count, 2);
  assert.equal(data.scores[0].games[0].home.team, 'NYK');
  const headline = data.news[0].rows[0];
  assert.equal(headline.title, 'Test headline');
  assert.equal(await world.openNews(headline.token), true);
  assert.deepEqual(opened, ['https://example.org/story']);
  assert.equal(await world.openNews('unknown-token'), false);
  offline = true; now += 300000;
  const stale = await world.snapshot();
  assert.equal(stale.news[0].status, 'stale');
  assert.equal(stale.scores[0].status, 'stale');
  now += 3600001;
  const expired = await world.snapshot();
  assert.equal(expired.news[0].status, 'unavailable');
  assert.equal(expired.scores[0].games.length, 0);
  assert.equal(await world.openNews(headline.token), false);
  world.set({ boards: { scores: false, news: false, video: false } });
  const before = count;
  await world.snapshot();
  assert.equal(count, before);
});

test('Bloomberg resolves the directory and falls back when stale; video is muted and bounded', async t => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const id = 'aBcDeFgH123';
  const data = directory(id, new Date(now - 1000).toISOString());
  assert.equal(bloombergVideo(data, now), id);
  assert.equal(bloombergVideo(directory(id, '2025-01-01'), now), 'QB5BNdBFujE');
  const world = new WorldMonitor(path.join(tempDir(t), 'world-monitor.json'), { now: () => now,
    fetcher: async () => new Response(JSON.stringify(data)) });
  const video = await world.videoEntry();
  assert.match(video.url, new RegExp(id));
  assert.equal(new URL(video.url).searchParams.get('mute'), '1');
  assert.equal(video.external, 'https://www.youtube.com/@markets/live');
  assert.deepEqual(videoBounds({ x: 30, y: 40, width: 1000, height: 400 }, { width: 640, height: 360 }),
    { x: 30, y: 40, width: 610, height: 320 });
  assert.equal(videoBounds({ x: -1, y: 0, width: 500, height: 400 }, { width: 640, height: 360 }), null);
});

test('optional tabs persist independently of quote settings and retain the keys view', t => {
  const file = path.join(tempDir(t), 'feeds.json');
  const feeds = new Feeds(file);
  feeds.setSettings({ quotes: { symbols: ['AAPL'] } });
  feeds.setViews({ feeds: false, pet: false, 'world-monitor': false, tools: false, dashboard: false, stats: false });
  assert.deepEqual(feeds.cycle(), ['keys']);
  assert.equal(feeds.allows('pet'), false);
  assert.deepEqual(feeds.settings().quotes.symbols, ['AAPL']);
  feeds.setSettings({ quotes: { symbols: ['MSFT'] } });
  assert.equal(new Feeds(file).allows('world-monitor'), false);
  assert.equal(new Feeds(file).allows('tools'), false);
  assert.deepEqual(new Feeds(file).settings().quotes.symbols, ['MSFT']);
});

test('stock sorting supports all 24 entries, names and tickers, and stable performance sorting with missing results last', () => {
  const { normalizeStockSort, stockRows } = require('../src/shared/stock-sort');
  const symbols = ['Z', 'B', 'A', 'C', 'D', 'E', 'F', ...Array.from({ length: 17 }, (_, i) => 'S' + i)];
  const data = { symbols, labels: { Z: 'Acme', B: 'Bravo', A: 'Zulu' },
    rows: [{ symbol: 'Z', change: 0 }, { symbol: 'B', change: 5 }, { symbol: 'A', change: -2 },
      { symbol: 'C', change: 5 }, { symbol: 'D', change: null }, { symbol: 'E', change: 100, error: 'Unavailable' },
      { symbol: 'F', change: NaN }] };
  const order = mode => stockRows(data, mode).map(row => row.symbol);
  assert.equal(normalizeStockSort('invalid'), 'watchlist');
  assert.equal(order('watchlist').length, 24);
  assert.deepEqual(order('watchlist'), symbols);
  assert.deepEqual(order('symbol').slice(0, 3), ['A', 'B', 'C']);
  assert.deepEqual(order('name').slice(0, 3), ['Z', 'B', 'C']);
  assert.deepEqual(order('gainers').slice(0, 7), ['B', 'C', 'Z', 'A', 'D', 'E', 'F']);
  assert.deepEqual(order('losers').slice(0, 7), ['A', 'Z', 'B', 'C', 'D', 'E', 'F']);
  assert.deepEqual(data.symbols, symbols);
  assert.equal(data.rows[0].symbol, 'Z');
});

test('channel presets are validated, can only select configured indexes and retain the saved default', async t => {
  const file = path.join(tempDir(t), 'world.json');
  const world = new WorldMonitor(file);
  const settings = world.set({ video: { source: 'bloomberg', channels: [{ name: 'News channel', url: 'https://youtu.be/aBcDeFgH123' }] } });
  assert.equal(settings.video.channels.length, 1);
  assert.equal(world.chooseVideo(99), false);
  assert.equal(world.chooseVideo(1), true);
  assert.equal(world.videoSummary().name, 'News channel');
  assert.match((await world.videoEntry()).url, /aBcDeFgH123/);
  assert.equal(new WorldMonitor(file).videoSummary().name, 'Bloomberg Television');
  assert.throws(() => world.set({ video: { source: 'bloomberg', channels: [{ name: 'Invalid', url: 'https://example.org' }] } }));
});

test('market threshold rules report fresh received quotes once, recover and retire without fetching', t => {
  const { MarketAlerts, normalizeMarketAlerts } = require('../src/main/market-alerts');
  const { AlertInbox } = require('../src/main/alert-inbox');
  let now = 1000000;
  const inbox = new AlertInbox(path.join(tempDir(t), 'alerts.json'), { now: () => now });
  const monitor = new MarketAlerts(inbox, { now: () => now });
  const rules = normalizeMarketAlerts([{ symbol: 'aapl', direction: 'above', price: 100 }]);
  const snapshot = (price, at = now) => ({ quotes: { symbols: ['AAPL'], rows: [{ symbol: 'AAPL', price, currency: 'USD' }] }, updatedAt: { quotes: at } });
  monitor.observe(rules, snapshot(120, now - 180000));
  assert.equal(inbox.snapshot().entries.length, 0);
  monitor.observe(rules, snapshot(110));
  assert.equal(inbox.snapshot().entries[0].status, 'active');
  monitor.observe(rules, snapshot(90));
  assert.equal(inbox.snapshot().entries[0].status, 'active');
  now += 60000;
  monitor.observe(rules, snapshot(90));
  assert.equal(inbox.snapshot().entries[0].status, 'recovered');
  monitor.observe([], snapshot(110));
  assert.equal(inbox.snapshot().entries[0].status, 'retired');
  assert.throws(() => normalizeMarketAlerts([{ symbol: 'BAD', direction: 'above', price: -1 }]));
});

test('opening the channel picker hides the native video surface without closing playback', () => {
  const host = new WorldVideoHost({});
  const shown = [];
  const view = { setVisible: visible => shown.push(visible) };
  assert.equal(host.setPickerOpen(true), true, 'a picker may open before a player exists');
  assert.equal(host.pickerOpen, true);
  host.current = { view };
  assert.equal(host.setPickerOpen('false'), false, 'only boolean commands are allowed');
  assert.equal(host.setPickerOpen(true), true);
  assert.equal(host.current.view, view);
  assert.equal(host.setPickerOpen(false), true);
  assert.deepEqual(shown, [false, true]);
  assert.equal(host.current.view, view, 'the existing player remains loaded');
});

test('news headlines appear in one publication-ordered list, with agency suffixes and working tokens', async t => {
  const now = Date.parse('2026-12-17T15:00:00Z');
  const opened = [];
  const world = new WorldMonitor(path.join(tempDir(t), 'world.json'), { now: () => now, openExternal: async url => opened.push(url),
    fetcher: async address => new Response(address.endsWith('one.xml') ?
      '<rss><channel><item><title>Older story</title><link>https://example.org/older</link><pubDate>Thu, 17 Dec 2026 11:00:00 GMT</pubDate></item><item><title>Undated</title><link>https://example.org/undated</link></item></channel></rss>' :
      '<feed><entry><title>Breaking story</title><link href="https://example.org/breaking"/><published>2026-12-17T13:00:00Z</published></entry><entry><title>Another story</title><link href="https://example.org/another"/><updated>2026-12-17T12:00:00Z</updated></entry></feed>') });
  world.set({ boards: { scores: false, video: false }, news: [{ label: 'BBC', url: 'https://example.org/one.xml' }, { label: 'Reuters', url: 'https://example.org/two.xml' }] });
  const snapshot = await world.snapshot();
  assert.deepEqual(snapshot.headlines.map(row => row.title), ['Breaking story -Reuters', 'Another story -Reuters', 'Older story -BBC', 'Undated -BBC']);
  assert.equal(await world.openNews(snapshot.headlines[0].token), true);
  assert.deepEqual(opened, ['https://example.org/breaking']);
  assert.equal(snapshot.headlines.at(-1).publishedAt, null);
});

test('sparklines use real values, remain flat for unchanged prices, and search only configured stock tickers', () => {
  const { stockSparkline, stockSearchUrl } = require('../src/shared/stock-sort');
  assert.equal(stockSparkline({ kind: 'session', prices: [100, null] }), null);
  assert.equal(stockSparkline({ kind: 'session', prices: [100, 98, 103] }).direction, 'up');
  assert.equal(stockSparkline({ kind: 'sampled', prices: [103, 98] }).direction, 'down');
  assert.equal(stockSparkline({ kind: 'session', prices: [100, 100] }).points, '2.00,16.00 98.00,16.00');
  assert.equal(stockSearchUrl('AAPL.US', ['AAPL.US']), 'https://www.google.com/search?q=AAPL%20stock');
  assert.equal(stockSearchUrl('MSFT', ['AAPL']), null);
  assert.equal(stockSearchUrl('https://example.org', ['https://example.org']), null);
});

test('sports settings preserve legacy favorite filtering and enable the full AmbientHQ league list', () => {
  assert.deepEqual(normalizeWorld().leagues, ['NFL', 'NBA', 'MLB', 'NHL']);
  assert.equal(normalizeWorld({ teams: ['NYK'] }).sports.onlyFavorites, true);
  const saved = normalizeWorld({ leagues: ['WNBA', 'NCAAF', 'NCAAM', 'NCAAW', 'MLS', 'EPL', 'UCL'],
    teams: ['New York Knicks', 'NYR'], sports: { onlyFavorites: false, days: 99, refresh: 0, maxGames: 90, fontSize: -1 } });
  assert.equal(saved.leagues.length, 7);
  assert.deepEqual(saved.teams, ['NEW YORK KNICKS', 'NYR']);
  assert.equal(saved.sports.onlyFavorites, false);
  assert.deepEqual([saved.sports.days, saved.sports.refresh, saved.sports.maxGames, saved.sports.fontSize], [7, 1, 60, 0]);
});

test('sports fetch date range with fallback, rank games across leagues, cache news and generate actual score alerts', async t => {
  let now = Date.parse('2026-12-18T18:00:00Z'), score = '86';
  const requests = [], opened = [];
  const event = (id, state, team, at) => {
    const base = game(team, state);
    base.id = id; base.date = at;
    base.competitions[0].competitors[0].score = score;
    base.competitions[0].competitors[0].team.displayName = team === 'NYK' ? 'New York Knicks' : team;
    base.competitions[0].competitors[0].team.logo = 'https://a.espncdn.com/i/teamlogos/nba/500/ny.png';
    base.links = [{ rel: ['summary'], href: 'https://www.espn.com/nba/game/_/gameId/' + id }];
    return base;
  };
  const world = new WorldMonitor(path.join(tempDir(t), 'sports.json'), { now: () => now, openExternal: async url => opened.push(url),
    fetcher: async address => {
      requests.push(address);
      const league = address.includes('basketball/nba') ? 'NBA' : 'NHL';
      if (address.includes('/news?')) return new Response(JSON.stringify({ articles: [
        { headline: 'Latest report', published: '2026-12-18T17:00:00Z', links: { web: { href: 'https://www.espn.com/story/latest' } } },
        { headline: 'Untrusted link', published: '2026-12-18T16:00:00Z', links: { web: { href: 'https://not-espn.invalid/story' } } },
      ] }));
      if (league === 'NBA' && /dates=\d+-\d+/.test(address)) return new Response('Range unavailable', { status: 503 });
      const events = league === 'NBA' ? [event('one', 'in', 'NYK', '2026-12-18T17:00:00Z'), event('two', 'post', 'LAL', '2026-12-17T20:00:00Z')]
        : [event('three', 'pre', 'NYR', '2026-12-19T19:00:00Z')];
      return new Response(JSON.stringify({ events }));
    } });
  world.set({ boards: { news: false, video: false }, leagues: ['NHL', 'NBA'], teams: ['New York Knicks'],
    sports: { onlyFavorites: false, mode: 'combined' } });
  const [first, second] = await Promise.all([world.snapshot(), world.snapshot()]);
  assert.equal(requests.filter(url => url.includes('/scoreboard')).length, 3);
  assert.equal(requests.filter(url => url.includes('/news?')).length, 2);
  assert.deepEqual(first.sports.games.map(row => row.state), ['in', 'pre', 'post']);
  assert.deepEqual(second.sports.games.map(row => row.id), first.sports.games.map(row => row.id));
  assert.equal(first.sports.games[0].favorite, true);
  assert.equal(first.sports.games[0].home.logo, 'https://a.espncdn.com/i/teamlogos/nba/500/ny.png');
  assert.equal(first.sports.games[1].home.score, '');
  assert.equal(first.sports.sources.find(source => source.league === 'NBA').limitedRange, true);
  assert.equal(first.sports.headlines.length, 2, 'identical syndicated reports deduplicated');
  assert.equal(first.sports.headlines[0].url, undefined, 'raw article URL remains in main process');
  assert.equal(first.sports.headlines[1].token, undefined, 'untrusted URL not actionable');
  assert.equal(await world.openNews(first.sports.headlines[0].token, true), true);
  assert.equal(await world.openNews('unknown', true), false);
  assert.equal(opened[0], 'https://www.espn.com/story/latest');
  assert.deepEqual(first.sports.alerts, [], 'no fake initial alerts');
  now += 60000; score = '90';
  const updated = await world.snapshot();
  assert.equal(updated.sports.alerts[0].status, 'Score update');
  assert.equal(requests.filter(url => url.includes('/news?')).length, 2, 'news has separate 30-minute cache');
  world.set({ boards: { news: false, video: false }, leagues: ['NBA'], teams: ['NYK'], sports: { mode: 'scores', onlyFavorites: true } });
  const filtered = await world.snapshot();
  assert.deepEqual(filtered.sports.games.map(row => row.home.team), ['NYK']);
  assert.deepEqual(filtered.sports.headlines, []);
});

test('sports all configured leagues are allowed, requests are bounded, and disabled sports do not fetch', async t => {
  let active = 0, maximum = 0, requests = 0;
  const world = new WorldMonitor(path.join(tempDir(t), 'sports.json'), { fetcher: async address => {
    requests++; maximum = Math.max(maximum, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return new Response(JSON.stringify(address.includes('/news?') ? { articles: [] } : { events: [] }));
  } });
  world.set({ boards: { news: false, video: false }, leagues: Object.keys(require('../src/main/world-monitor').LEAGUES) });
  await world.snapshot();
  assert.equal(requests, 22);
  assert.equal(maximum, 4);
  world.set({ boards: { scores: false, news: false, video: false } });
  await world.snapshot();
  assert.equal(requests, 22);
});
