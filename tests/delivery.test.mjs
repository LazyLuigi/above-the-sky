import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, readdir, stat } from 'node:fs/promises';
import { once } from 'node:events';

const root = new URL('../', import.meta.url);
const read = (file) => readFile(new URL(file, root), 'utf8');

test('each desktop and mobile asset in the progress tables is present', async () => {
  const renderer = await read('js/world.js');
  const inventory = new Set(['film.mp3', 'film.mp4']);
  for (const [table, directory] of [
    ['FILE_SIZES', ''],
    ['SMALL_FILE_SIZES', 'p/'],
  ]) {
    const body = renderer.split('const ' + table + ' = {')[1].split('};')[0];
    const entries = [...body.matchAll(/['"]([^'"]+)['"]:\s*(\d+)/g)];
    assert(entries.length > 0);
    for (const [, name, kib] of entries) {
      const file = directory + name;
      const location = new URL('assets/' + file, root);
      const { size } = await stat(location);
      assert(size > 0 && Math.abs(size / 1024 - Number(kib)) <= 1, file);
      if (name.endsWith('.json')) JSON.parse(await readFile(location, 'utf8'));
      inventory.add(file);
    }
  }
  const full = (await readdir(new URL('assets/', root))).filter((x) => x !== 'p' && !x.startsWith('.'));
  const mobile = (await readdir(new URL('assets/p/', root)))
    .filter((x) => !x.startsWith('.'))
    .map((x) => 'p/' + x);
  assert.deepEqual(inventory, new Set([...full, ...mobile]));
});

test('local player, export page and media ranges', { timeout: 15000 }, async (t) => {
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: root,
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => server.kill());
  const [line] = await once(server.stdout, 'data');
  const port = String(line).match(/localhost:(\d+)/)[1];
  const base = 'http://127.0.0.1:' + port;
  const get = (path, headers = {}, method = 'GET') => fetch(base + path, { method, headers });
  for (const page of ['/', '/?ending', '/video.html']) {
    const response = await get(page);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /<html lang="en">/);
  }
  const full = await get('/assets/film.mp4', {}, 'HEAD');
  const length = Number(full.headers.get('content-length'));
  assert(length > 1000000);
  assert.equal(full.headers.get('content-type'), 'video/mp4');
  const sample = await get('/assets/film.mp4', { Range: 'bytes=0-1' });
  assert.equal(sample.status, 206);
  assert.equal(sample.headers.get('content-range'), 'bytes 0-1/' + length);
  assert.equal((await sample.arrayBuffer()).byteLength, 2);
  const suffix = await get('/assets/film.mp4', { Range: 'bytes=-5' });
  assert.equal((await suffix.arrayBuffer()).byteLength, 5);
  assert.equal((await get('/assets/film.mp4', { Range: 'bytes=' + length + '-' })).status, 416);
  assert.equal((await get('/missing')).status, 404);
  assert([403, 404].includes((await get('/.git/config')).status));
});
