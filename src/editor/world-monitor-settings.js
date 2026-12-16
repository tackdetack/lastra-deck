'use strict';

window.bindLastraWorldMonitor = function bindLastraWorldMonitor(api) {
  if (!api.getWorldMonitor || !api.setWorldMonitor) return;
  const { t } = window.LastraI18n;
  const panel = document.getElementById('feeds-settings-panel');
  const form = document.getElementById('world-monitor-settings-form');
  const fields = form.elements;
  const status = document.getElementById('world-monitor-settings-status');
  const custom = document.getElementById('world-monitor-custom-video');
  const boards = ['stocks', 'scores', 'news', 'video'];
  const leagues = [...form.querySelectorAll('[name="league"]')];
  let busy = false;
  let loaded = false;

  function report(message, error = false) {
    status.textContent = t(message);
    status.classList.toggle('error', error);
  }
  function showCustom() {
    custom.hidden = fields.source.value !== 'youtube';
    fields.videoName.disabled = fields.videoUrl.disabled = custom.hidden;
  }
  function show(settings) {
    boards.forEach(board => { fields[board].checked = settings.boards[board]; });
    leagues.forEach(league => { league.checked = settings.leagues.includes(league.value); });
    fields.teams.value = settings.teams.join(', ');
    fields.sources.value = settings.news.map(({ label, url }) => label + ' | ' + url).join('\n');
    fields.source.value = settings.video.source;
    fields.videoName.value = settings.video.name;
    fields.videoUrl.value = settings.video.url;
    fields.autoplay.checked = settings.video.autoplay;
    showCustom();
  }
  fields.source.addEventListener('change', showCustom);
  panel.addEventListener('settings:open', async () => {
    if (busy || loaded) return;
    busy = form.inert = true;
    report('Loading World Monitor…');
    try {
      show(await api.getWorldMonitor());
      loaded = true;
      form.inert = false;
      report('');
    } catch (error) { report(error.message || 'Could not load World Monitor.', true); }
    finally { busy = false; }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!loaded || busy) return;
    report('Saving World Monitor…');
    busy = form.inert = true;
    try {
      const news = fields.sources.value.split(/\r?\n/).filter(line => line.trim()).map(line => {
        const split = line.indexOf('|');
        if (split < 1) throw Error('Enter each news feed as Name | HTTPS URL.');
        return { label: line.slice(0, split).trim(), url: line.slice(split + 1).trim() };
      });
      const next = { boards: Object.fromEntries(boards.map(board => [board, fields[board].checked])),
        leagues: leagues.filter(league => league.checked).map(league => league.value),
        teams: fields.teams.value.toUpperCase().split(/[\s,]+/).filter(Boolean), news,
        video: { source: fields.source.value, name: fields.videoName.value, url: fields.videoUrl.value, autoplay: fields.autoplay.checked } };
      show(await api.setWorldMonitor(next));
      report('World Monitor saved.');
    } catch (error) { report(error.message || 'Could not save World Monitor.', true); }
    finally { busy = form.inert = false; }
  });
};
