'use strict';

const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {PowerShellWorker}=require('./powershell-worker');

const applications={teams:['ms-teams.exe'],zoom:['zoom.exe'],meet:['chrome.exe','msedge.exe']};
const actions=new Set(['mute','unmute','camera-on','camera-off','leave']);
const script=`
if (-not ('LastraMeeting' -as [type])) {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
  Add-Type -Path $env:LASTRA_CALL_SOURCE -ReferencedAssemblies @(
    [Windows.Automation.AutomationElement].Assembly.Location,
    [Windows.Automation.ControlType].Assembly.Location
  )
}
if ($env:LASTRA_CALL_BACKGROUND -eq '1') {
  if ($env:LASTRA_CALL_ACTION -in @('ring-direct','answer-direct','decline-direct')) {
    [LastraMeeting]::IncomingDirect([long]$env:LASTRA_CALL_HANDLE,[uint32]$env:LASTRA_CALL_PID,$env:LASTRA_CALL_PERSON,($env:LASTRA_CALL_ACTION -replace '-direct$',''))
  } elseif ($env:LASTRA_CALL_ACTION -in @('ring','answer','decline')) {
    [LastraMeeting]::IncomingBackground([long]$env:LASTRA_CALL_HANDLE,[uint32]$env:LASTRA_CALL_PID,$env:LASTRA_CALL_PERSON,$env:LASTRA_CALL_ACTION)
  } else {
    [LastraMeeting]::InspectBackground([long]$env:LASTRA_CALL_HANDLE,[uint32]$env:LASTRA_CALL_PID,$env:LASTRA_CALL_ACTION)
  }
} elseif ($env:LASTRA_CALL_ACTION -in @('ring','answer','decline')) {
  [LastraMeeting]::Incoming([long]$env:LASTRA_CALL_HANDLE,[uint32]$env:LASTRA_CALL_PID,$env:LASTRA_CALL_PERSON,$env:LASTRA_CALL_ACTION)
} else {
  [LastraMeeting]::Inspect([long]$env:LASTRA_CALL_HANDLE,[uint32]$env:LASTRA_CALL_PID,$env:LASTRA_CALL_APP,$env:LASTRA_CALL_ACTION)
}
`;

