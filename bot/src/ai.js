// AI layer: runs the local Claude Code CLI (`claude -p`) with the user's Claude subscription — no API key.
// Input files are written into the job folder; Claude reads them with its Read tool (PDF pages, images, text).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
import * as mupdf from 'mupdf';
import { cfg } from './config.js';
import { log, jobWrite, jobDir } from './log.js';
import { OUTLINE_SYSTEM, OUTLINE_USER, PART_SYSTEM, EDIT_SYSTEM } from './prompts.js';
import { validatePart, validateTest } from './validate.js';

const MAX_REPAIRS = 2;
const CLI_TIMEOUT = 30 * 60 * 1000;

// ---------- Claude CLI ----------
/** One CLI turn. Returns {text, sessionId}. `resume` continues an earlier session (for repairs). */
function runClaude({ cwd, system, prompt, resume, effort = 'high', tag }) {
  fs.writeFileSync(path.join(cwd, 'system.txt'), system);
  const args = ['-p', '--output-format', 'json', '--model', cfg.cliModel, '--effort', effort,
    '--tools', 'Read', '--allowedTools', 'Read', '--system-prompt-file', 'system.txt'];
  if (resume) args.push('--resume', resume);
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    // shell:true so Windows finds claude.cmd; every arg above is space-free
    const child = spawn(['claude', ...args].join(' '), { cwd, shell: true, windowsHide: true, env: { ...process.env, ANTHROPIC_API_KEY: '' } });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('AI 30 daqiqada javob bermadi (timeout).')); }, CLI_TIMEOUT);
    child.stdout.on('data', d => out += d);
    child.stderr.on('data', d => err += d);
    child.on('error', e => { clearTimeout(timer); reject(new Error(`claude CLI ishga tushmadi: ${e.message}`)); });
    child.on('close', code => {
      clearTimeout(timer);
      let r;
      try { r = JSON.parse(out.trim().split('\n').filter(Boolean).at(-1)); }
      catch { return reject(new Error(`claude CLI javobi tushunarsiz (code ${code}): ${(err || out).slice(0, 400)}`)); }
      const u = r.usage || {};
      log(`AI ${tag}: ${((Date.now() - t0) / 1000).toFixed(0)}s ${r.subtype} turns=${r.num_turns} stop=${r.stop_reason} in=${u.input_tokens} cacheR=${u.cache_read_input_tokens} cacheW=${u.cache_creation_input_tokens} out=${u.output_tokens}`);
      if (r.is_error) return reject(new Error(`Claude xatosi: ${String(r.result || r.subtype || r.api_error_status).slice(0, 300)}`));
      resolve({ text: String(r.result || ''), sessionId: r.session_id });
    });
    child.stdin.end(prompt);
  });
}

export function extractJSON(text) {
  let s = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a === -1 || b === -1) throw new Error('JSON topilmadi');
  return JSON.parse(s.slice(a, b + 1));
}

/** Prompt that must return JSON; re-asks (same session) with concrete problems until it validates. */
async function askJSON({ cwd, system, prompt, check, jobId, tag, effort }) {
  let resume = null, msg = prompt;
  for (let attempt = 0; ; attempt++) {
    const t = attempt ? `${tag}-fix${attempt}` : tag;
    const r = await runClaude({ cwd, system, prompt: msg, resume, effort, tag: t });
    jobWrite(jobId, `${t}.txt`, r.text);
    let obj, problems;
    try { obj = extractJSON(r.text); problems = check ? check(obj) : []; }
    catch (e) { problems = [`Your final message was not valid JSON (${e.message}). Reply with only one complete JSON object.`]; }
    if (!problems.length) return obj;
    log(`AI ${tag}: ${problems.length} problem(s) on attempt ${attempt + 1}`, problems.slice(0, 8));
    if (attempt >= MAX_REPAIRS) {
      if (obj) { obj._problems = problems; return obj; }   // usable but imperfect — reported to the user
      throw new Error('AI to\'g\'ri JSON qaytara olmadi.');
    }
    resume = r.sessionId;
    msg = `Validation found these problems:\n- ${problems.join('\n- ')}\n\nFix ALL of them and reply with the COMPLETE corrected JSON object only (not just the changed parts).`;
  }
}

// ---------- input files ----------
const isPdf = f => (f.name.split('.').pop() || '').toLowerCase() === 'pdf' || f.mime === 'application/pdf';
const safe = n => n.replace(/[^\w.\-]+/g, '_');
const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };

function loadPdf(buffer) {
  try { return mupdf.Document.openDocument(buffer, 'application/pdf').asPDF(); }
  catch (e) { log(`PDF open failed: ${e.message}`); return null; }
}

