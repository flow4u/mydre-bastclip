import { cpSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const TARGETS = ['chrome', 'firefox'];

for (const target of TARGETS) {
  const outDir = join('dist', target);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  // Copy shared source files and icon assets
  cpSync('src', outDir, { recursive: true });
  cpSync('assets', outDir, { recursive: true });

  // Copy browser-specific manifest
  copyFileSync(join('manifests', `${target}.json`), join(outDir, 'manifest.json'));

  console.log(`Built ${outDir}`);
}
