import test from 'node:test'
import assert from 'node:assert/strict'
import { inspect } from '../src/segment-quality.js'

const url = 'https://cdn.example/game/master.m3u8?token=secret'
const request = {url, headers:[], key:url}
const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720\nlow.m3u8\n#EXT-X-STREAM-INF:CODECS="avc,mp4",BANDWIDTH=9780000,AVERAGE-BANDWIDTH=7830000,RESOLUTION=1920x1080,FRAME-RATE=24.000\nhigh.m3u8'
const media = '#EXTM3U\n#EXTINF:4.0,\na.ts\n#EXTINF:2,\nb.ts'
const segment = new Uint8Array(827952)
segment[0] = segment[188] = segment[376] = 71
const fetchPair = (pl,body) => async addr => new Response(addr === url ? pl : body)
test('advertised quality stays on one variant with the advertised FPS', async () => {
  const q = await inspect(request, async addr => { assert.equal(addr,url); return new Response(master) })
  assert.deepEqual(q.quality,{height:1080,fps:24,bitrate:7830000,bitrateType:'avg',adaptive:true})
  assert.equal(q.state,'verified')
  assert.equal((await inspect(request,fetchPair(master.replace('AVERAGE-BANDWIDTH=7830000,','')))).quality.bitrateType,'peak')
})
test('sample one complete media segment using its duration, not network speed', async () => {
  const q = await inspect(request,fetchPair(media,segment))
  assert.equal(q.quality.bitrate,1655904)
  assert.equal(q.quality.bitrateType,'sample')
})
test('never follow cross-origin segments, redirects or partial data', async () => {
  for (const link of ['https://other.example/x.ts','http://cdn.example/x.ts','//other.example/x.ts']) {
    let calls=0
    const res=await inspect(request,async()=>{calls++;return new Response(media.replace('a.ts',link))})
    assert.equal(calls,1)
    assert.ok(!res.quality?.bitrate)
  }
  for (const bad of [new Response('html'),new Response(segment,{status:206}),new Response(null,{status:302})]) {
    const res=await inspect(request,async (addr,opts)=>{assert.equal(opts.redirect,'manual');return addr===url?new Response(media):bad})
    assert.ok(!res.quality?.bitrate)
  }
})
test('do not sample encrypted, byte-range or oversized segments', async () => {
  for (const tag of ['#EXT-X-KEY:METHOD=AES-128','#EXT-X-BYTERANGE:400@0']) {
    let count=0
    const result=await inspect(request,async()=>{count++;return new Response(media.replace('#EXTM3U','#EXTM3U\n'+tag))})
    assert.equal(count,1)
    assert.ok(!result.quality.bitrate)
  }
  const result=await inspect(request,async addr=>addr===url?new Response(media):new Response(segment,{headers:{'content-length':'99999999'}}))
  assert.ok(!result.quality.bitrate)
})

import { rankStreams } from '../src/stream-quality.js'
import { fetchStreams, streamSourceKey } from '../src/stream-selection.js'

test('same URL with distinct playback headers or DRM keys keeps its alternatives', async () => {
  const base = { url: 'https://example.org/feed' }
  const variants = [base, base, {...base, headers:{Referer:'https://example.org/'}}, {...base,drmKey:'other'}]
  const ranked = await rankStreams(variants.map(stream => ({stream,provider:'Nuvio'})),{deduplicate:true})
  assert.equal(ranked.length,3)
})

test('background quality leaves cold links available and reuses sampled bitrate', async t => {
  const pending = []
  const url = 'https://nuviosports.xyz/background-test.m3u8'
  const candidates = [{provider:'Nuvio',stream:{url}}]
  const options = {sampleQuality:true, waitUntil:task=>pending.push(task)}
  t.mock.method(globalThis, 'fetch', async addr => new Response(addr===url ? media : segment))
  const [cold] = await rankStreams(candidates,options)
  assert.match(cold.name,/Bitrate unknown/)
  await Promise.all(pending)
  const [warm] = await rankStreams(candidates,options)
  assert.match(warm.name,/1.66 Mbps sample/)
  assert.equal(pending.length,1)
})

test('wait-for-all includes late alternatives even after three English HD feeds', async () => {
  const sources = [{provider:'NUVIO',id:'1'},{provider:'PP',id:'2'}]
  const rows = [1,2,3,4].map(i=>({name:'English 1080p',url:'https://example.org/'+i}))
  const early = new Map([[streamSourceKey(sources[0]),{streams:Promise.resolve(rows.slice(0,3))}],
    [streamSourceKey(sources[1]),{streams:new Promise(resolve=>setTimeout(()=>resolve(rows.slice(3)),30))}]])
  const env = {SPORTHUB_FAST_RESPONSES:'true',SPORTHUB_CATALOG_FIRST:'true',SPORTHUB_WAIT_FOR_ALL:'true'}
  const results = await fetchStreams(sources,env,undefined,12000,early,{waitUntil(){},started:performance.now()-4000})
  assert.equal(results.length,4)
})
