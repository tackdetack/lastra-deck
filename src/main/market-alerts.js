'use strict';

const SOURCE = 'Market thresholds';
const idFor = ({ symbol, direction, price }) => 'market:' + symbol + ':' + direction + ':' + price;

function normalizeMarketAlerts(value = []) {
  if (!Array.isArray(value) || value.length > 24) throw Error('Use up to 24 market alert thresholds.');
  const used = new Set();
  return value.map(item => {
    const symbol = typeof item?.symbol === 'string' ? item.symbol.trim().toUpperCase() : '';
    const direction = item?.direction;
    const price = item?.price;
    if (!/^[A-Z0-9.]{1,16}$/.test(symbol) || !['above', 'below'].includes(direction) || !Number.isFinite(price) || price <= 0 || price > 1e12) {
      throw Error('Use SYMBOL | above or below | positive price.');
    }
    const rule = { symbol, direction, price };
    const id = idFor(rule);
    if (used.has(id)) throw Error('Remove duplicate market alerts.');
    used.add(id);
    return rule;
  });
}

class MarketAlerts {
  constructor(inbox, { now = Date.now } = {}) {
    this.inbox = inbox;
    this.now = now;
    this.last = new Map();
  }

  observe(rules, snapshot) {
    const quotes = snapshot?.quotes;
    const at = snapshot?.updatedAt?.quotes;
    const eligible = rules.filter(rule => quotes?.symbols?.includes(rule.symbol));
    const ids = eligible.map(idFor);
    this.inbox.retireMissing(SOURCE, ids);
    for (const id of this.last.keys()) if (!ids.includes(id)) this.last.delete(id);
    if (!Number.isFinite(at) || this.now() - at > 120000 || at > this.now()) return;
    for (const rule of eligible) {
      const id = idFor(rule);
      const row = quotes.rows?.find(item => item.symbol === rule.symbol);
      if (!row || row.error || !Number.isFinite(row.price) || this.last.get(id) === at) continue;
      this.last.set(id, at);
      const active = rule.direction === 'above' ? row.price >= rule.price : row.price <= rule.price;
      const currency = row.currency ? ' ' + row.currency : '';
      this.inbox.update({ id, name: rule.symbol + ' ' + rule.direction + ' ' + rule.price, source: SOURCE,
        viewId: undefined, targetId: undefined }, active ? 'active' : 'recovered',
      (active ? 'Threshold reached: ' : 'Threshold no longer met: ') + rule.price + currency);
    }
  }
}

module.exports = { MarketAlerts, normalizeMarketAlerts };
