// Local preview only. Serve the same static directory as GitHub Pages.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'

const formats = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
}
const port = Number(process.env.PORT || 4190)
createServer(async (req, res) => {
  try {
    const path = req.url.split('?')[0]
    const name = path === '/' ? 'index.html' : path.slice(1)
    if (!/^[a-z0-9_-]+\.[a-z0-9]+$/i.test(name)) throw Error()
    const file = await readFile(new URL('./docs/' + name, import.meta.url))
    res.writeHead(200, { 'Content-Type': formats[extname(name)] || 'application/octet-stream' })
    res.end(file)
  } catch {
    res.writeHead(404).end('Not found')
  }
}).listen(port, '127.0.0.1', () => console.log('Preview at http://127.0.0.1:' + port))
