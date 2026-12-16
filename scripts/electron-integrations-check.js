'use strict';

const { app, BrowserWindow } = require('electron');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const { AppViews } = require('../src/main/app-views');

// The fixture uses the real catalog and renderer modules. Only the device bridge is simulated.
function bridge(snapshot) {
  const { window } = globalThis;
  window.LastraI18n = { t: value => value };
  window.LastraReadingTime = { lastReading: () => '' };
  window.LastraDeckViews = { allows: () => true, setPanel: (node, visible) => { node.hidden = !visible; } };
  window.mountLastraTouchKeyboard = () => {};
  window.lastra = {
    getAppViews: async () => snapshot,
    changeAppView: async command => ({ ok: true, state: { ...snapshot, selected: command.viewId } }),
    onAppViewFocus: callback => { window.focusView = id => callback({ ...snapshot, automatic: id }); },
    readWidgetSource: async kind => kind === 'simhub' ?
      { status: 'ready', gear: 'N', rpm: 1130, delta: null, fuel: 42, flags: ['blue'] } : ({ status: 'ready', at: Date.now(), label: 'News', rows: [{ title: '<img> News', token: 'example' }] }),
    openWidgetEntry: async (slot, token) => { window.opened = [slot, token]; return true; },
    dashboardAgenda: async command => {
      if (command.type === 'join') { window.joined = command.token; return { ok: true }; }
      return { state: { status: 'ready', events: [{ title: 'Private event', startAt: Date.now(), endAt: Date.now() + 60000 }] } };
    },
  };
}

