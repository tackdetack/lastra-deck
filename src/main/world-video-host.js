'use strict';

const { allowedNavigation, allowsEmbedding } = require('./web-embed-config');
const { createRequestBudget } = require('./web-embed-host');
const { isPrivateHost } = require('./private-host');

function videoBounds(bounds, area) {
  if (!bounds || !area || !['x','y','width','height'].every(key => Number.isFinite(bounds[key]))) return null;
  const x = Math.ceil(bounds.x), y = Math.ceil(bounds.y);
  const width = Math.floor(Math.min(bounds.width, area.width - x));
  const height = Math.floor(Math.min(bounds.height, area.height - y));
  return x >= 0 && y >= 0 && width >= 160 && height >= 90 ? { x, y, width, height } : null;
}

class WorldVideoHost {
  constructor({ WebContentsView, session, getOwner, onState = () => {} }) {
    this.WebContentsView = WebContentsView;
    this.session = session;
    this.getOwner = getOwner;
    this.onState = onState;
    this.suspended = false;
    this.pickerOpen = false;
    this.current = null;
  }

  getPartition() {
    if (this.partition) return this.partition;
    const partition = this.session.fromPartition('lastra-world-video', { cache: false });
    partition.setPermissionCheckHandler(() => false);
    partition.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    partition.setDevicePermissionHandler(() => false);
    partition.setDisplayMediaRequestHandler((_request, callback) => callback(null));
    partition.on('will-download', event => event.preventDefault());
    partition.webRequest.onBeforeRequest((details, callback) => {
      const current = this.current;
      let allowed = false;
      if (current && (!(details.webContentsId > 0) || details.webContentsId === current.view.webContents.id)) {
        try {
          const url = new URL(details.url);
          allowed = ['blob:', 'data:'].includes(url.protocol) ||
            (['https:', 'wss:'].includes(url.protocol) && !isPrivateHost(url.hostname) && current.budget.allow());
        } catch { /* Deny malformed addresses. */ }
      }
      callback({ cancel: !allowed });
    });
    partition.webRequest.onHeadersReceived((details, callback) =>
      callback({ cancel: details.resourceType === 'mainFrame' && !allowsEmbedding(details.responseHeaders) }));
    this.partition = partition;
    return partition;
  }

  async open(entry, bounds) {
    if (this.suspended) throw Error('Live video is not available right now.');
    const owner = this.getOwner();
    if (!owner || owner.isDestroyed() || !owner.isVisible() || owner.isMinimized()) throw Error('Deck unavailable.');
    const rect = videoBounds(bounds, owner.getContentBounds());
    if (!rect) throw Error('The video tile is too small.');
    this.stop(false);
    const view = new this.WebContentsView({ webPreferences: { session: this.getPartition(), sandbox: true,
      contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, nodeIntegrationInWorker: false,
      webviewTag: false, safeDialogs: true, spellcheck: false } });
    const remote = view.webContents;
    const current = { owner, view, budget: createRequestBudget(), entry };
    this.current = current;
    const close = () => this.stop();
    current.close = close;
    for (const event of ['hide', 'minimize', 'closed']) owner.on(event, close);
    remote.setWindowOpenHandler(() => ({ action: 'deny' }));
    const guard = event => {
      if (event.isMainFrame !== false && !allowedNavigation(entry.url, event.url)) event.preventDefault();
    };
    remote.on('will-navigate', guard);
    remote.on('will-redirect', guard);
    remote.on('will-attach-webview', event => event.preventDefault());
    remote.on('render-process-gone', () => {
      if (current === this.current) this.stop(true, 'Video could not load. Open the official stream in your browser.');
    });
    view.setVisible(!this.pickerOpen);
    owner.contentView.addChildView(view);
    view.setBounds(rect);
    this.onState({ active: true, status: 'Loading video…' });
    try {
      await remote.loadURL(entry.url, { httpReferrer: 'https://lastra.deck/' });
      if (this.current === current) this.onState({ active: true, status: '' });
      return this.current === current;
    } catch {
      if (this.current === current) this.stop(true, 'Video could not load. Open the official stream in your browser.');
      return false;
    }
  }

  layout(bounds) {
    const current = this.current;
    if (!current || current.owner.isDestroyed()) return false;
    const rect = videoBounds(bounds, current.owner.getContentBounds());
    if (!rect) { this.stop(); return false; }
    current.view.setBounds(rect);
    return true;
  }

  // The native video surface is above the HTML dashboard. Hide it while
  // its channel picker is open, without reloading or closing playback.
  setPickerOpen(value) {
    if (typeof value !== 'boolean') return false;
    this.pickerOpen = value;
    this.current?.view.setVisible(!value);
    return true;
  }

  setSuspended(value) {
    this.suspended = Boolean(value);
    if (this.suspended) { this.setPickerOpen(false); this.stop(); }
  }

  stop(notify = true, status = '') {
    const current = this.current;
    if (!current) return;
    this.current = null;
    for (const event of ['hide', 'minimize', 'closed']) current.owner.removeListener(event, current.close);
    if (!current.owner.isDestroyed()) current.owner.contentView.removeChildView(current.view);
    if (!current.view.webContents.isDestroyed()) current.view.webContents.close();
    if (notify) this.onState({ active: false, status });
  }

  dispose() {
    this.stop(false);
    void this.partition?.clearStorageData().catch(() => {});
  }
}

module.exports = { WorldVideoHost, videoBounds };
