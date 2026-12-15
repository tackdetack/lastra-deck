'use strict';

const {createHash,randomUUID} = require('node:crypto');
const path = require('node:path');
const {promisify} = require('node:util');
const exec = promisify(require('node:child_process').execFile);
const {compileDotNetHelper} = require('./dotnet-helper');

async function compileNotifications(cache,signal) {
  const manifest=path.join(__dirname,'notification-feed.manifest');
  const fingerprint=await require('node:fs/promises').readFile(manifest,'utf8');
  return compileDotNetHelper({cache,source:path.join(__dirname,'notification-feed.cs'),fingerprint,
    exeName:'LastraNotifications.exe',signal,args:['/target:exe','/optimize+','/r:System.Web.Extensions.dll',
      '/r:System.Runtime.WindowsRuntime.dll','/r:System.Windows.Forms.dll','/win32manifest:'+manifest]});
}

async function nativeRead(cache,request,signal) {
  const file = await compileNotifications(cache,signal);
  const result = await exec(file,[request ? 'enable' : 'read'],{windowsHide:true,signal,
    timeout:request ? 60000 : 10000,maxBuffer:1600000,encoding:'utf8'});
  return JSON.parse(result.stdout);
}

function incoming(lines) {
  for (const [pattern,index] of [
    [/^(?:Incoming call from|Chiamata in arrivo da) (.+)$/i,0],
    [/^(.+) (?:is calling you|ti sta chiamando)$/i,0],
    [/^(?:Incoming call|Chiamata in arrivo)$/i,1],
  ]) {
    const match = pattern.exec(lines[index] || '');
    if (match) return match[1] || lines[0];
  }
}

function normalise(data,now) {
  const clean = (value,n) => typeof value === 'string' ? value.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,n) : '';
  const rows = [];
  for (const item of data.rows.slice(0,40)) {
    const at = Date.parse(item?.at);
    const app = clean(item?.app,260), name = clean(item?.name,96);
    if (!app || !name || !Number.isSafeInteger(item.id) || !Number.isFinite(at) || at > now+1000 || !Array.isArray(item.lines)) continue;
    const lines = item.lines.slice(0,4).map(s => clean(s,320)).filter(Boolean);
    if (!lines.length) continue;
    const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
    const key = hash([app,item.id,at,lines]);
    const raw = data.icons?.[app];
    const icon = typeof raw === 'string' && raw.length <= 22000 && /^iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(raw)
      ? 'data:image/png;base64,'+raw : null;
    const caller = incoming(lines);
    rows.push({key,app:hash(app),name,icon,at,sender:lines[0],text:lines.slice(1).join('\n'),caller,
      teams:app.toLowerCase()==='msteams_8wekyb3d8bbwe!msteams'});
  }
  return rows.sort((a,b) => b.at-a.at);
}

class NotificationFeed {
  constructor({cache,available,session,confirm,meeting,changed,now=Date.now,read=nativeRead,supported=process.platform==='win32'}) {
    Object.assign(this,{cache,available,session,confirm,meeting,changed,now,read,supported});
    this.generation=0;
    this.reset();
  }

  reset(status='off') {
    this.generation++;
    this.pause();
    this.status=status;
    this.rows=[];
    this.muted=new Map();
    this.dismissed=new Set();
    this.private=true;
    this.lastRead=-Infinity;
    this.changed();
  }

  pause() {
    this.controller?.abort();
    this.lastRead=-Infinity;
    this.controller=null;
    this.reveal=null;
    this.ring=null;
    clearInterval(this.guard);
    this.guard=null;
  }

  count() {
    if (this.status!=='ready' || this.session()!==this.revision) return;
    return this.rows.filter(row => !this.muted.has(row.app) && !this.dismissed.has(row.key)).length;
  }

  valid() {
    return this.session()===this.revision && this.available();
  }

  async refresh(request=false) {
    if (this.controller) return;
    const controller=this.controller=new AbortController();
    this.guard ??= setInterval(() => {
      if (this.session()!==this.revision) this.reset();
      else if (!this.available()) this.pause();
    },400);
    this.guard.unref();
    try {
      const result=await this.read(this.cache,request,controller.signal);
      if (controller.signal.aborted || !this.valid()) return;
      if (result?.status!=='ready' || !Array.isArray(result.rows)) {
        this.reset(result?.status==='denied'?'denied':'unsupported');
        return;
      }
      this.rows=normalise(result,this.now());
      this.dismissed=new Set(this.rows.filter(row=>this.dismissed.has(row.key)).map(row=>row.key));
      this.lastRead=this.now();
      this.status='ready';
      this.changed();
    } catch {
      if (!controller.signal.aborted) this.reset('unsupported');
    } finally { if (controller===this.controller) this.controller=null; }
  }

