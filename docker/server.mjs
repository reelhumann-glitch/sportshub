import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { worker } from './runtime.mjs';
import { diskCache } from './cache.mjs';
import { catalogs, sports } from '../docs/catalogs.js';
import { preferences } from '../src/favourites.js';

process.umask(0o077);
const dir = process.env.DATA_DIR || '/app/data';
mkdirSync(dir, {recursive:true});
const file = join(dir,'settings.json');
let config = existsSync(file) ? JSON.parse(readFileSync(file,'utf8')) : null;
const password = process.env.ADMIN_PASSWORD;
if (!password || password.length < 12) throw Error('Set ADMIN_PASSWORD to at least 12 characters.');
const digest = s => createHash('sha256').update(s).digest();
const auth = digest('Basic '+Buffer.from('admin:'+password).toString('base64'));
const base = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL) : null;
if (base && (!/^https?:$/.test(base.protocol) || base.pathname !== '/' || base.username || base.password || base.search || base.hash))
  throw Error('PUBLIC_URL must be an HTTP(S) origin.');
const number = (name, fallback, min, max) => {
  const n = Number(process.env[name] || fallback);
  if (!Number.isInteger(n) || n<min || n>max) throw Error('Invalid '+name);
  return n;
};
const size = number('CACHE_MB',128,1,4096);
const interval = number('PREWARM_SECONDS',0,0,86400);
if (interval && interval<60) throw Error('Minimum prewarm interval is 60 seconds.');
globalThis.caches = {default:diskCache(join(dir,'cache.sqlite'),size*1024*1024)};
const rows = catalogs.map(({id,name,sport,optional})=>({id,name,group:
  sports.find(([key])=>key===sport)?.[1] || (optional?'More sports':'Overview')}));
