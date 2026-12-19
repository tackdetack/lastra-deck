'use strict';

{
  const { DEFAULT_CHOICES } = typeof module === 'object' ? require('./decisions') : window.LastraDecisions;
  const MAX_WIDGETS = 12;
  const BAR_GRID = Object.freeze({ cols: 6, rows: 1 });
  const SIDEBAR_GRID = Object.freeze({ cols: 4, rows: 2 });
  const SIDEBAR_WIDGET_TYPES = Object.freeze(['spotify', 'now-playing', 'next-event', 'weather', 'forecast',
    'world-clock', 'market-watch', 'sports-scores', 'world-news', 'air-quality', 'system-metric', 'feed-list', 'json-value', 'audio-fader']);
  const VIEW_GRID = Object.freeze({ cols: 4, rows: 4 });
  const mediaFields = {
    appearance: { label: 'Appearance', value: 'compact', choices: { compact: 'Compact', expanded: 'Expanded' } },
  };
  const audioFields = {
    device: { label: 'Device', value: 'output', choices: { output: 'Speakers', microphone: 'Microphone' } },
    defaultLevel: { label: 'Reset level (%)', value: 50, min: 0, max: 100 },
    modePicker: { label: 'Control mode', value: 'off', optional: true, choices: { off: 'Audio only', on: 'Quick selector' } },
  };
  const sourceSlot = { label: 'Source slot', value: 1, min: 1, max: 12 };
  const zones = Object.fromEntries((Intl.supportedValuesOf?.('timeZone') ?? []).map(zone => [zone, zone.replaceAll('_', ' ')]));
  const information = (name, provider, description, requirement, fields = {}) =>
    ({ name, provider, description, requirement, size: { cols: 2, rows: 1 }, fields, information: true });
  const locationHelp = 'Choose a location in Settings → Feeds.';
  const frameFit = {label:'Image sizing',value:'fill',choices:{fill:'Fill',fit:'Fit'}};
  const catalog = {
    'touch-layer': {
      name:'Touch modifier',provider:'Deck keys',description:'Hold the modifier and tap a page key to run its alternate action.',
      requirement:'Assign long presses or double taps to keys on this page.',size:{cols:1,rows:1},
      fields:{gesture:{label:'Alternate gesture',value:'hold',choices:{hold:'Long press',double:'Double tap'}}},
    },
    'quick-wheel': {
      name:'Radial quick menu',provider:'Deck keys',description:'Pick among six available commands on the current page.',
      requirement:'Tap to open or drag towards a command.',size:{cols:1,rows:1},
      fields:{start:{label:'First available key',value:1,min:1,max:64}},
    },
    'held-key': {
      name:'Held key',provider:'Windows',description:'Hold a key until you lift your finger.',
      requirement:'Sends input to the foreground app for up to 30 seconds.',size:{cols:1,rows:1},
      fields:{key:{label:'Key',value:'F13',choices:Object.fromEntries([
        ...Array.from({length:12},(_,i) => 'F' + (i + 13)),
        'Space','ArrowLeft','ArrowUp','ArrowRight','ArrowDown',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      ].map(name => [name,name]))}},
    },
    trackpad: {
      name:'Trackpad',provider:'Windows',description:'Move, click, drag and scroll on the main display.',
      requirement:'Use a separate primary display. Hold a button while dragging on the pad.',size:{cols:3,rows:2},
      fields:{speed:{label:'Pointer speed (%)',value:150,min:25,max:500}},
    },
    'multi-pad': {
      name:'Multitouch pad',provider:'Touch',description:'Test simultaneous faders and a two-axis touch pad.',
      requirement:'Local preview of normalized input. No device is controlled.',size:{cols:3,rows:1},fields:{},
    },
    'media-frame': {
      name:'Media frame',provider:'Local files',description:'Display a picture, an animated GIF, a silent video or a folder of pictures.',
      requirement:'Edit widget sources and choose a local media slot.',size:{cols:2,rows:1},
      fields:{slot:sourceSlot,fit:frameFit,interval:{label:'Slide interval (seconds)',value:30,min:5,max:3600}},
    },
    'camera-snapshot': {
      name:'Camera snapshot',provider:'Camera',description:'Request a still image and keep it until you leave the view.',
      requirement:'Edit widget sources and choose a camera slot.',size:{cols:2,rows:1},
      fields:{slot:sourceSlot,fit:frameFit},
    },
    simhub: information('Race telemetry', 'SimHub', 'Gear, RPM, lap delta, fuel and flags on the local PC.',
      'Enable the optional Lastra telemetry plugin in SimHub.', {
        detail: { label: 'Readings', value: 'all', choices: { all: 'All readings', engine: 'Gear and RPM', stint: 'Delta and fuel', flags: 'Race flags' } },
      }),
    weather: information('Weather', 'Feeds', 'Current temperature and conditions.', locationHelp),
    forecast: information('Forecast', 'Feeds', 'Daily lows, highs and conditions. Open-Meteo includes three days.', locationHelp,
      { days: { label: 'Days', value: 3, min: 1, max: 3 } }),
    'market-watch': information('Stock watchlist', 'Market quotes', 'Watch prices and daily percentage moves in your saved watchlist.',
      'Add stocks in Settings → Market data.', { count: { label: 'Stocks', value: 8, min: 1, max: 24 },
        order: { label: 'Sort', value: 'watchlist', choices: { watchlist: 'Watchlist order', name: 'Name A to Z', symbol: 'Ticker A to Z', gainers: 'Biggest gainers', losers: 'Biggest losers' } } }),
    'sports-scores': information('Sports scores', 'World Monitor', 'Show live scores, schedules and sports news for selected leagues and teams.',
      'Enable sports and choose leagues in Settings → World Monitor.', { count: { label: 'Games', value: 5, min: 1, max: 60 } }),
    'world-news': information('World news', 'World Monitor', 'Show headlines from your configured news sources.',
      'Enable news and choose RSS feeds in Settings → World Monitor.', { count: { label: 'Headlines', value: 5, min: 1, max: 12 } }),
    'live-tv': {
      name: 'Live TV', provider: 'World Monitor channels',
      description: 'Play a configured live news channel directly on a deck page.',
      requirement: 'Configure channels in Settings → World Monitor. Use a larger tile for video playback.',
      size: { cols: 3, rows: 2 },
      fields: { playback: { label: 'Playback', value: 'manual', choices: { manual: 'Tap to play', auto: 'Play when visible (muted)' } } },
    },
    'world-clock': information('World clock', 'System clock', 'Time and date in another city.', 'Choose a time zone.', {
      zone: { label: 'Time zone', value: 'local', choices: { local: 'Local', UTC: 'UTC', ...zones } },
      format: { label: 'Clock', value: '24', choices: { 12: '12 hours', 24: '24 hours' } },
    }),
    'next-event': information('Next event', 'Dashboard calendar', "Today's remaining appointments, countdowns and one-touch join.", 'Connect Outlook or choose a local calendar in Settings → Dashboard.',
      { detail: { label: 'Event detail', value: 'time', choices: { time: 'Time only', title: 'Time and title' } } }),
    'air-quality': information('Air quality', 'CAMS via Open-Meteo', 'Modelled air quality at your weather location.',
      'Choose Open-Meteo in Settings → Feeds. This tile sends the same coordinates to its air quality service.',
      { scale: { label: 'Index', value: 'eu', choices: { eu: 'European AQI', us: 'US AQI' } } }),
    'feed-list': information('Feed headlines', 'RSS / Atom', 'Articles, episodes and releases. Tap to open the original.',
      'Edit widget sources and select an RSS slot.', { slot: sourceSlot, count: { label: 'Headlines', value: 3, min: 1, max: 5 } }),
    'json-value': information('JSON value', 'HTTPS', 'A formatted field from a configured endpoint.',
      'Edit widget sources and select a JSON slot.', { slot: sourceSlot }),
    'now-playing': {
      name: 'Now Playing',
      provider: 'Windows media sessions',
      description: 'Show the current track and control supported players.',
      requirement: 'A Windows app or browser that exposes media controls.',
      size: { cols: 2, rows: 1 },
      fields: mediaFields,
    },
    spotify: {
      name: 'Spotify',
      provider: 'Spotify desktop via Windows media',
      description: 'Show the Spotify track and use available desktop player controls.',
      requirement: 'Spotify desktop must publish a Windows media session.',
      size: { cols: 2, rows: 1 },
      fields: mediaFields,
    },
    voice: {
      name:'Voice navigation',provider:'Windows Speech Recognition',
      description:'Hold to speak a view, page command or key number.',
      requirement:'Install a matching Windows desktop speech recognizer. The microphone stays off until you hold the control.',
      size:{cols:2,rows:1},fields:{language:{label:'Speech language',value:'en',choices:{en:'English',it:'Italian'}}},
    },
    youtube: {
      name: 'YouTube',
      provider: 'YouTube embedded player',
      description: 'Open a video, live stream or playlist with YouTube playback controls.',
      requirement: 'Add a YouTube entry named youtube-1 to youtube-24 in Web embeds.',
      size: { cols: 2, rows: 1 },
      fields: { slot: { label: 'YouTube slot', value: 1, min: 1, max: 24 } },
    },
    netflix: {
      name: 'Netflix companion',
      provider: 'Identified Netflix sessions via Windows media',
      description: 'Open saved Netflix titles and control a compatible Netflix Windows session.',
      requirement: 'Playback stays in the Netflix Windows app or your browser.',
      size: { cols: 2, rows: 1 },
      fields: mediaFields,
    },
    'system-metric': {
      name: 'System metric',
      provider: 'Lastra telemetry',
      description: 'Show a current reading or a short history.',
      requirement: 'Device-specific readings require a connected LibreHardwareMonitor source.',
      size: { cols: 1, rows: 1 },
      fields: {
        metric: {
          label: 'Reading',
          value: 'cpu',
          choices: { cpu: 'CPU load', ram: 'RAM usage', gpu: 'GPU load', cpuTemp: 'CPU temperature', gpuTemp: 'GPU temperature' },
        },
        shape: { label: 'Display', value: 'stat', choices: {
          stat: 'Stat', gauge: 'Gauge', graph: 'Graph', mean30: 'Average · 30 s', peak30: 'Peak · 30 s',
          low30: 'Minimum · 30 s', change30: 'Mean change · 30 s vs previous 30 s',
        } },
      },
    },
    'audio-fader': {
      name: 'Audio fader',
      provider: 'Windows audio',
      description: 'Adjust a speaker or microphone level and reset it to a preset value.',
      requirement: 'An available Windows audio endpoint.',
      size: { cols: 2, rows: 1 },
      fields: {
        ...audioFields,
        orientation: { label: 'Orientation', value: 'horizontal', choices: { horizontal: 'Horizontal', vertical: 'Vertical' } },
      },
    },
    timers: {
      name: 'Timers',
      provider: 'Lastra timers',
      description: 'Follow countdowns and stopwatches, pause or dismiss them, and start a new one.',
      requirement: 'Start a timer from this widget or from a key with a Timer action.',
      size: { cols: 2, rows: 1 },
      fields: {
        quickMinutes: { label: 'Quick countdown (minutes)', value: 5, min: 1, max: 180 },
      },
    },
    decision: {
      name: 'Quick decision',
      provider: 'Lastra',
      description: 'Flip a coin, roll a six-sided die, or pick from a list.',
      requirement: 'Set the list for the Pick button in the widget editor.',
      size: { cols: 1, rows: 1 },
      fields: { options: { label: 'Pick options', value: DEFAULT_CHOICES } },
    },
    composition: {
      name: 'Composition',
      provider: 'Text, icons and telemetry',
      description: 'Arrange text, icons, gauges and graphs in a single tile.',
      requirement: 'Sensor parts depend on their selected readings.',
      size: { cols: 2, rows: 2 },
      fields: {},
    },
    'audio-encoder': {
      name: 'Audio encoder',
      provider: 'Windows audio',
      description: 'Step the current speaker or microphone level up or down and switch to fine adjustment.',
      requirement: 'An available Windows audio endpoint.',
      size: { cols: 2, rows: 1 },
      fields: {
        ...audioFields,
        step: { label: 'Step (%)', value: 5, min: 2, max: 20 },
      },
    },
    'virtual-dial': {
      name: 'Virtual dial',
      provider: 'Windows audio and verified control modes',
      description: 'Turn the inner ring for fine steps or the outer ring for faster steps. Tap to reset.',
      requirement: 'A readable Windows audio endpoint or a verified control mode.',
      size: { cols: 2, rows: 2 },
      fields: { ...audioFields, step: { label: 'Fast step (%)', value: 5, min: 2, max: 20 } },
    },
  };

  function defaultSettings(type) {
    return Object.fromEntries(Object.entries(catalog[type].fields).map(([key, option]) => [key, option.value]));
  }

  function fits(layout, grid) {
    if (!layout || typeof layout !== 'object' || Array.isArray(layout)) return false;
    const { column, row, cols, rows } = layout;
    return [column, row, cols, rows].every(Number.isInteger)
      && column >= 0 && row >= 0 && cols > 0 && rows > 0
      && column + cols <= grid.cols && row + rows <= grid.rows;
  }

  function cells(layout, columns) {
    const indices = [];
    for (let y = layout.row; y < layout.row + layout.rows; y++) {
      for (let x = layout.column; x < layout.column + layout.cols; x++) indices.push(y * columns + x);
    }
    return indices;
  }

  function keyLayout(key, index, grid) {
    return { column: index % grid.cols, row: Math.floor(index / grid.cols),
      cols: key?.span?.cols ?? 1, rows: key?.span?.rows ?? 1 };
  }

  function occupiedCells(grid, keys = [], widgets = []) {
    const occupied = new Set();
    keys.forEach((key, index) => {
      if (!key) return;
      const placement = keyLayout(key, index, grid);
      if (fits(placement, grid)) for (const cell of cells(placement, grid.cols)) occupied.add(cell);
    });
    for (const widget of widgets) {
      if (!fits(widget.layout, grid)) continue;
      for (const index of cells(widget.layout, grid.cols)) occupied.add(index);
    }
    return occupied;
  }

  function remapKeys(keys, before, after) {
    const mapped = [];
    const occupied = new Set();
    for (const [index, key] of keys.entries()) {
      if (!key) continue;
      const placement = keyLayout(key, index, before);
      if (!canPlace(placement, after, occupied)) return null;
      mapped[placement.row * after.cols + placement.column] = key;
      for (const cell of cells(placement, after.cols)) occupied.add(cell);
    }
    return Array.from(mapped, (key) => key ?? null);
  }

  function canPlace(layout, grid, occupied) {
    return fits(layout, grid) && cells(layout, grid.cols).every((index) => !occupied.has(index));
  }

  function findPosition(grid, occupied, size) {
    for (let row = 0; row + size.rows <= grid.rows; row++) {
      for (let column = 0; column + size.cols <= grid.cols; column++) {
        const layout = { column, row, ...size };
        if (canPlace(layout, grid, occupied)) return layout;
      }
    }
    return null;
  }

  function sameWidgetLayout(left, right) {
    return left && right && left.column === right.column && left.row === right.row
      && left.cols === right.cols && left.rows === right.rows;
  }

  const visibilityRules = {
    app: 'Foreground app', alerts: 'Unacknowledged alerts', services: 'Service readings available',
    outage: 'Service outage', timers: 'Active production timers', gaming: 'Gaming activity',
    readonly: 'View-only mode', portrait: 'Portrait display', landscape: 'Landscape display', width: 'Minimum window width',
  };

  function normalizeVisibility(rule) {
    const { when, collapse = false, value } = rule ?? {};
    if (!rule || typeof when !== 'string' || !Object.hasOwn(visibilityRules, when) || typeof collapse !== 'boolean' ||
        Object.keys(rule).some(key => !['when','collapse','value'].includes(key))) throw Error('Invalid visibility condition');
    if (when === 'app') {
      if (typeof value !== 'string' || !/^\P{Cc}{1,96}$/u.test(value.trim())) throw Error('Enter the foreground app name');
      return { when, collapse, value: value.trim() };
    }
    if (when === 'width') {
      if (!Number.isInteger(value) || value < 1 || value > 16384) throw Error('Choose a width from 1 to 16384 pixels');
      return { when, collapse, value };
    }
    if (value !== undefined) throw Error('Unexpected condition value');
    return { when, collapse };
  }

  function widgetMatches(rule, state) {
    if (!rule) return true;
    const { when, value } = rule;
    const badge = state.badges?.[when === 'outage' ? 'services' : when];
    switch (when) {
      case 'app': return state.app?.toLowerCase() === value.toLowerCase();
      case 'services': return badge?.status === 'ready';
      case 'outage':
      case 'alerts':
      case 'timers': return badge?.status === 'ready' && badge.count > 0;
      case 'gaming': return state.activity === 'gaming';
      case 'readonly': return state.viewOnly === true;
      case 'portrait': return state.height > state.width;
      case 'landscape': return state.width >= state.height;
      case 'width': return state.width >= value;
      default: return false;
    }
  }

  // Reuse only slots released by other widgets. Keys, blank cells and larger spans stay put.
  function visiblePlacements(groups, state) {
    const result = Array(groups.length).fill(null);
    const free = [];
    const sequence = groups.map((group, index) => ({ ...group, index }));
    sequence.sort((a,b) => (a.layout?.row ?? 0) - (b.layout?.row ?? 0) || (a.layout?.column ?? 0) - (b.layout?.column ?? 0));
    for (const { index, layout, members } of sequence) {
      const shown = members.filter(item => widgetMatches(item.visibility, state));
      if (!shown.length) {
        if (layout && members.every(item => item.visibility?.collapse)) free.push(layout);
        continue;
      }
      const slot = layout ? free.findIndex(previous => previous.cols === layout.cols && previous.rows === layout.rows) : -1;
      const position = slot < 0 ? layout : free.splice(slot, 1)[0];
      if (slot >= 0) free.push(layout);
      result[index] = { layout: position, members: shown };
    }
    return result;
  }

  function groupWidgetPlacements(widgets) {
    const placements = [];
    const stacks = new Map();
    for (const widget of widgets) {
      let group = widget.stackId && stacks.get(widget.stackId);
      if (!group) {
        group = { layout: widget.layout, members: [] };
        placements.push(group);
        if (widget.stackId) stacks.set(widget.stackId, group);
      }
      group.members.push(widget);
    }
    return placements;
  }

  function widgetTabLabel(widget) {
    if (widget.tabLabel) return widget.tabLabel;
    if (widget.type === 'composition') return widget.settings?.composition?.name ?? catalog.composition.name;
    if (widget.type === 'system-metric') {
      return catalog['system-metric'].fields.metric.choices[widget.settings?.metric] ?? catalog['system-metric'].name;
    }
    return catalog[widget.type].name;
  }

  function pruneWidgetStacks(widgets) {
    const singletons = new Set(groupWidgetPlacements(widgets).filter(({ members }) => members.length === 1)
      .map(({ members }) => members[0].stackId).filter(Boolean));
    return widgets.map((widget) => {
      if (!singletons.has(widget.stackId)) return widget;
      const { stackId, ...single } = widget;
      return single;
    });
  }

  function placeWidget(widgets, widget, target, createId = () => crypto.randomUUID()) {
    const previous = widgets.find(({ id }) => id === widget.id);
    const stackId = target ? target.stackId ?? createId() : undefined;
    const next = { ...widget };
    if (target) {
      next.stackId = stackId;
      next.layout = { ...target.layout };
    } else delete next.stackId;
    const moveToEnd = target && previous?.stackId !== stackId;
    const placed = widgets.flatMap((entry) => {
      if (entry.id === next.id) return moveToEnd ? [] : [next];
      if (entry.id === target?.id && !entry.stackId) return [{ ...entry, stackId }];
      return [entry];
    });
    if (!previous || moveToEnd) placed.push(next);
    return pruneWidgetStacks(placed);
  }

  function projectPage(grid, slots, widgets, columns) {
    const origins = new Map(groupWidgetPlacements(widgets).map((group) => [
      group.layout.row * grid.cols + group.layout.column, group,
    ]));
    const reserved = occupiedCells(grid, slots, widgets);
    const keys = [];
    const cards = [];
    const occupied = new Set();
    let cursor = 0;
    let rows = 1;

    for (let index = 0; index < slots.length; index++) {
      const card = origins.get(index);
      if (!card && !slots[index] && reserved.has(index)) continue;
      const original = card?.layout ?? keyLayout(slots[index], index, grid);
      let layout;
      if (columns === grid.cols) {
        layout = original;
      } else {
        const cols = Math.min(columns, original.cols);
        const height = original.rows;
        do {
          layout = { column: cursor % columns, row: Math.floor(cursor / columns), cols, rows: height };
          cursor++;
        } while (layout.column + cols > columns || cells(layout, columns).some((cell) => occupied.has(cell)));
        cells(layout, columns).forEach((cell) => occupied.add(cell));
      }
      rows = Math.max(rows, layout.row + layout.rows);
      if (card) cards.push(...card.members.map((widget) => ({ ...widget, layout })));
      else keys.push({ index, layout });
    }
    return { rows, keys, widgets: cards };
  }

  const api = { MAX_WIDGETS, BAR_GRID, SIDEBAR_GRID, SIDEBAR_WIDGET_TYPES, VIEW_GRID, catalog, defaultSettings, fits, cells, keyLayout,
    occupiedCells, remapKeys, canPlace, findPosition, projectPage, sameWidgetLayout, groupWidgetPlacements, widgetTabLabel,
    placeWidget, pruneWidgetStacks, visibilityRules, normalizeVisibility, widgetMatches, visiblePlacements };
  if (typeof module === 'object') module.exports = api;
  else window.LastraWidgetLayout = api;
}
