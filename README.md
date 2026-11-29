# IELTS Test Agent — Telegram bot → interaktiv HTML testlar

Shaxsiy Telegram bot. Unga test materialini yuborasiz: PDF (skaner ham bo'ladi), rasmlar, Word, matn yoki kompyuterdagi faylning manzili. Bot Claude AI yordamida materialni IELTS computer-delivered uslubidagi interaktiv HTML testga aylantiradi va lokal link beradi.

Testda bor imkoniyatlar: timer, highlight va eslatmalar, natija oynasi, javob tushuntirishlari, javoblarning passage'da avtomatik ajratib ko'rsatilishi, band score, tungi rejim, telefonga moslashuv.

AI **API kalitsiz** ishlaydi. U kompyuterdagi `claude` CLI (Claude Code) orqali sizning Claude obunangizdan foydalanadi.

---

## Tuzilishi

```
.
├── @CDIELTSsources (2).html   # asl shablon (dizayn manbasi)
├── tests/                     # tayyor HTML testlar (gitda faqat demo bor)
└── bot/
    ├── start.bat              # botni ikki marta bosib ishga tushirish (Windows)
    ├── .env.example           # sozlamalar namunasi → .env qilib nusxa oling
    ├── template/
    │   ├── page.html          # sahifa skeleti (shablondan olingan markup)
    │   ├── base.css           # shablon CSS (o'zgarmagan, faqat rang sozlamalari)
    │   ├── extra.css          # ko'p qismli test, gap/table, mobil uchun qo'shimchalar
    │   └── runtime.js         # brauzerdagi mantiq: TEST JSON → DOM, tekshirish, highlight, timer
    └── src/
        ├── index.js           # Telegram bot (grammy): fayl qabul, tugmalar, tahrirlash
        ├── ai.js              # AI pipeline: claude CLI, PDF → matn/rasm, outline → qismlar → tuzatish
        ├── prompts.js         # AI ko'rsatmalari va JSON sxemasi (sifat shu yerda sozlanadi)
        ├── validate.js        # AI natijasini tekshirish (javoblar, raqamlar, evidence)
        ├── render.js          # TEST JSON → bitta mustaqil HTML fayl
        ├── server.js          # lokal server: http://localhost:3000
        ├── localfiles.js      # >20 MB fayllarni kompyuterdan topish
        ├── config.js          # .env o'qish
        ├── log.js             # logs/bot.log va data/jobs/<id>/
        ├── demo.js            # asl shablonni JSON dan qayta yaratish (renderer testi)
        ├── selftest.js        # barcha savol turlari bo'yicha sintetik test
        └── e2e.js             # Telegram'siz to'liq sinov: node src/e2e.js <fayl> [izoh]
```

## O'rnatish

Talablar: **Node.js 20+** va **Claude Code CLI**, tizimga kirilgan bo'lishi kerak.

```bash
npm i -g @anthropic-ai/claude-code   # bir marta
claude                               # ochib /login qiling, keyin chiqing

cd bot
npm install
copy .env.example .env               # BOT_TOKEN ni yozing
npm start                            # yoki start.bat ni ikki marta bosing
```

Botga birinchi bo'lib `/start` bosgan odam uning **egasi** bo'ladi. Uning ID'si `bot/data/owner.json` ga yoziladi, boshqa hech kim botdan foydalana olmaydi. Egani oldindan belgilash uchun `.env` ga `OWNER_ID=` yozing.

## Foydalanish

1. Botga material yuboring: PDF, rasm(lar), `.docx`, `.txt`, uzun matn yoki `C:\...\kitob.pdf` kabi manzil. Bir nechta fayl bitta materialga qo'shiladi.
2. Xohlasangiz izoh yozing (caption yoki alohida xabar), masalan: `faqat Test 2`, `listening ham qil`.
3. **✅ Test yaratish** ni bosing. Bot jarayonni bosqichma-bosqich ko'rsatib boradi.
4. Natijada lokal link (`http://localhost:3000/tests/...`), bir xil Wi‑Fi'dagi telefon uchun LAN link va HTML faylning o'zi keladi.
5. **Tahrirlash:** natija xabariga *reply* qilib nima o'zgarishini yozing, masalan "timer 60 daqiqa", "12-savol javobi B", "tushuntirishlarni o'zbekchaga o'gir". Test o'sha link'da yangilanadi.

Buyruqlar: `/list` (barcha testlar), `/clear` (yuborilgan fayllarni tozalash), `/help`.

Barcha testlar ro'yxati: http://localhost:3000/

## Qanday ishlaydi

```
Telegram → index.js ─┐
                     ▼
              ai.js: prepareInputs
                PDF → mupdf: har bet matni "===== PDF PAGE n =====" bilan,
                      skaner betlar → pages/pNNNN.png
                docx → mammoth matn; rasm/txt → o'zi
                     ▼
              1) OUTLINE (claude -p): nechta test, qismlar, savol raqamlari,
                 PDF bet oraliqlari, javoblar kaliti betlari
                     ▼
              2) Har bir QISM uchun (claude -p): faqat o'sha betlar (+1 bet chegara)
                 va kalit betlarining matni hamda PNG rasmlari → PART JSON
                     ▼
              validate.js → xato bo'lsa o'sha sessiyada (--resume) tuzattirish, 2 martagacha
                     ▼
              render.js → tests/<id>.html (CSS + JSON + runtime bitta faylda)
```

- AI faqat **Read** vositasi bilan ishlaydi: `--tools Read`. U fayllarni o'qiydi, boshqa hech narsa qila olmaydi.
- HTML'ga AI yozgan kod emas, **ma'lumot (JSON)** kiradi. Dizayn va mantiq doim shablondagi bilan bir xil bo'ladi.
- Javoblar kaliti bo'lsa javoblar kalitdan olinadi. Bo'lmasa AI o'zi yechadi va testda "AI yechgan" belgisi chiqadi.

### Savol turlari (JSON `groups[].type`)

| type | ishlatilishi |
|---|---|
| `mcq` | A/B/C/D, bitta javob |
| `multi` | Choose TWO/THREE (bir nechta raqam bitta ro'yxatda, tartibi muhim emas) |
| `tfng` / `ynng` | TRUE/FALSE/NOT GIVEN, YES/NO/NOT GIVEN |
| `matching` | headings, paragraph, features, sentence endings: dropdown |
| `gap` | sentence/summary/note/table/flow-chart completion, short answer; matnda `{{N}}` |
| `summary_select` | word bank'dan to'ldirish (dropdown) |

To'liq sxema: `bot/src/prompts.js` → `SCHEMA_DOC`. Gap javoblarida muqobillar massiv bo'ladi: `["intestines","gut"]`. Tekshirishda katta-kichik harf va oxiridagi tinish belgilari hisobga olinmaydi.

## Sozlash

| Nima | Qayerda |
|---|---|
| Telegram kanal tugmasi / watermark | `.env` → `BRAND_NAME`, `BRAND_LINK` (hamma testlarga majburan qo'yiladi) |
| Ranglar, dizayn | `bot/template/base.css` (masalan `.subQuestion.answered` = cornflowerblue) |
| Tushuntirish tili | `.env` → `EXPLANATION_LANG` |
| Model | `.env` → `CLI_MODEL` (`opus` / `sonnet`) |
| AI qoidalari, sifat | `bot/src/prompts.js` |
| Mavjud testlarni yangi dizayn bilan qayta yaratish | `cd bot && node --input-type=module -e "import {listTests,saveTest} from './src/render.js'; for (const t of listTests()) saveTest(t)"` |

Template yoki CSS o'zgarganda botni qayta ishga tushirish shart emas, chunki renderer fayllarni har safar qaytadan o'qiydi.

## Tajribadan olingan bilimlar (muammolar va yechimlar)

- **Telegram 20 MB limiti.** Bot API botlarga 20 MB dan katta faylni bermaydi (`getFile`). Yechim: `localfiles.js` faylni kompyuterdan nomi va hajmi bo'yicha topadi (Downloads\Telegram Desktop, Desktop, Documents, OneDrive). Yana bir yo'l: botga faylning manzilini yozish.
- **Cambridge PDF'lari asosan skaner.** Masalan Cambridge 19 da 139 betdan 120 tasi faqat rasm. `claude` ning Read vositasi PDF betlarini ochish uchun `pdftoppm` (poppler) talab qiladi, Windows'da u odatda yo'q. Yechim: betlarni bot o'zi **mupdf** bilan PNG'ga aylantiradi, AI'ga esa `.pdf` ni ochmaslik aytiladi.
- **pdf-lib ba'zi PDF'larni ocholmaydi** (buzilgan xref). Shuning uchun **mupdf** ishlatiladi.
- **Bet raqamlari.** AI'dan kitobda bosilgan bet raqami emas, PDF'dagi *fizik* bet raqami so'raladi. Matn faylidagi `===== PDF PAGE n =====` belgilari bunga yordam beradi. Har bir qismga ±1 bet chegara qo'shiladi.
- **Kalitdagi muqobil javoblar** ("intestines / gut", "(the) museum") massivda alohida-alohida saqlanishi kerak. Bu prompt'da qoida sifatida yozilgan.
- **Evidence highlight.** AI keltirgan iqtibos passage'da aynan bo'lishi kerak. `validate.js` buni tekshiradi, bo'lmasa AI'ga tuzattiradi.
- **Xotira.** Kompyuterda RAM kam bo'lsa, Claude Code o'zi fonda ishga tushirgan jarayonlarni to'xtatadi. Botni o'z oynasida ishga tushiring (`start.bat`).
- **Eski brauzer keshi.** Test yangilangandan keyin sahifani `Ctrl+F5` bilan yangilang.

## Nazorat va sifat

- `bot/logs/bot.log`: har bir AI chaqiruvi (vaqt, tokenlar, tuzatishlar soni), xatolar.
- `bot/data/jobs/<id>/`: outline, har bir qismning xom AI javobi, sahifa rasmlari, natija JSON.
- Telegram'siz sinov: `node src/e2e.js "<fayl>" "faqat Test 1"`.
- Renderer testlari: `node src/demo.js` (asl shablon) va `node src/selftest.js out.html` (barcha turlar).

## Xavfsizlik

- Egasining qarori bilan repoda hamma narsa bor: `bot/.env` (bot tokeni), tayyor testlar, `bot/data`, `bot/logs`. Faqat `node_modules` qo'shilmagan, uni `npm install` qayta tiklaydi.
- Repo ochiq (public) bo'lsa, bot tokenini istalgan odam ko'radi. Uni @BotFather → `/revoke` orqali yangilab, `.env` ga yozing.
- Bot faqat egasining ID'siga javob beradi (`bot/data/owner.json`).
