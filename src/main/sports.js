'use strict';

const { randomUUID } = require('node:crypto');

const LEAGUES = Object.freeze({ NFL: 'football/nfl', NBA: 'basketball/nba', MLB: 'baseball/mlb', NHL: 'hockey/nhl',
  WNBA: 'basketball/wnba', NCAAF: 'football/college-football', NCAAM: 'basketball/mens-college-basketball',
  NCAAW: 'basketball/womens-college-basketball', MLS: 'soccer/usa.1', EPL: 'soccer/eng.1', UCL: 'soccer/uefa.champions' });
const LABELS = Object.freeze({ NFL: 'NFL', NBA: 'NBA', MLB: 'MLB', NHL: 'NHL', WNBA: 'WNBA', NCAAF: 'NCAA Football',
  NCAAM: 'NCAA Men’s Basketball', NCAAW: 'NCAA Women’s Basketball', MLS: 'MLS', EPL: 'Premier League', UCL: 'Champions League' });
const DEFAULT_LEAGUES = ['NFL', 'NBA', 'MLB', 'NHL'];
const clean = (value, limit = 100) => typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, limit) : '';
const integer = (value, fallback, min, max) => Number.isInteger(value) ? Math.max(min, Math.min(max, value)) : fallback;
const date = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;
const numeric = score => /^\d{1,4}$/.test(String(score)) ? String(score) : '';
const safeLink = (value, logo = false) => {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' && !logo) url.protocol = 'https:';
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return '';
    const valid = logo ? url.hostname === 'a.espncdn.com' && /^\/i\/teamlogos\/[a-z0-9/_-]+\.(png|webp|jpg)$/i.test(url.pathname)
      : /^(www\.)?espn\.(com|co\.uk|com\.au|in)$/.test(url.hostname);
    return valid ? url.href : '';
  } catch { return ''; }
};

function normalizeSports(raw = {}, legacyFavorites = false) {
  raw = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    mode: ['combined', 'scores', 'news'].includes(raw.mode) ? raw.mode : 'combined',
    onlyFavorites: typeof raw.onlyFavorites === 'boolean' ? raw.onlyFavorites : legacyFavorites,
    showLive: raw.showLive !== false, showFinal: raw.showFinal !== false, showUpcoming: raw.showUpcoming !== false,
    showAlerts: raw.showAlerts !== false, autoScroll: raw.autoScroll !== false,
    days: integer(raw.days, 3, 1, 7), refresh: integer(raw.refresh, 1, 1, 10),
    maxGames: integer(raw.maxGames, 20, 1, 60), maxNews: integer(raw.maxNews, 20, 1, 20),
    scrollSpeed: integer(raw.scrollSpeed, 22, 3, 100), pageSeconds: integer(raw.pageSeconds, 15, 5, 120),
    fontSize: integer(raw.fontSize, 0, 0, 36),
  };
}

function favorite(game, teams) {
  return teams.length > 0 && [game.away, game.home].some(side => teams.some(team => {
    const term = team.toUpperCase();
    return [side.team, side.name, side.fullName].some(value => {
      const v = String(value ?? '').toUpperCase();
      return v === term || (term.length > 3 && v.includes(term));
    });
  }));
}

function scoreOrder(a, b) {
  const rank = game => game.state === 'in' ? 0 : game.state === 'pre' ? 1 : 2;
  return rank(a) - rank(b) || Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) ||
    (a.state === 'post' ? (b.date ?? 0) - (a.date ?? 0) : (a.date ?? Infinity) - (b.date ?? Infinity));
}

function scoreboard(data, teams = [], league = '') {
  if (!Array.isArray(data?.events)) throw Error('Invalid scoreboard.');
  return data.events.slice(0, 150).flatMap(event => {
    const game = event?.competitions?.[0], competitors = game?.competitors;
    if (!Array.isArray(competitors) || competitors.length !== 2) return [];
    const status = game.status ?? event.status;
    const state = status?.type?.state;
    if (!['pre', 'in', 'post'].includes(state)) return [];
    const side = key => {
      const competitor = competitors.find(team => team.homeAway === key);
      const t = competitor?.team;
      const team = clean(t?.abbreviation, 12);
      return team ? { team, name: clean(t?.shortDisplayName, 50) || team, fullName: clean(t?.displayName, 70),
        score: state === 'pre' ? '' : numeric(competitor.score), logo: safeLink(t?.logo || t?.logos?.[0]?.href, true),
        winner: competitor.winner === true } : null;
    };
    const away = side('away'), home = side('home');
    if (!away || !home) return [];
    const at = date(event.date), id = clean(String(event.id ?? ''), 48) || [away.team, home.team, at].join(':');
    const url = safeLink(event.links?.find(link => link.rel?.includes('summary'))?.href || event.links?.[0]?.href);
    const row = { id: league + ':' + id, league, home, away, state,
      statusName: clean(status?.type?.name, 60),
      status: clean(status?.type?.shortDetail || status?.type?.detail || status?.type?.description, 70)
        || (state === 'post' ? 'Final' : state === 'in' ? 'In progress' : 'Scheduled'),
      date: at, ...(url ? { url, token: randomUUID() } : {}) };
    return (!teams.length || favorite(row, teams)) ? [row] : [];
  }).sort(scoreOrder);
}

