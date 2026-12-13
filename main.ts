// main.ts — hand-in program for Golden Goliath.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit's buildDossier, byte for byte reproducible.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fail loudly rather than hand in a half-empty entry.
for (const required of ['game/index.html', 'screenshots']) {
  if (!existsSync(join(repoRoot, required))) {
    throw new Error(`Golden Goliath hand-in: missing ${required}`);
  }
}
const shotCount = readdirSync(join(repoRoot, 'screenshots'))
  .filter((name) => /\.(jpe?g|png)$/i.test(name)).length;
if (shotCount < 3 || shotCount > 4) {
  throw new Error(`Golden Goliath hand-in: expected 3-4 screenshots, found ${shotCount}`);
}

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Golden Goliath handed in: dossier.json (${dossier.length} bytes) in ${outputDir}`);