  ringing() {
    return this.rows.filter(row=>row.caller && this.now()-row.at<45000 && this.now()>=row.at &&
      !this.muted.has(row.app) && !this.dismissed.has(row.key));
  }

  async snapshot() {
    if (!this.supported) return {status:'unsupported'};
    if (!this.available()) {this.pause();return {status:'off'};}
    if (this.status==='ready' && !this.valid()) this.reset();
    if (this.status==='ready' && !this.busy && this.now()-this.lastRead>=5000) await this.refresh();
    if (this.status!=='ready' || !this.valid()) return {status:this.status==='ready'?'off':this.status};
    const calls=this.ringing();
    const visible=row=>!this.private || (this.reveal?.key===row.key && this.reveal.until>this.now());
    const row=calls.length===1 && calls[0];

    const generation=this.generation;
    if (!this.busy) {
      const prior=this.ring;
      this.ring=null;
      const match=row?.teams && visible(row) && await this.meeting.findTarget('ring',row.caller).catch(()=>null);
      const target=match?.target;
      if (target && generation===this.generation && this.meeting.targetPresent(target,true) && this.valid() && visible(row)) {
        this.ring=prior?.target.id===target.id && prior.key===row.key ? prior : {key:row.key,target,token:randomUUID()};
      }
    }
    if (!this.valid() || generation!==this.generation) return {status:'off'};
    const rows=this.rows.filter(item=>!this.muted.has(item.app) && !this.dismissed.has(item.key)).map(item=>{
      const {key,name,icon,at,sender,text,caller}=item;
      if (!visible(item)) return {key,name,hidden:true};
      const ringing=calls.includes(item);
      return {key,name,icon,at,sender,text,caller:ringing?caller:null,token:ringing && this.ring?.key===key?this.ring.token:null};
    });
    return {status:'ready',private:this.private,rows,muted:[...this.muted].map(([id,name])=>({id,name}))};
  }

  async change({action,id,token}) {
    if (action==='pause') {this.pause();return {ok:true};}
    if (!this.supported || !this.available()) throw Error('Notifications unavailable');
    if (action==='disable') {this.reset();return {ok:true};}
    if (this.busy) throw Error('Notifications unavailable');
    this.busy=true;
    try {
      if (action==='enable' && this.status!=='ready') {
        const generation=this.generation;
        this.revision=this.session();
        if (await this.confirm('enable') && this.valid() && generation===this.generation) await this.refresh(true);
        return {ok:true};
      }
      if (!this.valid() || this.status!=='ready') throw Error('Notifications unavailable');
      const row=this.rows.find(item=>item.key===id);
      if (action==='privacy') {this.private=!this.private;this.reveal=null;this.ring=null;}
      else if (action==='unmute' && this.muted.has(id)) this.muted.delete(id);
      else if (!row || this.muted.has(row.app)) throw Error('Notification changed');
      else if (action==='reveal') this.reveal={key:id,until:this.now()+15000};
      else if (action==='mute') this.muted.set(row.app,row.name);
      else if (['answer','decline'].includes(action)) {
        const ring=this.ring;
        this.ring=null;
        if (!ring || ring.key!==id || token!==ring.token || !this.ringing().includes(row) ||
            !this.meeting.targetPresent(ring.target,true)) throw Error('Call changed');
        const generation=this.generation;
        if (!await this.confirm(action,row.caller)) return {ok:true,cancelled:true};
        if (!this.valid() || generation!==this.generation) throw Error('Call changed');
        await this.refresh();
        const calls=this.ringing();
        const match=await this.meeting.findTarget('ring',row.caller).catch(()=>null);
        if (!this.valid() || generation!==this.generation || calls.length!==1 || calls[0].key!==id ||
            match?.target.id!==ring.target.id || !this.meeting.targetPresent(ring.target,true) ||
            await this.meeting.inspect(ring.target,action,row.caller)!=='sent') throw Error('Call changed');
        this.dismissed.add(id);
      } else throw Error('Notification changed');
      this.changed();
      return {ok:true};
    } finally {this.busy=false;}
  }
}

module.exports={NotificationFeed,normalise,nativeRead,compileNotifications};
