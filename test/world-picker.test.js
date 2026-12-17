'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const stockSort = require('../src/shared/stock-sort');
const { create } = require('../src/renderer/world-picker');

// Minimal DOM fixture for event dispatch and list persistence. The picker
// doesn't call focus() for pointer input, even when the deck cannot focus.
class Node {
  constructor(doc) { this.ownerDocument = doc; this.children = []; this.isConnected = true; this.attrs = new Map(); this.events = new Map(); this.hidden = false; this.disabled = false; this.offsetTop = 0; this.offsetHeight = 52; this.clientHeight = 160; this.focused = false; this.dataset = {}; this.scrollTop = 0; }
  querySelector() { return this.children[0]; }
  setAttribute(name, value) { this.attrs.set(name, value); }
  getAttribute(name) { return this.attrs.get(name); }
  hasAttribute(name) { return this.attrs.has(name); }
  append(...nodes) { this.children.push(...nodes); }
  getBoundingClientRect() { return { x: 10, y: 20, width: 500, height: 200 }; }
  querySelectorAll() { return []; }
  addEventListener(name, listener) { const group = this.events.get(name) ?? []; group.push(listener); this.events.set(name, group); }
  removeEventListener(name, listener) { this.events.set(name, (this.events.get(name) ?? []).filter(item => item !== listener)); }
  fire(name, event = {}) { for (const listener of this.events.get(name) ?? []) listener({ target: this, preventDefault() {}, ...event }); }
  contains(node) { return node === this || this.children.some(child => child.contains(node)); }
  replaceChildren(...nodes) { this.children = nodes; for (const [index, node] of nodes.entries()) node.offsetTop = 52 * index; }
  focus() { this.focused = true; }
}
function fixture() {
  const doc = new Node();
  doc.createElement = () => new Node(doc);
  const trigger = doc.createElement('button'), menu = doc.createElement('div');
  trigger.setAttribute('aria-label', 'Choose');
  trigger.replaceChildren(doc.createElement('span'));
  menu.hidden = true;
  const values = [], opened = [];
  const picker = create(trigger, menu, { onSelect: value => values.push(value), onOpenChange: value => opened.push(value) });
  return { doc, trigger, menu, values, opened, picker };
}
const options = [{ label: 'Watchlist order', value: 'watchlist' }, { label: 'Biggest gainers', value: 'gainers' }, { label: 'Biggest losers', value: 'losers' }];

test('touch picker opens and selects inside the deck without focusing the window', () => {
  const { trigger, menu, picker, values, opened } = fixture();
  picker.setOptions(options, 'watchlist');
  trigger.fire('click');
  assert.equal(menu.hidden, false);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(menu.children[0].getAttribute('aria-selected'), 'true');
  assert.equal(menu.children.some(node => node.focused), false);
  menu.children[1].fire('click');
  assert.deepEqual(values, ['gainers']);
  assert.deepEqual(opened, [true, false]);
  assert.equal(menu.hidden, true);
  picker.setOptions(options, 'gainers');
  assert.equal(trigger.children[0].textContent, 'Biggest gainers');
  assert.equal(menu.children[1].getAttribute('aria-selected'), 'true');
});

test('picker stays open across unchanged data refreshes, dismisses outside, and never dispatches disabled options', () => {
  const { doc, trigger, menu, picker, values, opened } = fixture();
  picker.setOptions(options, 'losers');
  trigger.fire('click');
  const previous = menu.children[2];
  picker.setOptions(options, 'losers');
  assert.equal(menu.children[2], previous);
  assert.equal(menu.hidden, false);
  doc.fire('pointerdown', { target: previous });
  assert.equal(menu.hidden, false);
  doc.fire('pointerdown', { target: doc });
  assert.equal(menu.hidden, true);
  trigger.fire('click');
  picker.setDisabled(true);
  assert.equal(menu.hidden, true);
  previous.fire('click');
  trigger.fire('click');
  assert.equal(menu.hidden, true);
  assert.deepEqual(values, []);
  assert.deepEqual(opened, [true, false, true, false]);
});