function dayString(date) {
  return String(date.getFullYear()) + String(date.getMonth() + 1).padStart(2, '0') + String(date.getDate()).padStart(2, '0');
}

function scheduleDays(now, days) {
  const today = new Date(now), start = new Date(today), end = new Date(today);
  start.setDate(start.getDate() - 1); end.setDate(end.getDate() + days);
  return { today: dayString(today), range: dayString(start) + '-' + dayString(end) };
}

async function fetchScoreboard(request, league, now, days) {
  const { today, range } = scheduleDays(now, days);
  const base = 'https://site.api.espn.com/apis/site/v2/sports/' + LEAGUES[league] + '/scoreboard';
  const queries = ['?dates=' + range + '&limit=150', '?dates=' + today + '&limit=150', '?limit=150'];
  let last;
  for (const [index, query] of queries.entries()) {
    try {
      const data = JSON.parse(await request(base + query, 5 * 1024 * 1024));
      return { games: scoreboard(data, [], league), limitedRange: index !== 0 };
    } catch (error) { last = error; }
  }
  throw last;
}

function parseSportsNews(data, league) {
  if (!Array.isArray(data?.articles)) throw Error('Invalid sports news.');
  return data.articles.slice(0, 20).flatMap(article => {
    const title = clean(article.headline || article.title, 220);
    const url = safeLink(article.links?.web?.href || article.links?.mobile?.href);
    return title ? [{ league, title, publishedAt: date(article.published || article.lastModified),
      ...(url ? { url, token: randomUUID() } : {}) }] : [];
  });
}

function sportsAlerts(previous, next, now) {
  if (!previous) return [];
  const old = new Map(previous.map(game => [game.id, game]));
  return next.flatMap(game => {
    const was = old.get(game.id);
    if (!was) return [];
    let status = '';
    if (was.statusName !== game.statusName && /POSTPONED|CANCEL+ED|SUSPENDED/i.test(game.statusName)) status = game.status;
    else if (was.state !== game.state && game.state === 'in') status = 'Game started';
    else if (was.state !== game.state && game.state === 'post') status = 'Final';
    else if (game.state === 'in' && (was.away.score !== game.away.score || was.home.score !== game.home.score)) status = 'Score update';
    return status ? [{ game, status, at: now }] : [];
  });
}

const stripLink = ({ url: _url, ...row }) => row;
function sportsView(scores, sportsNews, alerts, config, now) {
  const { sports: settings, teams } = config;
  const visibleGame = game => (game.state === 'in' ? settings.showLive : game.state === 'post' ? settings.showFinal : settings.showUpcoming)
    && (!settings.onlyFavorites || !teams.length || favorite(game, teams));
  const games = scores.flatMap(source => source.games).filter(visibleGame).map(game => ({ ...stripLink(game), favorite: favorite(game, teams) }))
    .sort(scoreOrder).slice(0, settings.maxGames);
  const seen = new Set();
  const headlines = sportsNews.flatMap(source => source.articles).sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0))
    .filter(row => { const key = row.url || row.title.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; })
    .slice(0, settings.maxNews).map(stripLink);
  return { settings, games, headlines, alerts: settings.showAlerts ? alerts.filter(alert => now - alert.at < 7200000 &&
    config.leagues.includes(alert.game.league) && visibleGame(alert.game)).slice(0, 5).map(alert => ({ ...alert, game: stripLink(alert.game) })) : [],
    sources: scores.map(({ games: _games, ...source }) => source),
    newsSources: sportsNews.map(({ articles: _articles, ...source }) => source) };
}

module.exports = { LEAGUES, LABELS, DEFAULT_LEAGUES, normalizeSports, scoreboard, fetchScoreboard, parseSportsNews, sportsAlerts, sportsView, stripLink };
