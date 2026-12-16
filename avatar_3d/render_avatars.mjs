import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { ensureRocketboxAssets } from './rocketbox.mjs';

const root = path.resolve(process.argv[2] || '..');
const avatarDir = path.join(root, 'avatar_3d');
const threeDir = path.join(avatarDir, 'node_modules', 'three');
const rbDir = path.join(root, 'build', 'rocketbox');
const segsDir = path.join(root, 'build', 'segs');
fs.mkdirSync(segsDir, { recursive: true });

const tl = JSON.parse(fs.readFileSync(path.join(root, 'build', 'timeline.json'), 'utf8'));
const manifest = await ensureRocketboxAssets(rbDir, ['Security_Male_01', 'Business_Male_03']);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let fp = '';
  if (urlPath === '/' || urlPath === '/scene.html') fp = path.join(avatarDir, 'scene.html');
  else if (urlPath.startsWith('/three/')) fp = path.join(threeDir, urlPath.slice('/three/'.length));
  else if (urlPath.startsWith('/models/')) fp = path.join(rbDir, 'models', path.basename(urlPath));
  if (!fp || !fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('[pageerror]', e));
await page.goto(`http://127.0.0.1:${port}/scene.html`, { waitUntil: 'domcontentloaded' });
await page.evaluate(async (m) => { await window.loadAvatars(m); }, manifest);

const ffmpegBin = process.env.FFMPEG || 'ffmpeg';
for (const sc of tl.scenes.filter((s) => s.engine === 'avatar_3d')) {
  const outMp4 = path.join(segsDir, `${sc.id}.mp4`);
  console.log(`[avatar_3d] rendering ${sc.id} (${sc.frames} frames)...`);
  const ff = spawn(ffmpegBin, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-vcodec', 'mjpeg', '-r', String(tl.fps), '-i', '-',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p', outMp4,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });

  for (let i = 0; i < sc.frames; i++) {
    const u = i / Math.max(1, sc.frames - 1);
    const t = sc.start + i / tl.fps;
    await page.evaluate(([m, uu, tt]) => window.setFrame(m, uu, tt), [sc.id, u, t]);
    const buf = await page.screenshot({ type: 'jpeg', quality: 88 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 60 === 0) console.log(`  [${sc.id}] ${i + 1}/${sc.frames}`);
  }
  ff.stdin.end();
  await new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}`)))));
}

await browser.close();
server.close();
console.log('[avatar_3d] done!');
