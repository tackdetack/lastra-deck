'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHmac, randomBytes } = require('node:crypto');
const { writeAtomic } = require('./write-atomic');
const { readJsonSettings } = require('./json-settings-file');
const { joinLink, todayEvents } = require('./calendar-agenda');
const { CLIENT_ID, createAuthorization, exchangeToken, boundedJson } = require('./outlook-oauth');

const GRAPH = 'https://graph.microsoft.com/v1.0/me/calendarView';
const MAX_TOKEN = 32_768;
const DAY = 86400000;
const REFRESH_MS = 60_000;
const validToken = token => typeof token === 'string' && token.length <= MAX_TOKEN && /^[\x21-\x7e]+$/.test(token);
const clean = value => typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) : '';

function eventTime(value) {
  if (value?.timeZone !== 'UTC' || typeof value.dateTime !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?Z?$/.test(value.dateTime)) return NaN;
  return Date.parse(value.dateTime.endsWith('Z') ? value.dateTime : value.dateTime + 'Z');
}

function normalizeEvent(value, now) {
  if (!value || value.isCancelled || value.responseStatus?.response === 'declined' ||
      typeof value.id !== 'string' || !value.id || value.id.length > 1024) return null;
  const startAt = eventTime(value.start), endAt = eventTime(value.end);
  if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt < startAt) return null;
  const lastAt = endAt === startAt ? startAt + 60000 : endAt;
  if (lastAt <= now) return null;
  const allDay = value.isAllDay === true;
  return { id: value.id, startAt, endAt, lastAt, allDay,
    title: ['private', 'confidential', 'personal'].includes(value.sensitivity) ? 'Private event' : clean(value.subject) || 'Calendar event',
    joinUrl: allDay ? null : joinLink(value.onlineMeeting?.joinUrl) };
}

function nextEvent(events, now) {
  const remaining = events.filter(event => event.lastAt > now).sort((a, b) => a.startAt - b.startAt || a.endAt - b.endAt);
  const first = remaining[0];
  return first?.allDay && first.startAt <= now
    ? remaining.find(event => !event.allDay && event.startAt < first.endAt) ?? first : first;
}

