// Spire of Embers — entry point (Node 22, standard library only).
//
// The game itself is the static site in game/ (plain HTML/CSS/JS, no network,
// no libraries): a complete roguelike deckbuilder with 4 characters, 130+
// cards, 90+ relics, 32 potions, a branching 3-act map, 41 enemies, 9 elites,
// 11 bosses, 32 events, shops, rest sites, ascensions, daily seeds, custom
// modifiers, achievements, a compendium and localStorage saves.
//
// This program hands the entry in: it copies game/ and screenshots/ from
// beside this file into the output directory (/output in the grader, or
// MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there with the vendored
// make.fun game library, under the scorer's caps.
//
// Play locally:  node serve.ts        then open http://localhost:8080
// Hand in locally: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's caps: at most 4 screenshots of 256 KiB each, at most 993 files
// and 48 MiB under game/, no game path over 1000 bytes, dossier text capped.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written to', out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game kit ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each,
 * where buildDossier itself stops at the first: a cap (`dossier cap:`) with
 * the path over it and what was measured, a count or bytes, or another rule a
 * file breaks (`dossier:`). `root` is the directory the kit hands in.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try { return lstatSync(path).isDirectory(); } catch { return false; }
  };
  const listing = (path: string, shown: string) => {
    try { return readdirSync(path, { withFileTypes: true }); }
    catch { found.push(`dossier: ${shown} cannot be read`); return []; }
  };
  const size = (path: string): number => {
    try {
      const fd = openSync(path, 'r');
      try { return readSync(fd, Buffer.alloc(0), 0, 0, null), lstatSync(path).size; }
      finally { closeSync(fd); }
    } catch { return 0; }
  };

  const gameDir = join(dir, root);
  if (!isDirectory(gameDir)) {
    found.push(`dossier: ${root}/ is missing`);
    return found;
  }
  let files = 0;
  let bytes = 0;
  const walk = (path: string, shown: string) => {
    for (const entry of listing(path, shown)) {
      const child = join(path, entry.name);
      const childShown = `${shown}/${entry.name}`;
      if (Buffer.byteLength(childShown) > (cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES)) {
        found.push(`dossier cap: ${childShown} path is ${n(Buffer.byteLength(childShown))} bytes`);
      }
      if (entry.isDirectory()) walk(child, childShown);
      else { files += 1; bytes += size(child); }
    }
  };
  walk(gameDir, root);
  const maxFiles = cap('max_files');
  if (maxFiles !== undefined && files > maxFiles) found.push(`dossier cap: ${root}/ has ${n(files)} files, over ${n(maxFiles)}`);
  const maxBytes = cap('max_bytes');
  if (maxBytes !== undefined && bytes > maxBytes) found.push(`dossier cap: ${root}/ is ${n(bytes)} bytes, over ${n(maxBytes)}`);
  const indexBytes = size(join(gameDir, 'index.html'));
  if (indexBytes === 0) found.push(`dossier: ${root}/index.html is missing`);
  else if (indexBytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(indexBytes)} bytes, over ${n(INDEX_HTML_MAX_BYTES)}`);

  const shotsDir = join(dir, 'screenshots');
  if (isDirectory(shotsDir)) {
    const shots = listing(shotsDir, 'screenshots').filter((e) => !e.isDirectory());
    const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files, over ${n(maxShots)}`);
    const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
    for (const shot of shots) {
      const b = size(join(shotsDir, shot.name));
      if (b > maxShotBytes) found.push(`dossier cap: screenshots/${shot.name} is ${n(b)} bytes, over ${n(maxShotBytes)}`);
    }
  }
  return found;
}

function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: DossierError): string {
  const lines = dossierRefusals(dir, root, caps);
  if (lines.length === 0) lines.push(`dossier: ${err.message}`);
  return lines.join('\n');
}