/** Renders one page to <dir>/pages/pNNNN.png (cached). Returns the relative path. */
function renderPage(doc, p, dir) {
  const rel = `pages/p${String(p).padStart(4, '0')}.png`;
  const abs = path.join(dir, rel);
  if (!fs.existsSync(abs)) {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    const pix = doc.loadPage(p - 1).toPixmap(mupdf.Matrix.scale(2, 2), mupdf.ColorSpace.DeviceRGB, false, true);
    fs.writeFileSync(abs, Buffer.from(pix.asPNG()));
  }
  return rel;
}

/**
 * Text of the given pages with "===== PDF PAGE n =====" markers. Image-only (scanned) pages are rendered
 * to PNG so Claude can read them without pdftoppm. `allImages` renders every page (exact layout for parts).
 */
function pdfPages(doc, pages, dir, { allImages = false } = {}) {
  const out = [], images = [];
  let textPages = 0;
  for (const p of pages) {
    let t = '';
    try { t = doc.loadPage(p - 1).toStructuredText().asText().trim(); } catch {}
    const scanned = t.length < 80;
    if (!scanned) textPages++;
    let img = null;
    if (scanned || allImages) { try { img = renderPage(doc, p, dir); images.push(img); } catch (e) { log(`render p${p} failed: ${e.message}`); } }
    out.push(`===== PDF PAGE ${p} =====\n` + (scanned ? `[image-only page — read ${img || '(render failed)'}]` : t + (img ? `\n[page image: ${img}]` : '')));
  }
  return { text: out.join('\n\n'), images, textPages, scannedPages: pages.length - textPages };
}

export function slicePdf(doc, pages) {
  const n = doc.countPages();
  const idx = [...new Set(pages.filter(p => p >= 1 && p <= n))].sort((a, b) => a - b);
  if (!idx.length) return null;
  try {
    const out = new mupdf.PDFDocument();
    for (const p of idx) out.graftPage(-1, doc, p - 1);
    return { buffer: Buffer.from(out.saveToBuffer('compress=yes,garbage=yes').asUint8Array()), pages: idx };
  } catch (e) { log(`PDF slice failed: ${e.message}`); return null; }
}

