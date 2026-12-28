// Entry URLs and headers come from the pinned add-on's trusted playlistRequest.
// Child requests stay on that exact origin, with no redirects or key fetches.
const maxBytes = 8 * 1024 * 1024

async function read(response, limit, playlist = false) {
  const length = Number(response.headers.get('content-length'))
  if (response.status !== 200 || !response.body || length > limit || response.headers.has('content-range')) {
    await response.body?.cancel()
    return
  }
  const reader = response.body.getReader()
  const buf = new Uint8Array(playlist ? limit : 1024)
  let size = 0
  try {
    while (true) {
      const {done,value} = await reader.read()
      if (done) break
      if (size + value.length > limit) return
      if (size < buf.length) buf.set(value.subarray(0,buf.length-size),size)
      size += value.length
    }
  } finally { await reader.cancel().catch(()=>{}) }
  if (playlist) return new TextDecoder().decode(buf.subarray(0,size)).trim()
  if (length && length !== size) return
  // Require recognizable TS or fragmented MP4, not a successful HTML response.
  const mp4 = ['styp','moof','ftyp','sidx','emsg'].includes(new TextDecoder().decode(buf.subarray(4,8)))
  if (mp4 && size >= 16) return size
  for (let i=0; i+376<Math.min(size,buf.length); i++) {
    if (buf[i] === 71 && buf[i+188] === 71 && buf[i+376] === 71) return size
  }
}

function variant(text) {
  const variants = Array.from(text.matchAll(/^#EXT-X-STREAM-INF:([^\r\n]+)\r?\n([^#\s][^\r\n]*)/gm), ([,attrs,link]) => {
    const field = key => Number(attrs.match(new RegExp('(?:^|,)[ ]*'+key+'=([0-9.]+)'))?.[1]) || 0
    const height = Number(attrs.match(/RESOLUTION=\d+x(\d+)/)?.[1]) || 0
    const average = field('AVERAGE-BANDWIDTH')
    return {link, height, fps:field('FRAME-RATE'), bitrate:average || field('BANDWIDTH'), bitrateType:average?'avg':'peak'}
  })
  const best = variants.sort((a,b)=>b.height-a.height || b.bitrate-a.bitrate)[0]
  if (best) return {...best, adaptive:variants.length>1}
}

export async function inspect({url,headers}, fetcher=fetch) {
  const signal = AbortSignal.timeout(6500)
  async function load(addr) {
    const child = new URL(addr)
    if (child.protocol!=='https:' || child.origin!==new URL(url).origin || child.username || child.password) return
    return fetcher(child.href,{headers:Object.fromEntries(headers),redirect:'manual',signal})
  }
  const response = await load(url)
  if (!response) return
  if ([404,410].includes(response.status) && /\.m3u8$/i.test(new URL(url).pathname)) {
    await response.body?.cancel()
    return {state:'dead'}
  }
  const text = await read(response,65536,true)
  if (!text?.startsWith('#EXTM3U')) return
  const {link,...quality} = variant(text) || {}
  const result = {state:'verified',quality}
  if (quality.bitrate) return result
  const address = new URL(link || url,url)
  const child = link && await load(address)
  const pl = link ? child && await read(child,65536,true) : text
  if (!pl?.startsWith('#EXTM3U')) return link ? result : undefined
  const segments = [...pl.matchAll(/^#EXTINF:([\d.]+)[^\n]*\n(?:#[^\n]*\n)*([^#\s][^\r\n]*)/gm)]
  const part = segments.at(-2) || segments.at(-1)
  if (!part) return link ? result : undefined
  if (/^#EXT-X-(?:KEY|BYTERANGE|GAP):?/m.test(pl) || !(Number(part[1])>0)) return result
  const sample = await load(new URL(part[2],address))
  const size = sample && await read(sample,maxBytes)
  if (size) Object.assign(quality,{bitrate:Math.round(size*8/Number(part[1])),bitrateType:'sample'})
  return result
}
