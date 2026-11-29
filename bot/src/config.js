import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');          // bot/
export const TESTS_DIR = path.resolve(ROOT, '..', 'tests'); // testlar/tests — tayyor HTML lar
export const DATA_DIR = path.join(ROOT, 'data');
export const LOG_DIR = path.join(ROOT, 'logs');

export const cfg = {
  botToken: process.env.BOT_TOKEN,
  ownerId: process.env.OWNER_ID ? Number(process.env.OWNER_ID) : null,
  port: Number(process.env.PORT || 3000),
  brand: { name: process.env.BRAND_NAME || '', link: process.env.BRAND_LINK || '' },
  explanationLang: process.env.EXPLANATION_LANG || 'English',
  cliModel: process.env.CLI_MODEL || 'opus',   // model alias for `claude -p` (uses your Claude subscription)
};
