'use strict';

const crypto = require('node:crypto');
const http = require('node:http');

const LOGIN = 'https://login.microsoftonline.com/common/oauth2/v2.0';
const SCOPE = 'https://graph.microsoft.com/Calendars.ReadBasic offline_access';
const CLIENT_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function boundedJson(response, max = 2 * 1024 * 1024) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > max) throw Error('Microsoft response too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function createAuthorization(clientId, { port = 0, timeout = 180_000 } = {}) {
  if (!CLIENT_ID.test(clientId)) throw Error('Invalid Outlook application ID.');
  const state = crypto.randomBytes(32).toString('base64url');
  const verifier = crypto.randomBytes(48).toString('base64url');
  let redirect, settle, timer, settled = false;
  const result = new Promise(resolve => { settle = resolve; });
  function finish(value) {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    server.close();
    settle(value);
  }
  function reply(res, status, message) {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'", 'Referrer-Policy': 'no-referrer', Connection: 'close' });
    res.end(message);
  }
  const server = http.createServer({ requestTimeout: 5000, headersTimeout: 5000 }, (req, res) => {
    if (!redirect || req.headers.host !== redirect.host || req.method !== 'GET' ||
        typeof req.url !== 'string' || !/^\/(?![/\\])/.test(req.url) || req.url.length > 8192)
      return reply(res, 400, 'Invalid sign-in callback.');
    const url = new URL(redirect.origin + req.url);
    if (url.pathname !== '/') return reply(res, 404, 'Callback unavailable.');
    const got = Buffer.from(url.searchParams.get('state') || '');
    const expected = Buffer.from(state);
    if (settled || url.searchParams.getAll('state').length !== 1 || got.length !== expected.length ||
        !crypto.timingSafeEqual(got, expected)) return reply(res, 400, 'Invalid sign-in callback.');
    const codes = url.searchParams.getAll('code'), errors = url.searchParams.getAll('error');
    if (errors.length === 1 && !codes.length) {
      reply(res, 200, 'Sign-in was not completed. Return to Lastra.');
      return finish({ status: 'denied' });
    }
    if (codes.length !== 1 || errors.length || !/^[\x21-\x7e]{1,7000}$/.test(codes[0]))
      return reply(res, 400, 'Invalid sign-in callback.');
    reply(res, 200, 'Microsoft sign-in callback received. Return to Lastra to check the connection.');
    finish({ status: 'received', code: codes[0] });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port, exclusive: true }, resolve);
  });
  server.unref();
  redirect = new URL('http://localhost:' + server.address().port + '/');
  timer = setTimeout(() => finish({ status: 'expired' }), timeout);
  timer.unref();
  const url = new URL(LOGIN + '/authorize');
  url.search = new URLSearchParams({ client_id: clientId, response_type: 'code', response_mode: 'query',
    redirect_uri: redirect.href, scope: SCOPE, prompt: 'select_account', state,
    code_challenge_method: 'S256', code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url') });
  return { url: url.href, redirect: redirect.href, verifier, result, cancel: () => finish({ status: 'canceled' }) };
}

async function exchangeToken(fetcher, clientId, fields, signal) {
  const response = await fetcher(LOGIN + '/token', { method: 'POST', redirect: 'error', cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, scope: SCOPE, ...fields }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
  const data = await boundedJson(response, 128 * 1024);
  if (!response.ok) {
    const error = Error('Microsoft sign-in could not be completed.');
    error.reauthorize = ['invalid_grant', 'interaction_required', 'consent_required'].includes(data?.error);
    throw error;
  }
  return data;
}

module.exports = { CLIENT_ID, SCOPE, createAuthorization, exchangeToken, boundedJson };
