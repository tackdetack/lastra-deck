'use strict';

window.bindLastraDeckViews = function bindLastraDeckViews(api) {
  if (!api.getDeckViews || !api.setDeckViews) return;
  const { t } = window.LastraI18n;
  const panel = document.getElementById('deck-view-settings');
  const form = document.getElementById('deck-view-settings-form');
  const status = document.getElementById('deck-view-settings-status');
  const inputs = [...form.querySelectorAll('input[type="checkbox"]')];
  let busy = false;

  function report(message, error = false) {
    status.textContent = t(message);
    status.classList.toggle('error', error);
  }
  function show(settings) {
    for (const input of inputs) input.checked = settings[input.name] !== false;
  }
  panel.addEventListener('settings:open', async () => {
    if (busy) return;
    busy = form.inert = true;
    report('Loading deck views…');
    try {
      show(await api.getDeckViews());
      form.inert = false;
      report('');
    } catch (error) {
      report(error.message || 'Could not load deck views.', true);
    } finally { busy = false; }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || form.inert) return;
    busy = form.inert = true;
    report('Saving deck views…');
    try {
      const next = Object.fromEntries(inputs.map(input => [input.name, input.checked]));
      show(await api.setDeckViews(next));
      report('Deck views saved.');
    } catch (error) {
      report(error.message || 'Could not save deck views.', true);
    } finally { busy = form.inert = false; }
  });
};
