'use strict';

const { readJsonSettings, writeJsonSettings } = require('./json-settings-file');
const { openSecret, sealSecrets } = require('./sealed-secret');
const { normalizeLocation, readForecast, readSun, rounded, roundTemperature, temperatureUnit, sunTimes } = require('./weather');

const WEATHER = ['open-meteo', 'openweather'];
const QUOTES = ['yahoo', 'stooq', 'finnhub'];
const OPTIONAL = ['dashboard', 'stats', 'world-monitor', 'pet', 'emoji', 'apps', 'obs', 'tools'];
const VIEW_OPTIONS = ['feeds', ...OPTIONAL];

function viewOptions(raw) {
  return Object.fromEntries(OPTIONAL.map(view => [view, raw.views?.[view] !== false]));
}
const MAX_SYMBOLS = 24;
const MAX_PAIRS = 6;
const SYMBOL = /^[A-Za-z0-9.]{1,16}$/;
const PAIR = /^[A-Z]{6}$/;
const DAY_MS = 86_400_000;
const CAP_TYPES = ['trailingMarketCap', 'quarterlyMarketCap', 'annualMarketCap'];
const US_EXCHANGES = new Set(['NASDAQ', 'NYSE', 'NYSEARCA', 'NYSEMKT', 'BATS', 'NMS', 'NYQ', 'NGM', 'PCX']);

function list(value, pattern, limit) {
  const source = Array.isArray(value) ? value : String(value ?? '').split(/[\s,]+/);
  return [...new Set(source.map((item) => String(item).trim().toUpperCase()).filter((item) => pattern.test(item)))].slice(0, limit);
}

function provider(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function placeName(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80);
}

function quoteLabels(value, symbols) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(symbols.flatMap((symbol) => {
    const label = placeName(value[symbol]);
    return label ? [[symbol, label]] : [];
  }));
}

