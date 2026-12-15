// @ts-check
'use strict';

const { readJsonSettings, writeJsonSettings } = require('./json-settings-file');
const { DEFAULT_APPEARANCE, THEMES, TEXT_SCALES, CLOCK_FORMATS, DIM_LEVELS, TELEMETRY_READOUTS, READOUT_FORMATS, TELEMETRY_MAIN, MAIN_READINGS,
  normalizeAppearance, validAppearanceSetting } = require('../shared/appearance');

function read(file, log) {
  return readJsonSettings(file, {
    maxBytes: 4_096,
    parse(data) {
      if (data?.version !== 1) throw new Error('Unsupported settings version');
      return normalizeAppearance(data);
    },
    fallback: () => ({ ...DEFAULT_APPEARANCE }),
    onError: () => log('Deck appearance settings unavailable. Using defaults.'),
  });
}

class DeckAppearance {
  constructor(file, log = () => {}) {
    this.file = file;
    this.current = read(file, log);
  }

  set(setting, value) {
    if (!validAppearanceSetting(setting, value)) {
      throw new Error('Invalid Deck appearance setting');
    }
    if (this.current[setting] === value) return this.current;
    return this.update({[setting]:value});
  }

  update(patch) {
    for (const [setting,value] of Object.entries(patch)) {
      if (!validAppearanceSetting(setting,value)) throw Error('Invalid Deck appearance setting');
    }
    const next = { ...this.current, ...patch };
    writeJsonSettings(this.file, { version: 1, ...next }, { failure: 'Could not save Deck appearance settings.' });
    this.current = next;
    return this.current;
  }
}

function appearanceMenu(current, set) {
  const checkbox = (setting, label) => ({ label, type: 'checkbox', checked: current[setting],
    click: ({ checked }) => set(setting, checked) });
  const radios = (setting, values) => values.map(([value, name]) => ({
    label: name, type: 'radio', checked: current[setting] === value, click: () => set(setting, value),
  }));
  const choices = (setting, label, values) => ({ label, submenu: radios(setting, values) });
  // Each metric picks Number or Gauge and, for CPU and GPU, whether load or temperature leads.
  const telemetry = Object.entries(TELEMETRY_READOUTS).map(([setting, label]) => {
    const main = setting.replace(/Readout$/, 'Main');
    const submenu = radios(setting, Object.entries(READOUT_FORMATS));
    if (Object.hasOwn(TELEMETRY_MAIN, main)) submenu.push({ type: 'separator' }, ...radios(main, Object.entries(MAIN_READINGS)));
    return { label, submenu };
  });
  return [
    choices('theme', 'Theme', Object.entries(THEMES)),
    checkbox('highContrast', 'High contrast'),
    choices('textScale', 'Text size', TEXT_SCALES.map((size) => [size, `${size}%`])),
    checkbox('largeKeys', 'Large Deck Keys'),
    choices('screenDim', 'Night dimming', [100, 80, 55, 35].map((value) => [value, DIM_LEVELS[value]])),
    { type: 'separator' },
    { label: 'PC telemetry', submenu: telemetry },
    checkbox('showPercentSigns', 'Show percent signs'),
    choices('clockFormat', 'Clock format', Object.entries(CLOCK_FORMATS)),
    checkbox('showClockSeconds', 'Show clock seconds'),
  ];
}

module.exports = { DeckAppearance, DEFAULT_APPEARANCE, appearanceMenu };
