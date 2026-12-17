'use strict';

{
  const { catalog, defaultSettings, groupWidgetPlacements, widgetTabLabel } = window.LastraWidgetLayout;
  const { element, stat, badge, gauge, graph, progress, list, action, decisionCard, spotifyLayout, spotifyIcon } = window.LastraWidgetComponents;
  const providers = window.LastraWidgetProviders;
  const mediaHelpers = window.LastraMediaHelpers;
  const { lastReading, readingClock } = window.LastraReadingTime;
  const IMAGE = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
  const mediaStatus = {
    loading: 'Reading media…',
    empty: 'Start playback in a Windows media app.',
    unsupported: 'Windows media sessions unavailable',
    unavailable: 'Could not read Windows media',
  };
  const playbackLabels = { playing: 'Playing', paused: 'Paused', stopped: 'Stopped', changing: 'Updating' };
  const sensorSources = { aida64:'AIDA64', hwinfo:'HWiNFO', managed: 'LibreHardwareMonitor', http: 'LibreHardwareMonitor HTTP', ipf: 'Intel IPF', preview: 'Preview' };

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function card() {
    const root = element('article', 'lastra-widget');
    const header = element('header', 'widget-header');
    const title = element('h3', 'widget-title');
    const state = badge('');
    state.hidden = true;
    const source = element('div', 'widget-source');
    header.append(title, state);
    root.append(header, source);
    return { root, header, title, state, source };
  }

  const summaries = { mean30: 'Avg 30 s', peak30: 'Max 30 s', low30: 'Min 30 s', change30: 'Δ 30 s' };
  const summaryNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
  function summaryCard(view, value, shape, label, points, stamp, gap, current, unit, source, factor = 1) {
    const name = window.LastraI18n?.t(summaries[shape]) ?? summaries[shape];
    const reading = Number.isFinite(current) ? window.TelemetryHistory.calculate(shape, points, stamp, gap) : null;
    const available = Number.isFinite(reading);
    const suffix = unit === '%' ? (shape === 'change30' ? ' pp' : '%') : ' ' + unit;
    const amount = reading * factor;
    setText(view.title, label);
    setText(view.state, name);
    view.state.hidden = false;
    setText(value, available ? summaryNumber.format(amount) + suffix : 'N/A');
    const detail = catalog['system-metric'].fields.shape.choices[shape];
    view.root.title = window.LastraI18n?.t(detail) ?? detail;
    const attribution = [source, available ? lastReading(stamp) : 'Unavailable'].filter(Boolean).join(' · ');
    setText(view.source, attribution);
    view.source.title = attribution;
  }

  function metricCard({ settings }) {
    if (settings.sensorId) return sensorMetricCard(settings);
    const view = card();
    const { metric, shape } = settings;
    const label = catalog['system-metric'].fields.metric.choices[metric];
    const value = stat();
    const isTemperature = metric.endsWith('Temp');
    const system = metric === 'cpu' || metric === 'ram';
    const history = shape === 'graph' ? graph(`${label} history`) : null;
    const meter = shape === 'gauge' ? gauge(label) : null;
    let stop;
    view.root.classList.add('widget-metric');
    view.title.textContent = label;
    view.root.append(value);
    if (meter) view.root.append(meter);
    if (history) view.root.append(history.element);

    function render(sample) {
      const reading = sample[metric];
      const available = Number.isFinite(reading);
      const { at: stamp, maxAge: gap, provider } = readingClock(sample, metric);
      const source = (system ? 'Operating system' : sensorSources[provider]) ?? 'No source';
      if (Object.hasOwn(summaries, shape)) return summaryCard(view, value, shape, label, sample.history?.[metric],
        stamp, gap, reading, isTemperature ? '°C' : '%', source, isTemperature ? 1 : 100);
      const stale = available && Number.isFinite(stamp) && Date.now() - stamp >= gap;
      const amount = available ? Math.round(isTemperature ? reading : reading * 100) : 0;
      const unit = isTemperature ? ' °C' : '%';
      setText(value, available ? `${amount}${unit}` : 'N/A');
      const attribution = [source, available && lastReading(stamp)].filter(Boolean).join(' · ');
      setText(view.source, attribution);
      view.source.title = attribution;
      setText(view.state, stale ? 'Cached' : available ? '' : 'Unavailable');
      view.state.hidden = available && !stale;
      if (meter) {
        meter.max = isTemperature ? 110 : 100;
        meter.value = amount;
        meter.hidden = !available;
      }
      history?.update(sample.history?.[metric] ?? [], isTemperature ? 110 : 1, gap);
    }

    render({});
    return {
      root: view.root,
      setVisible(visible) {
        stop?.();
        stop = visible ? providers.telemetry.subscribe(render) : undefined;
      },
    };
  }

  function sensorMetricCard({ sensorId, shape }) {
    const view = card();
    const value = stat();
    const history = shape === 'graph' ? graph('Selected sensor history') : null;
    const meter = shape === 'gauge' ? gauge('Selected sensor') : null;
    const formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
    let stop;
    view.root.classList.add('widget-metric');
    view.root.append(value);
    if (meter) view.root.append(meter);
    if (history) view.root.append(history.element);

    function render(reading) {
      const available = Number.isFinite(reading?.value);
      const cached = available && Date.now() - reading.at >= reading.maxAge;
      const title = reading?.name ?? 'Selected sensor';
      if (Object.hasOwn(summaries, shape)) return summaryCard(view, value, shape, title, reading?.points, reading?.at,
        reading?.maxAge, reading?.value, reading?.unit ?? '', reading?.device ?? reading?.source);
      setText(view.title, title);
      setText(value, available ? `${formatter.format(reading.value)}${reading.unit === '%' ? '' : ' '}${reading.unit}` : 'N/A');
      const attribution = [reading?.device, reading?.source, available && lastReading(reading.at)].filter(Boolean).join(' · ');
      setText(view.source, attribution);
      view.source.title = [attribution, reading?.deviceId].filter(Boolean).join(' · ');
      setText(view.state, cached ? 'Cached' : available ? '' : 'Unavailable');
      view.state.hidden = available && !cached;
      const gaugeMax = reading?.unit === '%' ? 100 : reading?.unit === '°C' ? 110 : null;
      if (meter) {
        meter.hidden = !available || !gaugeMax;
        meter.setAttribute('aria-label', title);
        if (gaugeMax) {
          meter.max = gaugeMax;
          meter.value = reading.value ?? 0;
        }
      }
      if (history) {
        const points = reading?.points ?? [];
        const amounts = points.map((point) => point[1]).filter(Number.isFinite);
        const now = Date.now();
        history.element.setAttribute('aria-label', `${title} history`);
        history.update(points, gaugeMax ?? Math.max(1, ...amounts), reading?.maxAge, {
          low: Math.min(0, ...amounts), from: now - 60_000, to: now,
        });
      }
    }

    render();
    return {
      root: view.root,
      setVisible(visible) {
        stop?.();
        stop = visible ? providers.sensorWidgets.subscribe(sensorId, render) : undefined;
      },
    };
  }

  function mediaCard({ type, settings }) {
    const view = card();
    const route = type === 'now-playing' ? undefined : type;
    const netflix = route === 'netflix';
    view.root.classList.add('widget-media', `widget-media-${settings.appearance}`);
    const summary = element('div', 'widget-media-summary');
    const artwork = element('img', 'widget-artwork');
    artwork.alt = '';
    artwork.hidden = true;
    const details = list();
    const timeline = progress('Track position');
    const controls = element('div', 'widget-actions');
    const previous = action('Previous track', () => command('previous'), '‹');
    const play = action('Play', () => command(playCommand), '▶');
    const next = action('Next track', () => command('next'), '›');
    controls.append(previous, play, next);
    if (netflix) controls.append(action('Open saved Netflix titles', () => window.LastraAppViews?.open('netflix'), 'Titles'));
    summary.append(artwork, details.element);
    view.root.append(summary, timeline, controls);
    const spotify = type === 'spotify' ? spotifyLayout(view.root, view.header, view.source, summary, artwork, details.element, timeline, controls) : null;
    let current = { status: 'loading' };
    let playCommand;
    let stop;
    let pending = false;
    let error = '';

    function render(snapshot) {
      const changed = current.trackId !== snapshot.trackId || current.sessionId !== snapshot.sessionId;
      if (changed) error = '';
      current = snapshot;
      const ready = snapshot.status === 'ready';
      const hasTrack = ready || snapshot.status === 'stale';
      const playing = snapshot.playback === 'playing';
      playCommand = playing
        ? snapshot.canPause && 'pause'
        : snapshot.canPlay && 'play';
      if (!playCommand && snapshot.canToggle) playCommand = 'toggle';
      setText(view.title, hasTrack ? snapshot.title || 'Unknown track' : catalog[type].name);
      const source = route ? catalog[type].provider : hasTrack ? mediaHelpers.source(snapshot.source || '') : 'Windows media sessions';
      const attribution = [source, hasTrack && lastReading(snapshot.sampledAt)].filter(Boolean).join(' · ');
      setText(view.source, attribution);
      view.source.title = attribution;
      setText(view.state, error || (ready ? playbackLabels[snapshot.playback] ?? 'Ready' : hasTrack ? 'Cached' : ''));
      view.state.hidden = !hasTrack && !error;
      details.update(hasTrack ? [snapshot.artist, snapshot.album].filter(Boolean)
        : [snapshot.status === 'empty' && route ? (netflix ? 'No identified Netflix player' : 'Start playback in the Spotify desktop app.')
          : mediaStatus[snapshot.status] ?? mediaStatus.unavailable]);
      const image = typeof snapshot.artwork === 'string' && snapshot.artwork.length <= 2_000_000 && IMAGE.test(snapshot.artwork);
      artwork.hidden = !image;
      if (image && artwork.getAttribute('src') !== snapshot.artwork) artwork.src = snapshot.artwork;
      if (!image) artwork.removeAttribute('src');
      const position = ready ? mediaHelpers.position(snapshot, Date.now()) : null;
      timeline.hidden = position === null || !snapshot.durationMs;
      if (!timeline.hidden) {
        timeline.max = snapshot.durationMs;
        timeline.value = position;
      }
      const label = playing ? 'Pause' : 'Play';
      play.setAttribute('aria-label', label);
      play.title = label;
      if (spotify) {
        spotifyIcon(play, playing ? 'pause' : 'play');
        spotify.setTime(position, snapshot.durationMs);
      } else setText(play, playing ? 'Ⅱ' : '▶');
      previous.disabled = !ready || pending || !snapshot.canPrevious;
      play.disabled = !ready || pending || !playCommand;
      next.disabled = !ready || pending || !snapshot.canNext;
    }

    async function command(name) {
      if (current.status !== 'ready' || pending || !name) return;
      const { sessionId, trackId } = current;
      pending = true;
      error = '';
      render(current);
      try {
        const request = { command: name, sessionId, trackId };
        if (route) request.route = route;
        const reply = await window.lastra.changeNowPlaying(request);
        if (reply.status !== 'ok' && sessionId === current.sessionId && trackId === current.trackId) {
          error = reply.status === 'changed' ? 'Track changed' : 'Control unavailable';
        }
      } catch {
        error = 'Control unavailable';
      } finally {
        pending = false;
        render(current);
      }
    }

    render(current);
    return {
      root: view.root,
      setVisible(visible) {
        stop?.();
        stop = visible ? (route ? providers[route] : providers.media).subscribe(render) : undefined;
      },
      mediaRevision: () => JSON.stringify([current.sessionId,current.trackId,playCommand]),
    };
  }

  function audioControlCard({ type, settings }) {
    const { createFader, createLevelBinding } = window.LastraAudioFader;
    const audioLabel = catalog[type].fields.device.choices[settings.device];
    const adjustment = createFader(settings, audioLabel, type);
    const { input, dial, reset, show, controls, down, up, fine } = adjustment;
    const api = window.lastra;
    const routes = window.LastraControlModes.createRoutes({ api, providers, media: mediaHelpers, audioLabel, settings });
    const options = Object.entries(routes);
    const readings = new Map();
    const subscriptions = new Map();
    const selector = options.length > 1 ? element('select', 'widget-mode-picker') : null;
    let selected = 'audio';
    let visible = false;
    let pointer;
    let renderedChoices;

    const bindings = Object.fromEntries(options.map(([id, route]) => [id, createLevelBinding({
      min: 0,
      max: 100,
      async write({ id: endpoint, level }) {
        const target = readings.get(id)?.endpoint;
        if (!api || !visible || document.hidden || selected !== id || target?.id !== endpoint) {
          throw new Error('The control target changed.');
        }
        const confirmed = await route.write(target, level);
        const current = readings.get(id);
        if (confirmed?.endpoint && confirmed.endpoint.id === current?.endpoint?.id && confirmed.version >= current.version) {
          readings.set(id, confirmed);
        }
        return confirmed;
      },
      render({ available, level, status }) {
        if (selected !== id) return;
        const endpoint = readings.get(id)?.endpoint;
        const enabled = available && Number.isFinite(endpoint?.level);
        for (const control of controls) control.disabled = !enabled || !api;
        show(enabled ? level : null, status, enabled && route.format ? route.format(level, endpoint) : undefined, endpoint?.title);
      },
    })]));

    function renderChoices() {
      if (!selector) return;
      const available = options.filter(([id]) => Number.isFinite(readings.get(id)?.endpoint?.level));
      const choices = available.map(([id, route]) => [id, route.label, false]);
      if (!available.some(([id]) => id === selected)) choices.push([selected, `${routes[selected].label} unavailable`, true]);
      const signature = JSON.stringify(choices);
      if (signature !== renderedChoices) {
        renderedChoices = signature;
        selector.replaceChildren(...choices.map(([id, title, disabled]) =>
          Object.assign(element('option', '', title), { value: id, disabled })));
      }
      selector.value = selected;
      selector.title = readings.get(selected)?.endpoint?.title ?? 'Choose a control mode';
      selector.hidden = choices.length < 2;
      adjustment.title.hidden = !selector.hidden;
    }

    if (selector) {
      selector.setAttribute('aria-label', 'Control mode');
      adjustment.header.insertBefore(selector, adjustment.title);
      selector.addEventListener('change', () => {
        const id = selector.value;
        if (id === selected || !visible || !readings.get(id)?.endpoint?.id) { renderChoices(); return; }
        if (pointer) pointer.cancelled = true;
        dial?.cancel();
        routes[selected].cancel?.();
        bindings[selected].cancel();
        selected = id;
        adjustment.setMode(routes[selected]);
        const { endpoint, version } = readings.get(id);
        bindings[selected].receive(endpoint, version);
        renderChoices();
      });
      renderChoices();
    }

    if (dial) {
      dial.bind({
        begin: () => bindings[selected].begin(),
        step: (delta) => bindings[selected].step(delta, { defer: routes[selected].defer }),
        set: (level) => bindings[selected].change(level),
        tap: () => bindings[selected].change(routes[selected].reset),
        release: () => bindings[selected].release(),
        cancel: () => bindings[selected].cancel(),
      });
    } else if (input) {
      input.addEventListener('pointerdown', (event) => {
        if (input.disabled || !event.isPrimary || event.button !== 0) return;
        pointer = { id: event.pointerId, mode: selected };
        bindings[selected].begin();
        input.setPointerCapture(pointer.id);
      });
      input.addEventListener('input', () => {
        if (input.disabled || (pointer && (pointer.cancelled || pointer.mode !== selected))) return;
        bindings[selected].change(input.valueAsNumber, { defer: routes[selected].defer && Boolean(pointer) });
      });
      for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        input.addEventListener(eventName, (event) => {
          if (pointer?.id !== event.pointerId) return;
          const { mode, cancelled } = pointer;
          pointer = undefined;
          if (eventName === 'pointerup' && mode === selected && !cancelled) bindings[mode].release();
          else bindings[mode].cancel();
        });
      }
    } else {
      const step = () => fine.getAttribute('aria-pressed') === 'true' ? 1 : settings.step;
      fine.addEventListener('click', () => fine.setAttribute('aria-pressed', String(step() !== 1)));
      down.addEventListener('click', () => bindings[selected].step(-step()));
      up.addEventListener('click', () => bindings[selected].step(step()));
    }
    reset?.addEventListener('click', () => bindings[selected].change(routes[selected].reset));
    bindings.audio.receive(null);
    return {
      root: adjustment.root,
      setVisible(next) {
        if (visible === next) return;
        visible = next;
        if (visible) {
          for (const [id, route] of options) {
            subscriptions.set(id, route.subscribe((snapshot) => {
              const { endpoint, version } = route.read(snapshot);
              const previous = readings.get(id);
              if (previous?.endpoint?.id === endpoint?.id && Number.isFinite(previous?.version) && version < previous.version) return;
              readings.set(id, { endpoint, version });
              bindings[id].receive(endpoint, version, { resetVersion: route.scopedVersions });
              renderChoices();
            }));
          }
        } else {
          pointer = undefined;
          dial?.cancel();
          routes[selected].cancel?.();
          for (const stop of subscriptions.values()) stop();
          subscriptions.clear();
          readings.clear();
          for (const binding of Object.values(bindings)) {
            binding.receive(null);
            binding.cancel();
          }
          renderChoices();
        }
      },
    };
  }

  function timersCard({ settings, presets = [settings.quickMinutes] }) {
    const { timerSummary } = window.LastraTimers;
    const view = card();
    const rows = element('ul', 'widget-timer-list');
    const empty = element('p', 'widget-timer-empty', 'No timers yet');
    const quick = presets.map((minutes) => action(`Start a ${minutes}-minute countdown`,
      () => void change({ type: 'start', label: `${minutes} min`, durationMs: minutes * 60_000 }), `+ ${minutes} min`));
    const stopwatch = action('Start a stopwatch', () => void change({ type: 'start', label: 'Stopwatch', kind: 'stopwatch' }), '+ Stopwatch');
    const controls = element('div', 'widget-actions');
    const entries = new Map();
    let current = { status: 'loading', timers: [] };
    let pending = false;
    let error = '';
    let signature;
    let readOnly = false;
    let active = false;
    let stop;
    let tick;
    view.root.classList.add('widget-timers');
    view.title.textContent = catalog.timers.name;
    controls.append(...quick, stopwatch);
    view.root.append(rows, empty, controls);

    function build() {
      entries.clear();
      rows.replaceChildren(...current.timers.map((timer) => {
        const row = element('li');
        const name = element('span', 'widget-timer-name', timer.label);
        const clock = element('span', 'widget-timer-time');
        const toggle = action('Pause', () => void change({ type: row.dataset.status === 'running' ? 'pause' : 'resume', id: timer.id }), 'Ⅱ');
        const remove = action('Remove', () => void change({ type: 'remove', id: timer.id }), '✕');
        name.title = timer.label;
        row.append(name, clock, toggle, remove);
        entries.set(timer.id, { row, clock, toggle, remove });
        return row;
      }));
    }

    function render() {
      const ready = current.status === 'ready';
      const next = JSON.stringify(current.timers.map(({ id, label }) => [id, label]));
      if (next !== signature) {
        signature = next;
        build();
      }
      const now = Date.now();
      let running = false, finished = 0;
      for (const timer of current.timers) {
        const { row, clock, toggle, remove } = entries.get(timer.id);
        const { status, state, time } = timerSummary(timer, now);
        running ||= status === 'running';
        if (status === 'complete') finished++;
        setText(clock, status === 'complete' ? state : status === 'paused' ? `${time} paused` : time);
        const disabled = readOnly || pending || !ready;
        if (toggle.disabled !== disabled) toggle.disabled = remove.disabled = disabled;
        if (row.dataset.status === status) continue;
        row.dataset.status = status;
        const label = `${status === 'running' ? 'Pause' : 'Resume'} ${timer.label}`;
        toggle.hidden = status === 'complete';
        toggle.setAttribute('aria-label', label);
        toggle.title = label;
        setText(toggle, status === 'running' ? 'Ⅱ' : '▶');
        const removal = `${status === 'complete' ? 'Dismiss' : 'Remove'} ${timer.label}`;
        remove.setAttribute('aria-label', removal);
        remove.title = removal;
      }
      rows.hidden = !entries.size;
      empty.hidden = Boolean(entries.size) || !ready;
      for (const control of [...quick, stopwatch]) control.disabled = readOnly || pending || !ready;
      const note = error || current.warning || (ready ? '' : current.status === 'loading' ? 'Reading timers…' : 'Timers unavailable');
      setText(view.source, note || catalog.timers.provider);
      view.source.title = note;
      setText(view.state, finished ? `${finished} finished` : '');
      view.state.hidden = !finished;
      if (active && running) tick ??= setInterval(updateClocks, 500);
      else if (tick) tick = void clearInterval(tick);
    }

    // A clock tick changes only the displayed time unless a countdown has just expired.
    function updateClocks() {
      const now = Date.now();
      for (const timer of current.timers) {
        if (timer.status !== 'running') continue;
        const { row, clock } = entries.get(timer.id);
        const { status, time } = timerSummary(timer, now);
        if (status !== row.dataset.status) return render();
        if (status === 'running') setText(clock, time);
      }
    }

    async function change(command) {
      if (readOnly || pending || current.status !== 'ready') return;
      pending = true;
      error = '';
      render();
      try {
        const reply = await window.lastra?.changeTimers?.(command);
        if (!reply?.ok) error = reply?.message || 'Timer control unavailable';
        return reply?.ok === true;
      } catch {
        error = 'Timer control unavailable';
      } finally {
        pending = false;
        render();
      }
    }

    render();
    return {
      root: view.root,
      async startCountdown(label, durationMs) {
        const ok = await change({ type: 'start', label, durationMs });
        return ok ? { ok: true } : { ok: false, message: error || 'Timer control unavailable' };
      },
      setReadOnly(value) { readOnly = value; render(); },
      setVisible(visible) {
        if (visible === active) return;
        active = visible;
        stop?.();
        stop = visible ? providers.timers.subscribe((state) => {
          current = state;
          render();
        }) : undefined;
        if (!visible && tick) tick = void clearInterval(tick);
      },
    };
  }

  function youtubeCard({settings}) {
    const {root,title,source}=card();
    const {t}=window.LastraI18n;
    const id='youtube-'+settings.slot;
    title.textContent='YouTube';
    const api=window.lastra;
    let version=0;
    async function open() {
      const ticket=version;
      launch.disabled=true;
      try {
        const result=await api.changeAppView({type:'provider',viewId:'web-embeds',action:'youtube',id});
        if (!result?.ok) throw Error();
      } catch {
        if (ticket===version) source.textContent=t('Could not open YouTube.');
      } finally { if (ticket===version) launch.disabled=false; }
    }
    const actions=element('div','widget-actions');
    const launch=action(t('Open YouTube player'),open,'▶');
    const setup=action(t('Web embeds'),()=>window.LastraAppViews?.open('web-embeds'),t('Web embeds'));
    actions.append(launch,setup);
    root.append(actions);
    return {root,async setVisible(visible) {
      const ticket=++version;
      if (!visible) return;
      launch.disabled=true;
      source.textContent=id;
      if (!api?.getAppViewData) return;
      try {
        const data=await api.getAppViewData('web-embeds');
        if (ticket!==version) return;
        const entry=data?.embeds?.find(item=>item.kind==='youtube' && item.id===id);
        if (entry && !data.error) {
          source.textContent=entry.name;
          launch.disabled=false;
        } else source.textContent=t('Set up in Web embeds')+' · '+id;
      } catch { if (ticket===version) source.textContent=t('Could not open YouTube.'); }
    }};
  }

  function compositionCard({ settings, icons }) {
    const { root, render, usesTelemetry } = window.LastraCompositionCard.createCompositionCard(settings.composition, icons);
    let stop;
    return {
      root,
      setVisible(visible) {
        stop?.();
        stop = visible && usesTelemetry ? providers.telemetry.subscribe(render) : undefined;
      },
    };
  }

  const renderers = { 'live-tv': window.LastraLiveTvWidget?.create, voice:window.LastraVoiceWidget?.create, ...window.LastraTouchTools?.renderers, ...window.LastraFrames?.renderers, ...window.LastraInfoWidgets?.renderers, 'system-metric': metricCard, 'now-playing': mediaCard, spotify: mediaCard, netflix: mediaCard, youtube: youtubeCard,
    'audio-fader': audioControlCard, 'audio-encoder': audioControlCard, 'virtual-dial': audioControlCard,
    composition: compositionCard, timers: timersCard,
    decision: ({ settings }) => ({ root: decisionCard(settings.options), setVisible() {} }) };
  const selections = new WeakMap();

  function createWidget(instance) {
    const render = Object.hasOwn(renderers, instance.type) ? renderers[instance.type] : null;
    if (!render) return null;
    const build = () => render({ ...instance, settings: { ...defaultSettings(instance.type), ...instance.settings } });
    const widget = instance.isolation ? window.LastraPackageWidget.create(instance,build) : build();
    const decorated = window.LastraWidgetFocus?.decorate(widget, instance, widgetTabLabel(instance)) ?? widget;
    decorated.root.dataset.widgetId = instance.id;
    return decorated;
  }

  function widgetStack(members, remembered, key) {
    const root = element('article', 'lastra-widget widget-stack');
    root.dataset.widgetStack = members[0].stackId;
    const toolbar = element('div', 'widget-stack-tabs');
    toolbar.setAttribute('role', 'group');
    toolbar.setAttribute('aria-label', 'Widget tabs');
    const title = element('strong', 'widget-stack-active');
    const number = element('span', 'widget-stack-position');
    const content = element('div', 'widget-stack-body');
    let index = Math.max(0, members.findIndex(({ id }) => id === remembered.get(key)));
    let visible = false;
    let widget;

    function place() {
      const selected = members[index];
      const label = widgetTabLabel(selected);
      title.textContent = label;
      title.title = label;
      number.textContent = `${index + 1} / ${members.length}`;
      if (widget) {
        widget.setVisible(false);
        widget.root.remove();
        widget = undefined;
      }
      if (visible) {
        widget = createWidget(selected);
        if (widget) {
          content.append(widget.root);
          widget.setVisible(true);
        }
      }
    }
    function move(offset) {
      index = (index + offset + members.length) % members.length;
      remembered.delete(key);
      remembered.set(key, members[index].id);
      while (remembered.size > 64) remembered.delete(remembered.keys().next().value);
      place();
    }
    toolbar.append(action('Previous widget tab', () => move(-1), '‹'), title, number,
      action('Next widget tab', () => move(1), '›'));
    toolbar.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      move(event.key === 'ArrowRight' ? 1 : -1);
    });
    root.append(toolbar, content);
    place();
    return {
      root,
      setVisible(value) {
        if (visible === value) return;
        visible = value;
        place();
      },
    };
  }

  const conditions = {};
  const conditionalViews = new Set();

  function setConditions(update) {
    if (Object.entries(update).every(([key, value]) => conditions[key] === value)) return;
    Object.assign(conditions, update);
    for (const refresh of conditionalViews) refresh();
  }

  function mount(container, instances, scope = '') {
    let remembered = selections.get(container);
    if (!remembered) {
      remembered = new Map();
      selections.set(container, remembered);
    }
    const groups = groupWidgetPlacements(instances);
    const conditional = instances.some(item => item.visibility);
    const mounted = new Map();
    function refresh() {
      if (destroyed) return;
      const placements = conditional ? window.LastraWidgetLayout.visiblePlacements(groups,
        { ...conditions, width: window.innerWidth, height: window.innerHeight }) : groups;
      placements.forEach((placement, index) => {
        const previous = mounted.get(index);
        const members = placement?.members ?? [];
        const key = JSON.stringify([scope, members[0]?.stackId, members.map(({ id }) => id)]);
        if (previous && previous.key !== key) {
          previous.widget.setVisible(false);
          previous.widget.root.remove();
          mounted.delete(index);
        }
        if (!members.length) return;
        const existing = mounted.get(index);
        const widget = existing?.widget ?? (members.length > 1 ? widgetStack(members, remembered, key) : createWidget(members[0]));
        if (!widget) return;
        const layout = placement.layout;
        if (layout && layout !== existing?.layout) {
          widget.root.style.gridColumn = (layout.column + 1) + ' / span ' + layout.cols;
          widget.root.style.gridRow = (layout.row + 1) + ' / span ' + layout.rows;
        }
        const entry = { widget, key, layout, shown: existing?.shown ?? false };
        mounted.set(index, entry);
        if (!existing) {
          container.append(widget.root);
          if (visible) updateEntry(entry);
        }
      });
    }
    let requested = container.isConnected && !container.closest('[hidden]');
    let visible = false;
    let destroyed = false;

    function updateEntry(entry) {
      const show = visible && (window.LastraWidgetFocus?.includes(entry.widget.root) ?? true);
      if (entry.shown === show) return;
      entry.shown = show;
      entry.widget.setVisible(show);
    }
    function updateFocus() {
      for (const entry of mounted.values()) updateEntry(entry);
    }

    function updateVisibility() {
      const next = !destroyed && requested && !document.hidden;
      if (next === visible) return;
      if (conditional) {
        if (next) {
          conditionalViews.add(refresh);
          window.addEventListener('resize', refresh);
          refresh();
        } else {
          conditionalViews.delete(refresh);
          window.removeEventListener('resize', refresh);
        }
      }
      visible = next;
      updateFocus();
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      updateVisibility();
      document.removeEventListener('lastra:widget-focus', updateFocus);
      document.removeEventListener('visibilitychange', updateVisibility);
      window.removeEventListener('pagehide', destroy);
      for (const { widget } of mounted.values()) widget.root.remove();
    }

    if (!conditional) refresh();
    document.addEventListener('lastra:widget-focus', updateFocus);
    document.addEventListener('visibilitychange', updateVisibility);
    window.addEventListener('pagehide', destroy);
    updateVisibility();
    return {
      setVisible(value) {
        requested = Boolean(value);
        updateVisibility();
      },
      destroy,
    };
  }

  window.LastraWidgets = { mount, timersCard, setConditions };
}
