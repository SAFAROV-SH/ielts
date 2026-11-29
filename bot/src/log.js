import fs from 'node:fs';
import path from 'node:path';
import { LOG_DIR, DATA_DIR } from './config.js';

fs.mkdirSync(LOG_DIR, { recursive: true });
const file = path.join(LOG_DIR, 'bot.log');

export function log(...args) {
  const line = `[${new Date().toISOString()}] ` + args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ');
  console.log(line);
  fs.appendFileSync(file, line + '\n');
}

/** Per-job folder with inputs and raw model outputs, for quality review. */
export function jobDir(jobId) {
  const d = path.join(DATA_DIR, 'jobs', jobId);
  fs.mkdirSync(d, { recursive: true });
  return d;
}
export function jobWrite(jobId, name, content) {
  fs.writeFileSync(path.join(jobDir(jobId), name), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
}
