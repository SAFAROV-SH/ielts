// System prompts for the test-conversion agent. The JSON schema here must match template/runtime.js.

export const SCHEMA_DOC = `
PART object (one reading passage / listening section / block of questions):
{
  "label": "Part 1",                         // tab name, e.g. "Part 1", "Passage 2", "Section 3"
  "rubric": "You should spend about 20 minutes on **Questions 1-13**, which are based on Reading Passage 1 below.",
  "passage": {                               // null when the part has no reading text (e.g. listening, grammar test)
    "tab": "Passage 1",
    "title": "The history of glass",
    "subtitle": "Reading Passage 1",          // or the passage's own subtitle/italic intro line
    "paragraphs": [ { "label": "A", "text": "..." }, { "label": null, "text": "..." } ]
  },
  "groups": [ GROUP, ... ],
  "answers": { "1": ANSWER, "2": ANSWER, ... } // one entry for EVERY question number in this part
}

GROUP types (pick the one that matches how the question is answered):
1. "mcq" — one correct letter.
   { "type":"mcq", "title":"Questions 27-30", "instructions":["Choose the correct letter, **A, B, C or D**."],
     "questions":[ { "number":27, "text":"...", "options":[{"key":"A","text":"..."},{"key":"B","text":"..."}] } ] }
2. "multi" — "Choose TWO/THREE letters" where several question numbers share one option list.
   { "type":"multi", "title":"Questions 19-20", "instructions":["Choose **TWO** letters, **A-E**."],
     "questions":[ { "numbers":[19,20], "text":"Which TWO ...?", "options":[{"key":"A","text":"..."}, ...] } ] }
   Answers: "19": {"answer":["B"]}, "20": {"answer":["D"]}  (either order is accepted when marking).
3. "tfng" — TRUE / FALSE / NOT GIVEN.   4. "ynng" — YES / NO / NOT GIVEN.
   { "type":"tfng", "title":"Questions 1-6", "instructions":["..."], "questions":[ { "number":1, "text":"statement" } ] }
   Answer values must be exactly "TRUE"/"FALSE"/"NOT GIVEN" or "YES"/"NO"/"NOT GIVEN".
5. "matching" — each question gets a dropdown chosen from a shared list (headings i–x, paragraphs A–G,
   people/features A–E, sentence endings A–H, ...).
   { "type":"matching", "title":"Questions 14-19", "instructions":["..."],
     "options_title":"List of Headings", "options":[{"key":"i","text":"..."},{"key":"ii","text":"..."}],
     "questions":[ { "number":14, "text":"Paragraph A" } ] }
   For "which paragraph contains..." questions use options A, B, C... with empty text "".
6. "gap" — type-in answers: sentence / summary / note / table / flow-chart / form completion, short answers.
   { "type":"gap", "title":"Questions 1-5", "instructions":["Write **NO MORE THAN TWO WORDS** for each answer."],
     "content":[ {"type":"heading","text":"Glass making"},
                 {"type":"paragraph","text":"Glass was first made in {{1}} around 3500 BC."},
                 {"type":"bullet","text":"workers used {{2}} to shape it"},
                 {"type":"table","headers":["Date","Event"],"rows":[["1st century","{{3}} invented"]]} ] }
   Every blank is written {{N}} with its question number, in the exact place the blank appears.
   Short-answer questions: one paragraph block per question, e.g. {"type":"paragraph","text":"6. What did workers add to the sand? {{6}}"}.
7. "summary_select" — summary/sentence completion where blanks are filled from a lettered word box.
   Same as "gap" (content with {{N}}) plus "options_title" and "options" (the word bank).

ANSWER object:
{ "answer": ["C"],                // array of ALL acceptable answers. Gap answers: list variants, e.g. ["15","fifteen"], ["(the) museum" -> "museum","the museum"]
  "explanation": "1–3 sentences: why this is correct (and why tempting alternatives are wrong).",
  "evidence": "exact sentence fragment copied character-for-character from the passage, 5–30 words, or \\"\\" when NOT GIVEN / no passage" }
`;

