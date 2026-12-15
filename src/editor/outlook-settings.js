'use strict';

{
  const panel = document.getElementById('dashboard-settings');
  const input = document.getElementById('outlook-client-id');
  const connect = document.getElementById('outlook-connect');
  const disconnect = document.getElementById('outlook-disconnect');
  const status = document.getElementById('outlook-calendar-status');
  if (window.lastraEditor?.outlookSettings) bind(window.lastraEditor);
  function bind(api) {
    const t = window.LastraI18n.t;
    let timer, busy = false, initialized = false, state;
    function render(next, message) {
      state = next ?? state;
      const working = ['authorizing', 'loading'].includes(state?.status);
      const active = state?.status === 'connected';
      if (!initialized && state?.clientId) input.value = state.clientId;
      initialized ||= Boolean(state);
      input.disabled = busy || working || active;
      connect.disabled = busy || working || active;
      disconnect.disabled = busy || (!working && !state?.enabled && !active);
      disconnect.textContent = t(working ? 'Cancel sign-in' : 'Disconnect Outlook');
      status.textContent = t(message || state?.message || ({
        connected: 'Outlook connected. The Next event widget now uses your Outlook calendar.',
        authorizing: 'Complete Microsoft sign-in in your browser.',
        loading: 'Restoring Outlook connection…',
        reauthorize: 'Reconnect Outlook.',
        disconnected: 'Outlook is not connected.',
      })[state?.status] || '');
      clearTimeout(timer);
      if (working && !panel.hidden) timer = setTimeout(() => void request('read'), 1200);
    }
    async function request(type) {
      if (busy) return;
      busy = true;
      render(state);
      try {
        const result = await api.outlookSettings({ type, ...(type === 'connect' ? { clientId: input.value.trim() } : {}) });
        busy = false;
        render(result.state, result.ok ? undefined : result.message);
      } catch {
        busy = false;
        render(state, 'Could not read Outlook settings.');
      }
    }
    connect.addEventListener('click', () => void request('connect'));
    disconnect.addEventListener('click', () => void request('disconnect'));
    panel.addEventListener('settings:open', () => void request('read'));
    window.addEventListener('pagehide', () => clearTimeout(timer));
  }
}
