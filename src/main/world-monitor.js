'use strict';

const { readJsonSettings, writeJsonSettings } = require('./json-settings-file');
const { readResponseText } = require('./response-text');
const { entries } = require('./widget-sources');
const { isPrivateHost } = require('./private-host');
const { normalizeEntry } = require('./web-embed-config');
const { normalizeMarketAlerts } = require('./market-alerts');

const { LEAGUES, LABELS, DEFAULT_LEAGUES, normalizeSports, scoreboard, fetchScoreboard, parseSportsNews, sportsAlerts, sportsView, stripLink } = require('./sports');
const BOARDS = ['stocks', 'scores', 'news', 'video'];
const BLOOMBERG_CHANNEL = 'UCIALMKvObZNtJ6AmdCLP7Lg';
const BLOOMBERG_FALLBACK = 'QB5BNdBFujE';
const DEFAULT_WORLD = {
  version: 1, boards: { stocks: true, scores: true, news: true, video: true }, leagues: DEFAULT_LEAGUES, teams: [],
  news: [{ label: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
    { label: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
    { label: 'BBC Technology', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' }],
  video: { source: 'bloomberg', name: 'Bloomberg Television', url: '', autoplay: false },
};
const clean = (value, limit = 100) => typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, limit) : '';

function publicHttps(value) {
  const url = new URL(value);
  if (typeof value !== 'string' || value.length > 2048 || url.protocol !== 'https:' || url.username || url.password
    || url.port || isPrivateHost(url.hostname)) throw Error('Use a public HTTPS address.');
  return url.href;
}

function normalizeWorld(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid World Monitor settings.');
  const boards = Object.fromEntries(BOARDS.map(board => [board, raw.boards?.[board] !== false]));
  const leagues = raw.leagues ?? DEFAULT_WORLD.leagues;
  if (!Array.isArray(leagues) || leagues.some(league => !Object.hasOwn(LEAGUES, league))) throw Error('Choose supported sports leagues.');
  const teams = raw.teams ?? [];
  if (!Array.isArray(teams) || teams.length > 30 || teams.some(team => typeof team !== 'string' || !/^[\p{L}\p{N}.’' -]{2,60}$/u.test(team.trim()))) {
    throw Error('Enter team names or abbreviations such as NYK or NYG (up to 30).');
  }
  const news = raw.news ?? DEFAULT_WORLD.news;
  if (!Array.isArray(news) || news.length > 8) throw Error('Use up to eight RSS or Atom feeds.');
  const used = new Set();
  const sources = news.map(item => {
    const label = clean(item?.label, 60), url = publicHttps(item?.url);
    if (!label || used.has(url)) throw Error('Enter a label and unique HTTPS URL for each news feed.');
    used.add(url);
    return { label, url };
  });
  const video = raw.video ?? DEFAULT_WORLD.video;
  if (!['bloomberg', 'youtube'].includes(video.source)) throw Error('Choose Bloomberg or a custom YouTube stream.');
  let url = '', name = 'Bloomberg Television';
  if (video.source === 'youtube') {
    name = clean(video.name, 80) || 'Live video';
    // A single video/live link, not a playlist or arbitrary webpage.
    const entry = normalizeEntry({ id: 'world-live', name, kind: 'youtube', url: video.url });
    if (!/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(entry.external)) throw Error('Enter a YouTube video or live stream link.');
    url = entry.external;
  }
  const rawChannels = video.channels ?? [];
  if (!Array.isArray(rawChannels) || rawChannels.length > 6) throw Error('Use up to six additional live video channels.');
  const channels = rawChannels.map(channel => {
    const label = clean(channel?.name, 80);
    if (!label) throw Error('Enter a channel name.');
    const entry = normalizeEntry({ id: 'world-live', name: label, kind: 'youtube', url: channel.url });
    if (!/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(entry.external)) throw Error('Enter a YouTube video or live stream link.');
    return { source: 'youtube', name: label, url: entry.external };
  });
  if (new Set(channels.map(item => item.url)).size !== channels.length) throw Error('Enter unique live video URLs.');
  return { version: 1, boards, leagues: [...new Set(leagues)], teams: [...new Set(teams.map(team => team.trim().toUpperCase()))], sports: normalizeSports(raw.sports, teams.length > 0),
    news: sources, alerts: normalizeMarketAlerts(raw.alerts), video: { source: video.source, name, url, autoplay: video.autoplay === true, channels } };
}

function bloombergVideo(data, now = Date.now()) {
  const row = data?.data?.liveVideoResolved?.channels?.[BLOOMBERG_CHANNEL];
  const when = Date.parse(row?.resolvedAt);
  return typeof row?.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(row.videoId)
    && Number.isFinite(when) && when <= now && now - when < 24 * 3600000 ? row.videoId : BLOOMBERG_FALLBACK;
}

// Keep source health separate from headlines. Undated entries are interleaved
// in feed order after dated stories, rather than assigning invented dates.
function mergeNews(sources) {
  return sources.flatMap(source => source.rows.map((row, index) => ({
    title: row.title + ' -' + source.label, token: row.token, publishedAt: row.publishedAt ?? null, index,
  }))).sort((a, b) => (b.publishedAt ?? -Infinity) - (a.publishedAt ?? -Infinity) || a.index - b.index)
    .map(({ index, ...row }) => row);
}

class WorldMonitor {
  constructor(file, { fetcher = globalThis.fetch, now = Date.now, openExternal = async () => {} } = {}) {
    this.file = file;
    this.fetcher = fetcher;
    this.now = now;
    this.openExternal = openExternal;
    this.current = readJsonSettings(file, { maxBytes: 32768, parse(data) {
      if (data?.version !== 1) throw Error('Invalid World Monitor settings.');
      return normalizeWorld(data);
    }, fallback: () => normalizeWorld() });
    this.cache = new Map();
    this.previousSports = new Map();
    this.sportsActive = 0;
    this.sportsQueue = [];
    this.sportsUpdates = [];
    this.selectedVideo = 0;
  }

  settings() { return this.current; }

  set(value) {
    const next = normalizeWorld(value);
    writeJsonSettings(this.file, next, { space: 2, failure: 'Could not save World Monitor settings.' });
    this.current = next;
    this.cache.clear();
    this.previousSports.clear();
    this.sportsUpdates = [];
    this.selectedVideo = 0;
    return next;
  }

  videoChannels() {
    const { video } = this.current;
    const base = [{ source: 'bloomberg', name: 'Bloomberg Television', url: '' }];
    if (video.source === 'youtube') base.unshift({ source: video.source, name: video.name, url: video.url });
    for (const channel of video.channels) if (!base.some(item => item.url === channel.url)) base.push(channel);
    return base;
  }

  chooseVideo(index) {
    if (!this.current.boards.video || !Number.isInteger(index) || index < 0 || index >= this.videoChannels().length) return false;
    this.selectedVideo = index;
    return true;
  }

  videoSummary() {
    const channels = this.videoChannels();
    const selected = channels[this.selectedVideo];
    return { name: selected.name, autoplay: this.current.video.autoplay, selected: this.selectedVideo,
      channels: channels.map(({ name }) => name) };
  }

  async request(url, limit = 1024 * 1024) {
    const response = await this.fetcher(url, { signal: AbortSignal.timeout(8000), redirect: 'error', credentials: 'omit' });
    return readResponseText(response, limit);
  }

  async sportsRequest(url, limit) {
    if (this.sportsActive >= 4) await new Promise(resolve => this.sportsQueue.push(resolve));
    else this.sportsActive++;
    try { return await this.request(url, limit); }
    finally {
      const next = this.sportsQueue.shift();
      if (next) next();
      else this.sportsActive--;
    }
  }

  async sample(key, interval, read) {
    let item = this.cache.get(key);
    if (!item) { item = { attempted: -Infinity }; this.cache.set(key, item); }
    if (!item.pending && this.now() - item.attempted >= interval) {
      item.attempted = this.now();
      item.pending = Promise.resolve().then(read).then(value => {
        item.value = value;
        item.updatedAt = this.now();
        item.error = false;
      }).catch(() => { item.error = true; }).finally(() => { item.pending = null; });
    }
    await item.pending;
    const freshEnough = this.now() - item.updatedAt <= 3600000;
    return { status: freshEnough ? item.error ? 'stale' : 'ready' : 'unavailable', updatedAt: freshEnough ? item.updatedAt : null,
      value: freshEnough ? item.value : null };
  }

  async snapshot(only = {}) {
    const config = this.current;
    const sportsEnabled = config.boards.scores && only.scores !== false;
    const [scores, sportsNews, news] = await Promise.all([
      Promise.all((sportsEnabled && config.sports.mode !== 'news' ? config.leagues : []).map(async league => {
        const result = await this.sample('sports:' + league, config.sports.refresh * 60000, async () => {
          const value = await fetchScoreboard((url, limit) => this.sportsRequest(url, limit), league, this.now(), config.sports.days);
          if (this.current === config) {
            const now = this.now();
            this.sportsUpdates = [...sportsAlerts(this.previousSports.get(league), value.games, now), ...this.sportsUpdates]
              .filter(alert => now - alert.at < 7200000).slice(0, 40);
            this.previousSports.set(league, value.games);
          }
          return value;
        });
        return { league, label: LABELS[league], status: result.status, updatedAt: result.updatedAt,
          limitedRange: result.value?.limitedRange ?? false, games: result.value?.games ?? [] };
      })),
      Promise.all((sportsEnabled && config.sports.mode !== 'scores' ? config.leagues : []).map(async league => {
        const result = await this.sample('sports-news:' + league, 1800000, async () => {
          const data = JSON.parse(await this.sportsRequest('https://site.api.espn.com/apis/site/v2/sports/' + LEAGUES[league] + '/news?limit=20', 2 * 1024 * 1024));
          return parseSportsNews(data, league);
        });
        return { league, label: LABELS[league], status: result.status, updatedAt: result.updatedAt, articles: result.value ?? [] };
      })),
      Promise.all((config.boards.news && only.news !== false ? config.news : []).map(async source => {
        const result = await this.sample('news:' + source.url, 300000, async () => entries(await this.request(source.url, 512 * 1024), { ...source, filter: '' }));
        return { label: source.label, status: result.status, updatedAt: result.updatedAt,
          rows: (result.value ?? []).map(({ title, token, publishedAt }) => ({ title, token, publishedAt: publishedAt ?? null })) };
      })),
    ]);
    if (config !== this.current) return this.snapshot(only);
    return { boards: config.boards, scores: scores.map(source => ({ ...source, games: source.games.map(stripLink) })),
      sports: sportsView(scores, sportsNews, this.sportsUpdates, config, this.now()), news, headlines: mergeNews(news), video: this.videoSummary() };
  }

  async openNews(token, sportsOnly = false) {
    if (typeof token !== 'string') return false;
    if (this.current.boards.scores) {
      for (const league of this.current.leagues) {
        for (const key of ['sports:' + league, 'sports-news:' + league]) {
          const item = this.cache.get(key);
          if (!item?.value || this.now() - item.updatedAt > 3600000) continue;
          const rows = Array.isArray(item.value) ? item.value : item.value.games;
          const row = rows.find(row => row.token === token && row.url);
          if (row) { await this.openExternal(row.url); return true; }
        }
      }
    }
    if (sportsOnly || !this.current.boards.news) return false;
    for (const source of this.current.news) {
      const item = this.cache.get('news:' + source.url);
      const row = item?.value?.find(row => row.token === token);
      if (!row || this.now() - item.updatedAt > 3600000) continue;
      await this.openExternal(publicHttps(row.url));
      return true;
    }
    return false;
  }

  async videoEntry() {
    const config = this.current;
    if (!config.boards.video) throw Error('Live video is disabled.');
    const selection = this.selectedVideo;
    const video = this.videoChannels()[selection];
    let url = video.url;
    if (video.source === 'bloomberg') {
      const result = await this.sample('bloomberg:video', 600000, async () => bloombergVideo(JSON.parse(
        await this.request('https://api.worldmonitor.app/api/bootstrap?keys=liveVideoResolved&public=1')), this.now()));
      url = 'https://www.youtube.com/watch?v=' + (result.value ?? BLOOMBERG_FALLBACK);
    }
    if (config !== this.current || selection !== this.selectedVideo) throw Error('Video settings changed.');
    const entry = normalizeEntry({ id: 'world-live', name: video.name, kind: 'youtube', url });
    const player = new URL(entry.url);
    player.searchParams.set('autoplay', '1');
    player.searchParams.set('mute', '1');
    return { ...entry, url: player.href, external: video.source === 'bloomberg' ? 'https://www.youtube.com/@markets/live' : entry.external };
  }

  async openVideo() {
    if (!this.current.boards.video) return false;
    const video = this.videoChannels()[this.selectedVideo];
    await this.openExternal(video.source === 'bloomberg' ? 'https://www.youtube.com/@markets/live' : video.url);
    return true;
  }
}

module.exports = { WorldMonitor, normalizeWorld, scoreboard, bloombergVideo, LEAGUES, mergeNews };