async function verify() {
  const { window, document } = globalThis;
  const expect = (ok, detail) => { if (!ok) throw Error(detail); };
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  const find = id => document.getElementById(id);
  find('app-views-tab').click();
  await settle();
  const results = find('app-views-results');
  expect(results.firstElementChild?.innerText.includes('Pinned'), 'Missing pinned app');
  const snapshot = await window.lastra.getAppViews();
  const search = find('app-views-search');
  for (const id of ['claude', 'vscode', 'chatgpt', 'spotify', 'docker', 'wsl', 'home-assistant', 'flight', 'virtual-controller', 'local-lights', 'local-ai', 'github-checks', 'prometheus', 'bitfocus', 'control-surfaces', 'slack', 'microsoft365', 'jellyfin', 'twitch', 'youtube-live']) {
    const view = snapshot.views.find(item => item.id === id);
    search.value = view.name;
    search.dispatchEvent(new Event('input'));
    const card = [...results.querySelectorAll('button')].find(item => item.querySelector('strong')?.textContent === view.name);
    expect(card, 'Missing search result ' + id);
  }
  window.focusView('vscode');
  expect(find('app-view-title').textContent === 'Visual Studio Code', 'Incorrect automatic view');
  window.focusView(null);
  expect(find('app-views-panel').hidden, 'Automatic view did not close');

  const root = find('fixture');
  const outputs=[];
  const controller=window.LastraVirtualController.mount(root,async()=>({game:'sim.exe',device:1,axis:'X',button:2,dead:5}),
    async command=>{outputs.push(command);return command.action==='connect'?{ok:true,token:'sample',range:[0,65535]}:{ok:true};});
  controller.setVisible(true);
  await settle();
  root.querySelector('button').click();
  await settle();
  const [held,axis]=root.querySelectorAll('.flight-key');
  for(const node of [axis,held]) node.setPointerCapture=()=>{};
  const pointer=(target,type,pointerId,clientX=0)=>target.dispatchEvent(new window.PointerEvent(type,{pointerId,clientX,button:0}));
  pointer(held,'pointerdown',1);
  pointer(axis,'pointerdown',2,axis.getBoundingClientRect().right+10);
  await settle();
  expect(outputs.at(-1).pressed && outputs.at(-1).axis===1,'Simultaneous controller inputs missing');
  pointer(axis,'lostpointercapture',2);
  pointer(held,'pointercancel',1);
  await settle();
  expect(!outputs.at(-1).pressed && outputs.at(-1).axis===0,'Simulated controller did not return to neutral');
  controller.destroy();
  expect(outputs.at(-1).action==='stop','Hidden joystick remains active');
  root.replaceChildren();
  const voice=window.LastraVoiceWidget.create({settings:{language:'it'}});
  root.append(voice.root);
  voice.setVisible(true);
  if (!voice.root.innerText.includes('Pagina successiva')) throw Error('Speech language mismatch');
  voice.root.querySelector('button').dispatchEvent(new window.PointerEvent('pointerdown',{button:0,isPrimary:true}));
  expect(!voice.root.querySelector('[aria-pressed=true]'),'Synthetic speech trigger accepted');
  voice.setVisible(false);
  root.replaceChildren();
  const events=[];
  const satellite=window.LastraSatellite.mount(root,async()=>({status:'ready',host:'127.0.0.1',port:16622,
    version:'1.14.0',session:'studio',keys:[{text:'Camera 1',color:'#ff0000',revision:4}]}),
  async command=>{events.push(command);return {ok:true};});
  satellite.setVisible(true);
  await settle();
  const program=root.querySelector('.satellite-tap');
  expect(program.textContent.includes('Camera 1') && program.style.backgroundColor==='rgb(255, 0, 0)','Missing program tally');
  expect(root.querySelectorAll('.satellite-tap:disabled').length===7,'Unreported satellite controls must be disabled');
  program.click();
  await settle();
  root.querySelector('.satellite-turn').click();
  await settle();
  satellite.destroy();
  expect(events.map(item=>item.action).join(',')==='tap,rotate,disconnect' && events[1].amount===-1,'Incorrect satellite commands');
  root.replaceChildren();
  const remoteCommands=[];
  const remote=window.LastraPeerDeck.mount(root,async()=>({status:'ready',host:'192.168.10.8',revision:'first',
    session:'paired',selected:'pad',pages:[{id:'pad',name:'Media'}],buttons:['Pause']}),
  async command=>{remoteCommands.push(command);return {ok:true};});
  remote.setVisible(true);
  await settle();
  const remoteKey=root.querySelector('.satellite-tap');
  expect(remoteKey.textContent.includes('192.168.10.8'),'Remote key missing its host');
  remoteKey.click();
  remoteKey.click();
  await settle();
  expect(remoteCommands.length===1 && remoteCommands[0].index===0 && remoteCommands[0].revision==='first' &&
    remoteKey.textContent.includes('Completed'),'Remote command did not report one success on the key');
  remote.destroy();
  expect(!root.querySelector('.satellite-tap') && remoteCommands[1].action==='leave','Remote command survived view exit');
  root.replaceChildren();
  const callCommands=[];
  const meeting=window.LastraMeeting.mount(root,async()=>({status:'ready',windowsMute:true,mute:false,camera:false,token:'call'}),
    async command=>{callCommands.push(command);return {ok:true,confirm:'review'};});
  meeting.setVisible(true);
  await settle();
  expect(root.innerText.includes('Windows microphone · Muted') && root.innerText.includes('Meeting microphone · Unmuted'),'Mute scopes were conflated');
  [...root.querySelectorAll('button')].find(item=>item.textContent==='Start camera').click();
  await settle();
  expect(root.innerText.includes('Confirm') && callCommands.length===1 && !callCommands[0].confirm,'Missing video confirmation');
  meeting.destroy();
  root.replaceChildren();
  const creativeCommands=[];
  const creative=window.LastraCreativeWorkspace.mount(root,async()=>({status:'ready',app:'Premiere Pro',token:'session',
    tools:[{name:'Frames',up:'next',down:'previous',enabled:true}],groups:[],keys:[],
    context:{project:'Fixture',sequence:'Test',seconds:2}}),async command=>{
    creativeCommands.push(command);
    return {ok:true,sent:1};
  });
  creative.setVisible(true);
  await settle();
  const scrub=root.querySelector('input[type=range]:not(.widget-dial-control)');
  expect(scrub && root.textContent.includes('Fixture'),'Premiere sequence or jog controls missing');
  scrub.value='-5';
  scrub.dispatchEvent(new Event('input'));
  expect(!creativeCommands.length,'Scrub triggered before release');
  scrub.dispatchEvent(new Event('change'));
  await settle();
  root.querySelector('.widget-dial-control').dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight'}));
  await settle();
  expect(creativeCommands[0]?.delta===-5 && creativeCommands[1]?.delta===1,'Jog step mismatch');
  creative.setVisible(false);
  expect(!root.textContent.includes('Fixture'),'Sequence remained visible');
  creative.destroy();
  root.replaceChildren();
  const resolveTool=window.LastraCreativeWorkspace.mount(root,async()=>({status:'ready',app:'DaVinci Resolve',token:'r1',
    tools:[{name:'Frames',up:'next',down:'previous',enabled:true}],groups:[],keys:[],
    context:{timecode:'01:04:05;22',motion:'changed'}}),async()=>({ok:true}));
  resolveTool.setVisible(true);
  await settle();
  expect(root.querySelector('.widget-dial-face .creative-timecode')?.textContent==='01:04:05;22' &&
    root.textContent.includes('Playhead moved'),'Resolve timecode or motion status missing');
  resolveTool.destroy();
  root.replaceChildren();
  const lightingCommands=[];
  const lighting=window.LastraDeskLighting.mount(root,async()=>({revision:'test',port:6742,
    presets:[{name:'Streaming',devices:['Device'],color:'#33ff00'}]}),async command=>{
    lightingCommands.push(command);
    return {ok:true,token:'reviewed',devices:['Device']};
  });
  lighting.setVisible(true);
  await settle();
  root.querySelector('.linked-items button').click();
  await settle();
  expect(lightingCommands[0].action==='review' && root.textContent.includes('Confirm within'),'Scene did not require review');
  root.querySelector('.power-card button').click();
  await settle();
  expect(lightingCommands[1].token==='reviewed' && lightingCommands[1].color==='#33ff00','Scene confirmation changed');
  lighting.destroy();
  root.replaceChildren();
  const writes=[];
  const surface=window.LastraSurfaces.mount(root,async()=>({items:[{name:'Mixer',kind:'osc',status:'ready',fader:true,value:72}]}),
    async command=>{writes.push(command);return {ok:true};});
  surface.setVisible(true);
  await settle();
  const fader=root.querySelector('input[type=range]');
  expect(fader?.value==='72' && !writes.length,'External feedback did not settle');
  fader.value='28';
  fader.dispatchEvent(new Event('input'));
  await settle();
  expect(writes.length===1 && writes[0].value===28,'Feedback loop or missing fader command');
  surface.destroy();
  root.replaceChildren();
  let selected=null;
  const account=window.LastraLinkedAccounts.mount(root,async()=>({status:'ready',accounts:[{id:'one',name:'Team'}],
    selected,at:Date.now(),broadcast:true,live:true,chat:'connected',items:[{id:'example',name:'Meeting',detail:'<img> Private',marker:true}]}),async command=>{
    selected=command.account;return {ok:true};
  });
  account.setVisible(true);
  await settle();
  expect(!root.innerText.includes('Private'),'Loaded account without consent');
  root.querySelector('button').click();
  await settle();
  expect(root.innerText.includes('Private') && !root.querySelector('.linked-items img, img[src]') && root.querySelector('.linked-preview')?.hidden,'Invalid account card');
  expect(root.innerText.includes('Add marker') && root.innerText.includes('Chat connected'),'Live chat controls missing');
  account.setVisible(false);
  expect(!root.textContent.includes('Private'),'Hidden card retained private text');
  account.destroy();
  const { preview, renderers } = window.LastraInfoWidgets;
  const { defaultSettings } = window.LastraWidgetLayout;
  for (const type of Object.keys(renderers)) {
    const sample = preview(type, defaultSettings(type));
    root.append(sample);
    expect(sample.innerText.includes('Sample') && !sample.innerText.includes('undefined'), 'Invalid preview ' + type);
  }
  for (const type of ['next-event', 'feed-list', 'world-clock', 'simhub']) {
    const widget = renderers[type]({ type, settings: defaultSettings(type) });
    root.append(widget.root);
    widget.setVisible(true);
    await settle();
    expect(widget.root.innerText && !widget.root.innerText.includes('Private event') && !widget.root.querySelector('img'), type);
    if (type === 'simhub') {
      expect(widget.root.innerText.includes('1130 RPM') && widget.root.dataset.flag === 'blue', 'SimHub state');
      widget.draw({status:'offline'});
      expect(!widget.root.innerText.includes('1130') && !widget.root.dataset.flag, 'Clear obsolete racing data');
    }
    if (type === 'feed-list') widget.root.querySelector('button').click();
    widget.setVisible(false);
  }
  const agenda = renderers['next-event']({ type: 'next-event', settings: { detail: 'title' } });
  root.append(agenda.root);
  Object.assign(agenda.root.style, { width: '260px', height: '150px' });
  const at = Date.now();
  const agendaEvents = [
    { title: 'Active', startAt: at - 60000, endAt: at + 60000, join: 'active' },
    ...Array.from({ length: 6 }, (_, index) => ({
      title: 'Upcoming ' + index, startAt: at + (index + 2) * 60000,
      endAt: at + (index + 3) * 60000, join: 'upcoming-' + index,
    })),
    { title: 'Finished', startAt: at - 120000, endAt: at - 60000, join: 'finished' },
  ];
  agenda.draw({ status: 'ready', source: 'outlook', events: agendaEvents });
  const list = agenda.root.querySelector('.event-list');
  const rows = [...list.children];
  expect(rows.length === 7 && rows[0].dataset.active === 'true', 'Daily agenda did not filter ended events');
  const join = rows[1].querySelector('button');
  expect(join.textContent === 'Join' && join.getBoundingClientRect().left >= rows[1].querySelector('.event-content').getBoundingClientRect().right,
    'Join button is not to the right of the meeting');
  expect(list.scrollHeight > list.clientHeight && window.getComputedStyle(list).touchAction === 'pan-y', 'Agenda is not touch-scrollable');
  list.scrollTop = 40;
  const position = list.scrollTop;
  agenda.draw({ status: 'ready', source: 'outlook', events: agendaEvents });
  expect(list.children[1] === rows[1] && list.scrollTop === position, 'Calendar refresh reset scrolling or remounted rows');
  join.click();
  await settle();
  expect(window.joined === 'upcoming-0', 'Join did not target the selected appointment');
  agenda.draw({ status: 'ready', source: 'outlook', events: agendaEvents.slice(1) });
  expect(list.firstElementChild === rows[1], 'Ended meeting was not removed without disturbing remaining rows');
  agenda.draw({ status: 'ready', source: 'outlook', events: [] });
  expect(list.hidden && agenda.root.textContent.includes('No more events today'), 'Daily agenda empty state');
  agenda.root.remove();
  expect(window.opened.join(',') === '1,example', 'Incorrect feed entry');
  const layout = column => ({ column, row: 0, cols: 1, rows: 1 });
  root.replaceChildren();
  const deck = window.LastraWidgets.mount(root, [
    { type: 'world-clock', id: 'hidden', layout: layout(0), visibility: { when: 'alerts', collapse: true } },
    { type: 'world-clock', id: 'next', layout: layout(1) },
  ]);
  deck.setVisible(true);
  expect(root.children.length === 1 && root.firstElementChild.style.gridColumnStart === '1', 'Conditional collapse');
  const next = root.firstElementChild;
  const setCount = count => window.LastraWidgets.setConditions({ badges: { alerts: { count, status: 'ready' } } });
  setCount(1);
  expect(root.children.length === 2 && next.style.gridColumnStart === '2', 'Conditional unhide');
  deck.setVisible(false);
  setCount(0);
  deck.setVisible(true);
  expect(root.children.length === 1 && root.firstElementChild === next, 'Unaffected widget remounted');
  deck.destroy();
  setCount(1);
  expect(!root.children.length, 'Destroyed widget revived');
  const packages = window.LastraWidgets.mount(root,[
    {type:'world-clock', id:'clock-package', layout:layout(0),isolation:{version:1,scope:'clock'}},
    {type:'world-clock', id:'bad-package', layout:layout(1),isolation:{version:2,scope:'clock'}},
  ]);
  packages.setVisible(true);
  for (let i=0; i<100 && !root.querySelector('iframe[data-ready]'); i++) await new Promise(resolve=>window.setTimeout(resolve,30));
  const frame = root.querySelector('iframe[data-ready]');
  expect(frame && frame.contentDocument === null && frame.sandbox.value === 'allow-scripts','Missing opaque widget frame ' + root.innerText);
  expect(root.innerText.includes('Incompatible package bridge.'),'Broken widget was not isolated');
  packages.setVisible(false);
  expect(!frame.isConnected,'Package retained a hidden frame');
  packages.destroy();
  const focused = window.LastraWidgets.mount(root, [
    { type: 'world-clock', id: 'large', layout: layout(0), expandable: true, banner: 'muted' },
    { type: 'world-clock', id: 'other', layout: layout(1), banner: 'live' },
  ]);
  focused.setVisible(true);
  const focus = window.LastraWidgetFocus;
  const strip = () => document.querySelector('.widget-status-strip');
  focus.audio({ sampledAt: Date.now(), inputs: [{ muted: true },{ muted: false }] });
  expect(!strip(), 'A live microphone was reported as muted');
  focus.audio({ sampledAt: Date.now(), inputs: [{ muted: true }] });
  focus.obs({ status: 'connected', streaming: { active: true } });
  expect(strip()?.textContent === 'MIC MUTED  ·  ON AIR', 'Missing status indicators');
  const tile = root.querySelector('.widget-expandable .lastra-widget');
  root.querySelector('.widget-expand').click();
  const dialog = document.querySelector('dialog.widget-focus[open]');
  expect(dialog?.contains(tile) && dialog.offsetWidth === window.innerWidth, 'Widget did not expand');
  expect(strip()?.textContent === 'MIC MUTED', 'Covered widget still active');
  dialog.querySelector('button').click();
  await settle();
  expect(root.contains(tile) && !document.querySelector('.widget-focus'), 'Widget identity lost on return');
  expect(strip()?.textContent.includes('ON AIR'), 'Status did not resume');
  focus.audio({ sampledAt: Date.now() - 4000, inputs: [{ muted: true }] });
  expect(strip()?.textContent === 'ON AIR', 'Stale mute banner');
  strip().click();
  focus.obs({ status: 'connected', streaming: { active: true } });
  expect(!strip(), 'Dismissal lost on unchanged data');
  focus.obs({ status: 'disconnected' });
  focus.obs({ status: 'connected', streaming: { active: true } });
  expect(strip()?.textContent === 'ON AIR', 'New state was suppressed');
  root.querySelector('.widget-expand').click();
  focused.destroy();
  await settle();
  expect(!strip() && !document.querySelector('.widget-focus'), 'Focus survived widget removal');
  const calls = [];
  async function dispatch(command) {
    calls.push(command.action);
    if (command.action === 'control') return command.confirmation ? { ok: true, sent: true } : { ok: true, challenge: 'first' };
    return { ok: true };
  }
  async function click(text) {
    const control = [...root.querySelectorAll('button')].find(item => item.innerText.includes(text));
    expect(control && !control.disabled, 'Missing button ' + text);
    control.click();
    await settle();
  }
  async function check(provider, sample, actions, expected) {
    const view = provider.mount(root, async () => sample, dispatch);
    view.setVisible(true);
    await settle();
    await actions();
    view.destroy();
    expect(calls.join(',') === expected, 'Unexpected sequence ' + calls.join(','));
    root.replaceChildren();
    calls.length = 0;
  }
  const group = rows => ({ status: 'ready', rows });
  await check(window.LastraGitHubChecks, { status: 'ready', repositories: [{
    id: 'one', label: 'Repo', repository: 'owner/repo', runs: group([{ id: 1, name: 'Tests', state: 'failed' }]),
    issues: group([{ name: 'Fix', id: 10 }]), pulls: group([{ id: 3, name: 'Check', requested: true }]),
  }] }, async () => {
    expect(root.innerText.includes('Tickets 1'), 'Missing GitHub count');
    await click('Across repositories');
    await click('Open failed job');
    await click('Fix');
  }, 'failed-job,open,stop');
  await check(window.LastraLocalAI, { status: 'ready', runtimes: [{ label: 'Local', port: 11434,
    rows: [{ name: 'model', loaded: true, token: 'one', vram: 134217728 }] }] }, async () => {
    expect(root.innerText.includes('128 MiB'), 'Missing model memory');
    await click('Unload');
    expect(!calls.includes('unload'), 'Premature unload');
    await click('Confirm unload');
  }, 'unload,stop');
  const row = { id: 'light.desk', name: 'Desk lamp', available: true, state: 'on', details: ['50%'], favourite: true,
    room: 'Study', domain: 'light', revision: 'one', controls: [{ id: 'off', label: 'Turn off' }] };
  await check(window.LastraHomeAssistant, { ...group([row, { ...row, room: 'Kitchen', favourite: false,
    name: 'Plug', id: 'switch.plug', available: false, controls: [] }]), revision: 'v1' }, async () => {
    await click('Favourites');
    expect(!root.innerText.includes('Plug') && root.innerText.includes('Desk lamp'), 'Incorrect favourites');
    await click('Scenes');
    expect(root.innerText.includes('No matching devices'), 'Incorrect scene filter');
    await click('Study');
    await click('Turn off');
    await click('Cancel');
    await click('Turn off');
    await click('Confirm');
    await click('Open dashboard');
  }, 'control,cancel,control,control,dashboard,stop');
  await check(window.LastraHomeAssistant, { ...group([{ ...row, pair: 'pair', controls: [], available: false }]),
    local: true, config: 'test', discover: ['wled'], found: [{ kind: 'wled', host: '192.168.10.1' }] }, async () => {
    expect(root.innerText.includes('192.168.10.1') && !root.innerText.includes('Open dashboard'), 'Local discovery');
    await click('Search LAN');
    await click('Pair after pressing');
  }, 'discover,pair,stop');
  await check(window.LastraFlight, { status: 'ready', actions: ['autopilot', 'landing', 'less', 'more'],
    state: { revision: 'fresh', hasAutopilot: true, retractable: true, ground: true, gear: true, flaps: 2, positions: 3 } }, async () => {
    await click('Autopilot');
    await click('Gear and lights');
    expect(root.querySelector('.flight-key').disabled, 'Gear on the ground');
    await click('Landing lights');
  }, 'autopilot,landing,stop');
  await check(window.LastraFlight, { status: 'offline', actions: [] }, async () => {
    expect(root.querySelectorAll('.flight-key:disabled').length === 3, 'Unavailable flight controls');
    await click('Gear and lights');
    expect(root.querySelectorAll('.flight-key:disabled').length === 2, 'Offline airframe controls');
  }, 'stop');
  const metric = { id: 'a', host: 'NAS', service: 'Lab', name: 'Value', status: 'ready' };
  const metrics = ['availability', 'ups', 'backup', 'free-space'].map((display, i) =>
    ({ ...metric, display, value: [1, 0, 1800000000, 1073741824][i] }));
  await check(window.LastraPrometheus, { status: 'ready', sources: [
    { id: 'one', provider: 'grafana', name: 'Metrics', metrics },
    { id: 'two', name: 'Errors', provider: 'loki', dashboardRevision: 'ok',
      metrics: [{ ...metric, events: [{ at: 1800000000000, text: '<img> test' }] }] },
  ] }, async () => {
    for (const text of ['Online', 'On battery', 'GiB free', '<img> test']) expect(root.innerText.includes(text), text);
    expect(!root.querySelector('img'), 'Log interpreted as markup');
    await click('test');
    await click('Open dashboard');
  }, 'open-event,open-dashboard,stop');
  const desktop = window.LastraDesktop.mount(root,async () => ({status:'available',
    pins:[{id:'p',app:'App',running:true}],windows:[{id:'w',title:'Draft <img>',app:'App',allowed:true}]}),
  async command => {
    calls.push(command);
    if (command.action === 'arrange') return {ok:true,token:'one',screens:['Main','Secondary']};
    return {ok:true,results:[{id:'a',file:'notes.txt',open:true,bytes:1024,date:'2026-01-01'},
      {id:'b',file:'script.ps1',open:false,bytes:42,date:'2026-02-02'}]};
  });
  desktop.setVisible(true);
  await settle();
  expect(root.innerText.includes('● App') && !root.querySelector('img'), 'Window titles and app status');
  const arrangeButton = text => [...root.querySelectorAll('button')].find(item => item.innerText === text).click();
  arrangeButton('Arrange');
  await settle();
  arrangeButton('Secondary');
  arrangeButton('Bottom right');
  await settle();
  expect(calls.at(-1)?.zone === 'se' && calls.at(-1).display === 1 && calls.at(-1).token === 'one','Window placement');
  arrangeButton('Arrange');
  await settle();
  arrangeButton('Virtual desktops');
  arrangeButton('3');
  await settle();
  expect(calls.at(-1)?.desktop === 3 && calls.at(-1).id === 'w','Virtual desktop selection');
  root.querySelector('[data-desktop-tab=files]').click();
  const field = root.querySelector('input[name=extension]');
  field.value = 'txt';
  field.dispatchEvent(new Event('input'));
  const chip = [...root.querySelectorAll('button')].find(item => item.innerText.includes('txt ×'));
  expect(!!chip,'Missing file chip');
  const fileSearch = [...root.querySelectorAll('button')].find(item => item.innerText === 'Search');
  fileSearch.click();
  await settle();
  expect(root.querySelectorAll('[data-desktop-action=open]').length === 1 &&
    root.querySelectorAll('[data-desktop-action=show]').length === 2,'Scripts must be reveal-only');
  chip.click();
  expect(!field.value && fileSearch.disabled && !root.querySelector('.desktop-card'),'Stale file results');
  desktop.destroy();
  const tabs = window.LastraBrowserTabs.mount(root,async () => ({status:'ready',revision:'fresh',tabs:[
    {id:9,title:'<img> Music',origin:'https://radio.example',audible:true},
    {id:8,title:'Notes',origin:'https://notes.example',pinned:true},
  ]}),async command => calls.push(command));
  tabs.setVisible(true);
  await settle();
  arrangeButton('Playing audio');
  expect(root.innerText.includes('Music') && !root.querySelector('img') && !root.innerText.includes('Notes'),'Shared audio tab filter');
  arrangeButton('Mute tab');
  await settle();
  expect(calls.at(-1)?.revision === 'fresh' && calls.at(-1).id === 9 && calls.at(-1).action === 'mute','Browser control revision');
  tabs.destroy();
  expect(!root.innerText.includes('Music'),'Clear shared titles when hidden');
  const notices = window.LastraNotifications.mount(root,async () => ({status:'ready',private:true,muted:[],
    rows:[{key:'one',name:'Mail <img>',hidden:true},{key:'two',name:'Teams',caller:'Sample',token:'current',at:Date.now()}]}),
  async command => calls.push(command));
  notices.setVisible(true);
  await settle();
  expect(!root.querySelector('img') && root.innerText.includes('Sample'),'Private notification and call card');
  arrangeButton('Decline');
  await settle();
  expect(calls.at(-1)?.token==='current' && calls.at(-1)?.action==='decline','Decline only the displayed call');
  notices.destroy();
  expect(calls.at(-1)?.action==='pause' && !root.innerText.includes('Sample'),'Hide notifications and pause the listener');
  const discord = window.LastraDiscord.mount(root,async () => ({status:'ready',windowsMute:true,
    mixer:{token:'revision',level:50,muted:false},enabled:true,voice:{mute:false,deaf:true},channels:[{id:'one',name:'<img> Team'}]}),
  async command => calls.push(command));
  discord.setVisible(true);
  await settle();
  expect(!root.querySelector('img') && root.innerText.includes('Discord mute · Off') &&
    root.innerText.includes('Windows microphone mute · On'),'Voice indicators and safe channel labels');
  arrangeButton('+5');
  await settle();
  expect(calls.at(-1)?.action==='up' && calls.at(-1)?.token==='revision','Discord mixer revision');
  discord.destroy();
  const mod = window.LastraVoicemod.mount(root,async () => ({status:'ready',revision:'fresh',voice:'plain',hear:false,changer:true,
    voices:[{id:'plain',name:'Normal'},{id:'low',name:'Deep'}]}),async command => calls.push(command));
  mod.setVisible(true);
  await settle();
  expect(root.innerText.includes('● Normal') && root.innerText.includes('Hold'),'Selected effect feedback');
  arrangeButton('Deep');
  await settle();
  expect(calls.at(-1)?.action==='select' && calls.at(-1)?.id==='low','Direct voice selection');
  mod.destroy();
  expect(calls.at(-1)?.action==='disconnect','Disconnect hidden voice tools');
  const submix = window.LastraSubmixes.mount(root,async () => ({status:'ready',edition:'Banana',revision:'current',
    mixes:['A1','B1'].map(id=>({id,gain:-8,mute:false,strips:[{index:0,routed:false}]}))}),async command=>calls.push(command));
  submix.setVisible(true);
  await settle();
  expect(root.innerText.includes('Monitor mix') && root.innerText.includes('Stream mix'),'Distinct output labels');
  arrangeButton('Input 1 → B1 · Off');
  await settle();
  expect(calls.at(-1)?.action==='route' && calls.at(-1)?.mix==='B1' && calls.at(-1)?.index===0,'Target stream input');
  submix.destroy();
  const agentCalls = [];
  const dashboard = window.LastraAgentActivity.mount(root,async () => ({status:'ready',
    runs:[{id:'one',revision:4,state:'waiting',project:'Lastra',agent:'Fixture',updatedAt:Date.now(),
      summary:'Deck test',request:'Review <img>',waitReason:'Local review',linkId:'review'}],
    saved:[{id:'review',name:'Review session',project:'Lastra',state:'running',host:'example.org'}],
    claude:[{session:'cli',project:'Workspace',terminalAvailable:true,state:'approval'}],
  }),async command => { agentCalls.push(command); return {ok:true}; });
  dashboard.setVisible(true);
  await settle();
  const cards = root.querySelectorAll('.agent-activity-card');
  expect(cards.length === 3 && !root.querySelector('img') && root.innerText.includes('Review <img>'),'Combined agent dashboard');
  cards[0].querySelector('button').click();
  cards[2].querySelector('button').click();
  await settle();
  expect(agentCalls[0].runId === 'one' && agentCalls[0].revision === 4 && agentCalls[1].action === 'claude-terminal','Agent link and terminal');
  dashboard.destroy();
  const workflowView = window.LastraAgentActivity.mount(root, async () => ({ status: 'ready', workflows: {
    jobs: [{ name: 'Local command', id: 'command', revision: 3, status: 'running', agent: 'abcd1234' }],
    routes: [{ id: 'report', page: 'work', revision: 'v1', prompt: 'Review <img>', project: 'Fixture',
      enabled: true, triggers: ['manual', 'meeting'], cooldownSeconds: 30, sent: 0, agent: 'abcd1234' }],
  } }), async command => { agentCalls.push(command); return { ok: true }; });
  workflowView.setVisible(true);
  await settle();
  const [jobCard, ruleCard] = root.querySelectorAll('.agent-activity-card');
  expect(!root.querySelector('img') && ruleCard.innerText.includes('Review <img>'), 'Literal workflow review');
  ruleCard.querySelector('button').click();
  await settle();
  const handoff = agentCalls.at(-1);
  expect(handoff.action === 'workflow-send' && handoff.agent === 'abcd1234' && handoff.page === 'work', 'Targeted handoff');
  jobCard.querySelector('button').click();
  expect(agentCalls.at(-1) === handoff, 'First stop tap asks for confirmation');
  jobCard.querySelector('button').click();
  await settle();
  expect(agentCalls.at(-1).action === 'workflow-stop' && agentCalls.at(-1).revision === 3, 'Stop selected command');
  workflowView.destroy();
  const captures = window.LastraCaptures.mount(root,async () => ({status:'ready',recent:[],app:'game.exe',target:'fixture'}),
    async command => ({ok:true,saved:command.action === 'screenshot' ? 'Saved sample.png' : null}));
  captures.setVisible(true);
  await settle();
  root.querySelectorAll('button')[1].click();
  await settle();
  expect(root.innerText.includes('Saved sample.png'),'Missing capture confirmation');
  root.querySelectorAll('button')[2].click();
  await settle();
  expect(root.innerText.includes('Save unconfirmed'),'Capture claimed success without a file');
  captures.destroy();
  return true;
}

