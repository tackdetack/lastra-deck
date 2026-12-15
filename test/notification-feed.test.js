'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {NotificationFeed}=require('../src/main/notification-feed');
const {NavigationBadges}=require('../src/main/navigation-badges');

function setup(t) {
  const state={now:Date.UTC(2026,1,1),visible:true,session:1,approved:true,reads:[],invokes:[],target:{id:'4:15'}};
  const item={id:1,app:'MSTeams_8wekyb3d8bbwe!MSTeams',name:'Teams',at:new Date(state.now).toISOString(),
    lines:['Alice','Incoming call']};
  state.result={status:'ready',rows:[item,{...item,id:2,app:'mail',name:'Mail',lines:['Bob','private']}]};
  const badges=new NavigationBadges({notificationCount:()=>state.service?.count(),timerCount:()=>0,alertCount:()=>0,
    serviceChecks:()=>null,onChange:b=>{state.badges=b;}});
  state.service=new NotificationFeed({supported:true,available:()=>state.visible,session:()=>state.session,
    confirmed:false,confirm:async action=>{state.review?.(action);return state.approved;},now:()=>state.now,
    read:async (_cache,request,signal)=>{state.reads.push(request);state.signal=signal;return state.read?state.read():state.result;},
    changed:()=>badges.refresh(),meeting:{target:()=>state.target,
      targetPresent:target=>target.id===state.target?.id,
      findTarget:async ()=>!state.blocked && state.target?{target:state.target,found:['ring']}:null,
      inspect:async (target,action,name)=>{
      if (action==='ring') return state.blocked?'':'ring';
      state.invokes.push({target,action,name});return 'sent';
    }}});
  t.after(()=>{state.service.reset();badges.stop();});
  state.view=()=>state.service.snapshot();
  state.run=(action,row)=>state.service.change({action,id:row?.key,token:row?.token});
  state.reveal=async ()=>{
    await state.run('enable');
    await state.run('reveal',(await state.view()).rows[0]);
    return (await state.view()).rows[0];
  };
  return state;
}

test('notification permission is separate from view selection and Windows denial is never treated as an empty inbox',async t=>{
  const f=setup(t);
  assert.deepEqual(await f.view(),{status:'off'});
  f.approved=false;
  await f.run('enable');
  assert.deepEqual(f.reads,[]);
  f.approved=true;
  f.result={status:'denied'};
  await f.run('enable');
  assert.equal((await f.view()).status,'denied');
  assert.deepEqual(f.reads,[true]);
  assert.equal(f.badges.notifications,undefined);
});

test('private rows never send message content, mute is per app, badges omit disabled feeds and lock clears data',async t=>{
  const f=setup(t);
  await f.run('enable');
  const view=await f.view();
  assert.doesNotMatch(JSON.stringify(view),/Alice|Bob|Incoming|2026|MSTeams/i);
  assert.deepEqual(Object.keys(view.rows[0]),['key','name','hidden']);
  assert.equal(f.badges.notifications.count,2);
  await f.run('mute',view.rows[0]);
  assert.equal(f.badges.notifications.count,1);
  const {muted}=await f.view();
  assert.equal(muted[0].name,'Teams');
  await f.service.change({action:'unmute',id:muted[0].id});
  await f.run('privacy');
  assert.equal((await f.view()).rows[1].text,'private');
  f.visible=false;
  f.now+=9000;
  assert.equal((await f.view()).status,'off');
  assert.deepEqual(f.reads,[true]);
  f.session++;
  f.visible=true;
  assert.equal((await f.view()).status,'off');
  assert.equal(f.service.rows.length,0);
  assert.equal(f.badges.notifications,undefined);
});

test('pause aborts an outstanding read and a late reply cannot restore private data',async t=>{
  const f=setup(t);
  let release;
  f.read=()=>new Promise(resolve=>{release=resolve;});
  const pending=f.run('enable');
  await new Promise(resolve=>setImmediate(resolve));
  await f.run('pause');
  assert.equal(f.signal.aborted,true);
  release(f.result);
  await pending;
  assert.equal((await f.view()).status,'off');
});

test('an incoming Teams audio answer needs an exact fresh card, review and foreground readback, then retires the card',async t=>{
  const f=setup(t);
  const row=await f.reveal();
  assert.equal(row.caller,'Alice');
  assert.ok(row.token);
  assert.equal((await f.view()).rows[0].token,row.token);
  await f.run('answer',row);
  assert.deepEqual(f.invokes,[{target:f.target,action:'answer',name:'Alice'}]);
  assert.equal((await f.view()).rows.length,1);
  assert.equal(f.badges.notifications.count,1);
  await assert.rejects(f.run('answer',row));
});

test('ambiguous calls, changed caller, locked PC and foreground switches cannot invoke Teams',async t=>{
  for (const change of [f=>{f.result.rows[0].lines[0]='Other';},f=>{f.session++;},f=>{f.target={id:'5:6'};},
    f=>{f.result.rows.push({...f.result.rows[0],id:5});},f=>{f.now+=50000;}]) {
    const f=setup(t);
    const row=await f.reveal();
    f.review=()=>change(f);
    await assert.rejects(f.run('decline',row));
    assert.deepEqual(f.invokes,[]);
  }
});

test('unsupported call controls are absent and temporary reveals expire',async t=>{
  const f=setup(t);
  f.blocked=true;
  const row=await f.reveal();
  assert.equal(row.token,null);
  f.now+=16000;
  assert.equal((await f.view()).rows[0].hidden,true);
  await f.run('disable');
  assert.equal(f.service.rows.length,0);
});
