// @ts-check
'use strict';

const { randomUUID, createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { writeAtomic } = require('./write-atomic');
const { readResponseText } = require('./response-text');
const sax = require('sax');
const { readMonitorConfig, openMonitorConfig } = require('./monitoring-config');

const LIMIT = 512 * 1024;
const INTERVAL = 10 * 60000;
const clean = (s, length) => typeof s === 'string' ? s.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,length) : '';

function https(value, base = undefined) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) return null;
  try {
    const url = new URL(value,base);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

function normalizeSources(value) {
  const sources = value?.sources;
  if (value?.version !== 1 || !Array.isArray(sources) || sources.length > 12) throw Error('Use version 1 and up to 12 sources.');
  const used = new Set();
  return sources.map(item => {
    const { slot, kind, url, label, field, format = 'text', filter = '' } = item ?? {};
    if (!Number.isInteger(slot) || slot < 1 || slot > 12 || used.has(slot) || !['json','rss'].includes(kind) ||
        !https(url) || !clean(label,60) || typeof filter !== 'string' || filter.length > 80 ||
        !['number','text','percent','bytes'].includes(format) ||
        (kind === 'json' && (typeof field !== 'string' || !/^[\w-]{1,60}(?:\.[\w-]{1,60}){0,7}$/.test(field)))) {
      throw Error('Check source slots, HTTPS addresses and fields.');
    }
    used.add(slot);
    return {slot,kind,url:https(url),label:clean(label,60),field,format,filter:filter.trim().toLowerCase()};
  });
}

function extractValue(body,source) {
  let value = body;
  for (const key of source.field.split('.')) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value,key)) throw Error('Field unavailable');
    value = value[key];
  }
  if (source.format === 'text' && ['number','string','boolean'].includes(typeof value)) {
    const result = clean(String(value),160);
    if (result) return result;
  }
  if (!Number.isFinite(value)) throw Error('Invalid field type');
  if (source.format === 'bytes') return (value / 1048576).toFixed(1) + ' MiB';
  if (source.format === 'percent') return (value * 100).toFixed(1) + '%';
  return String(Number(value.toFixed(2)));
}

function entries(xml,source) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Unsupported XML');
  const parser = sax.parser(true);
  const stack = [], rows = [];
  let entry;
  let found = false;
  parser.onopentag = tag => {
    const name = tag.name.toLowerCase().split(':').pop();
    stack.push(name);
    if (stack.length > 48) throw Error('XML depth limit');
    if (stack.length === 1 && ['feed','rss','rdf'].includes(name)) found=true;
    if (!entry && (name === 'entry' || name === 'item')) entry = {depth:stack.length,title:'',link:'',pubdate:'',published:'',updated:'',date:''};
    if (entry && stack.length === entry.depth+1 && name === 'link' && tag.attributes.href &&
        (!tag.attributes.rel || tag.attributes.rel === 'alternate')) entry.link=tag.attributes.href;
  };
  parser.ontext = parser.oncdata = text => {
    if (!entry || stack.length !== entry.depth+1) return;
    const field = stack.at(-1);
    if (['title','link','pubdate','published','updated','date'].includes(field)) entry[field] = (entry[field]+text).slice(0,2048);
  };
  parser.onclosetag = () => {
    if (entry && stack.length === entry.depth) {
      const title = clean(entry.title,160);
      const url = https(entry.link.trim(),source.url);
      if (rows.length < 10 && title && url && title.toLowerCase().includes(source.filter) && !rows.some(r=>r.url === url)) {
        const publishedAt = [entry.pubdate, entry.published, entry.date, entry.updated].map(value => Date.parse(value)).find(Number.isFinite);
        rows.push({title,url,token:randomUUID(), ...(publishedAt != null ? { publishedAt } : {})});
      }
      entry = null;
    }
    stack.pop();
  };
  parser.write(xml).close();
  if (!found) throw Error('Invalid feed');
  return rows;
}

class WidgetSources {
  constructor(file,{fetcher=globalThis.fetch,now=Date.now,openFile,openExternal,weather}) {
    this.file=file;
    this.fetcher=fetcher;
    this.now=now;
    this.openFile=openFile;
    this.openExternal=openExternal;
    this.weather=weather;
    this.cache=new Map();
  }

  configuration() {
    let raw, text;
    try {
      const stat = fs.lstatSync(this.file);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 64 * 1024) throw Error('Choose a regular widget sources file up to 64 KB.');
      text = fs.readFileSync(this.file, 'utf8');
      raw = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch (error) {
      if (error.code !== 'ENOENT') throw Error('Could not read widget sources. Open the advanced file to repair it.');
      raw = { version: 1, sources: [] };
      text = '';
    }
    if (raw?.version !== 1) throw Error('Invalid widget sources version.');
    return { raw, sources: normalizeSources({ version: 1, sources: raw.sources ?? [] }),
      revision: createHash('sha256').update(text).digest('hex') };
  }