const assets = {
  '/configure':['./index.html','text/html'], '/setup.js':['./setup.js','text/javascript'],
  '/setup.css':['../hosted/public/setup.css','text/css'],
  '/favourites.css':['../docs/favourites.css','text/css'],
  '/favourites.js':['../docs/favourites.js','text/javascript'],
  '/team-index.js':['../docs/team-index.js','text/javascript'],
  '/languages.js':['../docs/languages.js','text/javascript']
};
function env(c) {
  return { THEMES:{async fetch(request) {
    const path = new URL(request.url).pathname;
    if (!/^\/[a-z0-9_-]+\.png$/.test(path)) return new Response(null,{status:404});
    return new Response(readFileSync(new URL('../hosted/public/themes'+path,import.meta.url)),{headers:{'content-type':'image/png'}});
  }}, AIOSTREAMS_MANIFEST_URL:c.manifestUrl, SPORTHUB_CATALOGS:c.catalogs.join(','),
    SPORTHUB_STREAM_LANGUAGES:c.streamLanguages, SPORTHUB_MIN_STREAM_RESOLUTION:c.streamResolution,
    SPORTHUB_TIME_ZONE:c.timeZone, SPORTHUB_CLOCK_FORMAT:c.clockFormat,
    SPORTHUB_FAVOURITES:c.favourites, SPORTHUB_HIDE_EMPTY_LEAGUES:String(c.hideEmpty),
    SPORTHUB_HIDE_COLLEGE_GAMES:String(c.hideCollege), SPORTHUB_POSTED_SCHEDULES:'false' };
}
async function save(input) {
  const manifest = new URL(input.manifestUrl || config?.manifestUrl);
  if (!/^https?:$/.test(manifest.protocol) || manifest.username || manifest.password || manifest.hash ||
      !manifest.pathname.endsWith('/manifest.json')) throw Error();
  if (!Array.isArray(input.catalogs) || !input.catalogs.length ||
      !input.catalogs.every(id=>rows.some(r=>r.id===id)) ||
      !['12','24'].includes(input.clockFormat) || typeof input.timeZone!=='string' ||
      typeof input.streamLanguages!=='string' || !input.streamLanguages ||
      !/^(0|720|1080|1440|2160)(,unknown)?$/.test(input.streamResolution)) throw Error();
  new Intl.DateTimeFormat('en',{timeZone:input.timeZone});
  const next = { token:config?.token || randomBytes(24).toString('hex'), manifestUrl:manifest.href,
    catalogs:[...new Set(input.catalogs)], streamLanguages:input.streamLanguages,
    streamResolution:input.streamResolution, timeZone:input.timeZone, clockFormat:input.clockFormat,
    hideEmpty:!!input.hideEmpty, hideCollege:!!input.hideCollege, favourites:preferences(input.favourites) };
  if (input.manifestUrl) {
    const result = await fetch(manifest,{signal:AbortSignal.timeout(10000)});
    if (!result.ok || !Array.isArray((await result.json()).catalogs)) throw Error();
  }
  writeFileSync(file+'.tmp', JSON.stringify(next), {mode:0o600});
  renameSync(file+'.tmp',file);
  config = next;
}
const ctx = { waitUntil(p) { Promise.resolve(p).catch(()=>console.warn('Cache write failed')); } };
async function addon(path,origin) {
  const artwork = path.startsWith('/artwork/');
  return worker.fetch(new Request(origin+path),env(config),ctx,
    artwork ? {} : {publicBase:origin+'/p/'+config.token});
}
let warming = false;
async function warm() {
  if (!config || warming) return;
  warming = true;
  try {
    for (const id of ['live_now','upcoming_today'].filter(id=>config.catalogs.includes(id))) {
      const response = await addon('/catalog/tv/'+id+'.json',base?.origin || 'http://localhost:7000');
      await response.arrayBuffer();
    }
  } catch { console.warn('Catalog refresh failed'); }
  finally { warming = false; }
}
let saving = false;
createServer(async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  const json = (status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
  try {
    const origin = base?.origin || new URL('http://'+req.headers.host).origin;
    const url = new URL(req.url,origin);
    const path = url.pathname;
    if (path==='/healthz') return json(200,{ok:true});
    const prefix = '/p/'+config?.token;
    if (config && path.startsWith(prefix+'/')) {
      const route = path.slice(prefix.length);
      if (!/^\/(manifest\.json$|(?:catalog|stream|meta|artwork)\/)/.test(route)) return json(404,{});
      if (req.method==='OPTIONS') {res.writeHead(204,{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'*'});return res.end();}
      if (req.method!=='GET') return json(405,{});
      const result = await addon(route+url.search,origin);
      const bytes = Buffer.from(await result.arrayBuffer());
      res.writeHead(result.status,{...Object.fromEntries(result.headers),'access-control-allow-origin':'*'});
      return res.end(bytes);
    }
    if (path==='/') {res.writeHead(302,{Location:'/configure'});return res.end();}
    if (!Object.hasOwn(assets,path) && path!=='/settings') return json(404,{});
    if (!timingSafeEqual(auth,digest(req.headers.authorization || ''))) {
      res.setHeader('WWW-Authenticate','Basic realm="SportsHub", charset="UTF-8"');
      return json(401,{error:'Admin login required'});
    }
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if (path==='/settings') {
      if (req.method==='POST') {
        if (req.headers.origin!==origin || req.headers['content-type']!=='application/json') return json(403,{});
        if (saving) return json(409,{error:'Already saving'});
        saving=true;
        try {
          let body='';
          req.setEncoding('utf8');
          for await (const chunk of req) {
            body+=chunk;
            if (body.length>32768) return json(413,{error:'Settings too large'});
          }
          await save(JSON.parse(body));
          if (interval) void warm();
        } catch {return json(400,{error:'Check your settings and ensure the container can reach the AIOStreams manifest.'});}
        finally {saving=false;}
      } else if (req.method!=='GET') return json(405,{});
      const {token,manifestUrl,...safe}=config || {};
      return json(200,{rows,settings:safe,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,
        installUrl:config ? origin+'/p/'+token+'/manifest.json' : null});
    }
    const [filePath,mime] = assets[path];
    res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});
    res.end(readFileSync(new URL(filePath,import.meta.url)));
  } catch {if(!res.headersSent) json(500,{error:'Request failed'});else res.destroy();}
}).listen(7000,'0.0.0.0',()=>{
  console.log('SportsHub listening on port 7000');
  if(interval){void warm();setInterval(warm,interval*1000).unref();}
});