test('picker opens with keyboard, navigates options and dismisses using Escape', () => {
  const { doc, trigger, menu, picker } = fixture();
  picker.setOptions(options, 'watchlist');
  trigger.fire('keydown', { key: 'ArrowDown' });
  assert.equal(menu.children[0].focused, true);
  menu.fire('keydown', { key: 'End', target: menu.children[0] });
  assert.equal(menu.children[2].focused, true);
  doc.fire('keydown', { key: 'Escape' });
  assert.equal(menu.hidden, true);
  assert.equal(trigger.focused, true);
});

test('World Monitor uses the touch pickers to reorder stocks and switch channels while keeping playback', async () => {
  const doc = new Node();
  doc.createElement = () => new Node(doc);
  const nodes = new Map();
  const byId = id => {
    if (!nodes.has(id)) {
      const node = doc.createElement('div');
      if (id.endsWith('-options') || id === 'world-monitor-panel') node.hidden = true;
      if (id === 'world-stocks-sort' || id === 'world-video-channel') node.replaceChildren(doc.createElement('span'));
      nodes.set(id, node);
    }
    return nodes.get(id);
  };
  doc.getElementById = byId;
  doc.querySelector = () => null;
  doc.createElementNS = () => new Node(doc);
  const calls = [], searchCalls = [], newsCalls = [], storage = new Map();
  let onVideoState;
  const data = { boards: { stocks: true, video: true, news: true, scores: false },
    stocks: { symbols: ['Z', 'A'], labels: { Z: 'Zulu', A: 'Alpha' }, rows: [{ symbol: 'Z', change: -1, trend: { kind: 'session', prices: [4, 3] } }, { symbol: 'A', change: 3 }] },
    news: [{ label: 'BBC', status: 'ready' }, { label: 'Reuters', status: 'ready' }],
    headlines: [{ title: 'Latest -Reuters', token: 'two' }, { title: 'Earlier -BBC', token: 'one' }],
    video: { channels: ['Bloomberg', 'Other News'], selected: 0, autoplay: false } };
  const api = {
    readWorldMonitor: async () => data,
    openStockSearch: async symbol => { searchCalls.push(symbol); return true; },
    openWorldNews: async token => { newsCalls.push(token); return true; },
    onWorldMonitorChanged() {}, onWorldVideoState: cb => { onVideoState = cb; },
    worldVideo: async (action, value) => {
      calls.push([action, value]);
      if (action === 'select') return { ...data.video, selected: value };
      return true;
    },
  };
  const win = { lastra: api, LastraStockSort: stockSort, LastraWorldPicker: { create },
    LastraDeckViews: { paused: false, setPanel: (node, open) => { node.hidden = !open; } }, addEventListener() {} };
  class Observer { observe() {} }
  const context = {
    window: win, document: doc, ResizeObserver: Observer, MutationObserver: Observer,
    setInterval: () => 1, clearInterval() {}, setTimeout() {},
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/renderer/world-monitor'), 'utf8'), context);
  win.LastraWorldMonitor.setOpen(true);
  await new Promise(resolve => setImmediate(resolve));
  const order = () => byId('world-stocks').children.map(node => node.children[0].children[0].textContent);
  assert.deepEqual(order(), ['Z', 'A']);
  const stock = byId('world-stocks').children[0];
  assert.equal(stock.children[1].dataset.direction, 'down');
  assert.match(stock.children[1].children[0].children[0].getAttribute('points'), /^2\.00,4\.00 98\.00,28\.00$/);
  stock.children[0].children[0].fire('click');
  assert.deepEqual(searchCalls, ['Z']);
  const headlines = byId('world-news').children;
  assert.deepEqual(headlines.map(node => node.textContent), ['Latest -Reuters', 'Earlier -BBC']);
  headlines[0].fire('click');
  assert.deepEqual(newsCalls, ['two']);
  byId('world-stocks-sort').fire('click');
  const sortMenu = byId('world-stocks-sort-options');
  assert.equal(sortMenu.hidden, false);
  sortMenu.children[3].fire('click');
  assert.deepEqual(order(), ['A', 'Z']);
  assert.equal(storage.get('lastra.world-monitor.stock-sort'), 'gainers');
  assert.equal(byId('world-stocks-sort').children[0].textContent, 'Biggest gainers');

  onVideoState({ active: true });
  byId('world-video-channel').fire('click');
  const channelMenu = byId('world-video-channel-options');
  assert.equal(channelMenu.hidden, false);
  assert.deepEqual(calls.at(-1), ['picker', true]);
  channelMenu.children[1].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(channelMenu.hidden, true);
  assert.equal(byId('world-video-channel').children[0].textContent, 'Other News');
  assert.deepEqual(calls.map(call => call[0]), ['picker', 'picker', 'stop', 'select', 'start']);
  assert.deepEqual(calls[3], ['select', 1]);
  assert.equal(byId('world-video-channel').disabled, false);
  win.LastraWorldMonitor.setOpen(false);
});

test('Live TV page widget reads configured channels, plays inline, hides the native view for its menu, and stops when hidden', async () => {
  const doc = new Node();
  doc.createElement = () => new Node(doc);
  doc.body = doc.createElement('body');
  const stage = doc.createElement('div');
  doc.getElementById = () => stage;
  doc.querySelectorAll = () => [];
  const calls = [];
  const videoListeners = new Set(), changedListeners = new Set();
  const subscribe = listeners => callback => { listeners.add(callback); return () => listeners.delete(callback); };
  let selected = 0;
  const api = {
    worldVideo: async (action, request) => {
      calls.push({ action, ...request });
      if (action === 'widget-read' || action === 'widget-select') {
        if (action === 'widget-select') selected = request.value;
        return { channels: ['Bloomberg Television', 'News 2'], selected };
      }
      if (action === 'widget-start') for (const callback of videoListeners) callback({ active: true, widgetToken: request.token });
      return true;
    },
    onWorldVideoState: subscribe(videoListeners), onWorldMonitorChanged: subscribe(changedListeners),
  };
  const element = (tag, className, text) => {
    const node = doc.createElement(tag); node.className = className; node.textContent = text ?? ''; return node;
  };
  const button = (text, click, options) => {
    const node = element('button', options.className, text); node.disabled = options.disabled ?? false;
    if (options.label) node.setAttribute('aria-label', options.label);
    if (click) node.addEventListener('click', click);
    return node;
  };
  class Observer { observe() {} disconnect() {} }
  const win = { lastra: api, LastraWorldPicker: { create }, LastraDom: { element, button }, addEventListener() {}, removeEventListener() {} };
  const context = { window: win, document: doc, ResizeObserver: Observer, MutationObserver: Observer,
    crypto: require('node:crypto').webcrypto, setTimeout, clearTimeout };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/renderer/live-tv-widget'), 'utf8'), context);
  const widget = win.LastraLiveTvWidget.create({ id: 'tv', settings: { playback: 'manual' } });
  widget.setVisible(true);
  await new Promise(resolve => setImmediate(resolve));
  const [header, , controls] = widget.root.children;
  const [trigger, menu] = header.children[0].children;
  const play = controls.children[0];
  assert.equal(trigger.children[0].textContent, 'Bloomberg Television');
  assert.equal(play.disabled, false);
  trigger.fire('click');
  assert.equal(menu.hidden, false);
  menu.children[1].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(trigger.children[0].textContent, 'News 2');
  assert.equal(calls.find(call => call.action === 'widget-select').value, 1);
  play.fire('click');
  await new Promise(resolve => setImmediate(resolve));
  const start = calls.find(call => call.action === 'widget-start');
  assert.deepEqual([start.value.width, start.value.height], [500, 200]);
  assert.equal(play.textContent, 'Stop');
  trigger.fire('click');
  assert.equal(calls.at(-1).action, 'widget-picker');
  assert.equal(calls.at(-1).value, true);
  trigger.fire('click');
  assert.equal(calls.at(-1).value, false);
  widget.setVisible(false);
  assert.equal(calls.at(-1).action, 'widget-stop');
  assert.equal(calls.at(-1).token, start.token);
  assert.equal(videoListeners.size, 0);
  assert.equal(changedListeners.size, 0);
});
