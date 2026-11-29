import fs from 'node:fs';
import path from 'node:path';
import { Bot, InlineKeyboard, InputFile } from 'grammy';
import { cfg, DATA_DIR } from './config.js';
import { log, jobWrite } from './log.js';
import { convert, editTest } from './ai.js';
import { saveTest, loadTest, listTests } from './render.js';
import { startServer, localUrl, lanUrl } from './server.js';
import { findLocalFile, parsePath } from './localfiles.js';

if (!cfg.botToken) { console.error('BOT_TOKEN .env da yo\'q'); process.exit(1); }

const bot = new Bot(cfg.botToken);
const ownerFile = path.join(DATA_DIR, 'owner.json');
let ownerId = cfg.ownerId || (fs.existsSync(ownerFile) ? JSON.parse(fs.readFileSync(ownerFile, 'utf8')).id : null);

// chatId -> { files: [], statusId, busy }
const sessions = new Map();
const S = id => { if (!sessions.has(id)) sessions.set(id, { files: [], statusId: null, busy: false }); return sessions.get(id); };
// result message id -> test id (for "reply to edit")
const msgToTest = new Map();

const kb = () => new InlineKeyboard().text('✅ Test yaratish', 'go').text('🗑 Tozalash', 'clear');
const fmtSize = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.ceil(n / 1e3) + ' KB';

// ---------- access ----------
bot.use(async (ctx, next) => {
  const uid = ctx.from?.id;
  if (!uid) return;
  if (!ownerId) {
    ownerId = uid;
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ownerFile, JSON.stringify({ id: uid, name: ctx.from.first_name }));
    log(`Owner set: ${uid}`);
  }
  if (uid !== ownerId) { log(`Blocked user ${uid}`); return ctx.reply('⛔ Bu shaxsiy bot.'); }
  return next();
});

// ---------- commands ----------
const HELP = `🤖 *Test agent*

Menga test materialini yuboring — PDF, rasm(lar), Word (.docx), .txt yoki matnni o'zini. Bir nechta fayl yuborsangiz hammasi bitta materialga qo'shiladi. Keyin *✅ Test yaratish* tugmasini bosing.

Men uni shablon ko'rinishidagi interaktiv HTML testga aylantiraman va lokal link beraman.

📦 *20 MB dan katta fayl:* yuboravering — men uni kompyuterdan topib olaman. Yoki faylning manzilini yozing: C:\\Users\\...\\kitob.pdf
📝 Faylga izoh (caption) yozsangiz, ko'rsatma sifatida bajaraman: "faqat Test 2", "listening ham qil".

✏️ *Tahrirlash:* tayyor test xabariga *reply* qilib nima o'zgartirishni yozing (masalan: "timer 60 daqiqa bo'lsin", "12-savol javobi B", "tushuntirishlarni o'zbekchaga o'gir").

Buyruqlar:
/list — barcha testlar
/clear — yuborilgan fayllarni tozalash
/help — yordam`;

bot.command(['start', 'help'], ctx => ctx.reply(HELP, { parse_mode: 'Markdown' }));
bot.command('clear', ctx => { S(ctx.chat.id).files = []; return ctx.reply('🗑 Tozalandi.'); });
bot.command('list', async ctx => {
  const all = listTests();
  if (!all.length) return ctx.reply('Hali test yo\'q.');
  const lines = all.slice(0, 30).map((t, i) => `${i + 1}. ${t.title}\n${localUrl(t.id)}`);
  await ctx.reply(`📚 Testlar (${all.length}):\n\n${lines.join('\n\n')}\n\nHammasi: http://localhost:${cfg.port}/`, { link_preview_options: { is_disabled: true } });
});

