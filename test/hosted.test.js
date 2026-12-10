import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { hostedWorker } from '../src/hosted.js';
import addon, { makeId } from '../src/index.js';

test('hosted profiles isolate credentials and keep the same install URL through edits', async t => {
  const storedImages = new Map();
  const previousCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: { default: {
    match: async key => storedImages.get(key)?.clone(),
    put: async (key, response) => { storedImages.set(key, response); }
  } } });
  t.after(() => {
    if (previousCaches) Object.defineProperty(globalThis, 'caches', previousCaches);
    else delete globalThis.caches;
  });
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(new URL('../hosted/migrations/0001_profiles.sql', import.meta.url), 'utf8'));
  database.exec(readFileSync(new URL('../hosted/migrations/0002_stream_languages.sql', import.meta.url), 'utf8'));
  database.exec(readFileSync(new URL('../hosted/migrations/0003_first_catalog_at.sql', import.meta.url), 'utf8'));
  database.exec(readFileSync(new URL('../hosted/migrations/0004_time_zone.sql', import.meta.url), 'utf8'));
  database.exec(readFileSync(new URL('../hosted/migrations/0005_clock_format.sql', import.meta.url), 'utf8'));
  database.exec(readFileSync(new URL('../hosted/migrations/0006_stream_resolution.sql', import.meta.url), 'utf8'));
  const pending = [];
  const context = { waitUntil: task => pending.push(task) };
  const env = {
    HOSTED_PROFILE_KEY: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url'),
    PROFILES: {
      prepare(sql) {
        const statement = database.prepare(sql);
        return {
          bind: (...values) => ({
            first: async () => statement.get(...values),
            run: async () => statement.run(...values)
          })
        };
      }
    }
  };
  const requests = [];
  const entry = { fetch(request, runtime, _context, options) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/artwork/')) return new Response('png', { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600' } });
    if (path === '/catalog/tv/live_now.json') return Response.json({ metas: [] });
    if (path === '/catalog/tv/missing.json') return new Response(null, { status: 404 });
    return addon.fetch(request, runtime, options);
  } };
  const worker = hostedWorker(entry, async (url, options) => {
    requests.push({ hostname: url.hostname, search: url.search, redirect: options.redirect });
    if (url.pathname.endsWith('/manifest.json')) {
      return Response.json({ resources: ['stream'], catalogs: [{ id: 'abc.pp-live-now' }] });
    }
    const media = 'https://media.example.org/' + url.hostname + '/';
    return Response.json({ streams: [
      { name: 'English 1080p', url: media + 'english.mp4' },
      { name: '2160p Audio: ES-MX', url: media + 'spanish.mp4' },
      { name: 'Dual audio', audioLanguages: ['en', 'es'], url: media + 'dual.mp4' },
      { name: 'HD', url: media + 'unknown.mp4' }
    ] });
  });
  const base = 'https://beta.example.org';
  const upstream = 'https://aio-one.example.org/private-one/manifest.json?profile=one';
  const send = (target, { method = 'GET', token, body } = {}) => worker.fetch(new Request(new URL(target, base), {
    method,
    headers: {
      ...(token ? { authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'content-type': 'application/json' } : {})
    },
    body: body && JSON.stringify(body)
  }), env, context);
  const create = async (manifestUrl, catalogs, streamLanguages) => {
    const response = await send('/api/profile', { method: 'POST', body: { manifestUrl, catalogs, streamLanguages } });
    assert.equal(response.status, 201);
    return response.json();
  };

  try {
    const choices = await (await send('/api/catalogs')).json();
    assert.equal(choices.find(row => row.id === 'sport_boxing').group, 'Combat Sports');
    assert.equal(choices.find(row => row.id === 'sport_darts').group, 'More sports');
    assert.equal(choices.find(row => row.id === 'sport_winter').group, 'More sports');
    assert.ok(!choices.some(row => row.id === 'league_fis_world_cup'));
    const first = await create(upstream, ['league_ufc', 'live_now']);
    const second = await create('https://aio-two.example.org/private-two/manifest.json', ['league_nhl'], 'any');
    assert.notEqual(first.installUrl, second.installUrl);
    assert.equal(first.timeZone, 'America/New_York');
    assert.equal(first.clockFormat, '12');
    assert.equal(first.streamResolution, '0');
    const firstCatalog = first.installUrl.replace('/manifest.json', '/catalog/tv/live_now.json');
    assert.equal((await send(first.installUrl)).status, 200);
    assert.equal((await send(firstCatalog.replace('live_now', 'missing'))).status, 404);
    assert.equal(pending.length, 0);
    assert.equal((await send(firstCatalog)).status, 200);
    assert.equal(pending.length, 1);
    await Promise.all(pending);
    assert.equal(database.prepare('SELECT COUNT(first_catalog_at) AS used FROM profiles').get().used, 1);
    assert.equal((await send(firstCatalog)).status, 200);
    assert.equal(pending.length, 1);
    const matchup = { sport: 'hockey', name: 'Toronto vs Tampa Bay', teamA: 'Toronto', teamB: 'Tampa Bay' };
    const poster = (profile, fields) => profile.installUrl.replace('/manifest.json', '/artwork/wide/' + makeId({ ...matchup, ...fields }) + '.png');
    const firstArt = await send(poster(first, { sourceIds: [{ id: 'a' }] }));
    assert.equal(firstArt.headers.get('x-sporthub-artwork-cache'), 'MISS');
    await Promise.all(pending);
    const secondArt = await send(poster(second, { sourceIds: [{ id: 'b' }] }));
    assert.equal(secondArt.headers.get('x-sporthub-artwork-cache'), 'HIT');
    assert.equal(await secondArt.text(), await firstArt.text());
    assert.equal((await send(poster(second, { upcoming: true, timeLabel: '7:00 p.m.' }))).headers.get('x-sporthub-artwork-cache'), 'MISS');
    assert.ok(!JSON.stringify(first).includes('private-one'));
    const firstManifest = await (await send(first.installUrl)).json();
    assert.equal(firstManifest.name, 'Sport-O-Hub');
    assert.equal(firstManifest.id, 'community.sportshub.live');
    assert.deepEqual(firstManifest.catalogs.map(row => row.id), ['live_now', 'league_ufc']);
    assert.deepEqual((await (await send(second.installUrl)).json()).catalogs.map(row => row.id), ['league_nhl']);
    const management = new URLSearchParams(new URL(first.manageUrl).hash.slice(1)).get('manage');
    const stored = database.prepare('SELECT * FROM profiles').all();
    assert.ok(!JSON.stringify(stored).includes('private-one'));
    assert.ok(!JSON.stringify(stored).includes(management));
    assert.equal((await send('/api/profile')).status, 401);
    assert.equal((await send('/api/profile', { token: first.installUrl.split('/').at(-2) })).status, 404);

    const asset = new URL(first.installUrl);
    const event = makeId({ name: 'UFC 400', sport: 'mma', sourceIds: [{ provider: 'PP', id: 'fight', viaAio: true }] });
    const meta = await (await send(new URL('meta/tv/' + event + '.json', asset))).json();
    assert.ok(meta.meta.poster.startsWith(new URL('artwork/', asset).href));
    const urls = async installUrl => {
      const response = await send(new URL('stream/tv/' + event + '.json', installUrl));
      return (await response.json()).streams.map(stream => new URL(stream.url).pathname.split('/').at(-1));
    };
    assert.deepEqual(await urls(asset), ['english.mp4', 'dual.mp4', 'spanish.mp4', 'unknown.mp4']);
    assert.deepEqual(requests.at(-1), { hostname: 'aio-one.example.org', search: '?profile=one', redirect: 'manual' });
    assert.deepEqual(await urls(second.installUrl), ['spanish.mp4', 'english.mp4', 'dual.mp4', 'unknown.mp4']);

    database.prepare('UPDATE profiles SET catalogs = ? WHERE catalogs = ?')
      .run(JSON.stringify(['league_fis_world_cup']), JSON.stringify(['live_now', 'league_ufc']));
    assert.deepEqual((await (await send('/api/profile', { token: management })).json()).catalogs, ['sport_winter']);
    assert.deepEqual((await (await send(first.installUrl)).json()).catalogs.map(row => row.id), ['sport_winter']);
    const update = await send('/api/profile', { method: 'PUT', token: management,
      body: { catalogs: ['league_nfl', 'sport_darts'], streamLanguages: 'es,unknown', timeZone: 'Asia/Riyadh', clockFormat: '24' } });
    const edited = await update.json();
    assert.equal(edited.installUrl, first.installUrl);
    assert.equal(edited.streamLanguages, 'es,unknown');
    assert.equal(edited.timeZone, 'Asia/Riyadh');
    assert.equal(edited.clockFormat, '24');
    assert.deepEqual(await urls(asset), ['spanish.mp4', 'dual.mp4', 'unknown.mp4']);
    await send('/api/profile', { method: 'PUT', token: management,
      body: { catalogs: ['league_nfl', 'sport_darts'], streamLanguages: 'english' } });
    assert.deepEqual(await urls(asset), ['english.mp4', 'dual.mp4']);
    assert.deepEqual((await (await send(first.installUrl)).json()).catalogs.map(row => row.id), ['league_nfl', 'sport_darts']);
    const unsafe = await send('/api/profile', {
      method: 'POST', body: { manifestUrl: 'https://127.0.0.1/manifest.json', catalogs: ['live_now'] }
    });
    assert.equal(unsafe.status, 400);
    assert.equal((await send('/api/profile', { method: 'DELETE', token: management })).status, 200);
    assert.equal((await send(first.installUrl)).status, 404);
    assert.equal((await send(second.installUrl)).status, 200);
  } finally {
    database.close();
  }
});