  settings() {
    const { sources, revision } = this.configuration();
    return { sources, revision };
  }

  setSources(request) {
    const current = this.configuration();
    if (request?.revision !== current.revision) throw Error('Widget sources changed on disk. Reload before saving.');
    const sources = normalizeSources({ version: 1, sources: request.sources });
    const text = JSON.stringify({ ...current.raw, sources }, null, 2) + '\n';
    if (Buffer.byteLength(text) > 64 * 1024) throw Error('Widget sources exceed 64 KB.');
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    writeAtomic(this.file, text);
    this.cache.clear();
    return this.settings();
  }

  configure() { return openMonitorConfig(this.file,'Widget sources','sources',this.openFile); }

  source(kind,slot) {
    if (kind === 'air') {
      const {latitude,longitude,provider,place} = this.weather();
      if (provider !== 'open-meteo' || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
      const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
      url.search = new URLSearchParams({latitude:String(latitude),longitude:String(longitude),current:'european_aqi,us_aqi'}).toString();
      return {kind,slot:0,label:place || 'Air quality',url:url.href};
    }
    if (!Number.isInteger(slot) || slot < 1 || slot > 12 || !['json','rss'].includes(kind)) return null;
    return readMonitorConfig(this.file,'Widget sources',data => normalizeSources({ ...data, sources: data.sources ?? [] })).find(s=>s.slot===slot && s.kind===kind);
  }

  // Parsed data stays in main. Only mapped fields can cross the widget bridge.
  marketBody(source) {
    const sample = this.cache.get(source.slot);
    if (source.kind === 'json' && sample?.key === JSON.stringify(source) && this.now() - sample.at <= 3600000) return sample.payload;
  }

  async load(source, sample) {
    const response = await this.fetcher(source.url,{signal:AbortSignal.timeout(8000),redirect:'error',credentials:'omit'});
    const content = await readResponseText(response, LIMIT);
    if (source.kind === 'rss') return {rows:entries(content,source)};
    const payload = JSON.parse(content);
    if (source.kind === 'json') {
      const value = extractValue(payload,source);
      if (sample) sample.payload = payload;
      return {value};
    }
    const eu = payload?.current?.european_aqi, us = payload?.current?.us_aqi;
    if (![eu,us].some(Number.isFinite)) throw Error('Missing reading');
    return {eu:Number.isFinite(eu)?eu:null,us:Number.isFinite(us)?us:null};
  }

  async read(kind,slot,sports = false) {
    let source;
    try { source = this.source(kind,slot); } catch { return {status:'invalid'}; }
    if (!source) return {status:'setup'};
    const key = JSON.stringify(source);
    let sample = this.cache.get(source.slot);
    if (!sample || sample.key !== key || this.now() < sample.attempt) {
      sample = {key,attempt:-Infinity};
      this.cache.set(source.slot,sample);
    }
    if (!sample.pending && this.now()-sample.attempt >= (sports ? 60000 : INTERVAL)) {
      sample.attempt = this.now();
      sample.pending = this.load(source,sample).then(result=>{
        sample.value=result;
        sample.at=this.now();
        sample.error=null;
      }).catch(e=>{
        sample.error = ['Field unavailable','Invalid field type','Response too large','Invalid feed','Unsupported XML'].includes(e.message)
          ? e.message : 'Source unavailable';
      }).finally(()=>{sample.pending=null;});
    }
    await sample.pending;
    if (this.cache.get(source.slot) !== sample || this.now()-sample.at > 3600000 || !sample.value) {
      return {status:'unavailable',error:sample.error};
    }
    const result = {...sample.value};
    if (result.rows) result.rows=result.rows.map(({title,token})=>({title,token}));
    return {status:sample.error?'stale':'ready',label:source.label,at:sample.at,error:sample.error,...result};
  }

  async open(slot,token) {
    let source;
    try { source = this.source('rss',slot); } catch { return false; }
    const cached = this.cache.get(slot);
    const row = cached?.value?.rows?.find(item=>item.token===token);
    if (!source || !row || cached.error || cached.key!==JSON.stringify(source) || this.now()<cached.at || this.now()-cached.at>3600000) return false;
    await this.openExternal(row.url);
    return true;
  }
}

module.exports = { WidgetSources, normalizeSources, entries, extractValue };
