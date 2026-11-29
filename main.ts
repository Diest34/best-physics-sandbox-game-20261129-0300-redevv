// Tumbleworks — entrypoint for the make.fun "best physics sandbox game" bounty.
//
// What this program does, in plain terms: it stages the playable game (the
// static files in game/) plus the four screenshots in screenshots/ into the
// hand-in directory, then asks the vendored make.fun library to summarise
// that directory as dossier.json, the document the judge reads. The game
// itself is a 2D physics sandbox: build towers and bridges out of beams,
// ropes and wheels, then knock them down with balls, blasts and shakes.
//
// Run it locally with an output folder of your own:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// and play the game with `node serve.ts` on http://localhost:8080.
// Inside the grader's container MAKEFUN_OUTPUT_DIR is unset and the
// hand-in directory is /output.

import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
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

// Where the entry lives on disk, and where the hand-in goes.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const handInDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own limits (from the competition's gate.json). Only
// text_max_bytes changes the dossier bytes; the rest make this program
// refuse exactly where the scorer would refuse an entry: at most 4
// screenshots of at most 256 KiB each, at most 993 entries under game/
// (993 + screenshots/ + dossier.json = the grader's 1000-entry cap on
// /output), at most 48 MiB of game files, and no game path over 1000 bytes.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

main();

function main(): void {
  mkdirSync(handInDir, { recursive: true });
  copyTree(join(repoRoot, 'game'), join(handInDir, 'game'));
  mkdirSync(join(handInDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoRoot, 'screenshots'))) {
    copyTree(join(repoRoot, 'screenshots'), join(handInDir, 'screenshots'));
  }

  try {
    writeFileSync(join(handInDir, 'dossier.json'), buildDossier(handInDir, limits));
  } catch (error) {
    if (!(error instanceof DossierError)) throw error;
    // buildDossier stops at the first thing it refuses; list everything
    // wrong so a local run (above) shows it all at once before submitting.
    console.error(describeRefusal(handInDir, limits, error));
    process.exitCode = 1;
  }
}

/** Copy a directory tree of plain files, creating directories as needed. */
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) copyTree(source, target);
    else if (entry.isFile()) copyFileSync(source, target);
    // Anything else (a link, a socket) has no place in a hand-in; the
    // audit below reports it instead of silently copying it.
  }
}

// ---------------------------------------------------------------------------
// Refusal audit: everything buildDossier would reject, listed at once.
// ---------------------------------------------------------------------------

const fmt = (value: number): string => value.toLocaleString('en-US');

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readDir(path: string, label: string, problems: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${label} cannot be read`);
    return [];
  }
}

interface TreeStats {
  entries: number;
  bytes: number;
  files: { rel: string; bytes: number }[];
  dirs: string[];
}

/** Walk a directory depth-first, collecting every entry it holds. */
function walkTree(root: string, rel: string, stats: TreeStats, problems: string[]): void {
  for (const entry of readDir(join(root, rel), `game/${rel}`, problems)) {
    const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
    const full = join(root, relPath);
    if (Buffer.byteLength(relPath) > (limits.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
      problems.push(
        `dossier cap: game/${relPath} is a path of ${fmt(Buffer.byteLength(relPath))} bytes ` +
          `(max ${fmt(limits.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`,
      );
    }
    stats.entries += 1;
    const info = lstatSync(full);
    if (info.isDirectory()) {
      stats.dirs.push(relPath);
      walkTree(root, relPath, stats, problems);
    } else if (info.isFile()) {
      stats.files.push({ rel: relPath, bytes: info.size });
      stats.bytes += info.size;
    } else {
      problems.push(`dossier: game/${relPath} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
  }
}

function auditGameTree(problems: string[]): void {
  const gameDir = join(handInDir, 'game');
  if (!isDir(gameDir)) {
    problems.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
    return;
  }
  const stats: TreeStats = { entries: 0, bytes: 0, files: [], dirs: [] };
  walkTree(gameDir, '', stats, problems);
  if (stats.entries > (limits.game_max_files ?? Infinity)) {
    problems.push(`dossier cap: game/ has ${fmt(stats.entries)} files and directories (max ${fmt(limits.game_max_files!)})`);
  }
  if (stats.bytes > (limits.game_max_bytes ?? Infinity)) {
    const biggest = [...stats.files]
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((f) => `game/${f.rel} (${fmt(f.bytes)} bytes)`);
    problems.push(
      `dossier cap: game/'s files come to ${fmt(stats.bytes)} bytes (max ${fmt(limits.game_max_bytes!)}); the largest: ${biggest.join(', ')}`,
    );
  }
  const index = stats.files.find((f) => f.rel === 'index.html');
  if (stats.dirs.includes('index.html')) {
    problems.push('dossier: game/index.html is a directory, not the page');
  } else if (index === undefined) {
    problems.push("dossier: game/index.html is missing (the page a browser opens, at game/'s root)");
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function auditScreenshots(problems: string[]): void {
  const shotsDir = join(handInDir, 'screenshots');
  const maxShots = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(limits.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return;
  }
  const names = readDir(shotsDir, 'screenshots/', problems)
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  if (names.length === 0) {
    problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  }
  if (names.length > maxShots) {
    problems.push(`dossier cap: screenshots/ has ${fmt(names.length)} files (max ${fmt(maxShots)}): ${names.join(', ')}`);
  }
  for (const name of names) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    if (lstatSync(path).size > maxShotBytes) {
      problems.push(`dossier cap: screenshots/${name} is ${fmt(lstatSync(path).size)} bytes (max ${fmt(maxShotBytes)})`);
    }
    const head = readFileSync(path).subarray(0, 8);
    const isPng = head.equals(PNG_MAGIC);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
}

/** Every problem the audit finds, plus buildDossier's own words, as one report. */
function describeRefusal(dir: string, caps: DossierCaps, error: Error): string {
  void dir;
  void caps;
  const problems: string[] = [];
  try {
    auditGameTree(problems);
    auditScreenshots(problems);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below
    // still name what it refused.
  }
  if (problems.length === 0) return `main.ts: no dossier.json written: ${error.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length === 1 ? '1 reason' : `${problems.length} reasons`}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${error.message})`,
  ].join('\n');
}
