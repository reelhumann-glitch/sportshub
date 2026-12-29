import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { makeId } from '../src/index.js';

test('a slow usable known source does not wait for rediscovery', async t => {
  let finishSource, finishDiscovery, rediscoveryStarted;
  const rediscovery = new Promise(resolve => { rediscoveryStarted = resolve; });
  const source = new Promise(resolve => { finishSource = resolve; });
  const catalog = new Promise(resolve => { finishDiscovery = resolve; });
  const pending = [];
  const env = { SPORTHUB_CATALOG_FIRST: 'true', AIOSTREAMS_MANIFEST_URL: 'https://aio.test/manifest.json',
    FETCH_AIOSTREAMS: async input => {
      if (new URL(input).pathname.includes('/stream/')) return source;
      rediscoveryStarted();
      return catalog;
    } };
  const id = makeId({ sport: 'basketball', name: 'A vs B', sourceIds: [{ provider: 'NUVIO', id: 'known', viaAio: true }] });
  const result = worker.fetch(new Request(`https://home.test/stream/tv/${id}.json`), env,
    { waitUntil: promise => pending.push(promise) });
  const timeout = AbortSignal.timeout(4000);
  const deadline = new Promise((_, reject) => timeout.addEventListener('abort', () => reject(new Error('blocked by discovery')), {once:true}));
  try {
    await Promise.race([rediscovery, deadline]);
    finishSource(Response.json({ streams: [{ name: 'English', url: 'https://video.test/known.mp4' }] }));
    const { streams } = await (await Promise.race([result, deadline])).json();
    assert.deepEqual(streams.map(s => s.url), ['https://video.test/known.mp4']);
  } finally {
    finishDiscovery(Response.json({ catalogs: [] }));
    await result;
    await Promise.all(pending);
  }
});

test('a source found by rediscovery does not wait for a stalled known source', async t => {
  let release;
  const stalled = new Promise(resolve => { release = resolve; });
  const pending = [];
  t.mock.method(globalThis, 'fetch', async input => {
    const { pathname } = new URL(input);
    if (pathname.endsWith('/manifest.json')) return Response.json({ catalogs: [{ type: 'tv', id: 'pp-live-now' }] });
    if (pathname.includes('/catalog/')) return Response.json({ metas: [{ name: 'LIVE: UFC 400: Smith vs Jones', id: 'pp-live:new' }] });
    return pathname.includes('stalled') ? stalled
      : Response.json({ streams: [{ name: 'English', url: 'https://video.test/new.mp4' }] });
  });
  const id = makeId({ name: 'UFC 400: Smith vs Jones', sport: 'mma', teamA: 'UFC 400: Smith', teamB: 'Jones',
    sourceIds: [{ provider: 'NUVIO', id: 'stalled', viaAio: true }] });
  const stop = setTimeout(() => release(Response.json({ streams: [] })), 8000);
  const started = performance.now();
  const { streams } = await (await worker.fetch(new Request(`https://home.test/stream/tv/${id}.json`), {
    AIOSTREAMS_MANIFEST_URL: 'https://aio.test/manifest.json', SPORTHUB_CATALOG_FIRST: 'true',
    SPORTHUB_FAST_RESPONSES: 'true'
  }, { waitUntil: promise => pending.push(promise) })).json();
  assert.deepEqual(streams.map(s => s.url), ['https://video.test/new.mp4']);
  assert.ok(performance.now() - started < 6000);
  clearTimeout(stop);
  release(Response.json({ streams: [] }));
  await Promise.all(pending);
});