function finite(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function marketCap(value, currency, date) {
  const amount = finite(value);
  return amount > 0 ? { marketCap: amount, marketCapCurrency: /^[A-Z]{3}$/.test(currency) ? currency : null,
    ...(date ? { marketCapDate: date } : {}) } : {};
}

function sessionStats(quote) {
  const price = finite(quote?.regularMarketPrice);
  const previous = finite(quote?.regularMarketPreviousClose ?? quote?.previousClose ?? quote?.chartPreviousClose);
  const reported = finite(quote?.regularMarketChangePercent);
  const change = reported ?? (price != null && previous ? Math.round((price - previous) / previous * 1000) / 10 : null);
  return {
    price,
    change,
    open: finite(quote?.regularMarketOpen),
    high: finite(quote?.regularMarketDayHigh),
    low: finite(quote?.regularMarketDayLow),
    close: previous,
    ...marketCap(quote?.marketCap, quote?.currency),
  };
}
function yahooSymbol(symbol) {
  const bare = symbol.endsWith('.US') ? symbol.slice(0, -3) : symbol;
  return SYMBOL.test(bare) ? bare : symbol;
}

function stooqSymbol(item) {
  const symbol = String(item.symbol ?? '').toUpperCase();
  if (!SYMBOL.test(symbol)) return '';
  if (symbol.includes('.')) return symbol;
  return US_EXCHANGES.has(String(item.exchDisp ?? item.exchange ?? '').toUpperCase().replace(/\s/g, '')) ? `${symbol}.US` : symbol;
}

function secret(raw, field) {
  try { return openSecret(raw, field) || ''; }
  catch { return ''; }
}

function portableFeeds(raw) {
  const weather = raw.weather ?? {}, quotes = raw.quotes ?? {};
  const symbols = list(quotes.symbols, SYMBOL, MAX_SYMBOLS);
  return {version:1, enabled:raw.enabled !== false,
    views:viewOptions(raw),
    weather:{provider:provider(weather.provider, WEATHER, 'open-meteo'), temperatureUnit:temperatureUnit(weather.temperatureUnit), ...normalizeLocation(weather), place:placeName(weather.place)},
    quotes:{provider:provider(quotes.provider, QUOTES, 'yahoo'), symbols, labels:quoteLabels(quotes.labels,symbols)},
    currencies:{pairs:list(raw.currencies?.pairs,PAIR,MAX_PAIRS)}};
}

function readRaw(file) {
  return readJsonSettings(file, {
    maxBytes: 16_384,
    parse(data) {
      if (data?.version !== 1) throw new Error('Invalid feeds settings');
      return data;
    },
    fallback: () => ({ version: 1 }),
  });
}

class Feeds {
  constructor(file, { legacyWeather = '', fetch: fetchImpl = globalThis.fetch, onChange = () => {}, log = () => {} } = {}) {
    this.file = file;
    this.fetch = fetchImpl;
    this.onChange = onChange;
    this.log = log;
    this.inFlight = new Map();
    this.updatedAt = {};
    this.attemptedAt = {};
    this.marketCaps = new Map();
    this.quoteSamples = new Map();
    this.raw = readRaw(file);
    if (!this.raw.weather && legacyWeather) {
      const legacy = readJsonSettings(legacyWeather, {
        maxBytes: 1_024,
        parse(data) { return data?.version === 1 ? normalizeLocation(data) : null; },
        fallback: () => null,
      });
      if (legacy) this.raw = { ...this.raw, weather: { provider: 'open-meteo', ...legacy } };
    }
    this.readings = { weather: null, quotes: [], currencies: [] };
  }

  allows(view) {
    if (view === 'keys') return true;
    if (view === 'feeds') return this.raw.enabled !== false;
    if (!OPTIONAL.includes(view)) return false;
    return this.raw.views?.[view] !== false;
  }

  cycle() {
    return ['keys', 'dashboard', 'stats', 'feeds'].filter((view) => this.allows(view));
  }

  settings() {
    const weather = this.raw.weather ?? {};
    const quotes = this.raw.quotes ?? {};
    return {
      enabled: this.raw.enabled !== false,
      limits: { symbols: MAX_SYMBOLS, pairs: MAX_PAIRS },
      views: { ...viewOptions(this.raw), feeds: this.allows('feeds') },
      weather: {
        provider: provider(weather.provider, WEATHER, 'open-meteo'),
        temperatureUnit: temperatureUnit(weather.temperatureUnit),
        ...(normalizeLocation(weather) ?? { latitude: null, longitude: null }),
        place: placeName(weather.place),
        hasKey: Boolean(secret(this.raw, 'weatherApiKey')),
      },
      quotes: {
        provider: provider(quotes.provider, QUOTES, 'yahoo'),
        symbols: list(quotes.symbols, SYMBOL, MAX_SYMBOLS),
        labels: quoteLabels(quotes.labels, list(quotes.symbols, SYMBOL, MAX_SYMBOLS)),
        hasKey: Boolean(secret(this.raw, 'quotesApiKey')),
      },
      currencies: { pairs: list(this.raw.currencies?.pairs, PAIR, MAX_PAIRS) },
    };
  }

  snapshot() {
    const settings = this.settings();
    const quotes = this.readings.quotes.filter(({ symbol }) => symbol ? settings.quotes.symbols.includes(symbol) : settings.quotes.symbols.length);
    const currencies = this.readings.currencies.filter(({ pair }) => settings.currencies.pairs.includes(pair));
    return { ...settings, updatedAt: {...this.updatedAt}, cycle: this.cycle(), weather: { ...settings.weather, ...this.readings.weather },
      quotes: { ...settings.quotes, rows: quotes },
      currencies: { ...settings.currencies, rows: currencies } };
  }

  setSettings(value = {}) {
    const oldWeather = this.settings().weather;
    const oldProvider = this.settings().quotes.provider;
    const weather = { provider: provider(value.weather?.provider ?? this.raw.weather?.provider, WEATHER, 'open-meteo'),
      temperatureUnit: temperatureUnit(value.weather?.temperatureUnit ?? oldWeather.temperatureUnit) };
    const quotes = { provider: provider(value.quotes?.provider ?? this.raw.quotes?.provider, QUOTES, 'yahoo') };
    const location = value.weather ? normalizeLocation(value.weather) : normalizeLocation(this.raw.weather);
    if (value.weather && (value.weather.latitude !== '' || value.weather.longitude !== '') && !location) {
      throw new Error('Enter a latitude from -90 to 90 and a longitude from -180 to 180.');
    }
    if (location) Object.assign(weather, location);
    const place = placeName(value.weather?.place ?? this.raw.weather?.place);
    if (place && location) weather.place = place;
    let weatherApiKey = secret(this.raw, 'weatherApiKey');
    let quotesApiKey = secret(this.raw, 'quotesApiKey');
    if (value.weather?.apiKey === null) weatherApiKey = '';
    else if (typeof value.weather?.apiKey === 'string' && value.weather.apiKey.trim()) weatherApiKey = value.weather.apiKey.trim();
    if (value.quotes?.apiKey === null) quotesApiKey = '';
    else if (typeof value.quotes?.apiKey === 'string' && value.quotes.apiKey.trim()) quotesApiKey = value.quotes.apiKey.trim();
    if (weather.provider === 'openweather' && !weatherApiKey) throw new Error('OpenWeather needs an API key.');
    if (quotes.provider === 'finnhub' && !quotesApiKey) throw new Error('Finnhub needs an API key.');
    quotes.symbols = list(value.quotes?.symbols ?? this.raw.quotes?.symbols, SYMBOL, MAX_SYMBOLS);
    quotes.labels = quoteLabels(value.quotes?.labels ?? this.raw.quotes?.labels, quotes.symbols);
    const next = {
      version: 1,
      enabled: value.enabled === undefined ? this.raw.enabled !== false : value.enabled === true,
      views: Object.fromEntries(OPTIONAL.map(view => [view, value.views?.[view] === undefined ? this.allows(view) : value.views[view] === true])),
      weather, quotes,
      currencies: { pairs: list(value.currencies?.pairs ?? this.raw.currencies?.pairs, PAIR, MAX_PAIRS) },
      ...(weatherApiKey ? { weatherApiKey } : {}),
      ...(quotesApiKey ? { quotesApiKey } : {}),
    };
    writeJsonSettings(this.file, next, { space: 2, failure: 'Could not save Feeds settings.' });
    sealSecrets(this.file, next, ['weatherApiKey', 'quotesApiKey'], this.log);
    this.raw = readRaw(this.file);
    if (oldProvider !== quotes.provider) {
      this.quoteSamples.clear();
      this.readings.quotes = [];
    }
    for (const symbol of this.quoteSamples.keys()) if (!quotes.symbols.includes(symbol)) this.quoteSamples.delete(symbol);
    if (weather.provider !== oldWeather.provider || weather.temperatureUnit !== oldWeather.temperatureUnit || (weather.latitude ?? null) !== oldWeather.latitude
      || (weather.longitude ?? null) !== oldWeather.longitude) this.readings.weather = null;
    this.inFlight.clear();
    this.updatedAt = {};
    this.attemptedAt = {};
    this.onChange(this.snapshot());
    return this.snapshot();
  }

  // Navigation settings never rewrite provider credentials or discard cached readings.
  setViews(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.entries(value).some(([view, enabled]) => !VIEW_OPTIONS.includes(view) || typeof enabled !== 'boolean')) {
      throw new Error('Invalid deck view settings.');
    }
    const next = { ...this.raw, version: 1, enabled: value.feeds ?? this.allows('feeds'),
      views: { ...viewOptions(this.raw), ...Object.fromEntries(Object.entries(value).filter(([view]) => view !== 'feeds')) } };
    writeJsonSettings(this.file, next, { space: 2, failure: 'Could not save deck view settings.' });
    this.raw = next;
    this.onChange(this.snapshot());
    return this.settings().views;
  }

  async refresh({ markets = true, staleOnly = false } = {}) {
    const configuration = this.raw;
    const settings = this.settings();
    const sources = { weather: () => this.#weather(settings.weather),
      quotes: () => this.#quotes(settings.quotes).then(rows => this.#withMarketCaps(settings.quotes.provider, rows)),
      currencies: () => this.#currencies(settings.currencies.pairs) };
    let changed = false;
    await Promise.all((markets ? Object.keys(sources) : ['weather']).map(source => {
      if (this.inFlight.has(source)) return this.inFlight.get(source);
      if (staleOnly && Date.now() - (this.attemptedAt[source] ?? -Infinity) < 60_000) return;
      this.attemptedAt[source] = Date.now();
      const request = sources[source]().then(value => {
        if (this.raw !== configuration) return;
        const valid = Array.isArray(value) ? value.some(row => !row.error) : value && !value.error;
        if (valid || !this.updatedAt[source]) this.readings[source] = source === 'quotes' ? this.#quoteTrends(value) : value;
        if (valid) this.updatedAt[source] = Date.now();
        changed = true;
      }).finally(() => { if (this.inFlight.get(source) === request) this.inFlight.delete(source); });
      this.inFlight.set(source, request);
      return request;
    }));
    if (changed && this.raw === configuration) this.onChange(this.snapshot());
    return this.snapshot();
  }

  async searchPlaces(query) {
    const name = String(query ?? '').trim();
    if (name.length < 2) return [];
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.searchParams.set('name', name);
    url.searchParams.set('count', '6');
    url.searchParams.set('language', 'en');
    url.searchParams.set('format', 'json');
    const response = await this.fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error('Place search is unavailable.');
    const body = await response.json();
    return (body.results ?? []).flatMap((item) => {
      const location = normalizeLocation(item);
      const label = placeName([item.name, item.admin1, item.country].filter(Boolean).join(', '));
      return location && label ? [{ ...location, name: label }] : [];
    }).slice(0, 6);
  }

  async locate() {
    const response = await this.fetch('https://get.geojs.io/v1/ip/geo.json', { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error('Current location is unavailable.');
    const body = await response.json();
    const location = normalizeLocation({ latitude: Number(body.latitude), longitude: Number(body.longitude) });
    if (!location) throw new Error('Current location is unavailable.');
    return { ...location, name: placeName([body.city, body.country].filter(Boolean).join(', ')) || 'Current location' };
  }

  async searchSymbols(query) {
    const text = String(query ?? '').trim();
    if (text.length < 1) return [];
    const selected = this.settings().quotes.provider;
    if (selected === 'finnhub') {
      const key = secret(this.raw, 'quotesApiKey');
      if (!key) throw new Error('Finnhub needs an API key.');
      const url = new URL('https://finnhub.io/api/v1/search');
      url.searchParams.set('q', text);
      url.searchParams.set('token', key);
      const response = await this.fetch(url, { signal: AbortSignal.timeout(8_000) });
      if (!response.ok) throw new Error('Symbol search is unavailable.');
      const body = await response.json();
      return (body.result ?? []).slice(0, 8).flatMap((item) => {
        const symbol = String(item.symbol ?? '').toUpperCase();
        return SYMBOL.test(symbol) ? [{ symbol, name: placeName(item.description) || symbol, exchange: '' }] : [];
      });
    }
    const url = new URL('https://query2.finance.yahoo.com/v1/finance/search');
    url.searchParams.set('q', text);
    url.searchParams.set('quotesCount', '8');
    url.searchParams.set('newsCount', '0');
    const response = await this.fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error('Symbol search is unavailable.');
    const body = await response.json();
    return (body.quotes ?? []).filter((item) => ['EQUITY', 'ETF'].includes(item.quoteType)).slice(0, 8).flatMap((item) => {
      const symbol = selected === 'stooq' ? stooqSymbol(item) : String(item.symbol ?? '').toUpperCase();
      return SYMBOL.test(symbol) ? [{ symbol, name: placeName(item.shortname || item.longname) || symbol, exchange: placeName(item.exchDisp) }] : [];
    });
  }

  async #weather(weather) {
    if (weather.latitude == null) return null;
    try {
      const reading = weather.provider === 'openweather'
        ? await this.#openWeather(weather)
        : await readForecast(weather, this.fetch);
      reading.latitude = weather.latitude;
      try { reading.sun = await readSun(weather, this.fetch); }
      catch { /* Keep the sunrise and sunset supplied by the forecast, when available. */ }
      return reading;
    } catch (error) {
      this.log('Could not read the weather feed.');
      return { error: error.message };
    }
  }

  async #openWeather(weather) {
    const key = secret(this.raw, 'weatherApiKey');
    const url = new URL('https://api.openweathermap.org/data/2.5/weather');
    url.searchParams.set('lat', String(weather.latitude));
    url.searchParams.set('lon', String(weather.longitude));
    url.searchParams.set('units', 'metric');
    url.searchParams.set('appid', key);
    const response = await this.fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error('OpenWeather is unavailable.');
    const body = await response.json();
    const unit = temperatureUnit(weather.temperatureUnit);
    const temperature = roundTemperature(body?.main?.temp, unit);
    const condition = body?.weather?.[0];
    const label = condition?.main || 'Weather';
    if (temperature === null) throw new Error('OpenWeather did not return a temperature.');
    return {
      temperature, label, line: `${temperature}°${unit} · ${label}`,
      code: condition?.id, isDay: typeof condition?.icon === 'string' ? condition.icon.endsWith('d') : undefined,
      low: roundTemperature(body.main.temp_min, unit), high: roundTemperature(body.main.temp_max, unit), feelsLike: roundTemperature(body.main.feels_like, unit),
      humidity: rounded(body.main.humidity), wind: rounded(body.wind?.speed * 3.6), windDirection: rounded(body.wind?.deg),
      pressure: rounded(body.main.pressure), cloudCover: rounded(body.clouds?.all),
      sun: sunTimes(body.sys?.sunrise, body.sys?.sunset), timezoneOffset: rounded(body.timezone),
    };
  }

  async #quotes(quotes) {
    if (!quotes.symbols.length) return [];
    try {
      if (quotes.provider === 'yahoo') {
        const rows = [];
        for (const symbol of quotes.symbols) {
          try { rows.push(await this.#yahooQuote(symbol)); }
          catch (error) { rows.push({ symbol, error: error.message }); }
        }
        if (rows.some((row) => row.error)) this.log('Could not read the quote feed.');
        return rows;
      }
      if (quotes.provider === 'finnhub') {
        const key = secret(this.raw, 'quotesApiKey');
        const rows = [];
        for (const symbol of quotes.symbols) {
          const url = new URL('https://finnhub.io/api/v1/quote');
          url.searchParams.set('symbol', symbol);
          url.searchParams.set('token', key);
          const response = await this.fetch(url, { signal: AbortSignal.timeout(8_000) });
          if (!response.ok) throw new Error('Finnhub is unavailable.');
          const body = await response.json();
          if (!Number.isFinite(body?.c)) throw new Error(`Finnhub has no price for ${symbol}.`);
          rows.push({ symbol, price: body.c, change: Number.isFinite(body.dp) ? body.dp : null });
        }
        return rows;
      }
      const url = new URL('https://stooq.com/q/l/');
      url.searchParams.set('s', quotes.symbols.join(' '));
      url.searchParams.set('f', 'sc');
      url.searchParams.set('h', '');
      url.searchParams.set('e', 'csv');
      const response = await this.fetch(url, { signal: AbortSignal.timeout(8_000) });
      if (!response.ok) throw new Error('Stooq is unavailable.');
      const prices = new Map(String(await response.text()).trim().split(/\r?\n/).slice(1).flatMap((row) => {
        const [symbol, price] = row.split(',');
        const value = finite(price);
        return symbol && value != null ? [[symbol.toUpperCase(), value]] : [];
      }));
      return quotes.symbols.flatMap((symbol) => {
        const listed = prices.has(symbol) ? symbol : `${symbol}.US`;
        return prices.has(listed) ? [{ symbol, listed, price: prices.get(listed), change: null }] : [];
      });
    } catch (error) {
      this.log('Could not read the quote feed.');
      return [{ error: error.message }];
    }
  }

  async #withMarketCaps(provider, rows) {
    return Promise.all(rows.map(async ({ listed, ...row }) => {
      if (!row.symbol || (row.marketCap && row.marketCapCurrency)) return row;
      // Only look up Stooq and Finnhub tickers that can be matched without guessing the exchange.
      const symbol = provider === 'stooq' ? /^([A-Z0-9]+)\.US$/.exec(listed)?.[1]
        : provider === 'finnhub' && !/^[A-Z0-9]+$/.test(row.symbol) ? null : yahooSymbol(row.symbol);
      if (!symbol) return row;
      return { ...row, ...await this.#reportedMarketCap(symbol) };
    }));
  }

  async #reportedMarketCap(symbol) {
    const now = Date.now();
    const cached = this.marketCaps.get(symbol);
    if (cached && cached.refreshAt > now) return cached.result;
    // Bound the cache as users replace their lists. Keep successful reports through short outages.
    if (this.marketCaps.size >= 100) this.marketCaps.delete(this.marketCaps.keys().next().value);
    const entry = { refreshAt: now + 600_000, result: null };
    entry.result = this.#readMarketCap(symbol).then((report) => {
      if (!report.marketCap) return cached?.result ?? {};
      entry.refreshAt = now + 3_600_000;
      return report;
    }, () => cached?.result ?? {});
    this.marketCaps.set(symbol, entry);
    return entry.result;
  }

  async #readMarketCap(symbol) {
    const url = new URL(`https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(symbol)}`);
    const now = Math.floor(Date.now() / 1_000);
    url.searchParams.set('symbol', symbol);
    url.searchParams.set('type', CAP_TYPES.join(','));
    url.searchParams.set('period1', String(now - 366 * DAY_MS / 1_000));
    url.searchParams.set('period2', String(now));
    const response = await this.fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: AbortSignal.timeout(5_000) });
    if (!response.ok) return {};
    const series = (await response.json())?.timeseries?.result;
    if (!Array.isArray(series)) return {};
    const reports = series.filter((row) => row?.meta?.symbol?.includes(symbol))
      .flatMap((row) => CAP_TYPES.flatMap((type) => Array.isArray(row[type]) ? row[type] : []))
      .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row?.asOfDate) && /^[A-Z]{3}$/.test(row?.currencyCode))
      .map((row) => marketCap(row.reportedValue?.raw, row.currencyCode, row.asOfDate));
    return reports.filter((row) => row.marketCap).sort((a, b) => b.marketCapDate.localeCompare(a.marketCapDate))[0] ?? {};
  }

  #quoteTrends(rows) {
    const now = Date.now();
    return rows.map(row => {
      if (!row.symbol || row.error || !Number.isFinite(row.price) || row.price <= 0) return row;
      const points = (this.quoteSamples.get(row.symbol) ?? []).filter(point => point.at <= now && now - point.at <= DAY_MS);
      if (!points.length || now - points.at(-1).at >= 60_000) points.push({ at: now, price: row.price });
      else points[points.length - 1] = { at: now, price: row.price };
      const recent = points.slice(-96);
      this.quoteSamples.set(row.symbol, recent);
      return row.trend || recent.length < 2 ? row : { ...row, trend: { kind: 'sampled', prices: recent.map(point => point.price) } };
    });
  }

  async #yahooQuote(symbol) {
    const yahoo = yahooSymbol(symbol);
    // The chart returns the latest regular-session quote and real intraday closes
    // in the same request. Avoid a second history request for every watchlist item.
    try {
      const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahoo)}`);
      url.searchParams.set('range', '1d');
      url.searchParams.set('interval', '5m');
      url.searchParams.set('includePrePost', 'false');
      const response = await this.#yahoo(url);
      if (response.ok) {
        const chart = (await response.json())?.chart?.result?.[0];
        const stats = sessionStats(chart?.meta);
        if (stats.price != null) {
          const candles = chart?.indicators?.quote?.[0];
          const validPrices = values => Array.isArray(values) ? values.filter(value => Number.isFinite(value) && value > 0) : [];
          const prices = validPrices(candles?.close).slice(-96);
          const open = validPrices(candles?.open), high = validPrices(candles?.high), low = validPrices(candles?.low);
          return { symbol, ...stats, open: stats.open ?? open[0] ?? null,
            high: stats.high ?? (high.length ? Math.max(...high) : null), low: stats.low ?? (low.length ? Math.min(...low) : null),
            ...(prices.length > 1 ? { trend: { kind: 'session', prices } } : {}) };
        }
      }
    } catch { /* The existing quote endpoint remains a fallback. */ }
    const url = new URL('https://query1.finance.yahoo.com/v7/finance/quote');
    url.searchParams.set('symbols', yahoo);
    const response = await this.#yahoo(url);
    const stats = response.ok ? sessionStats((await response.json())?.quoteResponse?.result?.[0]) : null;
    if (stats?.price == null) throw new Error(`Yahoo Finance has no price for ${symbol}.`);
    return { symbol, ...stats };
  }

  async #yahoo(url) {
    const headers = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' };
    const first = await this.fetch(url, { headers, signal: AbortSignal.timeout(8_000) });
    if (first.ok || ![401, 403].includes(first.status)) return first;
    const consent = await this.fetch('https://fc.yahoo.com', { headers, redirect: 'manual', signal: AbortSignal.timeout(8_000) });
    const setCookie = typeof consent.headers?.getSetCookie === 'function' ? consent.headers.getSetCookie() : [consent.headers?.get?.('set-cookie')];
    const cookie = setCookie.filter(Boolean).map((item) => String(item).split(';')[0]).join('; ');
    const crumbResponse = await this.fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
      headers: { ...headers, Cookie: cookie }, signal: AbortSignal.timeout(8_000),
    });
    const crumb = (await crumbResponse.text()).trim();
    if (crumb && !crumb.startsWith('<')) url.searchParams.set('crumb', crumb);
    return this.fetch(url, { headers: { ...headers, Cookie: cookie }, signal: AbortSignal.timeout(8_000) });
  }

  async #rate(pair) {
    const hosts = [
      ['https://api.frankfurter.dev/v1/latest', 'base', 'symbols'],
      ['https://api.frankfurter.app/latest', 'from', 'to'],
    ];
    let last = new Error('Frankfurter is unavailable.');
    if (pair.includes('JPN')) throw new Error('Yen uses JPY. Add EURJPY.');
    for (const [origin, fromKey, toKey] of hosts) {
      try {
        const url = new URL(origin);
        url.searchParams.set(fromKey, pair.slice(0, 3));
        url.searchParams.set(toKey, pair.slice(3));
        const response = await this.fetch(url, { signal: AbortSignal.timeout(8_000) });
        if (!response.ok) throw new Error('Frankfurter is unavailable.');
        const rate = (await response.json())?.rates?.[pair.slice(3)];
        if (!Number.isFinite(rate)) throw new Error(`Frankfurter has no rate for ${pair}.`);
        return rate;
      } catch (error) {
        last = error;
      }
    }
    throw last;
  }

  async #fx(pair) {
    if (pair.includes('JPN')) throw new Error('Yen uses JPY. Add EURJPY.');
    try {
      const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(`${pair}=X`)}`);
      url.searchParams.set('range', '1d');
      url.searchParams.set('interval', '1d');
      const response = await this.#yahoo(url);
      if (response.ok) {
        const stats = sessionStats((await response.json())?.chart?.result?.[0]?.meta);
        if (stats.price != null) return { pair, rate: stats.price, change: stats.change, open: stats.open, high: stats.high, low: stats.low, close: stats.close };
      }
    } catch { /* Frankfurter still has the rate. */ }
    return { pair, rate: await this.#rate(pair) };
  }

  async #currencies(pairs) {
    const rows = [];
    for (const pair of pairs) {
      try { rows.push(await this.#fx(pair)); }
      catch (error) {
        this.log('Could not read the currency feed.');
        rows.push({ pair, error: error.message });
      }
    }
    return rows;
  }
}

module.exports = { Feeds, OPTIONAL, MAX_SYMBOLS, MAX_PAIRS, portableFeeds };
