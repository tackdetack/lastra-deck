'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { writeAtomic } = require('./write-atomic');
const { portableFeeds } = require('./feeds');
const { inspectTree, writeExchangeFile } = require('./profile-exchange');

const SETTINGS = ['deck-appearance.json', 'deck-navigation.json', 'interface-language.json', 'pomodoro.json',
  'timers.json', 'tool-choices.json', 'weather.json', 'feeds.json', 'world-monitor.json', 'deck-shortcuts.json', 'deck-view-only.json', 'deck-pet.json', 'aquarium.json',
  'workspaces.json', 'watchlist.json', 'streaming-watchlist.json', 'snippets.json', 'audio-presets.json',
  'audio-pins.json', 'deck-page-lists.json', 'service-checks.json', 'hardware-thresholds.json', 'activity-rules.json',
  'monitoring.json', 'stats-selection.json'];
const EXTRA = /^(?:profile(?:-(?:main|work|meeting|gaming|streaming|focus|markets|music|development|presentation|personal))?|deck-shortcuts-[a-f0-9]{16}|deck-page-lists-[a-f0-9]{16})\.json$/;
const allowed = name => SETTINGS.includes(name) || EXTRA.test(name);
const MAX_BYTES = 16 * 1024 * 1024;
const pendingName = 'configuration-restore.pending';
const journalName = 'configuration-restore.journal';

const reconnect = {
  'agent-access.json':'Agent clients', 'obs.json':'OBS', 'spotify.json':'Spotify',
  'github-checks.json':'GitHub', 'home-assistant.json':'Home Assistant', 'local-lights.json':'Local lights', 'feeds.json':'Weather and quotes',
  'prometheus.json':'Prometheus', 'syncthing.json':'Syncthing', 'widget-sources.json':'Widget connections',
  'dashboard-agenda.json':'Calendar file', 'outlook-calendar.json':'Outlook calendar', 'clipboard-pins.json':'Private clipboard pins',
};
const reconnectLabels = new Set([...Object.values(reconnect),'Service URLs with query strings']);

function portableExtras(name,data) {
  if (name === 'service-checks.json') {
    require('./service-probes').normalizeChecks(data);
    if (data.checks.some(item => item.kind==='http' && new URL(item.target).search)) {
      throw Error('Service URLs with query strings are not portable.');
    }
    return {version:1,checks:data.checks};
  }
  if (name === 'audio-pins.json') {
    const {isAppId} = require('./app-mixer-pins');
    if (!Array.isArray(data.pins) || data.pins.length > 256 || data.pins.some(item =>
      !isAppId(item?.id) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 180)) {
      throw Error('Invalid mixer pins.');
    }
    return {version:1,pins:data.pins.map(({id,name})=>({id,name}))};
  }
  if (name.startsWith('deck-page-lists')) {
    const {knownActivity}=require('./activity-profiles');
    if (!data.activities || typeof data.activities !== 'object' || Array.isArray(data.activities)) throw Error('Invalid page lists.');
    const activities={};
    for (const [id,lists] of Object.entries(data.activities)) {
      if (!knownActivity(id) || !Array.isArray(lists?.favorites) || lists.favorites.some(page =>
        typeof page !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(page))) throw Error('Invalid page favourites.');
      activities[id]={favorites:lists.favorites.slice(0,16),recent:[]};
    }
    return {version:1,activities};
  }
  if (name === 'hardware-thresholds.json') {
    require('./telemetry-thresholds').normalizeRules(data);
    return {version:1,rules:data.rules};
  }
  if (name === 'activity-rules.json') {
    require('./context-rules').parseRules(data);
    return {version:1,contexts:data.contexts ?? [],triggers:data.triggers ?? []};
  }
  if (name === 'stats-selection.json' && data.selected !== null && !Array.isArray(data.selected)) throw Error('Invalid Stats selections.');
  if (name === 'monitoring.json' && (!data.intervals || typeof data.intervals !== 'object' ||
      Array.isArray(data.intervals))) throw Error('Invalid monitoring settings.');
  return data;
}

function migrationSummary(bundle) {
  const names=Object.keys(bundle.files);
  const checks=bundle.files['service-checks.json']?.checks ?? [];
  const targets=checks.map(check=>check.kind === 'http' ? new URL(check.target).host : check.target);
  return [names.join(', '),targets.length ? 'Service targets · '+targets.join(', ') : '',
    bundle.reconnect?.length ? 'Reconnect or set up locally · '+bundle.reconnect.join(', ') : '',
    'Only restore a backup you trust. Profiles can contain executable actions and private text.'].filter(Boolean).join('\n\n');
}

function regularFile(file, max = MAX_BYTES) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > max) throw new Error('Choose a regular configuration file of a supported size.');
  return fs.readFileSync(file, 'utf8');
}

