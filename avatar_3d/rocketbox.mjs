import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const RELEASE_BASE = 'https://github.com/ch-bas/rocketbox-threejs/releases/download/v0.1.3';
const MID_ZIP = `${RELEASE_BASE}/rocketbox-threejs-mid.zip`;
const ANIMS_ZIP = `${RELEASE_BASE}/rocketbox-threejs-animations.zip`;

export async function ensureRocketboxAssets(destDir, ids = ['Security_Male_01', 'Business_Male_03']) {
  fs.mkdirSync(destDir, { recursive: true });
  const cacheDir = path.join(destDir, 'cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const midDir = path.join(cacheDir, 'mid');
  const animDir = path.join(cacheDir, 'anims');

  if (!fs.existsSync(midDir) || fs.readdirSync(midDir).length === 0) {
    const z = path.join(cacheDir, 'mid.zip');
    console.log('[rocketbox] downloading mid models...');
    await run('curl', ['-fsSL', '--retry', '3', '-o', z, MID_ZIP], { timeout: 180000 });
    fs.mkdirSync(midDir, { recursive: true });
    await run('python3', ['-m', 'zipfile', '-e', z, midDir], { timeout: 180000 });
    fs.rmSync(z, { force: true });
  }
  if (!fs.existsSync(animDir) || fs.readdirSync(animDir).length === 0) {
    const z = path.join(cacheDir, 'anims.zip');
    console.log('[rocketbox] downloading animations...');
    await run('curl', ['-fsSL', '--retry', '3', '-o', z, ANIMS_ZIP], { timeout: 180000 });
    fs.mkdirSync(animDir, { recursive: true });
    await run('python3', ['-m', 'zipfile', '-e', z, animDir], { timeout: 180000 });
    fs.rmSync(z, { force: true });
  }

  const findFile = (root, name) => {
    for (const e of fs.readdirSync(root, { withFileTypes: true })) {
      const fp = path.join(root, e.name);
      if (e.isDirectory()) { const r = findFile(fp, name); if (r) return r; }
      else if (e.name.toLowerCase() === name.toLowerCase()) return fp;
    }
    return '';
  };

  const outDir = path.join(destDir, 'models');
  fs.mkdirSync(outDir, { recursive: true });
  const staged = { avatars: {}, maleAnim: '' };
  for (const id of ids) {
    const src = findFile(midDir, `${id}.mid.glb`) || findFile(midDir, `${id}.glb`);
    if (!src) throw new Error(`Rocketbox model not found: ${id}`);
    const file = path.basename(src);
    fs.copyFileSync(src, path.join(outDir, file));
    staged.avatars[id] = `/models/${file}`;
  }
  const maleAnim = findFile(animDir, 'Rocketbox_Male_01_animations.glb') || findFile(animDir, 'male_animations.glb');
  if (maleAnim) {
    fs.copyFileSync(maleAnim, path.join(outDir, path.basename(maleAnim)));
    staged.maleAnim = `/models/${path.basename(maleAnim)}`;
  }
  console.log('[rocketbox] staged:', JSON.stringify(staged));
  return staged;
}
