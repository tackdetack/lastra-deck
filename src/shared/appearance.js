'use strict';

{
  const THEMES = Object.freeze({ system: 'System', light: 'Light', dark: 'Dark',
    midnight: 'Midnight', forest: 'Forest', ember: 'Ember',
    graphite: 'Graphite', ocean: 'Ocean', plum: 'Plum', sand: 'Sand',
    'minimal-dark': 'Minimal dark', 'minimal-light': 'Minimal light',
    'contrast-dark': 'Contrast dark', 'contrast-light': 'Contrast light' });
  // Themes that are plain on purpose. They keep outline keys on a flat background whatever the deck look says.
  const CONTRAST_THEMES = Object.freeze(['contrast-dark', 'contrast-light']);
  const PLAIN_THEMES = Object.freeze(['minimal-dark', 'minimal-light', ...CONTRAST_THEMES]);
  const plainLook = ({ theme, highContrast }) => highContrast === true || PLAIN_THEMES.includes(theme);
  const KEY_STYLES = Object.freeze({ outline: 'Outline', tinted: 'Tinted', solid: 'Solid', glass: 'Glass' });
  const BACKDROPS = Object.freeze({ plain: 'Plain', glow: 'Glow', aurora: 'Aurora', grid: 'Dot grid' });
  const KEY_SHAPES = Object.freeze({ square: 'Square', rounded: 'Rounded', soft: 'Soft' });
  const ICON_WEIGHTS = Object.freeze({ thin: 'Thin', regular: 'Regular', bold: 'Bold' });
  // Choices that set the look of the deck. Each one maps to a data attribute read by look.css.
  const LOOK_CHOICES = Object.freeze({ keyStyle: KEY_STYLES, backdrop: BACKDROPS, keyShape: KEY_SHAPES, iconWeight: ICON_WEIGHTS });
  // Ready-made combinations of the four look choices. A quick look leaves the theme and accent alone.
  const LOOK_PRESETS = Object.freeze({
    classic: { name: 'Classic', keyStyle: 'outline', backdrop: 'plain', keyShape: 'rounded', iconWeight: 'regular' },
    glow: { name: 'Soft glow', keyStyle: 'tinted', backdrop: 'glow', keyShape: 'rounded', iconWeight: 'regular' },
    glass: { name: 'Glass', keyStyle: 'glass', backdrop: 'aurora', keyShape: 'soft', iconWeight: 'regular' },
    bold: { name: 'Bold tiles', keyStyle: 'solid', backdrop: 'plain', keyShape: 'rounded', iconWeight: 'bold' },
    blueprint: { name: 'Blueprint', keyStyle: 'outline', backdrop: 'grid', keyShape: 'square', iconWeight: 'thin' },
  });
  const ACCENT_PRESETS = Object.freeze(['#4db6ac', '#5b9df9', '#a78bfa', '#f472b6', '#fb7185', '#fb923c', '#facc15', '#4ade80']);
  const TEXT_SCALES = Object.freeze([100, 115, 125]);
  const IDLE_SCREEN_TIMES = Object.freeze({ 0: 'Off', 60: '1 minute', 180: '3 minutes', 300: '5 minutes', 600: '10 minutes' });
  const CLOCK_FORMATS = Object.freeze({ locale: 'Profile locale', '12': '12-hour (AM/PM)', '24': '24-hour' });
  const DIM_LEVELS = Object.freeze({ 35: '35%', 55: '55%', 80: '80%', 100: 'Off' });
  const TELEMETRY_READOUTS = Object.freeze({ cpuReadout: 'CPU', ramReadout: 'RAM', gpuReadout: 'GPU' });
  const READOUT_FORMATS = Object.freeze({ number: 'Number', gauge: 'Gauge' });
  // Which measure leads the CPU and GPU readings: the gauge and the large number follow it, the other one sits beside the label.
  const TELEMETRY_MAIN = Object.freeze({ cpuMain: 'CPU', gpuMain: 'GPU' });
  const MAIN_READINGS = Object.freeze({ load: 'Load', temperature: 'Temperature' });
  // Where a reading turns from normal to elevated and to high: load in percent, temperature in °C.
  const TELEMETRY_LEVELS = Object.freeze({ load: Object.freeze([60, 85]), temperature: Object.freeze([70, 85]) });

  /**
   * @param {'load' | 'temperature'} kind
   * @param {number} value Percent for a load, °C for a temperature.
   * @returns {'normal' | 'elevated' | 'high' | ''}
   */
  function telemetryLevel(kind, value) {
    const limits = TELEMETRY_LEVELS[kind];
    if (!limits || typeof value !== 'number' || !Number.isFinite(value)) return '';
    return value >= limits[1] ? 'high' : value >= limits[0] ? 'elevated' : 'normal';
  }
  const DEFAULT_APPEARANCE = Object.freeze({
    showPercentSigns: true,
    cpuReadout: 'number',
    ramReadout: 'number',
    gpuReadout: 'number',
    cpuMain: 'load',
    gpuMain: 'load',
    showClockSeconds: false,
    clockFormat: 'locale',
    powerSaver: false,
    gamePowerSaver: false,
    cursorReturn: false,
    gamePowerApps: '',
    theme: 'system',
    accent: '',
    keyStyle: 'tinted',
    backdrop: 'glow',
    keyShape: 'rounded',
    iconWeight: 'regular',
    hideKeyLabels: false,
    highContrast: false,
    textScale: 100,
    largeKeys: false,
    idleScreenSeconds: 0,
    screenDim: 100,
  });

  function validAppearanceSetting(setting, value) {
    if (setting === 'gamePowerApps') {
      if (typeof value !== 'string' || value.length > 512 || /[\u0000-\u001f]/.test(value)) return false;
      return !value.trim() || value.split(',').every(item => /^!?[^!<>:"/\\|?*,]+\.exe$/i.test(item.trim()));
    }
    if (setting === 'theme') return typeof value === 'string' && Object.hasOwn(THEMES, value);
    if (setting === 'accent') return typeof value === 'string' && (value === '' || /^#[0-9a-f]{6}$/i.test(value));
    if (Object.hasOwn(LOOK_CHOICES, setting)) return typeof value === 'string' && Object.hasOwn(LOOK_CHOICES[setting], value);
    if (setting === 'clockFormat') return typeof value === 'string' && Object.hasOwn(CLOCK_FORMATS, value);
    if (setting === 'textScale') return TEXT_SCALES.includes(value);
    if (setting === 'idleScreenSeconds') return Number.isInteger(value) && Object.hasOwn(IDLE_SCREEN_TIMES, value);
    if (setting === 'screenDim') return Number.isInteger(value) && Object.hasOwn(DIM_LEVELS, value);
    if (Object.hasOwn(TELEMETRY_READOUTS, setting)) return typeof value === 'string' && Object.hasOwn(READOUT_FORMATS, value);
    if (Object.hasOwn(TELEMETRY_MAIN, setting)) return typeof value === 'string' && Object.hasOwn(MAIN_READINGS, value);
    return Object.hasOwn(DEFAULT_APPEARANCE, setting) && typeof value === 'boolean';
  }

  /** @returns {Intl.DateTimeFormatOptions} */
  function clockTimeOptions(format, seconds = false) {
    const hourCycle = format === '12' ? 'h12' : format === '24' ? 'h23' : undefined;
    return { hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined, hourCycle };
  }

  function normalizeAppearance(value) {
    return Object.fromEntries(Object.entries(DEFAULT_APPEARANCE).map(([key, fallback]) =>
      [key, validAppearanceSetting(key, value?.[key]) ? value[key] : fallback]));
  }

  function applyAppearance(root, settings) {
    const { theme, accent, highContrast, textScale, screenDim, keyStyle, backdrop, keyShape, iconWeight, hideKeyLabels } = normalizeAppearance(settings);
    root.dataset.theme = theme;
    root.dataset.plainLook = String(plainLook({ theme, highContrast }));
    root.dataset.keyStyle = keyStyle;
    root.dataset.backdrop = backdrop;
    root.dataset.keyShape = keyShape;
    root.dataset.iconWeight = iconWeight;
    root.dataset.keyLabels = hideKeyLabels ? 'hidden' : 'shown';
    root.dataset.highContrast = String(highContrast || CONTRAST_THEMES.includes(theme));
    root.dataset.textScale = String(textScale);
    root.dataset.screenDim = String(screenDim);
    root.dataset.powerSaver = String(settings?.powerSaver === true);
    root.dataset.gamePowerActive = String(settings?.gamePowerActive === true);
    if (accent) {
      root.dataset.accent = 'custom';
      root.style.setProperty('--custom-accent', accent);
    } else {
      delete root.dataset.accent;
      root.style.removeProperty('--custom-accent');
    }
  }

  const api = { THEMES, PLAIN_THEMES, plainLook, KEY_STYLES, BACKDROPS, KEY_SHAPES, ICON_WEIGHTS, LOOK_CHOICES, LOOK_PRESETS, ACCENT_PRESETS, TEXT_SCALES, IDLE_SCREEN_TIMES, CLOCK_FORMATS, DIM_LEVELS, TELEMETRY_READOUTS, READOUT_FORMATS,
    clockTimeOptions, TELEMETRY_MAIN, MAIN_READINGS, TELEMETRY_LEVELS, telemetryLevel, DEFAULT_APPEARANCE, validAppearanceSetting, normalizeAppearance, applyAppearance };
  if (typeof module === 'object') module.exports = api;
  else window.LastraAppearance = api;
}
