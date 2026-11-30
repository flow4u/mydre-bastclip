import { cpSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const TARGETS = ['chrome', 'firefox'];

for (const target of TARGETS) {
  const outDir = join('dist', target);
  const zipPath = join('dist', `mydre-bastclip-${target}.zip`);

  rmSync(outDir, { recursive: true, force: true });
  rmSync(zipPath, { force: true });
  mkdirSync(outDir, { recursive: true });

  // Copy shared source files and icon assets
  cpSync('src', outDir, { recursive: true });
  cpSync('assets', outDir, { recursive: true });

  // Copy browser-specific manifest
  copyFileSync(join('manifests', `${target}.json`), join(outDir, 'manifest.json'));

  // Package into a ready-to-unzip archive with manifest.json at the root
  execFileSync('python3', [
    '-c',
    `import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(src):
        for f in sorted(files):
            full = os.path.join(root, f)
            zf.write(full, os.path.relpath(full, src))`,
    outDir,
    zipPath,
  ]);

  console.log(`Built ${outDir} and ${zipPath}`);
}
