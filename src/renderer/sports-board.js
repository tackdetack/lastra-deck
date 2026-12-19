'use strict';

{
  const labels = { NFL: 'NFL', NBA: 'NBA', MLB: 'MLB', NHL: 'NHL', WNBA: 'WNBA', NCAAF: 'NCAA Football',
    NCAAM: 'NCAA Men’s Basketball', NCAAW: 'NCAA Women’s Basketball', MLS: 'MLS', EPL: 'Premier League', UCL: 'Champions League' };
  const translate = message => typeof window === 'object' ? window.LastraI18n?.t(message) ?? message : message;
  const stamp = value => Number.isFinite(value) ? new Date(value).toLocaleString([], {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }) : '';
  const scoreLine = game => [game.away, game.home].map(team => [team.team, team.score].filter(Boolean).join(' ')).join(' : ');
  const validLogo = value => typeof value === 'string' && /^https:\/\/a\.espncdn\.com\/i\/teamlogos\/[a-z0-9/_-]+\.(png|webp|jpg)(\?[^#]*)?$/i.test(value);

  // Shared renderer for the World Monitor card and the page/sidebar widget.
  // Scroll only while visible; a pointer or wheel pauses automatic movement.
  function create(doc, root, { preview = false, maxItems = 60, open = async () => false, compact = false } = {}) {
    const el = (tag, cls, text) => {
      const node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text != null) node.textContent = text;
      return node;
    };
    root.classList.add('sports-board');
    if (compact) root.classList.add('sports-compact');
    const header = el('header', 'sports-board-header');
    const status = el('p', 'sports-board-status');
    const list = el('div', 'sports-board-list');
    root.replaceChildren(header, status, list);
    let sample = null, signature = '', page = 'scores', pageAt = 0, timer = null, pauseUntil = 0, endAt = 0;
    let enabled = false, expectedScroll = 0, manual = false;
    const pause = () => { pauseUntil = Date.now() + 6500; endAt = 0; };
    list.addEventListener('pointerdown', () => { manual = true; pause(); });
    for (const event of ['pointerup', 'pointercancel', 'pointerleave']) list.addEventListener(event, () => { manual = false; pause(); });
    list.addEventListener('wheel', pause, { passive: true });
    list.addEventListener('scroll', () => { if (Math.abs(list.scrollTop - expectedScroll) > 2) pause(); }, { passive: true });

    function action(cls, token) {
      const row = el(token && !preview ? 'button' : 'div', cls);
      if (token && !preview) {
        row.type = 'button';
        row.addEventListener('click', async () => {
          try { if (await open(token) === true) return; } catch { /* token expired */ }
          status.textContent = translate('Sports link unavailable');
        });
      }
      return row;
    }

    function renderGame(game) {
      const row = action('sports-game-card', game.token);
      row.dataset.state = game.state;
      const meta = el('div', 'sports-game-meta');
      meta.append(el('span', 'sports-league', (labels[game.league] || game.league || '') + (game.favorite ? ' · ★' : '')));
      const special = /POSTPONED|CANCEL+ED|SUSPENDED/i.test(game.statusName ?? '');
      const timing = game.state === 'pre' && !special ? stamp(game.date) || game.status : game.status;
      meta.append(el('span', 'sports-game-state', (game.state === 'in' ? '● ' : '') + (timing || translate('Scheduled'))));
      row.append(meta);
      for (const team of [game.away, game.home]) {
        const line = el('div', 'sports-team-line');
        if (validLogo(team.logo)) {
          const logo = el('img', 'sports-team-logo');
          logo.src = team.logo; logo.alt = ''; logo.loading = 'lazy'; logo.referrerPolicy = 'no-referrer';
          logo.addEventListener('error', () => { logo.hidden = true; });
          line.append(logo);
        }
        const name = el('span', 'sports-team-name', team.team || team.name);
        name.title = team.fullName || team.name || team.team;
        line.append(name, el('strong', 'sports-team-score', game.state === 'pre' ? '' : team.score));
        line.dataset.winner = String(game.state === 'post' && team.winner === true);
        row.append(line);
      }
      if (game.state !== 'pre' && game.date) row.append(el('small', 'sports-game-date', stamp(game.date)));
      return row;
    }

    function renderNews(item) {
      const row = action('sports-headline', item.token);
      const meta = el('div', 'sports-game-meta');
      meta.append(el('span', 'sports-league', labels[item.league] || item.league), el('time', '', stamp(item.publishedAt)));
      row.append(meta, el('span', 'sports-headline-title', item.title));
      return row;
    }

    function select(value, manualSelection = false) {
      page = value; pageAt = Date.now(); endAt = 0;
      expectedScroll = 0; list.scrollTop = 0;
      pauseUntil = manualSelection ? pageAt + 6500 : pageAt + 1200;
      paint(false);
    }

    function paint(preserve = true) {
      if (!sample) return;
      const { settings, games, headlines, alerts, sources, newsSources } = sample;
      const offset = preserve ? list.scrollTop : 0;
      header.replaceChildren();
      if (settings.mode === 'combined') {
        for (const [value, label] of [['scores', 'Scores'], ['news', 'Sports news']]) {
          const button = el('button', 'sports-page-button', translate(label));
          button.type = 'button';
          button.setAttribute('aria-pressed', String(page === value));
          button.addEventListener('click', () => select(value, true));
          header.append(button);
        }
      } else header.append(el('h3', 'sports-board-title', translate(page === 'scores' ? 'Scores & schedule' : 'Sports news')));
      const selectedSources = page === 'scores' ? sources : newsSources;
      const incomplete = selectedSources.some(source => source.status !== 'ready');
      const limited = page === 'scores' && selectedSources.some(source => source.limitedRange);
      status.textContent = [preview ? translate('Sample') : 'ESPN', translate('Updates may be delayed'),
        incomplete ? translate('Some sports feeds are unavailable or cached') : '', limited ? translate('Limited schedule') : ''].filter(Boolean).join(' · ');
      list.replaceChildren();
      if (page === 'scores') {
        for (const alert of alerts.slice(0, 5)) {
          const row = el('div', 'sports-game-alert');
          row.append(el('b', '', translate(alert.status)), el('span', '', scoreLine(alert.game)));
          list.append(row);
        }
        for (const game of games.slice(0, maxItems)) list.append(renderGame(game));
      } else for (const item of headlines.slice(0, maxItems)) list.append(renderNews(item));
      if (!list.children.length) list.append(el('p', 'sports-empty', translate(!selectedSources.length ? 'Choose sports leagues in Settings'
        : selectedSources.every(source => source.status === 'unavailable') ? 'Sports feeds unavailable' :
          page === 'scores' ? 'No matching games in this date range' : 'No recent sports headlines')));
      expectedScroll = offset; list.scrollTop = offset; expectedScroll = list.scrollTop;
    }

    function tick() {
      if (!sample || !enabled || preview || manual || Date.now() < pauseUntil) return;
      const now = Date.now(), settings = sample.settings, flip = settings.mode === 'combined';
      const ready = now - pageAt >= settings.pageSeconds * 1000;
      const max = Math.max(0, list.scrollHeight - list.clientHeight);
      if (!settings.autoScroll || max <= 2) {
        if (flip && ready) select(page === 'scores' ? 'news' : 'scores');
        return;
      }
      if (list.scrollTop >= max - 1) {
        if (!endAt) endAt = now;
        if (now - endAt < 2500) return;
        if (flip) { if (ready) select(page === 'scores' ? 'news' : 'scores'); }
        else { expectedScroll = 0; list.scrollTop = 0; endAt = 0; pauseUntil = now + 2000; }
        return;
      }
      endAt = 0;
      expectedScroll = Math.min(max, Math.max(list.scrollTop, expectedScroll) + settings.scrollSpeed / 10);
      list.scrollTop = expectedScroll;
    }

    return {
      draw(value) {
        if (!value) return;
        const next = JSON.stringify(value);
        if (signature === next) return;
        const previousMode = sample?.settings.mode;
        signature = next;
        sample = value;
        const settings = sample.settings;
        root.style.setProperty('--sports-font', settings.fontSize > 0 ? settings.fontSize + 'px' : '');
        if (!previousMode || previousMode !== settings.mode) select(settings.mode === 'news' ? 'news' : 'scores');
        else paint();
      },
      setVisible(value) {
        enabled = Boolean(value);
        if (enabled && !preview && timer === null) {
          pageAt = Date.now(); pauseUntil = pageAt + 1200; timer = setInterval(tick, 100);
        } else if (!enabled && timer !== null) {
          clearInterval(timer); timer = null; manual = false;
        }
      },
    };
  }

  const api = { create, validLogo };
  if (typeof module === 'object') module.exports = api;
  else window.LastraSportsBoard = api;
}