function readBundle(file) {
  return validateBundle(JSON.parse(regularFile(file).replace(/^\uFEFF/,'')));
}

function portableSettings(name, data) {
  if (name === 'feeds.json') return portableFeeds(data);
  if (name === 'world-monitor.json') return require('./world-monitor').normalizeWorld(data);
  if (name === 'weather.json') {
    const location = require('./weather').normalizeLocation(data);
    if (!location) throw new Error('Invalid weather location.');
    return { version: 1, ...location };
  }
  if (name === 'streaming-watchlist.json') {
    const { normalizeTitles } = require('./app-view-netflix');
    const { streamingUrl } = require('./app-view-watchlist');
    return { version: 1, titles: normalizeTitles(data, streamingUrl) };
  }
  return portableExtras(name,data);
}

function validateBundle(bundle) {
  if (![1,2].includes(bundle?.version) || !bundle.files || typeof bundle.files !== 'object' || Array.isArray(bundle.files))
    throw new Error('Unknown configuration backup format.');
  const entries = Object.entries(bundle.files);
  if (!entries.length || entries.length > 64) throw new Error('Invalid configuration file count.');
  const localSetup=Array.isArray(bundle.reconnect) ? [...new Set(bundle.reconnect.filter(value=>reconnectLabels.has(value)))] : [];
  return {version:2, reconnect:localSetup, files:Object.fromEntries(entries.map(([name,data]) => {
    if (!allowed(name) || !data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid configuration entry.');
    if (name.startsWith('profile')) require('./profile').validateProfile(data);
    else if (!Number.isInteger(data.version) || data.version < 1 || data.version > (name === 'deck-pet.json' ? 3 : 1))
      throw new Error('Unsupported settings version in ' + name);
    if (name === 'workspaces.json') require('./workspaces').normalizeWorkspaces(data);
    if (name === 'snippets.json') require('./snippet-library').normalizeSnippets(data);
    if (name === 'audio-presets.json' && (!data.presets || typeof data.presets !== 'object' || Array.isArray(data.presets))) throw new Error('Invalid audio presets.');
    if (name === 'watchlist.json' && !Array.isArray(data.pins)) throw new Error('Invalid watchlist.');
    const portable=portableSettings(name,data);
    inspectTree(portable);
    return [name,portable];
  }))};
}

function readSettings(directory, names = SETTINGS) {
  const setup=new Set(Object.entries(reconnect).filter(([file])=>fs.existsSync(path.join(directory,file))).map(([,label])=>label));
  const selected = new Set(names);
  for (const name of fs.readdirSync(directory)) if (EXTRA.test(name)) selected.add(name);
  const files = {};
  for (const name of selected) {
    const file = path.join(directory, name);
    try {
      const data = JSON.parse(regularFile(file).replace(/^\uFEFF/, ''));
      if (name==='service-checks.json' && data.checks?.some(item=>item.kind==='http' && new URL(item.target).search)) {
        setup.add('Service URLs with query strings');
        continue;
      }
      files[name] = portableSettings(name, data);
    } catch (error) {
      if (error.code !== 'ENOENT') throw new Error(`Could not read ${name}.`);
    }
  }
  return { version: 2, files, reconnect:[...setup] };
}

function exportSettings(directory, file, profiles = []) {
  const destination = path.join(fs.realpathSync(path.dirname(file)),path.basename(file));
  const relative = path.relative(fs.realpathSync(directory), destination);
  if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)) throw new Error('Save the backup outside the Lastra settings folder.');
  try { const stat = fs.lstatSync(file); if (!stat.isFile() || stat.nlink !== 1) throw new Error('Choose a separate regular file.'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const text = JSON.stringify(validateBundle(readSettings(directory)),null,2);
  if (Buffer.byteLength(text) > MAX_BYTES) throw new Error('Configuration backup is too large.');
  writeExchangeFile(file,text,profiles);
}

function stageRestore(directory, bundle) {
  const text=JSON.stringify(validateBundle(bundle));
  if (Buffer.byteLength(text)>MAX_BYTES) throw Error('Configuration backup is too large.');
  writeAtomic(path.join(directory,pendingName),text,{mode:0o600});
}

function recover(directory, journal) {
  const entries = Object.entries(journal);
  for (const [name,text] of entries) {
    if (!allowed(name) || (text !== null && typeof text !== 'string')) throw new Error('Invalid restore journal.');
  }
  const failures = [];
  for (const [name,text] of entries) {
    const file = path.join(directory,name);
    try {
      if (text === null) fs.rmSync(file,{force:true});
      else if (!fs.existsSync(file) || regularFile(file) !== text) writeAtomic(file,text,{mode:0o600});
    } catch { failures.push(name); }
  }
  if (failures.length) throw new Error('Could not recover ' + failures.join(', '));
}

// Runs before the stores and their file watchers start.
function* restoreSteps(directory, replace) {
  const pending = path.join(directory,pendingName), journalFile = path.join(directory,journalName);
  if (fs.existsSync(journalFile)) {
    recover(directory,JSON.parse(regularFile(journalFile,MAX_BYTES*4)));
    fs.rmSync(pending,{force:true});
    fs.unlinkSync(journalFile);
    return;
  }
  if (!fs.existsSync(pending)) return;
  const {files} = readBundle(pending);
  const journal = {};
  for (const name of Object.keys(files)) {
    try { journal[name] = regularFile(path.join(directory,name)); }
    catch (error) { if (error.code !== 'ENOENT') throw error; journal[name] = null; }
  }
  if (files['feeds.json'] && journal['feeds.json']) {
    const previous = JSON.parse(journal['feeds.json'].replace(/^\uFEFF/,''));
    for (const field of ['weatherApiKey','weatherApiKeyProtected','quotesApiKey','quotesApiKeyProtected']) {
      if (typeof previous[field] === 'string') files['feeds.json'][field] = previous[field];
    }
  }
  const before = JSON.stringify(journal);
  if (Buffer.byteLength(before) > MAX_BYTES*4) throw new Error('Local configuration is too large to restore safely.');
  writeAtomic(journalFile,before,{mode:0o600});
  try {
    const total=Object.keys(files).length;
    let index=0;
    for (const [name,value] of Object.entries(files)) {
      if (yield {name,index,total}) throw Object.assign(Error('Restore cancelled.'),{code:'RESTORE_CANCELLED'});
      replace(path.join(directory,name),JSON.stringify(value,null,2)+'\n');
      index++;
    }
    fs.unlinkSync(pending);
  } catch (error) {
    recover(directory,journal);
    fs.rmSync(pending,{force:true});
    fs.unlinkSync(journalFile);
    throw error;
  }
  fs.unlinkSync(journalFile);
}

function applyStagedRestore(directory,replace = writeAtomic) {
  const restore=restoreSteps(directory,replace);
  while (!restore.next().done) { /* Synchronous recovery for maintenance and tests. */ }
}

async function restoreWithProgress(directory,progress,replace = writeAtomic) {
  const restore=restoreSteps(directory,replace);
  let current=restore.next();
  while (!current.done) {
    let proceed = false;
    try { proceed = await progress(current.value) !== false; }
    catch { /* Treat loss of the progress window as cancellation. */ }
    current=restore.next(!proceed);
  }
}

async function restoreOnLaunch(directory,report,{BrowserWindow,root,italian=false}) {
  if (!fs.existsSync(path.join(directory,pendingName)) || fs.existsSync(path.join(directory,journalName))) {
    return restoreOnStart(directory,report);
  }
  let panel;
  try {
    panel = new BrowserWindow({width:530,height:260,show:false,resizable:false,autoHideMenuBar:true,
      title:italian ? 'Ripristino di Lastra' : 'Restore Lastra',backgroundColor:'#101720',
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,
        preload:path.join(root,'src','preload','configuration-restore.js')}});
    panel.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    panel.webContents.on('will-navigate',event=>event.preventDefault());
    await panel.loadFile(path.join(root,'src','renderer','configuration-restore.html'),{query:{language:italian?'it':'en'}});
    panel.show();
    await restoreWithProgress(directory,async step=>{
      if (panel.isDestroyed()) return false;
      panel.webContents.send('restore:progress',step);
      panel.setProgressBar(step.index/step.total);
      await new Promise(resolve=>setTimeout(resolve,step.index===0 ? 1200 : 180));
      return !panel.isDestroyed();
    });
  } catch (error) {
    if (fs.existsSync(path.join(directory,journalName))) throw error;
    const pending=path.join(directory,pendingName);
    if (fs.existsSync(pending)) fs.renameSync(pending,pending+'.failed-'+Date.now());
    if (error.code !== 'RESTORE_CANCELLED') report(error.message);
  } finally { if (panel && !panel.isDestroyed()) panel.destroy(); }
}

function restoreOnStart(directory, report) {
  try { applyStagedRestore(directory); }
  catch (error) {
    if (fs.existsSync(path.join(directory,journalName))) throw error;
    const pending = path.join(directory,pendingName);
    if (fs.existsSync(pending)) fs.renameSync(pending,pending+'.failed-'+Date.now());
    report(error.message);
  }
}

module.exports = { SETTINGS, readSettings, exportSettings, readBundle, stageRestore, applyStagedRestore, restoreOnStart, restoreOnLaunch, restoreWithProgress, migrationSummary };
