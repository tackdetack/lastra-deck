'use strict';

{
  const { element, button } = window.LastraDom;
  const { catalog } = window.LastraWidgetLayout;
  const api = window.lastra ?? window.LastraDeckPreview;
  const t = value => window.LastraI18n?.t(value) ?? value;
  let clockFormat = 'locale';
  api?.onDeckAppearance?.(appearance => { clockFormat = appearance.clockFormat ?? 'locale'; });
  const time = at => new Date(at).toLocaleTimeString([], window.LastraAppearance?.clockTimeOptions(clockFormat) ?? { hour: '2-digit', minute: '2-digit' });
  const kinds = { 'feed-list': 'rss', 'json-value': 'json', 'air-quality': 'air' };

  function topic(type, settings) {
    const share = window.LastraWidgetProviders.information;
    if (['market-watch','sports-scores','world-news'].includes(type)) return share(type, () => api.readWidgetSource(type, 0));
    if (type === 'simhub') return share('simhub', () => api.readWidgetSource('simhub', 0));
    if (type === 'world-clock') return share('clock', Date.now);
    if (type === 'next-event') return share('agenda', async () => (await api.dashboardAgenda({ type: 'read' })).state);
    const kind = kinds[type];
    const slot = settings.slot ?? 0;
    if (kind) return share(kind + slot, () => api.readWidgetSource(kind, slot));
    return share('weather', () => api.readFeeds(), api.onFeeds);
  }

  function describe(type, settings, sample) {
    const title = t(catalog[type].name);
    const missing = { title, value: t('Unavailable') };
    if (type === 'world-clock') {
      const zone = settings.zone;
      const date = new Date(sample ?? Date.now());
      const timeZone = zone === 'local' ? undefined : zone;
      return { title: t(catalog[type].fields.zone.choices[zone]),
        value: date.toLocaleTimeString([], { timeZone, hour: '2-digit', minute: '2-digit', hour12: settings.format === '12' }),
        note: date.toLocaleDateString([], { timeZone, weekday: 'short', day: 'numeric', month: 'short' }) };
    }
    if (!sample) return missing;
    if (type === 'market-watch') {
      const rows = window.LastraStockSort.stockRows(sample, settings.order).slice(0, settings.count);
      const fmt = value => Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 }) : '—';
      return rows.length ? { title, at: sample.updatedAt, stale: Boolean(sample.updatedAt && Date.now() - sample.updatedAt > 3600000),
        rows: rows.map(item => ({ title: item.symbol + ' · ' + (!item.error && Number.isFinite(item.price) ? (item.currency ? item.currency + ' ' : '') + fmt(item.price) : 'Unavailable'),
          change: !item.error && Number.isFinite(item.change) ? (item.change > 0 ? '+' : '') + fmt(item.change) + '%' : '',
          direction: item.change > 0 ? 'up' : item.change < 0 ? 'down' : 'flat' })) } : { title, value: t('Add stock symbols in Market data') };
    }
    if (type === 'sports-scores' || type === 'world-news') {
      const sports = type === 'sports-scores';
      const sources = sports ? sample.scores : sample.news;
      if (!sources?.length) return { title, value: t('Configure World Monitor') };
      const rows = sports ? sources.flatMap(source => source.games.map(game => ({ title: game.away.team + ' ' + game.away.score + ' · ' + game.home.team + ' ' + game.home.score + ' · ' + game.status })))
        : sources.flatMap(source => source.rows.map(row => ({ title: source.label + ' · ' + row.title })));
      return { title, stale: sources.some(source => source.status === 'stale'),
        ...(rows.length ? { rows: rows.slice(0, settings.count) } : { value: t(sources.every(source => source.status === 'unavailable') ? 'Unavailable' : 'No matching entries') }) };
    }
    if (type === 'next-event') {
      const event = sample.event;
      if (!event) return { title, value: t(({ setup: 'Connect a calendar', empty: 'No upcoming events' })[sample.status] ?? 'Unavailable'),
        note: sample.message || '' };
      const minutes = Math.max(1, Math.ceil((event.startAt - (api?.fixtureTime ?? Date.now())) / 60000));
      const countdown = event.allDay ? t('All day') : event.active ? t('In progress') : minutes >= 1440
        ? t('In') + ' ' + Math.floor(minutes / 1440) + 'd ' + Math.floor(minutes % 1440 / 60) + 'h'
        : t('In') + ' ' + (minutes >= 60 ? Math.floor(minutes / 60) + 'h ' : '') + minutes % 60 + 'm';
      return { title: sample.source === 'outlook' ? 'Outlook' : title, value: countdown,
        eventName: settings.detail === 'title' ? event.title : '',
        timing: new Date(event.startAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) + (event.allDay ? '' : ' · ' + time(event.startAt)),
        join: event.join || '', active: event.active };
    }
    if (type === 'weather' || type === 'forecast') {
      const weather = sample.weather;
      if (weather?.latitude == null) return { title, value: t('Set location in Feeds') };
      if (!weather.line) return missing;
      const at = sample.updatedAt?.weather;
      const metadata = { title: weather.place || title, at, stale: Date.now() - at > 10 * 60000,
        note: weather.provider === 'openweather' ? 'OpenWeather' : 'Open-Meteo' };
      if (type === 'weather') return { ...metadata, value: weather.line };
      const days = weather.forecast ?? (Number.isFinite(weather.low) && Number.isFinite(weather.high) ?
        [{ index: 0, low: weather.low, high: weather.high, label: weather.label }] : []);
      if (!days.length) return missing;
      const unit = weather.temperatureUnit === 'F' ? '°F' : '°C';
      return { ...metadata, rows: days.slice(0, settings.days).map(day => ({
        title: [t(['Today', 'Tomorrow', 'Day 3'][day.index]), day.low + unit + ' – ' + day.high + unit, day.label].filter(Boolean).join(' · '),
      })) };
    }
    if (sample.status === 'setup') return { title, value: t(type === 'air-quality' ? 'Set Open-Meteo location' : 'Configure source slot') };
    if (sample.status === 'invalid') return { title, value: t('Invalid widget sources') };
    if (sample.status === 'unavailable') return { title, value: t(sample.error || 'Unavailable') };
    const metadata = { title: sample.label, at: sample.at, stale: sample.status === 'stale', note: sample.error };
    if (type === 'air-quality') {
      const index = sample[settings.scale];
      return { ...metadata, note: 'CAMS · Open-Meteo', value: index == null ? missing.value :
        settings.scale.toUpperCase() + ' AQI ' + Math.round(index) };
    }
    if (type === 'json-value') return { ...metadata, value: sample.value };
    return sample.rows.length ? { ...metadata, rows: sample.rows.slice(0, settings.count) } :
      { ...metadata, value: t('No matching entries') };
  }

  function telemetry(settings, preview) {
    const root = element('article', 'lastra-widget widget-info race-data');
    const heading = element('header', 'widget-header');
    const flags = element('strong', 'race-flags');
    const primary = element('strong', 'widget-info-value');
    const secondary = element('span', 'widget-source');
    heading.append(element('h3', 'widget-title', preview ? t('Sample') : 'SimHub'), flags);
    root.append(heading, primary, secondary);
    const names = { yellow: t('Yellow'), green: t('Green'), black: t('Black'), white: t('White'),
      orange: t('Orange'), blue: t('Blue'), checkered: t('Checkered') };
    let stop;
    function write(node, value) { if (node.textContent !== value) node.textContent = value; }
    function draw(sample) {
      const ready = sample?.status === 'ready';
      const colors = ready ? sample.flags : [];
      const marker = colors.map(color => names[color]).join(' · ');
      const detail = settings.detail;
      const engine = ready ? sample.gear + ' · ' + sample.rpm + ' RPM' : '';
      const delta = ready && sample.delta != null ? (sample.delta >= 0 ? '+' : '') + sample.delta.toFixed(3) + ' s' : '—';
      const fuel = ready && sample.fuel != null ? sample.fuel.toFixed(1) + ' L' : '—';
      const stint = 'Δ ' + delta + ' · ' + fuel;
      const flag = colors[0] ?? '';
      if (root.dataset.flag !== flag) root.dataset.flag = flag;
      write(flags, detail === 'flags' ? '' : marker);
      write(primary, !ready ? t('Waiting for SimHub') : detail === 'stint' ? stint :
        detail === 'flags' ? marker || t('No flag') : engine);
      write(secondary, ready && detail === 'all' ? stint : '');
    }
    return { root, draw, setVisible(value) {
      if (value && !stop) { draw(null); stop = topic('simhub', settings).subscribe(draw); }
      if (!value) { stop?.(); stop = undefined; }
    } };
  }

  function card({ type, settings }, preview = false) {
    if (type === 'simhub') return telemetry(settings, preview);
    const root = element('article', 'lastra-widget widget-info' + (type === 'next-event' ? ' widget-next-event' : ''));
    let stop, signature, joining = false;
    function draw(sample) {
      const model = describe(type, settings, sample);
      const next = JSON.stringify(model);
      if (signature === next) return;
      signature = next;
      const { title, value, note, at, stale, rows, eventName, timing, join, active } = model;
      if (type === 'next-event') {
        root.dataset.active = String(Boolean(active));
        const top = element('header', 'widget-header');
        top.append(element('h3', 'widget-title', title));
        if (timing) top.append(element('span', 'event-timing', timing));
        const content = element('div', 'event-content');
        if (eventName) {
          const name = element('span', 'event-name', eventName);
          name.title = eventName;
          content.append(name);
        }
        content.append(element('strong', 'event-countdown', value));
        if (note) content.append(element('span', 'widget-source', note));
        root.replaceChildren(top, content);
        if (join) {
          const action = button(t('Join meeting'), async () => {
            if (joining || preview) return;
            joining = true;
            action.disabled = true;
            action.textContent = t('Joining…');
            try {
              const result = await api.dashboardAgenda({ type: 'join', token: join });
              action.textContent = t(result.ok ? 'Meeting opened' : 'Meeting unavailable');
              signature = undefined;
            } catch { action.textContent = t('Meeting unavailable'); signature = undefined; }
            finally { joining = false; action.disabled = false; }
          }, { className: 'widget-action event-join', disabled: preview });
          root.append(action);
        }
        return;
      }
      const heading = element('header', 'widget-header');
      heading.append(element('h3', 'widget-title', title));
      const stamp = [preview && t('Sample'), stale && t('Stale'), at && time(at)].filter(Boolean).join(' · ');
      if (stamp) heading.append(element('span', stale ? 'widget-badge' : 'widget-source', stamp));
      root.replaceChildren(heading);
      if (value) root.append(element('strong', 'widget-info-value', value));
      if (rows) {
        const list = element('div', 'widget-info-list');
        for (const row of rows) {
          const item = row.token ? button(row.title, async () => {
            try { if (await api.openWidgetEntry(settings.slot, row.token)) return; } catch { /* expired or disabled */ }
            item.textContent = t('Entry unavailable');
          }, { className: 'widget-info-row', disabled: stale || preview }) : element('div', 'widget-info-row', row.title);
          item.title = row.title;
          if (row.change) {
            item.classList.add('widget-market-row');
            const change = element('strong', 'widget-market-change', row.change);
            change.dataset.direction = row.direction;
            item.append(change);
          }
          list.append(item);
        }
        root.append(list);
      }
      if (note) root.append(element('span', 'widget-source', note));
    }
    return { root, draw, setVisible(value) {
      if (value && !stop) stop = topic(type, settings).subscribe(draw);
      if (!value) { stop?.(); stop = undefined; }
    } };
  }

  function preview(type, settings) {
    const widget = card({ type, settings }, true);
    const now = Date.now();
    const weather = { latitude: 45, place: 'Torino', temperatureUnit: 'C', line: '18°C · Cloudy',
      forecast: [0, 1, 2].map(index => ({ index, low: 10 + index, high: 18 + index, label: 'Cloudy' })) };
    widget.draw(({ simhub: { status: 'ready', gear: '4', rpm: 6350, fuel: 28.5, delta: -0.216, flags: ['yellow'] }, weather: { weather }, forecast: { weather }, 'world-clock': now,
      'next-event': { source: 'outlook', event: { title: 'Project review', startAt: now + 900000, endAt: now + 2700000, join: 'sample' } },
      'market-watch': { symbols: ['AAPL','MSFT','NVDA'], rows: [{ symbol: 'AAPL', price: 100, change: 1.2 }, { symbol: 'MSFT', price: 200, change: -0.5 }, { symbol: 'NVDA', price: 125, change: 0 }], updatedAt: now },
      'sports-scores': { scores: [{ status: 'ready', games: [{ away: { team: 'NYK', score: '101' }, home: { team: 'BOS', score: '98' }, status: 'Q4' }] }] },
      'world-news': { news: [{ label: 'Sample news', status: 'ready', rows: [{ title: 'Market opening briefing' }, { title: 'Technology news' }] }] },
      'air-quality': { label: 'Torino', eu: 24, us: 42 }, 'json-value': { label: 'Slot ' + settings.slot, value: '38%' },
      'feed-list': { label: 'Slot ' + settings.slot, rows: ['Release notes', 'New episode', 'Weekly update'].map(title => ({ title, token: 'sample' })) },
    })[type]);
    return widget.root;
  }

  const renderers = Object.fromEntries(Object.keys(catalog).filter(key => catalog[key].information).map(key => [key, card]));
  window.LastraInfoWidgets = { preview, renderers };
}
