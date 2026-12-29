// Small local server, nothing to install: npm start, then http://localhost:8000
import { createServer } from 'node:http';
import { createReadStream, promises as fs } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';

const ROOT = await fs.realpath(dirname(fileURLToPath(import.meta.url))),
  PORT = Number(process.env.PORT || 8000),
  lan = process.argv.includes('--lan');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

createServer(async (request, response) => {
  try {
    let path = decodeURIComponent(new URL(request.url, 'http://local').pathname);
    if (path.endsWith('/')) path += 'index.html';
    // Only serve files inside the project, even through symlinks. Keep
    // repository metadata and private configuration out of LAN previews.
    const file = await fs.realpath(join(ROOT, path));
    if (
      !file.startsWith(ROOT + sep) ||
      relative(ROOT, file)
        .split(sep)
        .some((part) => part.startsWith('.'))
    ) {
      response.writeHead(403).end();
      return;
    }
    const { size, isFile } = await fs.stat(file).then((s) => ({ size: s.size, isFile: s.isFile() }));
    if (!isFile) throw new Error('not a file');
    const headers = {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'accept-ranges': 'bytes',
      'cache-control': 'no-cache',
    };
    // Safari requests small byte ranges before starting video playback.
    const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
    if (m && (m[1] || m[2])) {
      const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])),
        end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      if (start > end) {
        response.writeHead(416, { 'content-range': `bytes */${size}` }).end();
        return;
      }
      response.writeHead(206, {
        ...headers,
        'content-range': `bytes ${start}-${end}/${size}`,
        'content-length': end - start + 1,
      });
      if (request.method === 'HEAD') response.end();
      else createReadStream(file, { start, end }).pipe(response);
      return;
    }
    response.writeHead(200, { ...headers, 'content-length': size });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
  }
})
  .on('error', (e) => {
    console.error(
      e.code === 'EADDRINUSE'
        ? `Port ${PORT} is already in use. Close the other window, or choose another port: PORT=8001 npm start`
        : e.message
    );
    process.exit(1);
  })
  .listen(PORT, lan ? '0.0.0.0' : '127.0.0.1', function () {
    const port = this.address().port;
    console.log(`Above the Sky: http://localhost:${port}`);
    if (process.argv.includes('--video')) {
      // npm run video: the page that writes the film to a file, opened in Google Chrome on a Mac
      const page = `http://localhost:${port}/video.html`;
      console.log(`Make the video: ${page} (in Google Chrome)`);
      if (process.platform === 'darwin')
        spawn('open', ['-a', 'Google Chrome', page], { stdio: 'ignore' }).on('error', () => {});
    }
    if (lan)
      for (const l of Object.values(networkInterfaces()))
        for (const a of l ?? [])
          if (a.family === 'IPv4' && !a.internal)
            console.log(`On your phone, same Wi-Fi: http://${a.address}:${port}`);
  });
