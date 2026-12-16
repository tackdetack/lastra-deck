'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { catalog, createDashboard } = require('../src/shared/command-dashboards');
const { validateProfile } = require('../src/main/profile');
const { ActivityProfiles, knownActivity } = require('../src/main/activity-profiles');
const { tempDir } = require('./helpers/temp-dir');
const { iconExists } = require('../src/main/icons');

test('dashboard templates are independent fixed-grid layouts that validate and can coexist without replacing pages', () => {
  const pages = catalog.map((item, index) => createDashboard(item.id, 'page-' + index));
  const profile = validateProfile({ version: 2, grid: { cols: 8, rows: 3 }, pages });
  assert.equal(profile.pages.length, catalog.length);
  for (const page of profile.pages) {
    assert.equal(page.fixedGrid, true);
    for (const key of page.keys.filter(Boolean)) assert(iconExists(key.icon), key.icon);
  }
  assert.deepEqual(profile.pages.find(page => page.name === 'Markets').widgets.map(widget => widget.type), ['market-watch','sports-scores','world-news']);
  pages[0].widgets[0].settings.detail = 'time';
  assert.equal(createDashboard('work', 'new').widgets[0].settings.detail, 'title');
});

test('additional activities load as independent profile files and preserve a customized Main', t => {
  const directory = tempDir(t);
  const activity = new ActivityProfiles({ directory, stockDirectory: path.resolve(__dirname, '../profiles') });
  t.after(() => activity.current?.store.close());
  const main = activity.activate('main').store;
  const original = fs.readFileSync(main.file, 'utf8');
  for (const id of ['focus','markets','music','development','presentation','personal']) {
    assert.equal(knownActivity(id), true);
    const { store, warning } = activity.activate(id);
    assert.equal(warning, null);
    assert.equal(store.current.pages[0].fixedGrid, true);
    assert(fs.existsSync(path.join(directory, 'profile-' + id + '.json')));
  }
  assert.equal(fs.readFileSync(main.file, 'utf8'), original);
});
