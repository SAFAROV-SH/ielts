// Checks a PART (from the model) or a full TEST before rendering. Returns human-readable problems
// that are sent back to the model for repair.

const TYPES = new Set(['mcq', 'multi', 'tfng', 'ynng', 'matching', 'gap', 'summary_select']);
const TF = ['TRUE', 'FALSE', 'NOT GIVEN'];
const YN = ['YES', 'NO', 'NOT GIVEN'];

const normText = s => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

export function partNumbers(part) {
  const nums = [];
  for (const g of part.groups || []) {
    if (g.type === 'multi') (g.questions || []).forEach(q => (q.numbers || []).forEach(n => nums.push(Number(n))));
    else if (g.type === 'gap' || g.type === 'summary_select') {
      JSON.stringify(g.content || []).replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => { nums.push(Number(n)); return ''; });
    } else (g.questions || []).forEach(q => nums.push(Number(q.number)));
  }
  return nums;
}

export function validatePart(part, answers, expected) {
  const errors = [], warnings = [];
  answers = answers || part.answers || {};
  if (!part || typeof part !== 'object') return { errors: ['Part is not an object'], warnings };
  if (!Array.isArray(part.groups) || !part.groups.length) errors.push('Part has no "groups".');
  const passageText = part.passage ? normText((part.passage.paragraphs || []).map(p => typeof p === 'string' ? p : p.text).join(' \n ')) : '';
  if (part.passage && !passageText) errors.push('passage has no paragraphs text.');

  (part.groups || []).forEach((g, gi) => {
    const where = `group ${gi + 1} (${g.title || g.type})`;
    if (!TYPES.has(g.type)) { errors.push(`${where}: unknown type "${g.type}".`); return; }
    if (['mcq', 'tfng', 'ynng', 'matching', 'multi'].includes(g.type) && !(g.questions || []).length) errors.push(`${where}: no questions.`);
    if ((g.type === 'gap' || g.type === 'summary_select') && !(g.content || []).length) errors.push(`${where}: no content blocks.`);
    if ((g.type === 'matching' || g.type === 'summary_select') && !(g.options || []).length) errors.push(`${where}: options list missing.`);
    const keys = new Set((g.options || []).map(o => String(o.key)));

    const check = (n, allowed) => {
      const a = answers[n];
      if (!a) { errors.push(`Q${n}: missing in "answers".`); return; }
      const list = (Array.isArray(a.answer) ? a.answer : [a.answer]).filter(x => x != null && String(x).trim() !== '');
      if (!list.length) errors.push(`Q${n}: empty answer.`);
      if (allowed) list.forEach(v => { if (!allowed.includes(String(v))) errors.push(`Q${n}: answer "${v}" is not one of ${allowed.join(', ')}.`); });
      if (!a.explanation) warnings.push(`Q${n}: no explanation.`);
      if (a.evidence && part.passage && !passageText.includes(normText(a.evidence)))
        errors.push(`Q${n}: evidence is not an exact substring of the passage: "${String(a.evidence).slice(0, 80)}". Copy it character-for-character from the passage, or use "".`);
    };

    if (g.type === 'mcq') (g.questions || []).forEach(q => {
      if (!(q.options || []).length) errors.push(`Q${q.number}: mcq without options.`);
      check(q.number, (q.options || []).map(o => String(o.key)));
    });
    if (g.type === 'tfng') (g.questions || []).forEach(q => check(q.number, TF));
    if (g.type === 'ynng') (g.questions || []).forEach(q => check(q.number, YN));
    if (g.type === 'matching') (g.questions || []).forEach(q => check(q.number, [...keys]));
    if (g.type === 'multi') (g.questions || []).forEach(q => {
      if (!(q.numbers || []).length) errors.push(`${where}: multi question without "numbers".`);
      (q.numbers || []).forEach(n => check(n, (q.options || []).map(o => String(o.key))));
    });
    if (g.type === 'summary_select' || g.type === 'gap') {
      const nums = [];
      JSON.stringify(g.content || []).replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => { nums.push(Number(n)); return ''; });
      if (!nums.length) errors.push(`${where}: no {{N}} blanks in content.`);
      nums.forEach(n => check(n, g.type === 'summary_select' ? [...keys] : null));
    }
  });

  const nums = partNumbers(part);
  const dup = nums.filter((n, i) => nums.indexOf(n) !== i);
  if (dup.length) errors.push(`Duplicate question numbers: ${[...new Set(dup)].join(', ')}.`);
  if (nums.some(n => !Number.isInteger(n))) errors.push('Non-integer question numbers.');
  if (expected && expected.first_question && expected.last_question) {
    const missing = [];
    for (let n = expected.first_question; n <= expected.last_question; n++) if (!nums.includes(n)) missing.push(n);
    if (missing.length) errors.push(`Questions missing from the part (expected ${expected.first_question}-${expected.last_question}): ${missing.join(', ')}.`);
  }
  return { errors, warnings };
}

export function validateTest(test) {
  const errors = [], warnings = [];
  if (!Array.isArray(test.parts) || !test.parts.length) return { errors: ['Test has no parts.'], warnings };
  test.parts.forEach((p, i) => {
    const r = validatePart(p, test.answers);
    errors.push(...r.errors.map(e => `[${p.label || 'Part ' + (i + 1)}] ${e}`));
    warnings.push(...r.warnings.map(e => `[${p.label || 'Part ' + (i + 1)}] ${e}`));
  });
  const all = test.parts.flatMap(partNumbers);
  const dup = all.filter((n, i) => all.indexOf(n) !== i);
  if (dup.length) errors.push(`Duplicate question numbers across parts: ${[...new Set(dup)].join(', ')}.`);
  return { errors, warnings };
}