class MeetingView {
  constructor(app,{foreground,teamsWindows,allowed,windowsMute,agenda,platform=process.platform,
    worker=new PowerShellWorker({mta:true,idleMs:10000}),now=Date.now}) {
    Object.assign(this,{app,foreground,teamsWindows,allowed,windowsMute,agenda,platform,worker,now});
    this.generation=0;
  }
  target() {
    if (this.platform!=='win32' || !this.allowed()) return null;
    const target=this.foreground();
    return target?.windowId && target.pid && applications[this.app].includes(target.executable) ? {id:target.id,windowId:target.windowId,pid:target.pid}:null;
  }
  targets(incoming=false) {
    if (this.platform!=='win32' || !this.allowed()) return [];
    if (this.app!=='teams' || !this.teamsWindows) return [this.target()].filter(Boolean);
    try {
      const candidates=this.teamsWindows(incoming).filter(target=>target.windowId && target.pid &&
        applications.teams.includes(target.executable));
      return candidates.length>8?[]:candidates;
    } catch { return []; }
  }
  targetPresent(target,incoming=false) {
    return this.targets(incoming).some(candidate=>candidate.id===target.id && candidate.pid===target.pid && candidate.windowId===target.windowId);
  }
  validRoles(found) {
    return found.includes('leave') && found.every(role=>actions.has(role)) &&
      found.includes('mute')!==found.includes('unmute') && !(found.includes('camera-on') && found.includes('camera-off'));
  }
  async findTarget(action='read',caller='') {
    const generation=this.generation;
    let match=null;
    const incoming=action==='ring' || action==='ring-direct';
    for (const target of this.targets(incoming)) {
      if (generation!==this.generation || !this.allowed()) return null;
      let raw;
      try { raw=await this.inspect(target,action,caller); }
      catch { return null; } // An unresponsive candidate makes selection uncertain.
      const found=raw.split(',');
      if (action==='ring-direct'?!/^ring:[a-f0-9]{64}$/.test(raw):action==='ring'?raw!=='ring':!this.validRoles(found)) continue;
      if (match) return null;
      match={target,found,...(action==='ring-direct'?{ringToken:raw}:{})};
    }
    return match && generation===this.generation && this.targetPresent(match.target,incoming)?match:null;
  }
  async inspect(target,action,caller='',background=this.app==='teams' && Boolean(this.teamsWindows)) {
    const controller=this.controller=new AbortController();
    try {
      const result=await this.worker.run(script,{timeout:2600,maxBuffer:160,signal:controller.signal,env:{
        LASTRA_CALL_SOURCE:path.join(__dirname,'meeting-controls.cs'),LASTRA_CALL_HANDLE:String(target.windowId),
        LASTRA_CALL_PID:String(target.pid),LASTRA_CALL_APP:this.app,LASTRA_CALL_ACTION:action,
        LASTRA_CALL_PERSON:caller,LASTRA_CALL_BACKGROUND:background?'1':'0',
      }});
      return result.trim();
    } finally {if (controller===this.controller) this.controller=null;}
  }
  stop() {
    this.generation++;
    this.controller?.abort();
    this.current=this.challenge=null;
  }
  dispose() {this.stop();this.worker.dispose();}
  async snapshot() {
    if (!this.allowed()) return {status:'blocked'};
    if (this.busy) return {status:'busy'};
    this.busy=true;
    const generation=this.generation;
    try {
      const event=await this.agenda.forMeeting(this.app).catch(()=>null);
      if (generation!==this.generation || !this.allowed()) return {status:'blocked'};
      const base={event,windowsMute:this.windowsMute()};
      const match=await this.findTarget();
      if (generation!==this.generation || !this.allowed()) return {status:'blocked'};
      this.current=null;
      if (!match) return {...base,status:'inactive'};
      const {target,found}=match;
      const token=randomUUID();
      this.current={target,token,found,at:this.now()};
      return {...base,status:'ready',token,mute:found.includes('unmute'),
        camera:found.includes('camera-on')?false:found.includes('camera-off')?true:null};
    } finally {this.busy=false;}
  }
  // Agents see only the foreground call the user is already viewing on Lastra.
  agentState() {
    const state=this.current;
    const target=this.target();
    if (!state || !target || this.challenge || state.target.id!==target.id || state.target.pid!==target.pid ||
        state.target.windowId!==target.windowId || this.now()-state.at>6000 || this.now()<state.at) return;
    return {app:this.app,id:JSON.stringify([this.app,String(target.id),String(target.windowId),target.pid,this.generation]),
      muted:state.found.includes('unmute'),
      camera:state.found.includes('camera-on')?false:state.found.includes('camera-off')?true:null};
  }
  async reduceExposure(id,action,allowed) {
    if (!['mute','camera-off'].includes(action) || !allowed() || this.agentState()?.id!==id || this.busy) return false;
    const target=this.current.target;
    this.busy=true;
    try {
      const fresh=(await this.inspect(target,'read','',false)).split(',');
      if (!fresh.includes(action) || !fresh.includes('leave') || !allowed() || this.agentState()?.id!==id ||
          fresh.slice().sort().join()!==this.current.found.slice().sort().join()) return false;
      this.current=null;
      if (await this.inspect(target,action,'',false)!=='sent') return false;
    } finally { this.busy=false; }
    if (!allowed()) return false;
    await this.snapshot();
    return allowed() && this.agentState()?.id===id;
  }
  // Direct, user-initiated deck action. Re-discover the exact call rather than sending a hotkey to another app.
  async toggle(control,verify=()=>{}) {
    if (this.app!=='teams' || this.busy || !this.allowed() || !['microphone','camera','answer','decline','leave'].includes(control))
      throw Error('Teams meeting control unavailable');
    const generation=this.generation;
    this.busy=true;
    try {
      const incoming=control==='answer' || control==='decline';
      const match=await this.findTarget(incoming?'ring-direct':'read');
      if (!match) throw Error(incoming?'No unique accessible incoming Teams call was found':'No unique accessible Teams meeting was found');
      const action=incoming?control+'-direct':control==='leave'?'leave':control==='microphone' ?
        (match.found.includes('mute')?'mute':'unmute') :
        match.found.includes('camera-on')?'camera-on':match.found.includes('camera-off')?'camera-off':null;
      verify();
      if (!action || generation!==this.generation || !this.allowed() || !this.targetPresent(match.target,incoming))
        throw Error('Teams call changed or control is unavailable');
      this.current=this.challenge=null;
      if (await this.inspect(match.target,action,match.ringToken??'')!=='sent') throw Error('Teams call changed or control is unavailable');
      return 'Teams control sent';
    } finally {this.busy=false;}
  }
  async change(command) {
    const failed={ok:false};
    if (command.action==='stop') {this.stop();return {ok:true};}
    if (this.busy || !this.allowed()) return failed;
    const generation=this.generation;
    const valid=()=>generation===this.generation && this.allowed();
    this.busy=true;
    try {
      if (command.action==='join') {
        const event=await this.agenda.forMeeting(this.app);
        if (!event?.join || command.token!==event.join || !valid()) return failed;
        await this.agenda.join(event.join,valid);
        return {ok:true};
      }
      const state=this.current;
      if (!state || state.token!==command.token || !this.targetPresent(state.target) ||
          !state.found.includes(command.action) || this.now()-state.at>12000 || this.now()<state.at) return failed;
      if (['unmute','camera-on','leave'].includes(command.action)) {
        const prior=this.challenge;
        this.challenge=null;
        if (!command.confirm) {
          this.challenge={confirm:randomUUID(),state,action:command.action};
          return {ok:true,confirm:this.challenge.confirm};
        }
        if (prior?.state!==state || prior.action!==command.action || prior.confirm!==command.confirm) return failed;
      }
      if (this.app==='teams' && this.teamsWindows) {
        const match=await this.findTarget();
        if (!match || match.target.id!==state.target.id || !match.found.includes(command.action) || !valid()) return failed;
      }
      this.current=this.challenge=null;
      const result=await this.inspect(state.target,command.action);
      return {ok:valid() && result==='sent'};
    } catch {return failed;}
    finally {this.busy=false;}
  }
}

module.exports={MeetingView};
