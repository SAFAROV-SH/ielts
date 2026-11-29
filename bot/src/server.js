import express from 'express';
import os from 'node:os';
import { TESTS_DIR, cfg } from './config.js';
import { listTests } from './render.js';

export function lanIP() {
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254')) return a.address;
  return null;
}
export const localUrl = id => `http://localhost:${cfg.port}/tests/${encodeURIComponent(id)}.html`;
export const lanUrl = id => { const ip = lanIP(); return ip ? `http://${ip}:${cfg.port}/tests/${encodeURIComponent(id)}.html` : null; };

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function startServer() {
  const app = express();
  app.use('/tests', express.static(TESTS_DIR));
  app.get('/', (req, res) => {
    const rows = listTests().map(t => `<li><a href="/tests/${encodeURIComponent(t.id)}.html">${esc(t.title)}</a><span>${esc((t.updated_at || '').slice(0, 16).replace('T', ' '))}</span></li>`).join('');
    res.send(`<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Testlar</title>
<style>:root{--bg:#fff;--text:#111;--muted:#666;--border:#e0e0e0;--accent:#3581d8}
@media (prefers-color-scheme:dark){:root{--bg:#1a1a1a;--text:#e0e0e0;--muted:#aaa;--border:#444;--accent:#7db3f5}}
body{margin:0;background:var(--bg);color:var(--text);font-family:Arial,sans-serif}main{max-width:820px;margin:0 auto;padding:24px 16px}
h1{font-size:22px}ul{list-style:none;padding:0}li{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid var(--border)}
a{color:var(--accent);font-weight:700;text-decoration:none}span{color:var(--muted);font-size:13px;white-space:nowrap}</style></head>
<body><main><h1>📚 Testlar (${listTests().length})</h1><ul>${rows || '<li>Hali test yo\'q — botga fayl yuboring.</li>'}</ul></main></body></html>`);
  });
  return new Promise(resolve => {
    const srv = app.listen(cfg.port, '0.0.0.0', () => resolve(srv));
  });
}
