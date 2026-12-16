'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const { tempDir } = require('./helpers/temp-dir');
const { OutlookCalendar, normalizeEvent, nextEvent, readEvents } = require('../src/main/outlook-calendar');
const { createAuthorization, SCOPE } = require('../src/main/outlook-oauth');
const { DashboardAgenda } = require('../src/main/dashboard-agenda');
const CLIENT = '01234567-89ab-4cde-8123-456789abcdef';
const NOW = Date.parse('2030-01-02T15:00:00Z');
const link = 'https://teams.microsoft.com/meet/123456789?p=secret';
const when = at => ({ dateTime: new Date(at).toISOString().slice(0, -1), timeZone: 'UTC' });
const fixture = (changes = {}) => ({ id: 'meeting', subject: 'Planning', start: when(NOW + 600000),
  end: when(NOW + 2400000), isAllDay: false, responseStatus: { response: 'accepted' },
  onlineMeeting: { joinUrl: link }, ...changes });
const storage = {
  isAsyncEncryptionAvailable: async () => true,
  encryptStringAsync: async text => Buffer.from('sealed-' + Buffer.from(text).toString('base64')),
  decryptStringAsync: async bytes => ({ result: Buffer.from(bytes.toString().slice(7), 'base64').toString() }),
};
const token = (refresh = 'refresh-one') => Response.json({ token_type: 'Bearer', access_token: 'test-access',
  refresh_token: refresh, scope: SCOPE, expires_in: 3600 });

test('Outlook normalizes UTC times, filters declined and canceled meetings, and hides private titles', () => {
  const event = normalizeEvent(fixture(), NOW);
  assert.deepEqual([event.title, event.startAt, event.joinUrl], ['Planning', NOW + 600000, link]);
  for (const row of [fixture({ isCancelled: true }), fixture({ responseStatus: { response: 'declined' } }),
    fixture({ end: when(NOW - 1) }), fixture({ start: { timeZone: 'PST', dateTime: '2030-01-02T15:00:00' } })])
    assert.equal(normalizeEvent(row, NOW), null);
  assert.equal(normalizeEvent(fixture({ sensitivity: 'private' }), NOW).title, 'Private event');
  assert.equal(normalizeEvent(fixture({ onlineMeeting: { joinUrl: 'https://teams.microsoft.com.evil.test/meet/1' } }), NOW).joinUrl, null);
  const allDay = normalizeEvent(fixture({ id: 'all-day', isAllDay: true, start: when(NOW - 3600000), end: when(NOW + 86400000) }), NOW);
  assert.equal(allDay.joinUrl, null);
  assert.equal(nextEvent([allDay, event], NOW), event);
  assert.equal(nextEvent([allDay, event], NOW + 2400000), allDay);
});

test('Graph reads only the fixed calendar endpoint and rejects off-origin continuations', async () => {
  const calls = [];
  const sample = await readEvents(async (url, options) => {
    calls.push(new URL(url));
    assert.equal(options.headers.Authorization, 'Bearer test-access');
    assert.equal(options.headers.Prefer, 'outlook.timezone="UTC"');
    assert.equal(options.redirect, 'error');
    return Response.json(calls.length === 1
      ? { value: [fixture({ isCancelled: true })], '@odata.nextLink': 'https://graph.microsoft.com/v1.0/me/calendarView?$skip=100' }
      : { value: [fixture()] });
  }, 'test-access', NOW, new AbortController().signal);
  assert.equal(calls[0].searchParams.get('startDateTime'), new Date(NOW).toISOString());
  assert.equal(calls[0].searchParams.get('endDateTime'), new Date(NOW + 7 * 86400000).toISOString());
  assert.equal(sample.events.length, 1);
  assert.equal(sample.partial, false);
  await assert.rejects(readEvents(async () => Response.json({ value: [], '@odata.nextLink': 'https://evil.test/v1.0/me/calendarView' }),
    'test-access', NOW, new AbortController().signal), /continuation/);
});

test('OAuth loopback requires the correct state and uses the calendar-only PKCE scope', async t => {
  const auth = await createAuthorization(CLIENT, { timeout: 5000 });
  t.after(auth.cancel);
  const url = new URL(auth.url);
  assert.equal(url.hostname, 'login.microsoftonline.com');
  assert.equal(url.searchParams.get('scope'), SCOPE);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.match(auth.redirect, /^http:\/\/localhost:\d+\/$/);
  const target = new URL(auth.redirect);
  const call = state => fetch(target.href + '?code=example&state=' + state);
  assert.equal((await call('wrong')).status, 400);
  assert.equal((await call(url.searchParams.get('state'))).status, 200);
  assert.deepEqual(await auth.result, { status: 'received', code: 'example' });
});