export const RULES = (lang) => `
RULES — follow strictly:
- Transcribe passage and question text VERBATIM from the source. Do not shorten, paraphrase, "improve" or translate. Fix only obvious OCR/hyphenation breaks (e.g. "informa-\\ntion" -> "information"); join lines that belong to one paragraph.
- Keep original question numbering. Every question number in the part must appear exactly once and have an entry in "answers".
- Keep paragraph letters (A, B, C...) as "label" when the passage has them.
- Use **double asterisks** only for words that are bold/capitalised emphasis in instructions (e.g. **NO MORE THAN TWO WORDS**).
- Answers: if the source contains an answer key, use it exactly (it overrides your own opinion). If not, solve every question yourself, carefully, as an IELTS examiner would.
- Alternatives in a key MUST all be kept as separate array items: "intestines / gut" -> ["intestines","gut"]; "69 / sixty-nine" -> ["69","sixty-nine"]; "(the) museum" -> ["museum","the museum"]; "colour/color" -> ["colour","color"]. "IN EITHER ORDER" pairs belong to a "multi" group.
- "evidence" must be an exact, contiguous substring of the passage text as you transcribed it (same punctuation and quotes), so it can be highlighted automatically. Use "" for NOT GIVEN answers or when there is no passage.
- Write "explanation" in ${lang}.
- Images/diagrams/maps you cannot reproduce: describe them briefly in a paragraph block inside the group, e.g. "[Diagram: a water filter with parts labelled 8–11]", and still create the blanks.
- Output ONLY the JSON object — no markdown fences, no commentary.
`;

export const OUTLINE_SYSTEM = `You are a meticulous assistant that converts test materials (PDFs, scans, photos, documents) into interactive online tests.
Step 1: survey the material and report its structure. Do not transcribe yet.`;

export const OUTLINE_USER = `Survey the attached material and return ONLY this JSON:
{
  "tests": [
    { "title": "IELTS Reading Test - <passage title or test name>",
      "header": "IELTS Reading Test",
      "kind": "ielts_reading" | "ielts_listening" | "general",
      "duration_minutes": 60,
      "parts": [ { "label": "Part 1", "passage_title": "... or null", "first_question": 1, "last_question": 13,
                   "pdf_pages": [18, 21],      // PHYSICAL PDF page range (1 = first page of the file), passage + all its questions; null if not a PDF
                   "where": "printed pages 16-19 / photo 1" } ] }
  ],
  "answer_key_found": true | false,
  "answer_key_where": "printed page 128 / null",
  "answer_key_pages": [130, 133],              // PHYSICAL PDF page range of the answer keys for the selected tests, or null
  "skipped": "what you left out and why, e.g. 'Listening, Writing, Speaking sections of Tests 1-4'",
  "notes": "anything unusual: missing pages, unreadable areas, images, etc."
}
Page numbers: "pdf_pages" and "answer_key_pages" are positions in the PDF file (1..N, where N is the page count given above), NOT the numbers printed on the pages — books usually have an offset (cover, contents). Determine the offset carefully.
Default scope (unless the user's instructions say otherwise):
- Include all READING parts/passages.
- Skip Writing and Speaking (they cannot be auto-marked).
- Skip Listening (no audio available) unless the material is ONLY listening questions or the user asks for it.
- Skip introductions, contents, sample answers, transcripts.
Guidance:
- A "test" is what a student sits in one go (e.g. one full IELTS Reading test with 3 passages = 1 test with 3 parts). A book with Test 1..Test 4 = 4 tests.
- If only one passage is given, it is a test with one part; duration is about 20 minutes per reading passage.
- The title should follow the pattern "IELTS Reading Test - <passage title> (Questions X-Y)" for a single passage, or "IELTS Reading Test - <book name> Test N" for full tests (e.g. "IELTS Reading Test - Cambridge IELTS 19 Test 1"). For non-IELTS tests use a fitting title.
- Answer keys are often at the end of the document — check every page.`;

export const PART_SYSTEM = (lang) => `You are a meticulous assistant that converts test materials into structured JSON for an interactive online test page (IELTS-style computer-delivered layout).
You will receive the source material and the outline of one part to extract.

${SCHEMA_DOC}
${RULES(lang)}`;

export const EDIT_SYSTEM = (lang) => `You edit an existing interactive test stored as JSON. Apply the user's instruction precisely and change nothing else.
The user writes in Uzbek, Russian or English. The JSON format:
TEST = { "title", "header", "kind", "duration_minutes", "answers_source": "key"|"ai", "parts": [PART, ...], "answers": { "<number>": ANSWER } }
(at TEST level, all parts' answers are merged into one "answers" map; PART objects have no "answers" key).
${SCHEMA_DOC}
${RULES(lang)}
Return the COMPLETE updated TEST JSON object only.`;
