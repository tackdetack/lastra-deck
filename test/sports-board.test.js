'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const { validLogo } = require('../src/renderer/sports-board');

class Node {
  constructor(tag) {
    this.tag = tag; this.children = []; this.dataset = {}; this.events = new Map(); this.attributes = {};
    this.classList = { add() {} }; this.style = { setProperty() {} };
    this.scrollHeight = 100; this.clientHeight = 100; this.scrollTop = 0;
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(key, callback) { this.events.set(key, callback); }
  fire(key) { this.events.get(key)?.({}); }
}

test('shared sports board shows logos, live score and page controls, scrolls, rotates, pauses and opens only game tokens', async () => {
  let now = 1_000_000, tick, cleared = false;
  const opened = [];
  const window = {};
  const doc = { createElement: tag => new Node(tag) };
  const root = new Node('div');
  class Clock extends Date { static now() { return now; } }
  const context = { window, Date: Clock, setInterval: cb => { tick = cb; return 1; }, clearInterval: () => { cleared = true; } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/renderer/sports-board'), 'utf8'), context);
  const board = window.LastraSportsBoard.create(doc, root, { open: async token => { opened.push(token); return true; } });
  board.draw({ settings: { mode: 'combined', autoScroll: true, scrollSpeed: 22, pageSeconds: 15, fontSize: 0 },
    games: [{ league: 'NBA', state: 'in', status: 'Q4 2:00', date: now, token: 'game',
      away: { team: 'NYK', score: '101', logo: 'https://a.espncdn.com/i/teamlogos/nba/500/ny.png' },
      home: { team: 'BOS', score: '98' } }],
    headlines: [{ league: 'NBA', title: 'Latest sports headline', token: 'news', publishedAt: now }],
    alerts: [], sources: [{ status: 'ready' }], newsSources: [{ status: 'ready' }] });
  const [header, , list] = root.children;
  assert.equal(header.children[0].attributes['aria-pressed'], 'true');
  const game = list.children[0];
  assert.equal(game.dataset.state, 'in');
  assert.equal(game.children[1].children[0].tag, 'img');
  assert.equal(game.children[1].children.at(-1).textContent, '101');
  game.fire('click');
  assert.deepEqual(opened, ['game']);
  board.setVisible(true);
  list.scrollHeight = 300;
  now += 3000; tick();
  assert.ok(list.scrollTop > 0);
  list.fire('pointerdown'); const old = list.scrollTop;
  now += 20000; tick(); assert.equal(list.scrollTop, old, 'touch pauses scrolling');
  list.fire('pointerup'); now += 7000;
  list.scrollTop = 200; tick(); now += 3000; tick();
  assert.equal(header.children[1].attributes['aria-pressed'], 'true');
  assert.equal(list.children[0].children[1].textContent, 'Latest sports headline');
  list.children[0].fire('click'); assert.deepEqual(opened, ['game', 'news']);
  header.children[0].fire('click'); assert.equal(header.children[0].attributes['aria-pressed'], 'true');
  board.setVisible(false); assert.equal(cleared, true);
  assert.equal(validLogo('https://example.org/i/teamlogos/nba/500/ny.png'), false);
});
