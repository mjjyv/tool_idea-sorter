import { execSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT_DIR = resolve(process.cwd());
const OUTPUT_DIR = join(ROOT_DIR, '.output');
const pkg = JSON.parse(readFileSync(join(ROOT_DIR, 'package.json'), 'utf-8'));

const phaseArg = process.argv[2] || process.env.PHASE_NAME || `v${pkg.version}`;
const releaseDir = join(ROOT_DIR, 'releases', phaseArg);

function run(cmd) {
  console.log(`\n▶ ${cmd}`);
  execSync(cmd, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: process.env,
  });
}

function findLatestZip(browser) {
  if (!existsSync(OUTPUT_DIR)) {
    throw new Error(`.output directory not found after building ${browser}`);
  }
  const suffix = `-${browser}.zip`;
  const matches = readdirSync(OUTPUT_DIR)
    .filter((file) => file.endsWith(suffix))
    .map((file) => ({
      file,
      fullPath: join(OUTPUT_DIR, file),
      mtimeMs: statSync(join(OUTPUT_DIR, file)).mtimeMs,
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  if (matches.length === 0) {
    throw new Error(`No zip file ending with "${suffix}" found in .output/`);
  }
  return matches[0];
}

run('npx wxt prepare');
run('npx tsc --noEmit');
run('npx vitest run');
run('npx wxt zip -b firefox');
run('npx wxt zip -b chrome');

mkdirSync(releaseDir, { recursive: true });

for (const browser of ['firefox', 'chrome']) {
  const zipInfo = findLatestZip(browser);
  const destName = `tool-idea-sorter-${pkg.version}-${browser}.zip`;
  const destPath = join(releaseDir, destName);
  copyFileSync(zipInfo.fullPath, destPath);
  const sizeKb = (statSync(destPath).size / 1024).toFixed(1);
  console.log(`✓ Packaged ${browser}: releases/${phaseArg}/${destName} (${sizeKb} KB)`);
}

console.log(`\nDone packaging ${phaseArg} for Firefox & Chrome.`);
