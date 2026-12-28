// A tiny static server for docs/, under the same /sweet-tether/ path as Pages.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.vtt': 'text/vtt', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' }
const root = fileURLToPath(new URL('../docs/', import.meta.url))
export function serve(port = 0, base = '/sweet-tether/') {
  const server = createServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
      if (!path.startsWith(base)) { res.writeHead(302, { location: base }); return res.end() }
      path = normalize(join(root, path.slice(base.length)))
      if (!path.startsWith(root)) throw 0
      let info = await stat(path)
      if (info.isDirectory()) {
        if (!req.url.split('?')[0].endsWith('/')) { res.writeHead(302, { location: req.url + '/' }); return res.end() }
        path = join(path, 'index.html'); info = await stat(path)
      }
      const head = { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' }
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
      if (range) {
        const start = range[1] ? +range[1] : info.size - +range[2]
        const end = range[1] && range[2] ? Math.min(+range[2], info.size - 1) : info.size - 1
        res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${info.size}`, 'content-length': end - start + 1 })
        return createReadStream(path, { start, end }).pipe(res)
      }
      res.writeHead(200, { ...head, 'content-length': info.size })
      res.end(await readFile(path))
    } catch { res.writeHead(404); res.end('Not found') }
  })
  return new Promise(done => server.listen(port, '127.0.0.1', () => done({ server, url: `http://127.0.0.1:${server.address().port}${base}` })))
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await serve(Number(process.env.PORT) || 4870)
  console.log(url)
}
