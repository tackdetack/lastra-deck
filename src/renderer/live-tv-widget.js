'use strict';

{
  const t = value => window.LastraI18n?.t(value) ?? value;
  const { element, button } = window.LastraDom;
  const api = window.lastra;

  function create({ id, settings }) {
    const root = element('article', 'lastra-widget widget-live-tv');
    const header = element('header', 'widget-header');
    const holder = element('div', 'world-picker');
    const trigger = button('', null, { className: 'world-picker-trigger', disabled: true, label: t('Live channel') });
    trigger.append(element('span', '', t('Live TV')));
    const menu = element('div', 'world-picker-menu');
    const menuId = 'live-tv-options-' + crypto.randomUUID();
    menu.id = menuId;
    menu.hidden = true;
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', t('Live channel'));
    trigger.setAttribute('aria-controls', menuId);
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    holder.append(trigger, menu);
    header.append(holder);
    const viewport = element('div', 'live-tv-viewport');
    const notice = element('span', 'widget-source live-tv-notice', t('Tap to play'));
    viewport.append(notice);
    const actions = element('div', 'widget-actions live-tv-actions');
    const play = button(t('Play'), () => active || starting ? stop() : void start(), { className: 'widget-action', disabled: true });
    const browser = button(t('Browser'), async () => {
      try { if (!await request('browser')) notice.textContent = t('Stream unavailable.'); }
      catch { notice.textContent = t('Stream unavailable.'); }
    }, { className: 'widget-action', disabled: true, label: t('Open in browser') });
    actions.append(play, browser);
    root.append(header, viewport, actions);
    let token, picker, resize, observer, retry, retries = 0, subscriptions = [];
    let shown = false, ready = false, active = false, starting = false, selecting = false, attempted = false, serial = 0;
    const stage = document.getElementById('stage');
    const allowed = () => shown && root.isConnected && !document.hidden && !stage?.inert &&
      !stage?.hasAttribute('data-view-only') && !stage?.hasAttribute('data-desktop-revealed') &&
      !Array.from(document.querySelectorAll('dialog[open]')).some(dialog => !dialog.contains(root));
    const request = (action, value) => api.worldVideo('widget-' + action, { id, token, value });

    function bounds() {
      const { x, y, width, height } = viewport.getBoundingClientRect();
      return { x, y, width, height };
    }

    function controls() {
      const disabled = !ready || !allowed() || selecting;
      picker?.setDisabled(disabled);
      play.disabled = browser.disabled = disabled;
      play.textContent = t(active || starting ? 'Stop' : 'Play');
    }

    function stop() {
      serial++;
      const wasRunning = active || starting;
      active = starting = false;
      if (wasRunning && token) void request('stop').catch(() => {});
      notice.textContent = t('Tap to play');
      controls();
    }

    async function start() {
      if (!allowed() || !ready || active || starting || selecting) return;
      const rect = bounds();
      if (rect.width < 160 || rect.height < 90) {
        notice.textContent = t('Enlarge the tile to play video.');
        return;
      }
      const ticket = ++serial;
      attempted = true;
      starting = true;
      notice.textContent = t('Finding video…');
      controls();
      try {
        if (!await request('start', rect) && ticket === serial) {
          active = false;
          notice.textContent = t('Video unavailable. Open in browser.');
        }
      } catch { if (ticket === serial) { active = false; notice.textContent = t('Video unavailable. Open in browser.'); } }
      finally { if (ticket === serial) { starting = false; controls(); } }
    }

    function layout() {
      if (!allowed()) { stop(); picker?.close(); return; }
      controls();
      if (active || starting) {
        const rect = bounds();
        if (rect.width < 160 || rect.height < 90) {
          stop();
          notice.textContent = t('Enlarge the tile to play video.');
        } else void request('layout', rect).catch(() => {});
      } else if (settings.playback === 'auto' && !attempted && ready && !selecting) void start();
    }

    function showChannels(summary) {
      if (!summary?.channels?.length) { ready = false; controls(); return; }
      ready = true;
      picker?.setOptions(summary.channels.map((label, index) => ({ label, value: String(index) })), summary.selected ?? 0);
      controls();
    }

    function scheduleRetry() {
      if (!allowed() || retries >= 5 || retry) return;
      retries++;
      retry = setTimeout(() => { retry = undefined; void refresh(); }, 350);
    }

    async function refresh() {
      const current = token;
      if (!current || !shown || selecting) return;
      try {
        const summary = await request('read');
        if (current !== token || !shown || selecting) return;
        showChannels(summary);
        if (ready) { retries = 0; layout(); } else scheduleRetry();
      } catch { if (current === token) { ready = false; controls(); scheduleRetry(); } }
    }

    async function selectChannel(value) {
      if (!allowed() || selecting) return;
      const current = token, wasPlaying = active || starting;
      serial++;
      starting = active = false;
      selecting = true;
      controls();
      try {
        const summary = await request('select', Number(value));
        if (token !== current || !shown) return;
        if (!summary?.channels) throw Error();
        showChannels(summary);
        selecting = false;
        if (wasPlaying) await start();
      } catch { if (token === current) notice.textContent = t('Channel unavailable'); }
      finally { if (token === current) { selecting = false; controls(); void refresh(); } }
    }

    function state(next) {
      if (!shown || !token || next.widgetToken !== token) return;
      active = next.active === true;
      if (!active) { starting = false; serial++; }
      notice.textContent = next.status || t(active ? 'Use player controls to unmute' : 'Tap to play');
      controls();
      if (active) layout();
    }

    function setVisible(value) {
      if (!api?.worldVideo || shown === Boolean(value)) return;
      shown = Boolean(value);
      if (!shown) {
        picker?.close();
        stop();
        picker?.destroy(); picker = undefined;
        resize?.disconnect(); observer?.disconnect();
        window.removeEventListener('resize', layout);
        document.removeEventListener('lastra:widget-focus', layout);
        for (const unsubscribe of subscriptions) unsubscribe?.();
        subscriptions = [];
        token = undefined;
        clearTimeout(retry); retry = undefined; retries = 0;
        ready = selecting = attempted = false;
        controls();
        return;
      }
      token = crypto.randomUUID();
      trigger.setAttribute('aria-label', t('Live channel'));
      picker = window.LastraWorldPicker.create(trigger, menu, {
        onSelect: value => void selectChannel(value),
        onOpenChange: open => { if (token) void request('picker', open).catch(() => {}); },
      });
      subscriptions = [api.onWorldVideoState(state), api.onWorldMonitorChanged(() => void refresh())];
      resize = new ResizeObserver(layout);
      resize.observe(viewport);
      observer = new MutationObserver(layout);
      observer.observe(document.body, { subtree: true, attributes: true,
        attributeFilter: ['open', 'inert', 'data-view-only', 'data-desktop-revealed'] });
      window.addEventListener('resize', layout);
      document.addEventListener('lastra:widget-focus', layout);
      void refresh();
    }
    return { root, setVisible };
  }

  window.LastraLiveTvWidget = { create };
}