app.whenReady().then(async () => {
  const directory = process.env.LASTRA_CHECK_DIR;
  if (!directory || path.resolve(directory) !== path.resolve(app.getPath('userData'))) throw Error('Expected isolated test data');
  const appViews = new AppViews(path.join(directory, 'fixture-views.json'));
  await appViews.change({ type: 'pin', viewId: 'vscode', pinned: true });
  const snapshot = appViews.snapshot();
  appViews.close();
  const window = new BrowserWindow({ show: false, width: 1200, height: 720, webPreferences: { backgroundThrottling: false } });
  const html = path.join(directory, 'integrations.html');
  const source = file => path.join(__dirname, '../src', file);
  const index = fs.readFileSync(source('renderer/index.html'), 'utf8');
  const start = index.indexOf('<section id="app-views-panel"');
  const end = index.indexOf('</section>', start);
  if (start < 0 || end < 0) throw Error('Missing app views panel');
  const scripts = ['shared/dom', 'shared/decisions', 'shared/widget-layout', 'renderer/widget-providers',
    'renderer/widget-components', 'renderer/widget-info', 'renderer/widget-focus', 'renderer/voice-widget', 'shared/widget-packages', 'renderer/package-widget', 'renderer/widgets', 'renderer/visible-feed', 'renderer/app-view-github',
    'renderer/app-view-meeting', 'renderer/virtual-dial', 'renderer/app-view-creative', 'renderer/app-view-lighting', 'renderer/app-view-peer', 'renderer/app-view-satellite', 'renderer/app-view-surfaces', 'renderer/app-view-connected', 'renderer/app-view-local-ai', 'renderer/app-view-home-assistant', 'renderer/app-view-flight', 'renderer/app-view-virtual-controller', 'renderer/app-view-prometheus', 'renderer/app-view-desktop', 'renderer/app-view-browser-tabs', 'renderer/app-view-notifications', 'renderer/app-view-voice-tools', 'renderer/app-view-submixes', 'renderer/app-view-captures', 'renderer/app-view-agent-activity', 'renderer/app-views'];
  fs.writeFileSync(html, [
    '<!doctype html><meta charset="UTF-8"><button id="app-views-tab">Apps</button>',
    '<link rel="stylesheet" href="' + pathToFileURL(source('renderer/widgets.css')).href + '">',
    '<link rel="stylesheet" href="' + pathToFileURL(source('renderer/app-view-connected.css')).href + '">',
    index.slice(start, end + '</section>'.length), '<div id="stage"><div id="fixture"></div></div>',
    '<script>(' + bridge.toString() + ')(' + JSON.stringify(snapshot).replaceAll('<', '\\u003c') + ')</script>',
    ...scripts.map(file => '<script src="' + pathToFileURL(source(file + '.js')).href + '"></script>'),
  ].join('\n'));
  const errors = [];
  window.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await window.loadFile(html);
  if (errors.length) throw Error(errors.join('\n'));
  const result = await window.webContents.executeJavaScript('(' + verify.toString() + ')()').catch(error=>{
    throw Error([error.message,...errors].join('\n'));
  });
  if (result !== true || errors.length) throw Error(errors.join('\n') || 'Integration checks failed');
  for (const [width,height,cols] of [[1440,450,4],[620,900,2]]) {
    window.setContentSize(width,height);
    await window.webContents.executeJavaScript(`(async()=>{
      const host=document.getElementById('fixture');
      host.replaceChildren();
      const surface=window.LastraSatellite.mount(host,async()=>({status:'ready',host:'127.0.0.1',
        session:'example',keys:Array.from({length:8},(_,i)=>({revision:i+1,text:'Input '+i}))}),async()=>true);
      surface.setVisible(true);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const grid=host.querySelector('.satellite-grid');
      if (getComputedStyle(grid).gridTemplateColumns.split(' ').length!==${cols} || grid.scrollWidth>grid.clientWidth+1)
        throw Error('Satellite surface overflow or incorrect column count at '+window.innerWidth);
      surface.destroy();
    })()`);
  }
  await window.loadFile(path.join(__dirname,'../extensions/lastra-mcp/layout.html'));
  await window.webContents.executeJavaScript(`(async()=>{
    const send=data=>window.dispatchEvent(new MessageEvent('message',{source:window,data:{jsonrpc:'2.0',...data}}));
    send({id:1,result:{protocolVersion:'2026-01-26'}});
    const layout={page:'Fixture <img>',grid:{cols:3,rows:1},orientation:'landscape',editing:[],
      sheets:[{keys:[{id:'one',layout:{column:0,row:0,cols:1,rows:1}}],widgets:[]},
      {keys:[],widgets:[{id:'two',type:'clock',layout:{column:1,row:0,cols:2,rows:1}}]}],
      bar:{keys:[{id:'always',column:1,span:1}]}};
    send({method:'ui/notifications/tool-result',params:{structuredContent:layout}});
    const byId=id=>document.getElementById(id);
    if (byId('deck').innerText!=='one' || document.querySelector('img') || byId('bar').innerText!=='always') throw Error('Layout app rendering failed');
    byId('sheet').selectedIndex=1;
    byId('sheet').dispatchEvent(new Event('change'));
    byId('deck').firstElementChild.click();
    if (!byId('detail').textContent.includes('2 × 1')) throw Error('Layout inspector did not select the widget');
    byId('filter').value='clock';
    byId('filter').dispatchEvent(new Event('input'));
    if (!byId('bar').querySelector('.dim') || byId('deck').querySelector('.dim')) throw Error('Layout inspector filtering failed');
    send({id:4,method:'ui/resource-teardown'});
    if (byId('bar').textContent || byId('deck').textContent) throw Error('Layout inspector retained data');
  })()`);
  if (errors.length) throw Error(errors.join('\\n'));
  console.log('MCP layout resource, sheet switching, item inspection, filtering and teardown verified.');
  console.log('App search, activation, widget previews and integration controls verified with simulated devices.');
  await require('./openaction-pilot').pilot();
  app.quit();
}).catch(error => { console.error(error); app.exit(1); });
