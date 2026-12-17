'use strict';

// Connect the renderer to the main process through a limited interface.
// The deck can read its view, request predefined actions and receive updates.

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.off(channel, handler);
}

// No page API for pointer movement. The main process receives only trusted
// contact boundaries, never a requested destination or a window handle.
let cursorTracking;
subscribe('deck:appearance',settings=>{
  const enabled=process.platform==='win32' && settings.cursorReturn===true;
  if(enabled===Boolean(cursorTracking)) return;
  cursorTracking?.abort();
  cursorTracking=undefined;
  if(!enabled) return;
  cursorTracking=new AbortController();
  const options={capture:true,passive:true,signal:cursorTracking.signal};
  const held=new Set();
  const send=(kind,event)=>ipcRenderer.send('deck:touch-boundary',kind,performance.timeOrigin+event.timeStamp);
  function listen(event) {
    if(!event.isTrusted) return;
    if(event.pointerType!=='touch') {
      if(held.size) send('cancel',event);
      return;
    }
    if(event.type==='pointerdown') {
      if(!held.size) send(event.isPrimary ? 'start' : 'cancel',event);
      held.add(event.pointerId);
    } else if(held.delete(event.pointerId)) {
      if(event.type!=='pointerup') send('cancel',event);
      else if(!held.size) send('end',event);
    }
  }
  for(const name of ['pointerdown','pointerup','pointercancel','lostpointercapture']) window.addEventListener(name,listen,options);
  document.addEventListener('visibilitychange',event=>{
    if(document.hidden) {held.clear();send('cancel',event);}
  },options);
});

