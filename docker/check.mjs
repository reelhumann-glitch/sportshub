import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { makeId } from '../src/index.js';
import { diskCache } from './cache.mjs';

const dir=mkdtempSync(join(tmpdir(),'sportshub-'));
const password=randomUUID();
const origin='http://127.0.0.1:7000';
const headers={authorization:'Basic '+Buffer.from('admin:'+password).toString('base64'),origin,'content-type':'application/json'};
const mock=createServer((req,res)=>res.end('{"catalogs":[]}')).listen(0,'127.0.0.1');
await once(mock,'listening');
let app;
async function start(){
  app=spawn(process.execPath,['docker/server.mjs'],{env:{...process.env,ADMIN_PASSWORD:password,
    DATA_DIR:dir,PUBLIC_URL:origin,PREWARM_SECONDS:'0'},stdio:['ignore','pipe','inherit']});
  await Promise.race([once(app.stdout,'data'),once(app,'exit').then(()=>{throw Error('Server failed to start')})]);
}
async function stop(){if(app?.exitCode===null && !app.signalCode){app.kill();await once(app,'exit');}}
try{
  const cache=diskCache(join(dir,'test.db'),128);
  for(const k of ['first','last']) await cache.put(k,new Response('data',{headers:{'cache-control':'max-age=20'}}));
  assert.equal(await cache.match('first'),undefined);
  cache.close();
  await start();
  assert.equal((await fetch(origin+'/healthz')).status,200);
  assert.equal((await fetch(origin+'/settings')).status,401);
  const input={manifestUrl:'http://127.0.0.1:'+mock.address().port+'/manifest.json',catalogs:['live_now','upcoming_today'],
    timeZone:'America/Toronto',clockFormat:'12',streamLanguages:'preferred',streamResolution:'720,unknown',
    favourites:{ids:['nfl-buffalo-bills'],hideEmpty:false}};
  const write=async (data,h=headers)=>fetch(origin+'/settings',{method:'POST',headers:h,body:JSON.stringify(data)});
  assert.equal((await write(input,{...headers,origin:'https://other.test'})).status,403);
  const saved=await (await write(input)).json();
  assert.ok(saved.installUrl && !JSON.stringify(saved).includes(input.manifestUrl));
  assert.equal((await write({...input,manifestUrl:'',catalogs:[]})).status,400);
  const manifest=await (await fetch(saved.installUrl)).json();
  assert.equal(manifest.catalogs[0].id,'favourites');
  const id=makeId({name:'Buffalo Bills vs Miami Dolphins',teamA:'Buffalo Bills',teamB:'Miami Dolphins',sport:'football',competition:'NFL',sourceIds:[]});
  assert.equal(manifest.version,'1.0.1');
  const plain=makeId({sport:'soccer',name:'Match'});
  const theme=await fetch(new URL('artwork/background/'+plain+'.png',saved.installUrl));
  assert.equal(theme.headers.get('x-sporthub-artwork-cache'),'STATIC');
  const bg=Buffer.from(await theme.arrayBuffer());
  assert.deepEqual([bg.readUInt32BE(16),bg.readUInt32BE(20)],[1280,720]);
  const art=new URL('artwork/wide/'+id+'.png',saved.installUrl);
  const png=await fetch(art);
  assert.equal(png.headers.get('content-type'),'image/png');
  assert.equal(Buffer.from(await png.arrayBuffer()).readUInt32BE(0),0x89504e47);
  await stop();
  await start();
  assert.equal((await (await fetch(origin+'/settings',{headers})).json()).installUrl,saved.installUrl);
  assert.equal((await fetch(art)).headers.get('x-sporthub-artwork-cache'),'HIT');
  console.log('Docker server, access controls, settings, PNG generation and persistent cache passed');
}finally{await stop();mock.close();rmSync(dir,{recursive:true,force:true});}
