'use strict';

{
  // Starter layouts are ordinary editable profile pages. Never replace a user's page.
  const grid = { cols: 8, rows: 3 };
  const key = (id, label, icon, action, category = 'app', extra = {}) => ({ id, label, icon, action, category, ...extra });
  const open = (id, label, icon, target) => key(id, label, icon, { type: 'open', target });
  const launch = (id, label, icon, target) => key(id, label, icon, { type: 'launch', target });
  const hotkey = (id, label, icon, keys) => key(id, label, icon, { type: 'hotkey', keys }, 'system');
  const media = (id, label, icon, command) => key(id, label, icon, { type: 'media', key: command }, 'media');
  const teams = (id, label, icon, control, extra) => key(id, label, icon, { type: 'teams-control', control }, 'app', extra);
  const widget = (id, type, column, cols, settings = {}) => ({ id, type, settings, layout: { column, row: 0, cols, rows: 2 } });
  const agenda = () => widget('agenda', 'next-event', 0, 3, { detail: 'title' });
  const clock = (column = 6, cols = 2) => widget('clock', 'world-clock', column, cols, { format: '12' });
  const audio = (column = 5, cols = 3) => widget('speakers', 'audio-fader', column, cols, { device: 'output' });
  const desktop = () => [hotkey('screenshot', 'Screenshot', 'camera', 'win+shift+s'), hotkey('task-view', 'Task view', 'layout-grid', 'win+tab'),
    hotkey('clipboard', 'Clipboard history', 'clipboard', 'win+v'), launch('calc', 'Calculator', 'calculator', 'calc.exe'),
    launch('task-manager', 'Task Manager', 'activity', 'taskmgr.exe')];
  const presets = {
    work: { name: 'Work', description: 'Next meeting, weather, clock and daily Windows shortcuts.',
      widgets: () => [agenda(), widget('weather', 'weather', 3, 3), clock()],
      keys: () => [...desktop(), open('outlook', 'Outlook', 'mail', 'https://outlook.office.com/mail/'), open('todo', 'Microsoft To Do', 'list-checks', 'https://to-do.office.com/tasks/'), open('onenote', 'OneNote', 'notebook', 'https://www.onenote.com/')] },
    meeting: { name: 'Meeting', description: 'Calendar, audio and global Teams controls, with end-call confirmation.',
      widgets: () => [agenda(), widget('clock', 'world-clock', 3, 2, { format: '12' }), audio()],
      keys: () => [teams('mic', 'Teams microphone', 'mic', 'microphone'), teams('camera', 'Teams camera', 'video', 'camera'),
        teams('answer', 'Accept call', 'phone', 'answer'), teams('decline', 'Decline call', 'phone-off', 'decline', { confirm: true }),
        teams('leave', 'End call', 'phone-off', 'leave', { confirm: true }), open('teams', 'Open Teams', 'users', 'https://teams.microsoft.com/'),
        open('zoom', 'Zoom', 'video', 'https://zoom.us/join'), open('sound', 'Sound settings', 'volume-2', 'ms-settings:sound')] },
    markets: { name: 'Markets', description: 'Your stock watchlist, scores and news in one resizable layout.',
      widgets: () => [widget('stocks', 'market-watch', 0, 4, { count: 24 }), widget('scores', 'sports-scores', 4, 2), widget('news', 'world-news', 6, 2)],
      keys: () => [open('finance', 'Market overview', 'chart-line', 'https://finance.yahoo.com/'), open('bloomberg', 'Bloomberg TV', 'tv', 'https://www.bloomberg.com/live'), open('scores', 'Sports', 'trophy', 'https://www.espn.com/'), open('news', 'News', 'newspaper', 'https://www.bbc.com/news')] },
    focus: { name: 'Focus', description: 'A countdown, calendar and clock without unnecessary controls.',
      widgets: () => [widget('timers', 'timers', 0, 3, { quickMinutes: 25 }), widget('agenda', 'next-event', 3, 3), clock()],
      keys: () => [hotkey('desktop', 'Show desktop', 'monitor', 'win+d'), hotkey('notifications', 'Notifications', 'bell', 'win+n'), open('focus', 'Focus settings', 'moon', 'ms-settings:quiethours')] },
    music: { name: 'Music', description: 'Large Spotify controls, volume and media buttons.',
      widgets: () => [widget('spotify', 'spotify', 0, 5, { appearance: 'expanded' }), audio()],
      keys: () => [media('prev', 'Previous track', 'skip-back', 'prev'), key('play', 'Spotify play / pause', 'play', { type: 'spotify-playback' }, 'media'), media('next', 'Next track', 'skip-forward', 'next'),
        key('mute', 'System mute', 'volume-x', { type: 'audio', device: 'output' }, 'media'), open('spotify', 'Spotify', 'music', 'spotify:'), open('sound', 'Sound settings', 'sliders-horizontal', 'ms-settings:sound')] },
    development: { name: 'Development', description: 'Infrastructure status slots, GitHub and Windows development shortcuts.',
      widgets: () => [widget('status', 'json-value', 0, 2, { slot: 1 }), widget('deploy', 'json-value', 2, 2, { slot: 2 }), widget('updates', 'feed-list', 4, 2, { slot: 3 }), clock()],
      keys: () => [open('github', 'GitHub', 'git-pull-request', 'https://github.com/'), open('cloudflare', 'Cloudflare', 'cloud', 'https://dash.cloudflare.com/'), open('azure', 'Azure', 'cloud', 'https://portal.azure.com/'), open('aws', 'AWS', 'cloud', 'https://console.aws.amazon.com/'),
        launch('terminal', 'Terminal', 'square-terminal', 'wt.exe'), launch('explorer', 'File Explorer', 'folder', 'explorer.exe')] },
    presentation: { name: 'Presentation', description: 'Timer, audio and slide-show shortcuts. Slide keys target the foreground app.',
      widgets: () => [widget('timers', 'timers', 0, 3, { quickMinutes: 10 }), widget('clock', 'world-clock', 3, 2, { format: '12' }), audio()],
      keys: () => [hotkey('start', 'Start slideshow', 'play', 'F5'), hotkey('current', 'From current slide', 'presentation', 'shift+F5'),
        hotkey('previous', 'Previous slide', 'chevron-left', 'left'), hotkey('next', 'Next slide', 'chevron-right', 'right'),
        hotkey('black', 'Black screen', 'monitor', 'B'), hotkey('end', 'End slideshow', 'square', 'Escape')] },
    personal: { name: 'Personal', description: 'Weather, media, calendar and personal shortcuts.',
      widgets: () => [widget('weather', 'forecast', 0, 2), widget('spotify', 'spotify', 2, 4), clock()],
      keys: () => [...desktop().slice(0, 4), open('whatsapp', 'WhatsApp', 'message-circle', 'whatsapp:'), open('mail', 'Outlook', 'mail', 'https://outlook.office.com/mail/')] },
    blank: { name: 'Blank dashboard', description: 'A fixed eight-column grid ready for any combination of widgets and keys.', widgets: () => [], keys: () => [] },
  };
  function createDashboard(type, id) {
    if (!Object.hasOwn(presets, type)) throw Error('Choose a dashboard template.');
    const preset = presets[type];
    const keys = preset.keys();
    return { id, name: preset.name, apps: [], grid: { ...grid }, fixedGrid: true,
      keys: keys.length ? [...Array(16).fill(null), ...keys] : [], widgets: preset.widgets() };
  }
  const catalog = Object.entries(presets).map(([id, { name, description }]) => ({ id, name, description }));
  const api = { catalog, createDashboard };
  if (typeof module === 'object') module.exports = api;
  else window.LastraCommandDashboards = api;
}
