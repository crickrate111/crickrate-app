// Copies @crickrate/scoring-engine from the website repo (the source of truth) into
// packages/scoring-engine. EAS cloud builds only see this repo, so the engine is vendored.
//
//   node scripts/sync-scoring-engine.mjs [git-ref]     (default ref: main)
//
// Never edit packages/scoring-engine here — change it in the website repo, then sync.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const website = process.env.CRICKRATE_WEB ?? resolve(root, '..', 'crickrate');
const ref = process.argv[2] ?? 'main';
const files = ['package.json', 'src/index.js', 'src/index.d.ts', 'test/engine.test.mjs'];

for (const file of files) {
  const content = execFileSync('git', ['show', `${ref}:packages/scoring-engine/${file}`], { cwd: website });
  const out = join(root, 'packages', 'scoring-engine', file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, content);
  console.log(`synced ${file} from ${ref}`);
}