test('Outlook sign-in persists only an encrypted refresh token and selects the next event for existing agenda consumers', async t => {
  const dir = tempDir(t);
  const opened = [], grants = [];
  let rows = [fixture()], time = NOW, graphReads = 0;
  const opts = { storage, now: () => time, open: async url => opened.push(url),
    oauth: async () => ({ url: 'https://login.microsoftonline.com/', redirect: 'http://localhost:43210/', verifier: 'verifier',
      result: Promise.resolve({ status: 'received', code: 'code' }), cancel() {} }),
    fetcher: async (url, options) => {
      if (String(url).includes('/token')) {
        grants.push(new URLSearchParams(options.body).get('grant_type'));
        return token(grants.length === 1 ? 'refresh-one' : 'refresh-two');
      }
      graphReads++;
      return Response.json({ value: rows });
    } };
  const outlook = new OutlookCalendar(dir, opts);
  t.after(() => outlook.close());
  assert.equal(outlook.selected(), false);
  assert.equal((await outlook.connect('bad')).ok, false);
  assert.equal((await outlook.connect(CLIENT)).ok, true);
  for (let i = 0; i < 30 && !outlook.selected(); i++) await delay(5);
  assert.equal(outlook.selected(), true);
  assert.equal(outlook.settings().status, 'connected');
  assert.equal(grants[0], 'authorization_code');
  const credential = path.join(dir, 'outlook-calendar.token');
  assert.ok(fs.readFileSync(credential).toString().startsWith('sealed-'));
  assert.equal(fs.readFileSync(credential).includes('test-access'), false);
  assert.equal(JSON.stringify(outlook.settings()).includes('refresh-one'), false);

  const agenda = new DashboardAgenda(path.join(dir, 'dashboard-agenda.json'), { outlook });
  const snapshot = await agenda.snapshot();
  assert.equal(snapshot.source, 'outlook');
  assert.equal(snapshot.event.title, 'Planning');
  assert.ok(snapshot.event.join);
  assert.equal(JSON.stringify(snapshot).includes(link), false);
  assert.equal((await agenda.forMeeting('teams')).join, snapshot.event.join);
  assert.equal(graphReads, 1, 'visible polling shares the cached response');
  assert.equal((await agenda.request({ type: 'join', token: snapshot.event.join }, () => false)).ok, false);
  assert.equal((await agenda.request({ type: 'join', token: snapshot.event.join }, () => true)).ok, true);
  assert.equal(opened.at(-1), link);

  rows = [fixture({ onlineMeeting: { joinUrl: 'https://teams.microsoft.com/meet/987654321' } })];
  assert.equal((await agenda.request({ type: 'join', token: snapshot.event.join }, () => true)).ok, false);
  assert.equal(opened.at(-1), link, 'the stale join target was not opened');

  time += 61_000;
  const resumed = new OutlookCalendar(dir, opts);
  t.after(() => resumed.close());
  assert.equal((await resumed.snapshot()).event.title, 'Planning');
  assert.ok(grants.includes('refresh_token'));
  assert.equal(resumed.disconnect().ok, true);
  assert.equal(fs.existsSync(credential), false);
  assert.equal(resumed.selected(), false);
  const local = new DashboardAgenda(path.join(dir, 'dashboard-agenda.json'), { outlook: resumed });
  assert.equal((await local.snapshot()).status, 'setup');
});

test('Outlook daily agenda preserves active events, joins individual rows, and removes finished events', async t => {
  const dir = tempDir(t);
  const now = new Date(2030, 0, 2, 12).getTime();
  let time = now, graphReads = 0;
  const opened = [];
  const row = (id, start, end, changes = {}) => fixture({
    id, subject: id, start: when(now + start * 60000), end: when(now + end * 60000),
    onlineMeeting: { joinUrl: 'https://teams.microsoft.com/meet/' + (123456789 + start + 60) }, ...changes,
  });
  let rows = [
    row('Later', 60, 90), row('Finished', -60, -15), row('Active', -10, 10),
    row('All day', -720, 720, { isAllDay: true }), row('Next', 20, 40),
    row('Tomorrow', 24 * 60, 24 * 60 + 30), row('Cancelled', 10, 20, { isCancelled: true }),
  ];
  const outlook = new OutlookCalendar(dir, {
    storage, now: () => time, open: async url => opened.push(url),
    oauth: async () => ({ url: 'https://login.microsoftonline.com/', redirect: 'http://localhost:43210/', verifier: 'verifier',
      result: Promise.resolve({ status: 'received', code: 'code' }), cancel() {} }),
    fetcher: async url => {
      if (String(url).includes('/token')) return token();
      graphReads++;
      return Response.json({ value: rows });
    },
  });
  t.after(() => outlook.close());
  await outlook.connect(CLIENT);
  for (let i = 0; i < 30 && !outlook.selected(); i++) await delay(5);
  const agenda = new DashboardAgenda(path.join(dir, 'dashboard-agenda.json'), { outlook });
  const first = await agenda.snapshot();
  assert.deepEqual(first.events.map(item => item.title), ['Active', 'Next', 'Later', 'All day']);
  assert.deepEqual(first.events.map(item => item.active), [true, false, false, true]);
  assert.equal(first.events[3].join, null);
  assert.equal(first.event.title, 'Active');
  assert.equal(JSON.stringify(first).includes('https://'), false);
  assert.equal((await agenda.request({ type: 'join', token: first.events[2].join }, () => true)).ok, true);
  assert.equal(opened.at(-1), rows[0].onlineMeeting.joinUrl);
  rows = rows.map(item => item.id === 'Later' ? { ...item, onlineMeeting: { joinUrl: 'https://teams.microsoft.com/meet/887654321' } } : item);
  assert.equal((await agenda.request({ type: 'join', token: first.events[2].join }, () => true)).ok, false);
  time = now + 10 * 60000;
  const later = await agenda.snapshot();
  assert.deepEqual(later.events.map(item => item.title), ['Next', 'Later', 'All day']);
  assert.equal((await agenda.request({ type: 'join', token: first.events[0].join }, () => true)).ok, false);
  time = now + 20 * 60000 - 1;
  const before = await agenda.snapshot();
  const reads = graphReads;
  assert.equal(before.events[0].active, false);
  time += 1;
  assert.equal((await agenda.snapshot()).events[0].active, true);
  assert.equal(graphReads, reads, 'meeting state updates even within the Graph cache lifetime');
  time = new Date(2030, 0, 3, 0).getTime();
  assert.deepEqual((await agenda.snapshot()).events.map(item => item.title), ['Tomorrow']);
});
