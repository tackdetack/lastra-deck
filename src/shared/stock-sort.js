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

  const api = { normalizeStockSort, stockRows };
  if (typeof module === 'object') module.exports = api;
  else window.LastraStockSort = api;
}
