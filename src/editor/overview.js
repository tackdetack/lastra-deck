'use strict';

// Overview: the deck at a glance, quick view switching and shortcuts to the most used settings.
{
  const api = window.lastraEditor;
  const { t } = window.LastraI18n;
  const byId = (id) => document.getElementById(id);
  const panel = byId('overview-settings');
  const deckStatus = byId('overview-deck-status');
  const showStatus = byId('overview-show-status');
  const activities = byId('overview-activities');
  const activityStatus = byId('overview-activity-status');
  const chip = byId('desktop-deck-chip');
  const chipLabel = byId('desktop-deck-label');
  const { SPECIES, HABITATS } = window.LastraPet;
  const { THEMES } = window.LastraAppearance;
  const { ENVIRONMENTS } = window.LastraAquariumSettings;
  let connected;
  let behavior;
  let summaries = {};
  let showMessage = '';
  let showFailed = false;
  let activityBusy = false;

  const navigation = () => window.LastraSettingsNavigation;

  function renderConnection() {
    const state = connected === undefined ? 'unknown' : connected ? 'connected' : 'missing';
    chip.dataset.state = state;
    panel.dataset.panel = state;
    chipLabel.textContent = connected === false ? t('Panel disconnected') : 'XENEON EDGE';
    chip.title = connected === false ? t('Connect the XENEON EDGE to show the deck.') : t('The deck is shown on the XENEON EDGE.');
    deckStatus.textContent = connected === undefined ? '' : connected
      ? t('Connected. The deck is running on the panel.')
      : t('Not connected. Lastra will show the deck as soon as the panel is back.');
  }

  function setConnected(value) {
    connected = value === true;
    renderConnection();
  }

  function renderActivities() {
    if (!behavior) {
      activities.replaceChildren();
      return;
    }
    activities.replaceChildren(...Object.entries(behavior.activities).map(([id, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(id === behavior.activity));
      button.textContent = t(label);
      button.disabled = activityBusy || behavior.activityLocked;
      button.addEventListener('click', () => void selectActivity(id));
      return button;
    }));
  }

  async function selectActivity(id) {
    if (activityBusy || id === behavior?.activity) return;
    activityBusy = true;
    activityStatus.textContent = '';
    activityStatus.classList.remove('error');
    renderActivities();
    try {
      await api.setDeckBehavior({ type: 'activity', id });
      behavior = await api.deckBehavior();
      activityStatus.textContent = t('Activity switched.');
    } catch (error) {
      activityStatus.textContent = error?.message || t('Could not switch the activity.');
      activityStatus.classList.add('error');
    } finally {
      activityBusy = false;
      renderActivities();
    }
  }

  function renderSummaries() {
    const { appearance, pet, habitat, version } = summaries;
    byId('overview-theme').textContent = appearance
      ? t('{theme} theme · {size} text', { theme: t(THEMES[appearance.theme] ?? appearance.theme), size: `${appearance.textScale ?? 100}%` })
      : '';
    const themeArt = byId('overview-theme-art');
    if (appearance?.theme) themeArt.dataset.theme = appearance.theme;
    if (pet) {
      const species = SPECIES[pet.species];
      byId('overview-pet').textContent = t('{name} the {animal} · {habitat}', {
        name: pet.name || species.name, animal: t(species.label).toLowerCase(), habitat: t(HABITATS[pet.habitat]),
      });
      const art = byId('overview-pet-art');
      const source = `pet-artwork/characters/${pet.species}.webp`;
      if (art.getAttribute('src') !== source) art.src = source;
    }
    if (habitat) {
      const environment = habitat.environment;
      const active = window.LastraAquariumSettings.activeHabitat(habitat) ?? {};
      const stock = active.plantsOnly ? 0 : Object.values(active.stock ?? {}).reduce((sum, amount) => sum + (Number(amount) || 0), 0);
      byId('overview-habitat').textContent = habitat.enabled === false
        ? t('{environment} · hidden from the view switcher', { environment: t(ENVIRONMENTS[environment] ?? environment) })
        : t('{environment} · {count} animals', { environment: t(ENVIRONMENTS[environment] ?? environment), count: stock });
      byId('overview-habitat-art').dataset.environment = environment;
    }
    byId('overview-general').textContent = version ? t('Version {version} · language and backup', { version }) : '';
  }

  async function refresh() {
    const [appearance, pet, habitat, about, nextBehavior, panelState, views] = await Promise.all([
      api.getAppearance().catch(() => undefined),
      api.getDeckPet().catch(() => undefined),
      api.getAquarium().catch(() => undefined),
      api.getAbout().catch(() => undefined),
      api.deckBehavior().catch(() => undefined),
      api.panelConnected().catch(() => undefined),
      api.getDeckViews().catch(() => undefined),
    ]);
    summaries = { appearance, pet, habitat, version: about?.version };
    if (views) {
      for (const item of panel.querySelectorAll('[data-show-view]')) item.hidden = views[item.dataset.showView] === false;
      for (const [view, target] of [['pet', 'pet-settings'], ['aquarium', 'aquarium-settings']]) {
        panel.querySelector('[data-overview-target="' + target + '"]').hidden = views[view] === false;
      }
    }
    if (nextBehavior) behavior = nextBehavior;
    if (panelState !== undefined) setConnected(panelState);
    renderSummaries();
    renderActivities();
  }

  async function showView(button) {
    const view = button.dataset.showView;
    for (const item of panel.querySelectorAll('[data-show-view]')) item.disabled = true;
    showMessage = '';
    showStatus.textContent = '';
    try {
      const result = await api.showDeckView(view);
      showFailed = !result.ok;
      showMessage = result.ok ? 'Shown on the XENEON EDGE.' : result.message;
    } catch {
      showFailed = true;
      showMessage = 'Could not change the deck view.';
    } finally {
      showStatus.textContent = t(showMessage);
      showStatus.classList.toggle('error', showFailed);
      for (const item of panel.querySelectorAll('[data-show-view]')) item.disabled = false;
    }
  }

  for (const button of panel.querySelectorAll('[data-show-view]')) button.addEventListener('click', () => void showView(button));
  for (const tile of panel.querySelectorAll('[data-overview-target]')) {
    tile.addEventListener('click', () => navigation()?.show(tile.dataset.overviewTarget));
  }
  byId('overview-edit-keys').addEventListener('click', () => navigation()?.showTab('profile'));
  byId('overview-reload').addEventListener('click', () => byId('desktop-reload-deck').click());
  panel.addEventListener('settings:open', () => void refresh());
  document.addEventListener('lastra-pet-settings', () => { if (!panel.hidden) void refresh(); });
  api.onPanelConnected(setConnected);
  api.panelConnected().then(setConnected).catch(() => {});
  document.addEventListener('lastra-language', () => {
    renderConnection();
    renderSummaries();
    renderActivities();
    showStatus.textContent = t(showMessage);
  });
  renderConnection();
}
