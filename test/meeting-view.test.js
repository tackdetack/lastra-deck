'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {MeetingView}=require('../src/main/meeting-view');

function setup(app='teams',executable='ms-teams.exe') {
  const events=[];
  const state={id:'one',executable,pid:44,windowId:12n,enabled:true,now:0,roles:'leave,unmute,camera-on'};
  const view=new MeetingView(app,{foreground:()=>state,platform:'win32',allowed:()=>state.enabled,windowsMute:()=>false,now:()=>state.now,
    agenda:{forMeeting:async kind=>kind==='teams'?{join:'join'}:null,join:async token=>events.push(token)},
    worker:{async run(_script,{env}) {
      assert.equal(env.LASTRA_CALL_HANDLE,'12');
      assert.equal(env.LASTRA_CALL_PID,'44');
      assert.equal(env.LASTRA_CALL_APP,app);
      const action=env.LASTRA_CALL_ACTION;
      if (action==='read') return state.roles;
      if (!state.roles.split(',').includes(action)) return '';
      events.push(action);
      return 'sent';
    }},
  });
  return {view,state,events};
}

test('meeting status separates application mute, camera and the Windows microphone',async()=>{
  for (const [kind,exe] of [['teams','ms-teams.exe'],['zoom','zoom.exe'],['meet','chrome.exe'],['meet','msedge.exe']]) {
    const {view,state,events}=setup(kind,exe);
    const data=await view.snapshot();
    assert.equal(data.windowsMute,false);
    assert.equal(data.mute,true);
    assert.equal(data.camera,false);
    state.roles='leave,mute,camera-off';
    const current=await view.snapshot();
    assert.equal(current.camera,true);
    assert.equal((await view.change({action:'mute',token:current.token})).ok,true);
    assert.deepEqual(events,['mute']);
  }
});

test('meeting pages reject other foreground apps, lobbies, ambiguous controls and stale windows',async()=>{
  const {view,state,events}=setup();
  const {token}=await view.snapshot();
  state.id='two';
  assert.equal((await view.change({action:'leave',token})).ok,false);
  for (const roles of ['','mute','leave','leave,mute,unmute','leave,mute,camera-on,camera-off']) {
    state.roles=roles;
    assert.equal((await view.snapshot()).status,'inactive');
  }
  state.roles='leave,mute';state.executable='other.exe';
  assert.equal((await view.snapshot()).status,'inactive');
  assert.deepEqual(events,[]);
});

test('unmute, camera on and leave require a fresh single-use confirmation',async()=>{
  for (const action of ['unmute','camera-on','leave']) {
    const {view,state,events}=setup();
    const {token}=await view.snapshot();
    const {confirm}=await view.change({action,token});
    assert.ok(confirm);
    assert.deepEqual(events,[]);
    const command={action,token,confirm};
    assert.equal((await view.change(command)).ok,true);
    assert.equal((await view.change(command)).ok,false);
    assert.deepEqual(events,[action]);
    const fresh=await view.snapshot();
    state.now+=13000;
    assert.equal((await view.change({action,token:fresh.token})).ok,false);
  }
});

test('calendar links are scoped to the current app and a hidden view invalidates commands',async()=>{
  const {view,state,events}=setup();
  const {token}=await view.snapshot();
  view.stop();
  assert.equal((await view.change({action:'unmute',token})).ok,false);
  assert.equal((await view.change({action:'join',token:'wrong'})).ok,false);
  assert.ok((await view.change({action:'join',token:'join'})).ok);
  state.enabled=false;
  assert.equal((await view.change({action:'join',token:'join'})).ok,false);
  assert.deepEqual(events,['join']);
  assert.equal((await setup('zoom','zoom.exe').view.change({action:'join',token:'join'})).ok,false);
});

test('Teams controls resolve one verified background meeting while Chrome is foreground',async()=>{
  const foreground={id:'chrome',executable:'chrome.exe',pid:1,windowId:1n};
  const teams={id:'teams',executable:'ms-teams.exe',pid:44,windowId:12n};
  let candidates=[teams],roles='leave,mute,camera-off';
  const invoked=[];
  const view=new MeetingView('teams',{foreground:()=>foreground,teamsWindows:()=>candidates,platform:'win32',
    allowed:()=>true,windowsMute:()=>false,agenda:{forMeeting:async()=>null},worker:{async run(_script,{env}) {
      assert.equal(env.LASTRA_CALL_BACKGROUND,'1');
      if (env.LASTRA_CALL_ACTION==='read') return roles;
      invoked.push([env.LASTRA_CALL_HANDLE,env.LASTRA_CALL_ACTION]);
      return 'sent';
    }}});
  const data=await view.snapshot();
  assert.equal(data.status,'ready');
  assert.equal(data.camera,true);
  assert.equal(view.agentState(),undefined);
  assert.equal((await view.change({action:'camera-off',token:data.token})).ok,true);
  await view.toggle('microphone');
  assert.deepEqual(invoked,[['12','camera-off'],['12','mute']]);
  candidates=[teams,{...teams,id:'teams2',windowId:13n}];
  assert.equal((await view.snapshot()).status,'inactive');
  await assert.rejects(view.toggle('camera'),/unique/);
  candidates=[];
  assert.equal((await view.snapshot()).status,'inactive');
});
