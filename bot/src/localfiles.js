// Telegram bots cannot download files > 20 MB. When the bot runs on the same PC, the file is usually
// already on disk (Telegram Desktop saves to Downloads\Telegram Desktop). Find it by name + size.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const HOME = os.homedir();
const ROOTS = [
  path.join(HOME, 'Downloads', 'Telegram Desktop'),
  path.join(HOME, 'Downloads'),
  path.join(HOME, 'OneDrive', 'Desktop'),
  path.join(HOME, 'Desktop'),
  path.join(HOME, 'OneDrive', 'Documents'),
  path.join(HOME, 'Documents'),
  path.join(HOME, 'OneDrive'),
];
const SKIP = new Set(['node_modules', '.git', 'AppData', '$RECYCLE.BIN']);

function* walk(dir, depth) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isFile()) yield p;
    else if (e.isDirectory() && depth > 0 && !SKIP.has(e.name) && !e.name.startsWith('.')) yield* walk(p, depth - 1);
  }
}

// Telegram Desktop renames duplicates: "name (2).pdf"
const baseKey = n => n.toLowerCase().replace(/\s*\(\d+\)(?=\.[^.]+$)/, '');

/** Returns absolute path or null. Exact size match wins; else same name, newest. */
export function findLocalFile(fileName, size) {
  if (!fileName) return null;
  const want = baseKey(fileName);
  const seen = new Set(), byName = [];
  for (const root of ROOTS) {
    for (const p of walk(root, 5)) {
      if (seen.has(p)) continue;
      seen.add(p);
      if (baseKey(path.basename(p)) !== want) continue;
      const st = fs.statSync(p);
      if (size && st.size === size) return p;
      byName.push({ p, t: st.mtimeMs });
    }
  }
  byName.sort((a, b) => b.t - a.t);
  return byName[0]?.p || null;
}

/** If a text message is a local file path, return the cleaned path. */
export function parsePath(text) {
  const t = text.trim().replace(/^["'«]|["'»]$/g, '');
  if (/^[a-zA-Z]:[\\/]/.test(t) && !t.includes('\n') && fs.existsSync(t) && fs.statSync(t).isFile()) return t;
  return null;
}
