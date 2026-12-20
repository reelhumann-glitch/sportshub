import test from 'node:test';
import assert from 'node:assert/strict';
import addon, { makeId } from '../src/index.js';

const id = makeId({ name: 'Game', sourceIds: [{ provider: 'PP', id: 'game', viaAio: true }] });
const v1 = 'sh_' + Buffer.from(JSON.stringify({v:1, name:'Game', sources:[{provider:'PP', id:'game',viaAio:true}]})).toString('base64url');
const video = { name:'English 720p', url:'https://media.test/game.mp4' };
async function check(item, streams = [video], options = {}, type = 'tv') {
  let diagnosis, calls = 0;
  const res = await addon.fetch(new Request('https://worker.test/stream/' + type + '/' + item + '.json'), {
    SPORTHUB_HOSTED:true, AIOSTREAMS_MANIFEST_URL:'https://provider.test/manifest.json',
    onStreamResult(count, upstream, reason) { diagnosis = { count, upstream, reason }; },
    FETCH_AIOSTREAMS: async url => {
      calls++;
      if (!streams) throw Error('offline');
      return Response.json(url.includes('manifest') ? {catalogs:[]} : {streams});
    }, ...options
  });
  const body = await res.json();
  assert.ok(!('selection' in body || 'diagnostics' in body));
  return { ...diagnosis, status:res.status, calls, body };
}

test('saved and current event IDs support the single series episode only', async () => {
  for (const item of [v1, id]) {
    for (const suffix of ['', ':1:1','%3A1%3A1']) {
      const result = await check(item + suffix, [video], {}, 'series');
      assert.equal(result.body.streams.length, 1);
      assert.equal(result.calls, 1);
    }
    for (const invalid of [item + ':1:2', 'sh_%ZZ', 'sh_incomplete']) {
      const result = await check(invalid, [video], {}, 'series');
      assert.equal(result.status, 400);
      assert.equal(result.calls, 0);
      assert.match(result.reason, /^(id_|path_)/);
    }
  }
});

test('empty stream diagnostics separate provider, discovery and filter failures', async () => {
  assert.equal((await check(id, [])).reason, 'empty_provider');
  assert.equal((await check(id, null)).reason, 'empty_upstream');
  assert.equal((await check(id, [{externalUrl:'https://notice.test'}])).reason, 'empty_unusable');
  assert.equal((await check(id, [video], {SPORTHUB_STREAM_LANGUAGES:'es'})).reason, 'empty_language');
  assert.equal((await check(id, [video], {SPORTHUB_MIN_STREAM_RESOLUTION:'1080'})).reason, 'empty_resolution');
  const game = makeId({name:'Game', sport:'basketball', start:1});
  assert.equal((await check(game)).reason, 'empty_unmatched');
  assert.equal((await check(game, null)).reason, 'empty_discovery_failed');
  const upcoming = makeId({name:'Game', sport:'basketball', upcoming:true, start:Date.now()+60000});
  assert.equal((await check(upcoming)).reason, 'empty_upcoming');
});
