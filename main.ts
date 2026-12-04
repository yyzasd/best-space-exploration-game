// Starlight Voyager — the hand-in program for make.fun.
//
// This file is the entrypoint: it takes the finished game (game/) and the
// screenshots (screenshots/) that sit beside it in this repository, copies
// them into the output directory, and writes dossier.json there with the
// vendored make.fun library. The dossier is the summary the judge reads.
//
// It runs on Node 22, standard library only, with no network and nothing to
// install. Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for
// /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The grader runs this file twice and the two runs must write identical
// bytes, so everything below is deterministic: plain file copies plus the
// library's dossier builder.

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  writeFileSync,
  type Dirent,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// The repository root (the directory this file lives in) and the directory
// the hand-in goes to.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The limits the scorer enforces, taken from the kit's gate: the dossier's
// text budget, and the caps that would make the gate refuse the entry —
// too many screenshots or one too big, a game tree with too many entries or
// too many bytes, or a path under game/ that is too long. Only the text
// budget changes what buildDossier writes; the rest just mirror the gate so
// a refusal is reported here, locally, instead of at grading time.
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

handIn();

/** Copy the game and screenshots into the output directory and write the dossier. */
function handIn(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });

  const shotsTarget = join(outputDir, 'screenshots');
  mkdirSync(shotsTarget, { recursive: true });
  const shotsSource = join(repoRoot, 'screenshots');
  if (existsSync(shotsSource)) cpSync(shotsSource, shotsTarget, { recursive: true });

  let dossier: string;
  try {
    dossier = buildDossier(outputDir, dossierCaps);
  } catch (error) {
    if (!(error instanceof DossierError)) throw error;
    // buildDossier stops at the first thing it refuses; spell out every
    // refusal instead, each with the path and the cap it breaks, and fail
    // the run. The grader keeps a run's output from you, so a local run is
    // where you read this before you submit.
    console.error(refusalReport(outputDir, error));
    process.exitCode = 1;
    return;
  }
  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  console.log(`main.ts: wrote ${dossierPath} (${formatCount(Buffer.byteLength(dossier))} bytes)`);
}

// ---- what went wrong, in full, when buildDossier refuses the entry ----
// The helpers below are local diagnostics only: they never change what is
// written, they just list every cap or rule the entry breaks so a local run
// can say so before the entry is submitted.

/** Format a count with thousands separators, for the refusal lines. */
function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

/** True when `path` exists and is a directory; false for anything else. */
function isDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Read a directory's entries, or record that it cannot be read and hand
 * back an empty list. `shown` is how the directory is named in the report.
 */
function readEntries(path: string, shown: string, found: string[]): Dirent[] {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    found.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

/**
 * Every refusal buildDossier would make of the `game` tree and the
 * screenshots under `dir`, one line each, where buildDossier itself stops
 * at the first: a line starting `dossier cap:` names a cap with the path
 * over it and what was measured, a line starting `dossier:` names another
 * rule a file breaks. Only directory listings and each screenshot's first
 * 8 bytes are read.
 */
function collectRefusals(dir: string): string[] {
  const found: string[] = [];
  checkGameTree(dir, found);
  checkScreenshots(dir, found);
  return found;
}

/** The refusals of the game/ tree: its size, its entry count, its paths, its index. */
function checkGameTree(dir: string, found: string[]): void {
  const tree = join(dir, 'game');
  const maxEntries = dossierCaps.game_max_files ?? Infinity;
  const maxBytes = dossierCaps.game_max_bytes ?? Infinity;
  const maxPathBytes = dossierCaps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;

  if (!isDirectory(tree)) {
    found.push('dossier: game/ is missing or not a directory (it holds the static files, its index.html at its root)');
    return;
  }

  // Walk the tree the way buildDossier does: every file, directory and link
  // counts as an entry, and the files' sizes are added up. A queue keeps the
  // walk breadth-first; the order does not matter, only the totals do.
  const files: { path: string; bytes: number }[] = [];
  const directories: string[] = [];
  const overlong: string[] = [];
  const perTop = new Map<string, number>();
  let entries = 0;
  const queue: string[] = [''];
  for (let head = 0; head < queue.length; head++) {
    const rel = queue[head]!;
    const shown = rel === '' ? 'game/' : `game/${rel}/`;
    for (const entry of readEntries(rel === '' ? tree : join(tree, rel), shown, found)) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const pathBytes = Buffer.byteLength(path);
      if (pathBytes > maxPathBytes) {
        overlong.push(`dossier cap: game/${path} is a path of ${formatCount(pathBytes)} bytes (max ${formatCount(maxPathBytes)})`);
      }
      entries++;
      const top = path.split('/')[0]!;
      const stat = lstatSync(join(tree, path));
      if (stat.isDirectory()) {
        directories.push(path);
        queue.push(path);
      } else if (stat.isFile()) {
        files.push({ path, bytes: stat.size });
      } else {
        found.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
      if (rel !== '') perTop.set(top, (perTop.get(top) ?? 0) + 1);
    }
  }

  found.push(...overlong.slice(0, 5));
  if (overlong.length > 5) {
    found.push(`dossier cap: ... and ${formatCount(overlong.length - 5)} more paths under game/ over ${formatCount(maxPathBytes)} bytes`);
  }
  if (entries > maxEntries) {
    const biggest = [...perTop].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([top, count]) => `game/${top}/ (${formatCount(count)})`);
    found.push(`dossier cap: game/ has ${formatCount(entries)} files and directories (max ${formatCount(maxEntries)})${biggest.length > 0 ? `; the most in ${biggest.join(', ')}` : ''}`);
  }
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  if (totalBytes > maxBytes) {
    const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
      .map((file) => `game/${file.path} (${formatCount(file.bytes)} bytes)`);
    found.push(`dossier cap: game/'s files come to ${formatCount(totalBytes)} bytes (max ${formatCount(maxBytes)}); the largest: ${largest.join(', ')}`);
  }
  const index = files.find((file) => file.path === 'index.html');
  if (directories.includes('index.html')) {
    found.push('dossier: game/index.html is a directory, not the page');
  } else if (index === undefined) {
    found.push(`dossier: game/index.html is missing (the page a browser opens, at game/'s root)`);
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: game/index.html is ${formatCount(index.bytes)} bytes (max ${formatCount(INDEX_HTML_MAX_BYTES)})`);
  }
}

/** The refusals of screenshots/: how many there are, their names, sizes and types. */
function checkScreenshots(dir: string, found: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(dossierCaps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(dossierCaps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

  if (!isDirectory(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return;
  }
  const shots = readEntries(shotsDir, 'screenshots/', found)
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  if (shots.length === 0) {
    found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  }
  if (shots.length > maxShots) {
    found.push(`dossier cap: screenshots/ has ${formatCount(shots.length)} files (max ${formatCount(maxShots)}): ${shots.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      found.push(`dossier cap: screenshots/${name} is ${formatCount(bytes)} bytes (max ${formatCount(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal found, then buildDossier's own words. */
function refusalReport(dir: string, error: Error): string {
  let found: string[] = [];
  try {
    found = collectRefusals(dir);
  } catch {
    // A file that vanished while the tree was being walked: the library's
    // own message below still says what it refused.
  }
  const header = 'main.ts: no dossier.json written';
  if (found.length === 0) return `${header}: ${error.message}`;
  const count = found.length === 1 ? '1 reason' : `${found.length} reasons`;
  return [
    `${header}: buildDossier refuses this entry (${count}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${error.message})`,
  ].join('\n');
}