/** Writes inputs into <job>/in/, returns a description listing for the prompt. */
async function prepareInputs(files, dir) {
  const inDir = path.join(dir, 'in');
  fs.mkdirSync(inDir, { recursive: true });
  const lines = [];
  for (const [i, f] of files.entries()) {
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    let name = `${i + 1}-${safe(f.name)}`;
    if (ext === 'docx') {
      const { value } = await mammoth.extractRawText({ buffer: f.buffer });
      name = name.replace(/\.docx$/i, '.txt');
      fs.writeFileSync(path.join(inDir, name), value);
      lines.push(`- in/${name} (text extracted from Word file "${f.name}")`);
    } else if (ext === 'html' || ext === 'htm') {
      name += '.txt';
      fs.writeFileSync(path.join(inDir, name), f.buffer.toString('utf8').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n'));
      lines.push(`- in/${name} (text of HTML file "${f.name}")`);
    } else {
      fs.writeFileSync(path.join(inDir, name), f.buffer);
      if (isPdf(f)) {
        f.doc = loadPdf(f.buffer);
        f.pageCount = f.doc ? f.doc.countPages() : null;
        f.path = `in/${name}`;
        if (!f.doc) { lines.push(`- in/${name} (PDF — could not be parsed; try reading it directly)`); continue; }
        const r = pdfPages(f.doc, range(1, f.pageCount), dir);
        fs.writeFileSync(path.join(inDir, name + '.txt'), r.text);
        lines.push(`- in/${name}.txt = the whole PDF (${f.pageCount} pages) as text with "===== PDF PAGE n =====" markers (physical page numbers).` +
          (r.scannedPages ? ` ${r.scannedPages} page(s) are image-only scans: their marker points to a PNG in pages/ — read those images to see the content.` : '') +
          ` Do NOT open the .pdf file itself (PDF page rendering is unavailable here).`);
      } else lines.push(`- in/${name} (${/^(png|jpe?g|webp|gif)$/.test(ext) ? 'image' : 'text'})`);
    }
  }
  return lines.join('\n');
}

const HOW_TO_READ = `Use the Read tool to open the files (paths are relative to the current folder). Large .txt files: read them in chunks with offset/limit. Page images (pages/*.png): open each one you need — they show the exact layout, tables, bold text and scanned content. Never open .pdf files. Your FINAL message must be only the JSON object.`;

// ---------- pipeline ----------
export async function convert(files, { jobId, note = '', onProgress = () => {} }) {
  const dir = jobDir(jobId);
  onProgress('📂 Fayllar tayyorlanyapti...');
  const listing = await prepareInputs(files, dir);
  const noteText = note ? `\n\nUser's instructions (follow them; they override the default scope): ${note}` : '';
  onProgress('🔎 Material tahlil qilinyapti (tuzilishi, savollar soni, javoblar kaliti)...');
  const outline = await askJSON({
    cwd: dir, system: OUTLINE_SYSTEM + '\n' + HOW_TO_READ, jobId, tag: 'outline', effort: 'medium',
    prompt: `Material files:\n${listing}\n\n${OUTLINE_USER}${noteText}`,
    check: o => (Array.isArray(o.tests) && o.tests.length && o.tests.every(t => (t.parts || []).length)) ? [] : ['"tests" must be a non-empty array and every test needs "parts".'],
  });
  jobWrite(jobId, 'outline.json', outline);

  const pdfs = files.filter(isPdf);
  const single = files.length === 1 && pdfs.length === 1 && pdfs[0].doc;
  const keyPages = Array.isArray(outline.answer_key_pages) && outline.answer_key_pages.length === 2
    ? range(Number(outline.answer_key_pages[0]), Number(outline.answer_key_pages[1])).slice(0, 12) : [];

  const totalParts = outline.tests.reduce((s, t) => s + t.parts.length, 0);
  let done = 0;
  const tests = [];
  for (const [ti, t] of outline.tests.entries()) {
    const test = {
      title: t.title, header: t.header || 'Test', kind: t.kind || 'general',
      duration_minutes: t.duration_minutes || 20 * t.parts.length,
      answers_source: outline.answer_key_found ? 'key' : 'ai',
      parts: [], answers: {}, problems: [],
    };
    for (const [pi, p] of t.parts.entries()) {
      onProgress(`✍️ ${outline.tests.length > 1 ? `Test ${ti + 1}/${outline.tests.length}, ` : ''}${p.label} (savollar ${p.first_question}-${p.last_question}) tayyorlanyapti... [${++done}/${totalParts}]`);
      const tag = `t${ti + 1}p${pi + 1}`;
      // Single big PDF: give Claude only this part's pages (+1 margin) and the answer-key pages.
      let source = `Material files:\n${listing}`;
      const pr = Array.isArray(p.pdf_pages) && p.pdf_pages.length === 2 ? p.pdf_pages.map(Number) : null;
      if (single && pr && pr[0] >= 1 && pr[1] >= pr[0] && pr[1] - pr[0] < 30) {
        const n = pdfs[0].pageCount;
        const pages = [...new Set([...range(pr[0] - 1, pr[1] + 1), ...keyPages])].filter(x => x >= 1 && x <= n).sort((a, b) => a - b);
        const r = pdfPages(pdfs[0].doc, pages, dir, { allImages: true });
        fs.writeFileSync(path.join(dir, `${tag}.txt`), r.text);
        source = `Source for this part:\n- ${tag}.txt = original PDF pages ${pages.join(', ')} (this part's pages with one page of margin${keyPages.length ? `, plus answer-key pages ${keyPages[0]}-${keyPages.at(-1)}` : ''}) as text, each page followed by its image path.\n` +
          `- Page images: ${r.images.join(', ')}. Open EVERY image of this part's pages: use them for layout, tables, bold words, options and the answer key${r.scannedPages ? `; ${r.scannedPages} page(s) are scans with no text, so read their images carefully and transcribe exactly` : ''}.\n` +
          `Neighbouring parts may be partly visible — extract only the requested part.`;
      }
      const part = await askJSON({
        cwd: dir, system: PART_SYSTEM(cfg.explanationLang) + '\n' + HOW_TO_READ, jobId, tag,
        prompt: `${source}\n\nOutline of the whole material:\n${JSON.stringify(outline, null, 1)}\n\n` +
          `Extract ONLY test #${ti + 1} ("${t.title}"), part #${pi + 1}: ${JSON.stringify(p)}.\n` +
          `Answer key: ${outline.answer_key_found ? `present (${outline.answer_key_where}) — use the key for test #${ti + 1} only.` : 'NOT present — solve every question yourself.'}\n` +
          `Reply with one PART JSON object.${noteText}`,
        check: obj => validatePart(obj, obj.answers, p).errors,
      });
      if (part._problems) test.problems.push(...part._problems.map(x => `${p.label}: ${x}`));
      Object.assign(test.answers, part.answers || {});
      delete part.answers; delete part._problems;
      test.parts.push(part);
    }
    const v = validateTest(test);
    test.problems = [...new Set([...test.problems, ...v.errors])];
    tests.push(test);
  }
  return { tests, outline };
}

export async function editTest(test, instruction, { jobId }) {
  const dir = jobDir(jobId);
  const { id, brand, updated_at, problems, ...core } = test;
  fs.writeFileSync(path.join(dir, 'test.json'), JSON.stringify(core, null, 1));
  const updated = await askJSON({
    cwd: dir, system: EDIT_SYSTEM(cfg.explanationLang) + '\nThe current TEST JSON is in the file test.json — read it with the Read tool. Your FINAL message must be only the complete updated JSON object.', jobId, tag: 'edit',
    prompt: `Instruction from the user:\n${instruction}`,
    check: obj => validateTest(obj).errors,
  });
  const out = { ...updated, id, brand };
  out.problems = updated._problems || [];
  delete out._problems;
  return out;
}