// ---------- collecting files ----------
async function addFile(ctx, file) {
  const s = S(ctx.chat.id);
  s.files.push(file);
  const list = s.files.map((f, i) => `${i + 1}. ${f.name} (${fmtSize(f.buffer.length)})`).join('\n');
  const text = `📥 Qabul qilindi:\n${list}\n\nYana fayl yuborishingiz mumkin yoki testni yarating.`;
  // one status message, edited as files arrive (albums send many messages at once)
  if (s.statusId) {
    try { await ctx.api.editMessageText(ctx.chat.id, s.statusId, text, { reply_markup: kb() }); return; } catch {}
  }
  const m = await ctx.reply(text, { reply_markup: kb() });
  s.statusId = m.message_id;
}

async function download(ctx, fileId) {
  const f = await ctx.api.getFile(fileId);
  const res = await fetch(`https://api.telegram.org/file/bot${cfg.botToken}/${f.file_path}`);
  if (!res.ok) throw new Error(`Telegram download failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const OK_EXT = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'docx', 'txt', 'md', 'html', 'htm', 'csv', 'json'];
const TG_LIMIT = 20 * 1024 * 1024;   // Telegram Bot API getFile limit

function addNote(ctx, text) {
  if (!text) return;
  const s = S(ctx.chat.id);
  s.note = s.note ? `${s.note}\n${text}` : text;
}

async function addLocal(ctx, p) {
  const name = path.basename(p);
  const ext = name.split('.').pop().toLowerCase();
  if (!OK_EXT.includes(ext)) return ctx.reply(`⚠️ .${ext} format qo'llanmaydi.`);
  log(`Local file used: ${p}`);
  await addFile(ctx, { name, mime: ext === 'pdf' ? 'application/pdf' : '', buffer: fs.readFileSync(p), local: p });
}

bot.on('message:document', async ctx => {
  const d = ctx.message.document;
  const ext = (d.file_name || '').split('.').pop().toLowerCase();
  if (!OK_EXT.includes(ext)) return ctx.reply(`⚠️ .${ext} format qo'llanmaydi. PDF, rasm, DOCX yoki TXT yuboring.`);
  addNote(ctx, ctx.message.caption);
  if (d.file_size > TG_LIMIT) {
    // Telegram won't hand files > 20 MB to bots — look for the same file on this PC instead
    const wait = await ctx.reply(`🔎 Fayl ${fmtSize(d.file_size)} — Telegram botlarga 20 MB dan kattasini bermaydi. Kompyuterdan qidiryapman...`);
    const p = findLocalFile(d.file_name, d.file_size);
    await ctx.api.deleteMessage(ctx.chat.id, wait.message_id).catch(() => {});
    if (p) return addLocal(ctx, p);
    return ctx.reply(`❌ "${d.file_name}" kompyuterda topilmadi.\n\nYechim: faylni Telegram Desktop orqali kompyuterga yuklab oling (Downloads ga tushadi) va qayta yuboring — yoki faylning to'liq manzilini yozing, masalan:\nC:\\Users\\...\\Downloads\\kitob.pdf`);
  }
  await addFile(ctx, { name: d.file_name, mime: d.mime_type, buffer: await download(ctx, d.file_id) });
});

bot.on('message:photo', async ctx => {
  const p = ctx.message.photo.at(-1);
  const s = S(ctx.chat.id);
  addNote(ctx, ctx.message.caption);
  await addFile(ctx, { name: `photo-${s.files.length + 1}.jpg`, mime: 'image/jpeg', buffer: await download(ctx, p.file_id) });
});

bot.on('message:text', async ctx => {
  const text = ctx.message.text;
  if (text.startsWith('/')) return;
  // reply to a result message => edit that test
  const replyTo = ctx.message.reply_to_message?.message_id;
  if (replyTo && msgToTest.has(replyTo)) return runEdit(ctx, msgToTest.get(replyTo), text);
  // a path to a file on this PC
  const p = parsePath(text);
  if (p) return addLocal(ctx, p);
  const s = S(ctx.chat.id);
  if (text.length < 150) {
    if (s.files.length) { addNote(ctx, text); return ctx.reply(`📝 Ko'rsatma qo'shildi: "${text}"\nTayyor bo'lsa ✅ Test yaratish tugmasini bosing.`, { reply_markup: kb() }); }
    return ctx.reply('Test materialini yuboring: fayl, uzun matn yoki kompyuterdagi faylning manzili (C:\\...\\fayl.pdf). Testni tahrirlash uchun natija xabariga reply qiling. /help');
  }
  await addFile(ctx, { name: `matn-${s.files.length + 1}.txt`, mime: 'text/plain', buffer: Buffer.from(text, 'utf8') });
});

bot.callbackQuery('clear', async ctx => {
  S(ctx.chat.id).files = []; S(ctx.chat.id).statusId = null;
  await ctx.answerCallbackQuery('Tozalandi');
  await ctx.editMessageText('🗑 Tozalandi. Yangi material yuboring.');
});

bot.callbackQuery('go', async ctx => {
  await ctx.answerCallbackQuery();
  const s = S(ctx.chat.id);
  if (s.busy) return ctx.reply('⏳ Oldingi ish hali tugamadi.');
  if (!s.files.length) return ctx.reply('Avval material yuboring.');
  const files = s.files, note = s.note || '';
  s.files = []; s.statusId = null; s.note = '';
  s.busy = true;
  runConvert(ctx, files, note).finally(() => { s.busy = false; });   // don't block the update loop
});

// ---------- jobs ----------
function progressUpdater(ctx, msgId) {
  const t0 = Date.now();
  let last = '';
  return async text => {
    last = text;
    const mins = Math.floor((Date.now() - t0) / 60000);
    try { await ctx.api.editMessageText(ctx.chat.id, msgId, `${text}\n\n⏱ ${mins} daqiqa o'tdi`); } catch {}
  };
}

async function sendResult(ctx, test, file, header) {
  const lan = lanUrl(test.id);
  const n = Object.keys(test.answers || {}).length;
  let text = `${header}\n\n📄 *${test.title}*\n${test.parts.length} qism · ${n} savol · ${test.duration_minutes} daqiqa · javoblar: ${test.answers_source === 'key' ? 'kalitdan' : 'AI yechgan ⚠️'}\n\n` +
    `🔗 Kompyuterda: ${localUrl(test.id)}\n` + (lan ? `📱 Telefonda (bir xil Wi‑Fi): ${lan}\n` : '');
  if (test.problems?.length) text += `\n⚠️ Tekshirib ko'ring:\n• ${test.problems.slice(0, 6).join('\n• ')}`;
  text += `\n\n✏️ O'zgartirish uchun shu xabarga reply qiling.`;
  const m = await ctx.reply(text, { parse_mode: 'Markdown', link_preview_options: { is_disabled: true } })
    .catch(() => ctx.reply(text.replace(/\*/g, ''), { link_preview_options: { is_disabled: true } }));
  msgToTest.set(m.message_id, test.id);
  const d = await ctx.replyWithDocument(new InputFile(file), { caption: 'HTML fayl (istalgan brauzerda ochiladi)' });
  msgToTest.set(d.message_id, test.id);
}

async function runConvert(ctx, files, note) {
  const jobId = new Date().toISOString().replace(/[:.]/g, '-');
  log(`Job ${jobId}: ${files.length} file(s): ${files.map(f => f.local || f.name).join(', ')}${note ? ` | note: ${note}` : ''}`);
  // keep inputs for review (local files: just record the path, don't copy big books)
  files.forEach(f => f.local ? jobWrite(jobId, 'input-path.txt', f.local) : jobWrite(jobId, 'input-' + f.name.replace(/[^\w.\-]/g, '_'), f.buffer));
  if (note) jobWrite(jobId, 'note.txt', note);
  const status = await ctx.reply('⏳ Boshladim...');
  const progress = progressUpdater(ctx, status.message_id);
  const t0 = Date.now();
  try {
    const { tests, outline } = await convert(files, { jobId, note, onProgress: progress });
    for (const test of tests) {
      const { file } = saveTest(test);
      jobWrite(jobId, `result-${test.id}.json`, test);
      log(`Job ${jobId}: saved ${test.id} problems=${test.problems.length}`);
      await sendResult(ctx, test, file, '✅ Tayyor!');
    }
    const mins = ((Date.now() - t0) / 60000).toFixed(1);
    await ctx.api.editMessageText(ctx.chat.id, status.message_id, `✅ ${tests.length} ta test tayyor (${mins} daqiqa).` +
      (outline.skipped ? `\n\n⏭ O'tkazib yuborildi: ${outline.skipped}\n(Kerak bo'lsa faylni qayta yuborib, izohga yozing, masalan "listening ham qil")` : '') +
      (outline.notes ? `\n\n📝 Izoh: ${outline.notes}` : ''));
  } catch (e) {
    log(`Job ${jobId} FAILED: ${e.stack || e}`);
    await ctx.api.editMessageText(ctx.chat.id, status.message_id, `❌ Xatolik: ${humanError(e)}\n\nFayllar saqlangan — qayta urinib ko'ring yoki boshqa formatda yuboring.`).catch(() => {});
  }
}

async function runEdit(ctx, testId, instruction) {
  const s = S(ctx.chat.id);
  if (s.busy) return ctx.reply('⏳ Oldingi ish hali tugamadi.');
  const test = loadTest(testId);
  if (!test) return ctx.reply('Test topilmadi.');
  s.busy = true;
  const jobId = 'edit-' + new Date().toISOString().replace(/[:.]/g, '-');
  log(`Edit ${jobId} on ${testId}: ${instruction}`);
  const status = await ctx.reply('✏️ O\'zgartiryapman...');
  try {
    const updated = await editTest(test, instruction, { jobId });
    const { file } = saveTest(updated);
    await ctx.api.editMessageText(ctx.chat.id, status.message_id, '✅ O\'zgartirildi.');
    await sendResult(ctx, updated, file, '✏️ Yangilandi (link o\'sha-o\'sha, sahifani yangilang)');
  } catch (e) {
    log(`Edit ${jobId} FAILED: ${e.stack || e}`);
    await ctx.api.editMessageText(ctx.chat.id, status.message_id, `❌ Xatolik: ${humanError(e)}`).catch(() => {});
  } finally { s.busy = false; }
}

function humanError(e) {
  const m = String(e?.message || e);
  if (/not logged in|login|authentication|401/i.test(m)) return 'Claude CLI tizimga kirmagan: terminalda "claude" ni ochib /login qiling.';
  if (/usage limit|limit reached|quota/i.test(m)) return 'Claude obunangiz limiti tugadi — limit yangilanganda qayta urining.';
  if (/ENOENT|ishga tushmadi/i.test(m)) return 'claude CLI topilmadi (npm i -g @anthropic-ai/claude-code).';
  if (/429|rate/i.test(m)) return 'AI band (rate limit). Bir ozdan keyin qayta urining.';
  if (/too large|413|exceeds/i.test(m)) return 'Fayl juda katta (PDF 32 MB / 600 betdan oshmasin).';
  return m.slice(0, 300);
}

bot.catch(err => log(`Bot error: ${err.error?.stack || err.error || err}`));

await startServer();
log(`Server: http://localhost:${cfg.port}/  ${lanUrl('x') ? '(LAN: ' + lanUrl('x').replace(/tests\/x\.html$/, '') + ')' : ''}`);
await bot.api.setMyCommands([
  { command: 'start', description: 'Boshlash / yordam' },
  { command: 'list', description: 'Barcha testlar' },
  { command: 'clear', description: 'Yuborilgan fayllarni tozalash' },
]);
bot.start({ onStart: me => log(`Bot @${me.username} ishga tushdi. Owner: ${ownerId ?? '(birinchi /start bosgan odam)'}`) });
