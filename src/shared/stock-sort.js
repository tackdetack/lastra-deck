'use strict';

{
  const modes = ['watchlist', 'name', 'symbol', 'gainers', 'losers'];
  const normalizeStockSort = mode => modes.includes(mode) ? mode : 'watchlist';
  const alphabetic = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

  function stockRows(data, mode) {
    const quotes = new Map((data.rows ?? []).map(row => [row.symbol, row]));
    const rows = (data.symbols ?? []).map(symbol => {
      const quote = quotes.get(symbol);
      return { ...quote, symbol, name: data.labels?.[symbol] || quote?.name || symbol };
    });
    switch (normalizeStockSort(mode)) {
      case 'name': return rows.sort((a, b) => alphabetic(a.name, b.name));
      case 'symbol': return rows.sort((a, b) => alphabetic(a.symbol, b.symbol));
      case 'gainers':
      case 'losers':
        return rows.sort((a, b) => {
          const validA = !a.error && Number.isFinite(a.change), validB = !b.error && Number.isFinite(b.change);
          if (!validA || !validB) return Number(validB) - Number(validA);
          return mode === 'gainers' ? b.change - a.change : a.change - b.change;
        });
      default: return rows;
    }
  }

  function stockSearchUrl(symbol, configured) {
    if (typeof symbol !== 'string' || !/^[A-Z0-9.]{1,16}$/.test(symbol) || !Array.isArray(configured) || !configured.includes(symbol)) return null;
    return 'https://www.google.com/search?q=' + encodeURIComponent(symbol.replace(/\.US$/, '') + ' stock');
  }

  function stockSparkline(trend) {
    if (!['session', 'sampled'].includes(trend?.kind) || !Array.isArray(trend.prices)) return null;
    const prices = trend.prices.filter(value => Number.isFinite(value) && value > 0).slice(-96);
    if (prices.length < 2) return null;
    const min = Math.min(...prices), max = Math.max(...prices);
    const points = prices.map((price, index) => {
      const x = 2 + 96 * index / (prices.length - 1);
      const y = max === min ? 16 : 28 - 24 * ((price - min) / (max - min));
      return x.toFixed(2) + ',' + y.toFixed(2);
    }).join(' ');
    const direction = prices.at(-1) > prices[0] ? 'up' : prices.at(-1) < prices[0] ? 'down' : 'flat';
    return { points, direction, label: trend.kind === 'session' ? 'Latest trading session' : 'Recent quote readings (up to 24h)' };
  }

  function stockSparklineNode(doc, trend) {
    const chart = stockSparkline(trend);
    const node = doc.createElement('span');
    node.className = 'stock-sparkline';
    node.title = chart?.label ?? 'Not enough price history yet';
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', chart ? chart.label + ': ' + chart.direction : node.title);
    if (!chart) { node.textContent = '···'; return node; }
    node.dataset.direction = chart.direction;
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 32');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const line = doc.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    line.setAttribute('points', chart.points);
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '2');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('stroke-linejoin', 'round');
    line.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(line);
    node.append(svg);
    return node;
  }

  const api = { normalizeStockSort, stockRows, stockSearchUrl, stockSparkline, stockSparklineNode };
  if (typeof module === 'object') module.exports = api;
  else window.LastraStockSort = api;
}
