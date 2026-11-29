import fs from 'node:fs';
import path from 'node:path';
import { ROOT, TESTS_DIR, DATA_DIR, cfg } from './config.js';

const tpl = name => fs.readFileSync(path.join(ROOT, 'template', name), 'utf8');

export function renderHTML(test) {
  const data = { ...test, brand: cfg.brand };   // always the current channel from .env
  const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
  const json = JSON.stringify(data).split('<').join('\\u003c').split(LS).join('\\u2028').split(PS).join('\\u2029');
  const title = String(test.title || 'Test').replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  // function replacers so "$" in content is never treated as a pattern
  return tpl('page.html')
    .replace('{{TITLE}}', () => title)
    .replace('{{CSS}}', () => tpl('base.css') + '\n' + tpl('extra.css'))
    .replace('{{DATA}}', () => json)
    .replace('{{RUNTIME}}', () => tpl('runtime.js'));
}

export function slugify(s) {
  const base = String(s || 'test')
    .replace(/^IELTS (Reading|Listening) Test\s*-\s*/i, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'test';
  return base;
}

/** Saves test JSON + HTML. Returns {id, file}. Re-uses id when test.id is set (edits overwrite). */
export function saveTest(test) {
  fs.mkdirSync(TESTS_DIR, { recursive: true });
  fs.mkdirSync(path.join(DATA_DIR, 'tests'), { recursive: true });
  if (!test.id) {
    let id = slugify(test.title), i = 2;
    while (fs.existsSync(path.join(TESTS_DIR, id + '.html'))) id = `${slugify(test.title)}-${i++}`;
    test.id = id;
  }
  test.updated_at = new Date().toISOString();
  fs.writeFileSync(path.join(DATA_DIR, 'tests', test.id + '.json'), JSON.stringify(test, null, 2));
  const file = path.join(TESTS_DIR, test.id + '.html');
  fs.writeFileSync(file, renderHTML(test));
  return { id: test.id, file };
}

export function loadTest(id) {
  const f = path.join(DATA_DIR, 'tests', id + '.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}

export function listTests() {
  const dir = path.join(DATA_DIR, 'tests');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.json'))
    .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
}
