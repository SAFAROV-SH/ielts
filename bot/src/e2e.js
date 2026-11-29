// End-to-end check without Telegram: node src/e2e.js <file> [note]
import fs from 'node:fs';
import path from 'node:path';
import { convert } from './ai.js';
import { saveTest } from './render.js';

const file = process.argv[2];
const note = process.argv[3] || '';
const jobId = 'e2e-' + new Date().toISOString().replace(/[:.]/g, '-');
const t0 = Date.now();
const { tests, outline } = await convert([{ name: path.basename(file), buffer: fs.readFileSync(file), local: file }], {
  jobId, note, onProgress: m => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${m}`),
});
console.log('outline:', JSON.stringify(outline, null, 1));
for (const t of tests) {
  const { file: out } = saveTest(t);
  console.log('saved', out, 'questions', Object.keys(t.answers).length, 'problems', t.problems);
}
console.log('total', ((Date.now() - t0) / 60000).toFixed(1), 'min');