async function readEvents(fetcher, token, now, signal) {
  const url = new URL(GRAPH);
  url.search = new URLSearchParams({ startDateTime: new Date(now).toISOString(), endDateTime: new Date(now + 7 * DAY).toISOString(),
    $select: 'id,subject,start,end,isAllDay,isCancelled,responseStatus,sensitivity,onlineMeeting',
    $orderby: 'start/dateTime', $top: '100' });
  const events = [];
  let next = url.href;
  for (let page = 0; next && page < 5; page++) {
    const target = new URL(next);
    if (target.origin !== 'https://graph.microsoft.com' || target.pathname.toLowerCase() !== '/v1.0/me/calendarview' ||
        target.username || target.password || target.hash) throw Error('Invalid calendar continuation.');
    const response = await fetcher(target.href, { redirect: 'error', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', Prefer: 'outlook.timezone="UTC"' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
    if (!response.ok) {
      const error = Error('Outlook calendar is unavailable.');
      error.unauthorized = response.status === 401;
      throw error;
    }
    const body = await boundedJson(response);
    if (!Array.isArray(body.value)) throw Error('Invalid calendar response.');
    for (const row of body.value.slice(0, 100)) {
      const event = normalizeEvent(row, now);
      if (event) events.push(event);
    }
    next = typeof body['@odata.nextLink'] === 'string' ? body['@odata.nextLink'] : null;
  }
  return { events, partial: Boolean(next) };
}

class OutlookCalendar {
  /**
   * @param {string} dir
   * @param {{storage?: any, open?: (url: string) => Promise<unknown> | unknown,
   *   fetcher?: typeof fetch, oauth?: typeof createAuthorization, now?: () => number}} [options]
   */
  constructor(dir, { storage, open, fetcher = globalThis.fetch, oauth = createAuthorization, now = Date.now } = {}) {
    Object.assign(this, { storage, open, fetcher, oauth, now });
    this.file = path.join(dir, 'outlook-calendar.json');
    this.tokenFile = path.join(dir, 'outlook-calendar.token');
    this.config = readJsonSettings(this.file, { maxBytes: 4096,
      parse: data => {
        if (data.version !== 1 || !CLIENT_ID.test(data.clientId) || typeof data.enabled !== 'boolean') throw Error();
        return { clientId: data.clientId, enabled: data.enabled };
      }, fallback: () => ({ clientId: '', enabled: false }) });
    this.close();
    if (this.config.enabled) {
      const session = this.session;
      session.state = 'loading';
      session.loading = this.restore(session);
    }
  }

  selected() { return this.config.enabled; }
  close() {
    this.session?.authorization?.cancel();
    this.session?.controller.abort();
    this.session = { controller: new AbortController(), key: randomBytes(32), state: 'disconnected' };
  }
  saveConfig(clientId, enabled) {
    writeAtomic(this.file, JSON.stringify({ version: 1, clientId, enabled }) + '\n');
    this.config = { clientId, enabled };
  }
  settings() { return { clientId: this.config.clientId, enabled: this.config.enabled, status: this.session.state, message: this.session.message || '' }; }

  async restore(session) {
    try {
      if (!await this.storage?.isAsyncEncryptionAvailable() || fs.statSync(this.tokenFile).size > 196608) throw Error();
      const { result } = await this.storage.decryptStringAsync(fs.readFileSync(this.tokenFile));
      const data = JSON.parse(result);
      if (session !== this.session) return;
      if (data.clientId !== this.config.clientId || !validToken(data.refresh)) throw Error();
      session.refresh = data.refresh;
      session.state = 'connected';
    } catch {
      if (session === this.session) { session.state = 'reauthorize'; session.message = 'Reconnect your Outlook account.'; }
    }
  }

  async acceptToken(session, clientId, data) {
    if (session !== this.session) throw Error('Connection changed.');
    const refresh = data.refresh_token ?? session.refresh;
    if (data.token_type?.toLowerCase() !== 'bearer' || !validToken(data.access_token) || !validToken(refresh) ||
        !Number.isFinite(data.expires_in) || data.expires_in < 60 ||
        (typeof data.scope === 'string' && !data.scope.split(/\s+/).some(scope => /(?:^|\/)Calendars\.ReadBasic$/i.test(scope)))) throw Error('Calendar access was not granted.');
    // Do not persist access tokens; only the refresh credential, encrypted by the OS.
    if (refresh !== session.refresh) {
      if (!await this.storage?.isAsyncEncryptionAvailable() ||
          (process.platform === 'linux' && this.storage.getSelectedStorageBackend?.() === 'basic_text')) throw Error('Secure storage is unavailable.');
      const encrypted = await this.storage.encryptStringAsync(JSON.stringify({ clientId, refresh }));
      if (session !== this.session) throw Error('Connection changed.');
      writeAtomic(this.tokenFile, encrypted, { mode: 0o600 });
    }
    session.refresh = refresh;
    session.access = data.access_token;
    session.expires = this.now() + Math.min(data.expires_in, 86400) * 1000;
    session.state = 'connected';
    session.message = '';
  }

  async connect(clientId) {
    if (typeof clientId !== 'string' || !CLIENT_ID.test(clientId)) return { ok: false, message: 'Enter the Microsoft application (client) ID.' };
    if (this.session.state === 'authorizing') return { ok: false, message: 'Sign-in is already running.' };
    if (this.session.state === 'connected') return { ok: false, message: 'Disconnect the current Outlook account first.' };
    this.close();
    const session = this.session;
    session.state = 'authorizing';
    try {
      if (!await this.storage?.isAsyncEncryptionAvailable()) throw Error('Secure storage is unavailable.');
      const auth = await this.oauth(clientId);
      if (session !== this.session) { auth.cancel(); throw Error('Sign-in canceled.'); }
      session.authorization = auth;
      await this.open(auth.url);
      void (async () => {
        try {
          const result = await auth.result;
          if (session !== this.session) return;
          if (result.status !== 'received') throw Error('Sign-in did not finish. Try again.');
          const data = await exchangeToken(this.fetcher, clientId, { grant_type: 'authorization_code', code: result.code,
            redirect_uri: auth.redirect, code_verifier: auth.verifier }, session.controller.signal);
          await this.acceptToken(session, clientId, data);
          if (session !== this.session) return;
          this.saveConfig(clientId, true);
        } catch {
          if (session === this.session) { session.state = 'reauthorize'; session.message = 'Outlook sign-in failed. Check application registration and permission, then try again.'; }
        }
      })();
      return { ok: true };
    } catch {
      if (session === this.session) {
        session.authorization?.cancel();
        session.state = 'reauthorize';
        session.message = 'Could not start Outlook sign-in. Check secure storage and the default browser.';
      }
      return { ok: false, message: 'Could not start Outlook sign-in.' };
    }
  }

  disconnect() {
    this.close();
    if (this.config.clientId) this.saveConfig(this.config.clientId, false);
    fs.rmSync(this.tokenFile, { force: true });
    return { ok: true };
  }

  async access(session, force = false) {
    await session.loading;
    if (session !== this.session || !session.refresh || session.state !== 'connected') throw Error('Reconnect Outlook.');
    if (!force && session.access && this.now() < session.expires - 60000) return session.access;
    const data = await exchangeToken(this.fetcher, this.config.clientId, { grant_type: 'refresh_token', refresh_token: session.refresh }, session.controller.signal);
    await this.acceptToken(session, this.config.clientId, data);
    return session.access;
  }

  async read(session, force = false) {
    if (session !== this.session) throw Error('Connection changed.');
    if (!force && session.cache && this.now() - session.cache.at < REFRESH_MS) return session.cache;
    if (!force && session.retryAt > this.now()) throw Error('Outlook calendar temporarily unavailable.');
    if (session.inFlight) {
      await session.inFlight;
      if (!force) return session.cache;
      if (session !== this.session) throw Error('Connection changed.');
    }
    const run = async () => {
      try {
        let token = await this.access(session);
        let result;
        try { result = await readEvents(this.fetcher, token, this.now(), session.controller.signal); }
        catch (error) {
          if (!error.unauthorized) throw error;
          token = await this.access(session, true);
          result = await readEvents(this.fetcher, token, this.now(), session.controller.signal);
        }
        if (session !== this.session) throw Error('Connection changed.');
        return session.cache = { ...result, at: this.now() };
      } catch (error) {
        session.retryAt = this.now() + 30000;
        if (error.reauthorize && session === this.session) { session.state = 'reauthorize'; session.message = 'Reconnect your Outlook account.'; }
        throw error;
      }
    };
    const reading = run();
    session.inFlight = reading;
    try { return await reading; }
    finally { if (session.inFlight === reading) session.inFlight = null; }
  }

  token(session, event) {
    return createHmac('sha256', session.key).update(JSON.stringify([event.id, event.startAt, event.endAt, event.joinUrl])).digest('hex').slice(0, 32);
  }

  async snapshot() {
    const session = this.session;
    try {
      const sample = await this.read(session);
      const now = this.now();
      const event = nextEvent(sample.events, now);
      if (session !== this.session) throw Error('Connection changed.');
      const present = event => ({
        title: event.title, startAt: event.startAt, endAt: event.endAt, allDay: event.allDay,
        active: event.startAt <= now, join: event.joinUrl ? this.token(session, event) : null,
      });
      return { status: event ? 'ready' : 'empty', selected: true, partial: sample.partial, source: 'outlook',
        event: event ? present(event) : null, events: todayEvents(sample.events, now).map(present) };
    } catch {
      return { status: 'unavailable', selected: true, event: null, source: 'outlook',
        message: session.state === 'reauthorize' ? 'Reconnect Outlook in Lastra Settings.' : 'Outlook calendar is unavailable.' };
    }
  }

  async forMeeting(app) {
    const session = this.session;
    const sample = await this.read(session);
    const event = nextEvent(sample.events, this.now());
    if (!event?.joinUrl || session !== this.session) return null;
    const host = new URL(event.joinUrl).hostname;
    const provider = host === 'meet.google.com' ? 'meet' : host === 'zoom.us' || host.endsWith('.zoom.us') ? 'zoom' : 'teams';
    return app === provider ? { join: this.token(session, event), startAt: event.startAt } : null;
  }

  async join(token, guard) {
    const session = this.session;
    const sample = await this.read(session, true);
    const now = this.now();
    const next = nextEvent(sample.events, now);
    // Accept an explicit row token for today's remaining events, while
    // retaining compatibility with the Dashboard's single next event.
    const event = [...todayEvents(sample.events, now), next].find(item => item?.joinUrl && this.token(session, item) === token);
    if (!event || session !== this.session || !this.selected() || !guard())
      throw Error('The Outlook calendar changed. Read the current event again.');
    await this.open(event.joinUrl);
  }
}
module.exports = { OutlookCalendar, normalizeEvent, nextEvent, readEvents };
