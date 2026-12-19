'use strict';

(() => {
  const api = window.lastra;
  if (!api?.readWorldMonitor) return;
  const panel = document.getElementById('world-monitor-panel');
  const byId = id => document.getElementById(id);
  const status = byId('world-status'), play = byId('world-video-play'), browser = byId('world-video-browser');
  const stage = byId('stage');
  const viewport = byId('world-video-viewport'), videoStatus = byId('world-video-status');
  let timer = null, busy = false, active = false, starting = false, attempted = false, generation = 0;
  let latest = null;
  const { normalizeStockSort, stockRows, stockSparklineNode } = window.LastraStockSort;
  const sortKey = 'lastra.world-monitor.stock-sort';
  let sortMode = 'watchlist', selectingChannel = false;
  try { sortMode = normalizeStockSort(localStorage.getItem(sortKey)); } catch { /* storage unavailable */ }
  const { create } = window.LastraWorldPicker;
  const sortOptions = [
    { value: 'watchlist', label: 'Watchlist order' }, { value: 'name', label: 'Name A to Z' },
    { value: 'symbol', label: 'Ticker A to Z' }, { value: 'gainers', label: 'Biggest gainers' },
    { value: 'losers', label: 'Biggest losers' },
  ];
  const sortControl = create(byId('world-stocks-sort'), byId('world-stocks-sort-options'), { onSelect: selectSort });
  sortControl.setOptions(sortOptions, sortMode);
  const channelControl = create(byId('world-video-channel'), byId('world-video-channel-options'), {
    onSelect: value => void selectChannel(value),
    onOpenChange: open => { void api.worldVideo('picker', open).catch(() => {}); },
  });
  const visible = () => !panel.hidden && !document.hidden && !window.LastraDeckViews.paused;
  const videoVisible = () => visible() && !document.querySelector('dialog[open]') && !byId('stage').inert
    && !byId('stage').hasAttribute('data-view-only') && latest?.boards.video;
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const note = text => el('p', 'world-note', text);
  const time = value => value ? new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const sourceStatus = source => source.status === 'unavailable' ? 'Unavailable'
    : source.status === 'stale' ? 'Cached · ' + time(source.updatedAt) : 'Updated ' + time(source.updatedAt);
  const number = value => Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 }) : '';
  function stocks(data) {
    const host = byId('world-stocks');
    const offset = host.scrollTop;
    host.replaceChildren();
    byId('world-stocks-status').textContent = data.updatedAt
      ? 'Quotes · ' + time(data.updatedAt) + (Date.now() - data.updatedAt > 3600000 ? ' · Cached' : '') : 'Market data may be delayed';
    const kinds = new Set((data.rows ?? []).map(row => row.trend?.kind).filter(Boolean));
    if (kinds.size) byId('world-stocks-status').textContent += kinds.has('session')
      ? (kinds.has('sampled') ? ' · Session / recent trends' : ' · Session trend') : ' · Recent readings';
    if (!data.symbols?.length) { host.append(note('Add symbols in Settings › Integrations › Quotes.')); return; }
    for (const item of stockRows(data, sortMode)) {
      const row = el('div', 'world-row world-stock-row');
      const identity = el('div', 'world-stock-identity');
      const ticker = el('button', 'world-ticker', item.symbol);
      ticker.type = 'button';
      ticker.title = 'Search Google for ' + item.symbol;
      ticker.setAttribute('aria-label', ticker.title);
      ticker.addEventListener('click', async () => {
        try { if (await api.openStockSearch(item.symbol) !== true) status.textContent = 'Stock search unavailable.'; }
        catch { status.textContent = 'Stock search unavailable.'; }
      });
      identity.append(ticker);
      if (item.name !== item.symbol) identity.append(el('small', '', item.name));
      row.append(identity, stockSparklineNode(document, item.trend));
      const figure = el('div');
      const price = item.error ? '' : number(item.price);
      figure.append(el('strong', '', price ? (item.currency ? item.currency + ' ' : '') + price : 'Unavailable'));
      if (!item.error && Number.isFinite(item.change)) {
        row.dataset.change = item.change >= 0 ? 'up' : 'down';
        figure.append(el('small', 'world-change', (item.change > 0 ? '+' : '') + number(item.change) + '%'));
      }
      row.append(figure);
      host.append(row);
    }
    host.scrollTop = offset;
  }
  function scores(data) {
    const host = byId('world-scores'); host.replaceChildren();
    if (!data.length) host.append(note('Choose leagues in Settings › Integrations.'));
    for (const league of data) {
      host.append(el('h4', '', league.league + ' · ' + sourceStatus(league)));
      if (!league.games.length) host.append(note(league.status === 'unavailable' ? 'Scores unavailable' : 'No matching games today'));
      for (const game of league.games) {
        const row = el('div', 'world-game');
        row.dataset.live = String(game.state === 'in');
        for (const side of [game.away, game.home]) {
          const team = el('div', 'world-team');
          team.append(el('span', '', side.name), el('strong', '', side.score));
          row.append(team);
        }
        row.append(note(game.status));
        host.append(row);
      }
    }
  }
  function news(sources, headlines = []) {
    const host = byId('world-news');
    const offset = host.scrollTop;
    host.replaceChildren();
    const unavailable = sources.filter(source => source.status === 'unavailable').length;
    const stale = sources.filter(source => source.status === 'stale').length;
    if (!sources.length) host.append(note('Add RSS feeds in Settings › Integrations.'));
    else if (!headlines.length) host.append(note(unavailable === sources.length ? 'News unavailable' : 'No headlines'));
    else if (unavailable || stale) host.append(note('Some news sources are unavailable or cached.'));
    for (const row of headlines) {
      const button = el('button', 'world-news-item', row.title);
      button.type = 'button';
      button.addEventListener('click', async () => {
        try { if (await api.openWorldNews(row.token) !== true) status.textContent = 'Headline no longer available.'; }
        catch (error) { status.textContent = error.message; }
      });
      host.append(button);
    }
    host.scrollTop = offset;
  }
  function show(data) {
    if (!data) return;
    latest = data;
    const enabled = Object.values(data.boards).filter(Boolean).length;
    byId('world-boards').dataset.count = String(enabled);
    for (const card of panel.querySelectorAll('[data-board]')) card.hidden = !data.boards[card.dataset.board];
    status.textContent = enabled ? '' : 'Enable cards in Settings › Integrations.';
    if (data.boards.stocks) stocks(data.stocks);
    if (data.boards.scores) scores(data.scores);
    if (data.boards.news) news(data.news, data.headlines);
    if (!selectingChannel) showChannels(data.video);
    if (!data.boards.stocks) sortControl.close();
    if (!data.boards.video) { channelControl.close(); stopVideo(); }
    if (videoVisible() && data.video.autoplay && !attempted) {
      attempted = true;
      setTimeout(() => { if (videoVisible()) void startVideo(); }, 300);
    }
  }
  function showChannels(video) {
    channelControl.setOptions((video.channels ?? [video.name]).map((name, index) => ({ label: name, value: String(index) })), video.selected ?? 0);
    channelControl.setDisabled(selectingChannel || !videoVisible());
  }
  async function selectChannel(value) {
    if (!latest?.boards.video || !videoVisible() || selectingChannel) return;
    const wasPlaying = active || starting;
    const selected = Number(value);
    if (!Number.isSafeInteger(selected) || selected < 0 || selected >= (latest.video.channels?.length ?? 1)) return;
    selectingChannel = true;
    channelControl.setDisabled(true);
    stopVideo();
    try {
      const result = await api.worldVideo('select', selected);
      if (!result?.channels) throw Error('Channel unavailable');
      if (!latest) return;
      latest.video = result;
      showChannels(result);
      if (wasPlaying) await startVideo();
    } catch (error) { videoStatus.textContent = error.message; if (latest) showChannels(latest.video); }
    finally { selectingChannel = false; channelControl.setDisabled(!videoVisible()); }
  }
  async function refresh() {
    if (busy || !visible()) return;
    busy = true;
    byId('world-refresh').disabled = true;
    if (!latest) status.textContent = 'Loading…';
    try { const data = await api.readWorldMonitor(); if (visible()) show(data); }
    catch (error) { if (visible()) status.textContent = error.message; }
    finally { busy = false; byId('world-refresh').disabled = false; }
  }
  const bounds = () => {
    const { x, y, width, height } = viewport.getBoundingClientRect();
    return { x, y, width, height };
  };
  function videoState(state) {
    active = state.active;
    play.textContent = active ? 'Stop video' : 'Play video';
    videoStatus.textContent = state.status || (active ? 'Use player controls to unmute' : 'Starts muted');
  }
  async function startVideo() {
    if (!videoVisible() || starting || active) return;
    attempted = true;
    starting = true;
    const current = ++generation;
    play.textContent = 'Stop video';
    videoStatus.textContent = 'Finding video…';
    try {
      const opened = await api.worldVideo('start', bounds());
      if (generation === current && !opened) videoState({ active: false, status: 'Video unavailable. Open in browser.' });
    } catch (error) { if (generation === current) videoState({ active: false, status: error.message }); }
    finally { if (generation === current) starting = false; }
  }
  function stopVideo() {
    if (!active && !starting) return;
    generation++;
    starting = false;
    videoState({ active: false });
    void api.worldVideo('stop').catch(() => {});
  }
  function updateVisibility() {
    play.disabled = browser.disabled = stage.hasAttribute('data-view-only');
    channelControl.setDisabled(selectingChannel || !videoVisible());
    sortControl.setDisabled(!visible() || stage.inert || Boolean(document.querySelector('dialog[open]')));
    if (!visible()) { channelControl.close(); sortControl.close(); }
    if (!visible()) {
      clearInterval(timer); timer = null; attempted = false; stopVideo();
    } else if (timer === null) {
      void refresh(); timer = setInterval(refresh, 60000);
    }
    if (!videoVisible()) stopVideo();
  }
  function setOpen(open) {
    if (panel.hidden === !open) return;
    window.LastraDeckViews.setPanel(panel, open);
    updateVisibility();
  }
  function layout() { if (active && videoVisible()) void api.worldVideo('layout', bounds()).catch(() => {}); }
  play.addEventListener('click', () => { if (active || starting) stopVideo(); else void startVideo(); });
  browser.addEventListener('click', async () => {
    try { if (!await api.worldVideo('browser')) videoStatus.textContent = 'Stream unavailable.'; }
    catch (error) { videoStatus.textContent = error.message; }
  });
  byId('world-refresh').addEventListener('click', refresh);
  function selectSort(value) {
    sortMode = normalizeStockSort(value);
    sortControl.setOptions(sortOptions, sortMode);
    try { localStorage.setItem(sortKey, sortMode); } catch { /* storage unavailable */ }
    byId('world-stocks').scrollTop = 0;
    if (latest?.boards.stocks) stocks(latest.stocks);
  }
  panel.addEventListener('lastra:close-view', () => setOpen(false));
  document.addEventListener('lastra:panel-pause', updateVisibility);
  document.addEventListener('visibilitychange', updateVisibility);
  document.addEventListener('lastra:session-blocked', updateVisibility);
  new MutationObserver(updateVisibility).observe(byId('stage'), { attributeFilter: ['inert', 'data-desktop-revealed', 'data-view-only'] });
  const dialogs = new MutationObserver(updateVisibility);
  for (const dialog of document.querySelectorAll('dialog')) dialogs.observe(dialog, { attributeFilter: ['open'] });
  new ResizeObserver(layout).observe(viewport);
  window.addEventListener('resize', layout);
  api.onFeeds?.(data => {
    if (!visible() || !latest?.boards.stocks || !data?.quotes) return;
    latest.stocks = { symbols: data.quotes.symbols, labels: data.quotes.labels, rows: data.quotes.rows,
      updatedAt: data.updatedAt?.quotes ?? null, provider: data.quotes.provider };
    stocks(latest.stocks);
  });
  api.onWorldMonitorChanged(() => { channelControl.close(); sortControl.close(); stopVideo(); attempted = false; latest = null; updateVisibility(); void refresh(); });
  api.onWorldVideoState(state => { if (visible() && !state.widgetToken) videoState(state); });
  window.LastraWorldMonitor = { setOpen };
})();