contextBridge.exposeInMainWorld('lastra', {
  getProfile: () => ipcRenderer.invoke('profile:get'),
  diagnoseShortcut: (revision, id) => ipcRenderer.invoke('shortcuts:diagnose', revision, id),
  searchShortcuts: (revision) => ipcRenderer.invoke('shortcuts:search', revision),
  pinShortcut: (revision, id, enabled, capacity) => ipcRenderer.invoke('shortcuts:pin', revision, id, enabled, capacity),
  onLanguage: (callback) => subscribe('ui-language', callback),
  setDeckView: (view) => ipcRenderer.invoke('view:set', view),
  getEmojiCatalog: () => ipcRenderer.invoke('emoji:catalog'),
  insertEmoji: (id) => ipcRenderer.invoke('emoji:insert', id),
  onDeckNavigation: (callback) => subscribe('deck:navigation', callback),
  onDeckAppearance: (callback) => subscribe('deck:appearance', callback),
  onDeckWindowVisibility: (callback) => subscribe('deck:window-visibility', callback),
  onDeckPet: (callback) => subscribe('deck:pet', callback),
  onDeckPetOpen: (callback) => subscribe('deck:pet:open', callback),
  onAquarium: (callback) => subscribe('deck:aquarium', callback),
  onSavedHabitats: (callback) => subscribe('deck:saved-habitats', callback),
  onAquariumLightingPreview: (callback) => subscribe('deck:aquarium-lighting-preview', callback),
  closeAquariumLightingPreview: () => ipcRenderer.send('deck:aquarium-lighting-preview:close'),
  interactWithPet: (action, automatic) => ipcRenderer.invoke('pet:interact', action, automatic),
  onDeckPageIcon: (callback) => subscribe('deck:page-icon', callback),
  openDashboardCalendar: () => ipcRenderer.invoke('dashboard:calendar:open'),
  readDashboardPomodoro: () => ipcRenderer.invoke('dashboard:pomodoro:read'),
  onPomodoroChanged: (callback) => subscribe('pomodoro:changed', callback),
  changeDashboardPomodoro: (command) => ipcRenderer.invoke('dashboard:pomodoro:change', command),
  changeToolsPomodoro: (command) => ipcRenderer.invoke('tools:pomodoro:change', command),
  controlFocus: (command) => ipcRenderer.invoke('pomodoro:focus:control', command),
  exitFocus: () => ipcRenderer.invoke('pomodoro:focus:exit'),
  setToolHabitat: (field, value) => ipcRenderer.invoke('tools:habitat:set', field, value),
  getToolChoices: () => ipcRenderer.invoke('tools:choices'),
  setToolChoices: (choices) => ipcRenderer.invoke('tools:choices:set', choices),
  onToolChoices: (callback) => subscribe('tools:choices', callback),
  dashboardAgenda: (command) => ipcRenderer.invoke('dashboard:agenda', command),
  readTimers: () => ipcRenderer.invoke('timers:read'),
  changeTimers: (command) => ipcRenderer.invoke('timers:change', command),
  onTimers: (callback) => subscribe('timers:update', callback),
  readSounds: () => ipcRenderer.invoke('sounds:read'),
  stopSounds: () => ipcRenderer.invoke('sounds:stop'),
  onSounds: (callback) => subscribe('sounds:update', callback),
  readStats: (range) => ipcRenderer.invoke('stats:read', range),
  statsProcesses: (command) => ipcRenderer.invoke('stats:processes', command),
  onStatsPreferences: (callback) => subscribe('stats:preferences', callback),
  statsIncidents: (command) => ipcRenderer.invoke('stats:incidents', command),
  onStatsIncidents: (callback) => subscribe('stats:incidents:update', callback),
  selectStatsTab: (id) => ipcRenderer.invoke('stats:tab', id),
  stopStats: () => ipcRenderer.invoke('stats:stop'),
  statsUsage: (command) => ipcRenderer.invoke('stats:usage', command),
  onBreakReminder: (callback) => subscribe('break:reminder', callback),
  statsRecording: (action) => ipcRenderer.invoke('stats:recording', action),
  onDashboardCalendar: (callback) => subscribe('dashboard:calendar', callback),
  press: (id, kind, revision, token, trace) => ipcRenderer.invoke('key:press', id, kind, revision, token, trace),
  onFlowProgress: (callback) => subscribe('key:flow-progress', callback),
  stopFlow: (id, revision) => ipcRenderer.invoke('key:flow-stop', id, revision),
  onMacroChoice: (callback) => subscribe('key:choice', callback),
  answerMacroChoice: (token, answer) => ipcRenderer.invoke('key:choice:reply', token, answer),
  onPanelMeasurement: (callback) => subscribe('measurement:state', callback),
  reportPanelMeasurement: (batch) => ipcRenderer.send('measurement:report', batch),
  beginKeyConfirmation: (id, revision) => ipcRenderer.invoke('key:confirmation:begin', id, revision),
  cancelKeyConfirmation: (token) => ipcRenderer.invoke('key:confirmation:cancel', token),
  selectPage: (id, activity) => ipcRenderer.invoke('page:select', id, activity),
  repaginatePage: (sheet) => ipcRenderer.invoke('page:repaginate', sheet),
  revealDesktop: () => ipcRenderer.invoke('desktop-reveal:begin'),
  selectActivity: (id) => ipcRenderer.invoke('activity:select', id),
  lockPage: () => ipcRenderer.invoke('page:lock'),
  voice:command=>ipcRenderer.invoke('voice:command',command),
  onVoiceReady:callback=>subscribe('voice:ready',callback),
  powerPoint: command => ipcRenderer.invoke('powerpoint',command),
  onPowerPointFocus: callback=>subscribe('powerpoint:focus',callback),
  readDisplayBacklight: () => ipcRenderer.invoke('display:backlight:read'),
  setDisplayBacklight: (token, percent) => ipcRenderer.invoke('display:backlight:set', token, percent),
  displayBacklightWidgets: (command) => ipcRenderer.invoke('display:backlight:widgets', command),
  onDisplayBacklightWidgets: (callback) => subscribe('display:backlight:widgets:update', callback),
  changeAudio: (device, level, inputId) => ipcRenderer.invoke('audio:change', device, level, inputId),
  getAudioOutputs: () => ipcRenderer.invoke('audio:outputs:list'),
  setAudioOutput: (id) => ipcRenderer.invoke('audio:outputs:select', id),
  touchControl: (phase, token, ...params) => ipcRenderer.invoke('touch:control', phase, token, ...params),
  startPushToTalk: (token, inputId) => ipcRenderer.invoke('audio:ptt:start', token, inputId),
  renewPushToTalk: (token) => ipcRenderer.invoke('audio:ptt:renew', token),
  stopPushToTalk: (token) => ipcRenderer.invoke('audio:ptt:stop', token),
  onPushToTalk: (callback) => subscribe('audio:ptt', callback),
  getAudioApps: () => ipcRenderer.invoke('audio:apps:list'),
  readAudioPeaks: (inputId) => ipcRenderer.invoke('audio:peaks', inputId),
  changeAudioApp: (id, level) => ipcRenderer.invoke('audio:apps:change', id, level),
  onWeather: (callback) => subscribe('weather', callback),
  onFeeds: (callback) => subscribe('feeds', callback),
  setFeedsVisible: visible => ipcRenderer.send('feeds:visibility',visible === true),
  readFrame: (kind,slot,index) => ipcRenderer.invoke('widgets:frame',kind,slot,index),
  readWidgetSource: (kind, slot) => ipcRenderer.invoke('widgets:source', kind, slot),
  openWidgetEntry: (slot, token) => ipcRenderer.invoke('widgets:open-entry', slot, token),
  readWorldMonitor: () => ipcRenderer.invoke('world-monitor:read'),
  openWorldNews: token => ipcRenderer.invoke('world-monitor:news:open', token),
  openStockSearch: symbol => ipcRenderer.invoke('world-monitor:stock:open', symbol),
  worldVideo: (action, bounds) => ipcRenderer.invoke('world-monitor:video', action, bounds),
  onWorldMonitorChanged: callback => subscribe('world-monitor:changed', callback),
  onWorldVideoState: callback => subscribe('world-monitor:video-state', callback),
  readFeeds: () => ipcRenderer.invoke('feeds:read'),
  updateStatus: () => ipcRenderer.invoke('update:status'),
  onUpdateStatus: (callback) => subscribe('update:status', callback),
  updateCommand: (action, version) => ipcRenderer.invoke('update:command', action, version),
  onDeckLink: (cb) => subscribe('deck:link', ({kind,id,revision,token}) => {
    const shown = cb({kind,id,revision}) === true;
    ipcRenderer.send('deck:link-result',{token,shown});
  }),
  onScriptStates: (cb) => subscribe('deck:script-states', cb),
  onProfile: (cb) => subscribe('profile', cb),
  onSensors: (cb) => subscribe('sensors', cb),
  watchSensorWidgets: (ids) => ipcRenderer.invoke('sensors:widgets', ids),
  onMonitoringSettings: (cb) => subscribe('monitoring', cb),
  onAudio: (cb) => subscribe('audio', cb),
  onLinkedControls: (cb) => subscribe('controls:pending', cb),
  onStatus: (cb) => subscribe('status', cb),
  changeObs: (command) => ipcRenderer.invoke('obs:change', command),
  previewObs: (generation) => ipcRenderer.invoke('obs:preview', generation),
  readObsTiming: (generation) => ipcRenderer.invoke('obs:timing', generation),
  readProductionTimers: () => ipcRenderer.invoke('production:timers:read'),
  onProductionTimers: (callback) => subscribe('production:timers:update', callback),
  changeProductionTimers: (command) => ipcRenderer.invoke('production:timers:change', command),
  productionModes: (command) => ipcRenderer.invoke('production:modes', command),
  onProductionModes: (callback) => subscribe('production:modes:update', callback),
  onObs: (cb) => subscribe('obs', cb),
  getPlayerPeak: (sessionId) => ipcRenderer.invoke('media:player-peak',sessionId),
  getNowPlaying: (artworkId, selectionId, route) => ipcRenderer.invoke('media:snapshot', artworkId, selectionId, route),
  changeNowPlaying: (command) => ipcRenderer.invoke('media:change', command),
  seekMediaVerified: (target) => ipcRenderer.invoke('media:seek:verified', target),
  getAppViews: () => ipcRenderer.invoke('app-views:list'),
  readDeckBadges: () => ipcRenderer.invoke('deck:badges:read'),
  onDeckBadges: (cb) => subscribe('deck:badges', cb),
  getAppViewData: (viewId) => ipcRenderer.invoke('app-views:data', viewId),
  changeAppView: (command) => ipcRenderer.invoke('app-views:change', command),
  onAppViewFocus: (cb) => subscribe('app-views:focus', cb),
  onAppViewsUpdated: (cb) => subscribe('app-views:updated', cb),
  ready: () => ipcRenderer.send('renderer:ready'),
});
