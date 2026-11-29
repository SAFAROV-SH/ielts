/* Data-driven test runtime. Reads window.TEST (see src/schema.md) and builds the page
   using the same markup/classes as the original IELTS template. */
(function(){
const T = window.TEST;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const fmt = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');

// ---------- question registry ----------
const Q = {};          // number -> {num, part, kind, group, answers:[...], expl, evidence}
const order = [];      // all question numbers in order
let currentPart = 0, currentQuestion = null, checked = false;

function reg(num, partIdx, kind, group){
  num = Number(num);
  const a = (T.answers && T.answers[num]) || {};
  Q[num] = { num, part: partIdx, kind, group,
    answers: (Array.isArray(a.answer) ? a.answer : [a.answer]).filter(x => x != null && x !== '').map(String),
    expl: a.explanation || '', evidence: a.evidence || '' };
  order.push(num);
}

// ---------- build ----------
function build(){
  document.title = T.title || 'Test';
  $('headerTitle').textContent = T.header || T.title || 'Test';
  const brand = T.brand || {};
  if(brand.name){
    $('brandPill').href = brand.link || '#';
    $('brandName').textContent = brand.name;
    $('watermark').textContent = brand.name;
  } else { $('brandPill').style.display = 'none'; }

  const passWrap = $('passageParts'), qWrap = $('questionParts'), tabs = $('partTabs');
  T.parts.forEach((part, pi) => {
    // passage
    const pv = document.createElement('div');
    pv.className = 'part-view'; pv.dataset.part = pi;
    let html = '';
    if(part.rubric || part.label) html += `<div class="part-rubric"><h2>${esc(part.label || ('Part ' + (pi+1)))}</h2>${part.rubric ? `<p>${fmt(part.rubric)}</p>` : ''}</div>`;
    if(part.passage){
      const P = part.passage;
      html += `<div class="pass-tabs"><button class="pass-tab" type="button">${esc(P.tab || P.subtitle || 'Passage')}</button></div>`;
      if(P.title) html += `<div class="pass-title">${esc(P.title)}</div>`;
      if(P.subtitle) html += `<div class="pass-subtitle">${esc(P.subtitle)}</div>`;
      html += `<div class="passage-text">` + (P.paragraphs || []).map(p => {
        const o = typeof p === 'string' ? {text:p} : p;
        return `<p>${o.label ? `<span class="para-label">${esc(o.label)}</span>` : ''}${fmt(o.text)}</p>`;
      }).join('') + `</div>`;
    }
    pv.innerHTML = html;
    passWrap.appendChild(pv);

    // questions
    const qv = document.createElement('div');
    qv.className = 'part-view'; qv.dataset.part = pi;
    if(!part.passage && (part.rubric || part.label)) qv.innerHTML = `<div class="part-rubric"><h2>${esc(part.label || ('Part ' + (pi+1)))}</h2>${part.rubric ? `<p>${fmt(part.rubric)}</p>` : ''}</div>`;
    if(pi === 0 && T.answers_source === 'ai') qv.innerHTML += `<div class="ai-badge">ℹ️ Answer key was not in the source — answers were worked out by AI.</div>`;
    (part.groups || []).forEach((g, gi) => qv.appendChild(buildGroup(g, pi, gi)));
    qWrap.appendChild(qv);

    const tab = document.createElement('button');
    tab.className = 'part-tab'; tab.type = 'button'; tab.dataset.part = pi;
    tab.textContent = part.label || ('Part ' + (pi+1));
    tab.addEventListener('click', () => showPart(pi, true));
    tabs.appendChild(tab);
  });
  if(T.parts.length < 2) tabs.style.display = 'none';
  // store originals for evidence highlighting
  document.querySelectorAll('#passageParts .passage-text').forEach(el => el.dataset.orig = el.innerHTML);
}

function explainBlock(num, label){
  return `<div class="correct-answer-display" id="cad-${num}"></div>
    <button class="explain-toggle" type="button" data-target="exp-${num}">${label || 'Show explanation'}</button>
    <div class="explanation" id="exp-${num}"></div>`;
}
function optionBox(g){
  if(!g.options || !g.options.length) return '';
  return `<div class="option-box">${g.options_title ? `<div class="ob-title">${fmt(g.options_title)}</div>` : ''}` +
    g.options.map(o => `<div class="ob-row"><span class="ob-key">${esc(o.key)}</span>${fmt(o.text)}</div>`).join('') + `</div>`;
}
function selectHTML(num, opts, extraClass){
  return `<select class="answer-input ${extraClass||''}" id="q${num}" data-q="${num}"><option value="">Select</option>` +
    opts.map(o => `<option value="${esc(o.key)}">${esc(o.key)}</option>`).join('') + `</select>`;
}
function gapText(text, g, pi){
  // replace {{n}} with inputs/selects
  return fmt(text).replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => {
    if(g.type === 'summary_select') return `<span class="q-num gap-num">${n}</span>` + selectHTML(n, g.options);
    return `<span class="q-num gap-num">${n}</span><input type="text" class="answer-input gap-input" id="q${n}" data-q="${n}" autocomplete="off" spellcheck="false">`;
  });
}

function buildGroup(g, pi, gi){
  const card = document.createElement('div');
  card.className = 'q-card';
  let html = `<h3>${esc(g.title || '')}</h3>` + (g.instructions || []).map(i => `<p class="instructions">${fmt(i)}</p>`).join('');
  const t = g.type;

  if(t === 'mcq' || t === 'tfng' || t === 'ynng'){
    const fixed = t === 'tfng' ? ['TRUE','FALSE','NOT GIVEN'] : t === 'ynng' ? ['YES','NO','NOT GIVEN'] : null;
    (g.questions || []).forEach(q => {
      reg(q.number, pi, 'radio', g);
      const opts = fixed ? fixed.map(v => ({key:v, text:''})) : (q.options || []);
      html += `<div class="question-item" id="question-${q.number}" data-q="${q.number}">
        <p class="question-text"><span class="q-num">${q.number}</span> ${fmt(q.text)}</p>
        <div class="option-list">` + opts.map(o =>
          `<label class="${fixed ? 'yn-option' : 'option'}"><input type="radio" name="q${q.number}" value="${esc(o.key)}"> <span>${fixed ? esc(o.key) : `<strong>${esc(o.key)}</strong> ${fmt(o.text)}`}</span></label>`
        ).join('') + `</div>${explainBlock(q.number)}</div>`;
    });
  }
  else if(t === 'multi'){
    // choose N letters for several question numbers
    (g.questions || []).forEach((q, qi) => {
      const nums = q.numbers.map(Number);
      nums.forEach(n => reg(n, pi, 'multi', {g, q, nums}));
      const name = `m${pi}_${gi}_${qi}`;
      html += `<div class="question-item" id="question-${nums[0]}" data-q="${nums[0]}">
        <p class="question-text"><span class="q-num">${nums[0]}–${nums[nums.length-1]}</span> ${fmt(q.text)}</p>
        <div class="option-list">` + q.options.map(o =>
          `<label class="option"><input type="checkbox" name="${name}" data-nums="${nums.join(',')}" value="${esc(o.key)}"> <span><strong>${esc(o.key)}</strong> ${fmt(o.text)}</span></label>`
        ).join('') + `</div><div class="multi-limit">Choose ${nums.length}.</div>` +
        nums.slice(1).map(n => `<span id="question-${n}" data-q="${n}"></span>`).join('') +
        nums.map(n => explainBlock(n, `Show explanation for ${n}`)).join('') + `</div>`;
    });
  }
  else if(t === 'matching'){
    html += optionBox(g);
    (g.questions || []).forEach(q => {
      reg(q.number, pi, 'select', g);
      html += `<div class="question-item" id="question-${q.number}" data-q="${q.number}">
        <p class="question-text"><span class="q-num">${q.number}</span> ${fmt(q.text)} ${selectHTML(q.number, g.options, 'inline-select')}</p>
        ${explainBlock(q.number)}</div>`;
    });
  }
  else if(t === 'gap' || t === 'summary_select'){
    if(t === 'summary_select') html += optionBox(g);
    html += `<div class="gap-content">`;
    (g.content || []).forEach(b => {
      if(b.type === 'heading') html += `<h4>${gapText(b.text, g, pi)}</h4>`;
      else if(b.type === 'bullet') html += `<ul><li>${gapText(b.text, g, pi)}</li></ul>`;
      else if(b.type === 'table'){
        html += `<table>` + (b.headers ? `<tr>${b.headers.map(h => `<th>${gapText(h, g, pi)}</th>`).join('')}</tr>` : '') +
          (b.rows || []).map(r => `<tr>${r.map(c => `<td>${gapText(c, g, pi)}</td>`).join('')}</tr>`).join('') + `</table>`;
      }
      else html += `<p>${gapText(b.text, g, pi)}</p>`;
    });
    html += `</div>`;
    const nums = [];
    JSON.stringify(g.content || []).replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => { nums.push(Number(n)); return ''; });
    nums.forEach(n => {
      reg(n, pi, t === 'gap' ? 'text' : 'select', g);
      html += `<div class="question-item" id="question-${n}" data-q="${n}">${explainBlock(n, `Show explanation for ${n}`)}</div>`;
    });
  }
  card.innerHTML = html;
  return card;
}

// ---------- answers ----------
function multiSelection(nums){
  const boxes = document.querySelectorAll(`input[type="checkbox"][data-nums="${nums.join(',')}"]`);
  return Array.from(boxes).filter(b => b.checked).map(b => b.value).sort();
}
function getUserAnswer(n){
  const q = Q[n];
  if(q.kind === 'radio'){ const r = document.querySelector(`input[name="q${n}"]:checked`); return r ? r.value : ''; }
  if(q.kind === 'multi'){ const sel = multiSelection(q.group.nums); return sel[q.group.nums.indexOf(n)] || ''; }
  const el = $('q' + n); return el ? el.value.trim() : '';
}
const norm = s => String(s).toLowerCase().replace(/[’']/g, "'").replace(/[.,;:!?"]+$/g, '').replace(/\s+/g, ' ').trim();
function isCorrect(n, user){
  const q = Q[n];
  if(!user) return false;
  if(q.kind === 'multi'){
    const all = q.group.nums.flatMap(m => Q[m].answers);
    return all.map(norm).includes(norm(user));
  }
  return q.answers.some(a => norm(a) === norm(user));
}
function correctLabel(n){ return Q[n].answers.join(' / ') || '—'; }

// ---------- nav ----------
function buildQNav(){
  const qnav = $('qnav'); qnav.innerHTML = '';
  order.forEach(n => {
    const b = document.createElement('button');
    b.className = 'subQuestion'; b.type = 'button'; b.dataset.q = n; b.textContent = n;
    b.addEventListener('click', () => goToQuestion(n));
    qnav.appendChild(b);
  });
}
function updateAnswered(){
  const a = order.filter(n => !!getUserAnswer(n)).length;
  $('answeredCounter').textContent = `${a} of ${order.length} answered`;
}
function updateNavStates(){
  document.querySelectorAll('.subQuestion').forEach(b => {
    const n = Number(b.dataset.q);
    b.classList.toggle('answered', !!getUserAnswer(n));
    b.classList.toggle('active', n === currentQuestion);
  });
}
function showPart(pi, scrollTop){
  currentPart = pi;
  document.querySelectorAll('.part-view').forEach(v => v.classList.toggle('active', Number(v.dataset.part) === pi));
  document.querySelectorAll('.part-tab').forEach(t => t.classList.toggle('active', Number(t.dataset.part) === pi));
  $('main').classList.toggle('no-passage', !T.parts[pi].passage);
  if(scrollTop){ $('passagePanel').scrollTop = 0; $('questionsPanel').scrollTop = 0; }
}
function goToQuestion(n){
  currentQuestion = n;
  if(Q[n].part !== currentPart) showPart(Q[n].part);
  updateNavStates();
  const el = $('question-' + n);
  if(el) (el.closest('.question-item') || el).scrollIntoView({behavior:'smooth', block:'center'});
}
function step(d){
  const i = order.indexOf(currentQuestion);
  const j = Math.max(0, Math.min(order.length - 1, i + d));
  goToQuestion(order[j]);
}

// ---------- timer ----------
const TOTAL = Math.round((T.duration_minutes || 20 * T.parts.length) * 60);
let timeLeft = TOTAL, timerRunning = false, timerInterval = null;
function updateTimer(){
  const m = String(Math.floor(timeLeft / 60)).padStart(2,'0'), s = String(timeLeft % 60).padStart(2,'0');
  $('timer').textContent = `${m}:${s}`;
  $('timer').classList.toggle('low', timeLeft <= 300);
}
function toggleTimer(){
  const btn = $('timerToggle');
  if(timerRunning){ clearInterval(timerInterval); timerRunning = false; btn.textContent = '▶'; return; }
  timerRunning = true; btn.textContent = '⏸';
  timerInterval = setInterval(() => {
    if(timeLeft <= 0){ clearInterval(timerInterval); timerRunning = false; btn.textContent = '▶'; if(!checked) checkAnswers(); return; }
    timeLeft--; updateTimer();
  }, 1000);
}
function resetTimer(){ clearInterval(timerInterval); timerRunning = false; timeLeft = TOTAL; $('timerToggle').textContent = '▶'; updateTimer(); }

// ---------- check ----------
function populateExplanations(){
  order.forEach(n => {
    const q = Q[n], exp = $('exp-' + n);
    if(!exp) return;
    const ev = q.evidence ? `<div style="margin-top:8px"><strong>Evidence:</strong> ${esc(q.evidence)}</div>` : `<div style="margin-top:8px"><strong>Evidence:</strong> Not given in the passage.</div>`;
    exp.innerHTML = `<strong>Correct answer:</strong> ${esc(correctLabel(n))}<br>${esc(q.expl)}${ev}`;
  });
  const list = $('allExplanationsList'); list.innerHTML = '';
  order.forEach(n => {
    const d = document.createElement('div'); d.className = 'explanation-mini';
    d.innerHTML = `<strong>${n}. ${esc(correctLabel(n))}</strong><br>${esc(Q[n].expl)}`;
    list.appendChild(d);
  });
}
function checkAnswers(){
  checked = true; clearInterval(timerInterval); timerRunning = false; $('timerToggle').textContent = '▶';
  document.querySelectorAll('.questions-panel input, .questions-panel select').forEach(el => el.disabled = true);
  let correct = 0;
  const tbody = $('resultsTbody'); tbody.innerHTML = '';
  order.forEach(n => {
    const q = Q[n], user = getUserAnswer(n), ok = isCorrect(n, user);
    if(ok) correct++;
    const nav = document.querySelector(`.subQuestion[data-q="${n}"]`);
    if(nav) nav.classList.add(ok ? 'correct' : 'incorrect');
    if(q.kind === 'radio'){
      document.querySelectorAll(`input[name="q${n}"]`).forEach(inp => {
        const w = inp.closest('.option, .yn-option');
        if(q.answers.map(norm).includes(norm(inp.value))) w.classList.add('correct');
        if(inp.checked && !ok) w.classList.add('incorrect');
      });
    } else if(q.kind === 'multi'){
      const all = q.group.nums.flatMap(m => Q[m].answers).map(norm);
      document.querySelectorAll(`input[data-nums="${q.group.nums.join(',')}"]`).forEach(inp => {
        const w = inp.closest('.option');
        if(all.includes(norm(inp.value))) w.classList.add('correct');
        else if(inp.checked) w.classList.add('incorrect');
      });
    } else {
      const el = $('q' + n); if(el) el.classList.add(ok ? 'correct' : 'incorrect');
    }
    const cad = $('cad-' + n);
    if(cad) cad.innerHTML = ok ? `✓ ${n} Correct: <strong>${esc(correctLabel(n))}</strong>` : `➜ ${n} Correct answer: <strong>${esc(correctLabel(n))}</strong>`;
    const tr = document.createElement('tr');
    tr.className = ok ? 'correct-row' : 'incorrect-row';
    tr.innerHTML = `<td>${n}</td><td>${esc(user || '—')}</td><td>${esc(correctLabel(n))}</td><td>${esc(q.expl)}</td>`;
    tbody.appendChild(tr);
  });
  $('scoreNum').textContent = `${correct}/${order.length}`;
  $('correctNum').textContent = correct;
  $('incorrectNum').textContent = order.length - correct;
  if(T.show_band !== false && order.length === 40) $('scoreNum').textContent += ` · Band ${band(correct)}`;
  document.body.classList.add('review-mode');
  $('allExplanationsPanel').classList.add('show');
  highlightEvidence();
  $('checkBtn').classList.add('result-btn'); $('checkBtn').textContent = 'My Result';
  $('resultsModal').classList.add('show');
}
function band(c){
  const t = T.kind === 'ielts_listening'
    ? [[39,9],[37,8.5],[35,8],[32,7.5],[30,7],[26,6.5],[23,6],[18,5.5],[16,5],[13,4.5],[10,4]]
    : [[39,9],[37,8.5],[35,8],[33,7.5],[30,7],[27,6.5],[23,6],[19,5.5],[15,5],[13,4.5],[10,4]];
  for(const [min, b] of t) if(c >= min) return b;
  return c >= 6 ? 3.5 : 3;
}
function highlightEvidence(){
  const containers = document.querySelectorAll('#passageParts .passage-text');
  containers.forEach(c => c.innerHTML = c.dataset.orig);
  order.forEach(n => {
    const q = Q[n]; if(!q.evidence) return;
    const c = document.querySelector(`#passageParts .part-view[data-part="${q.part}"] .passage-text`);
    if(c) applyEvidence(c, q.evidence, n);
  });
}
function applyEvidence(container, text, n){
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
  const target = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  let node;
  while((node = walker.nextNode())){
    if(node.parentNode.closest && node.parentNode.closest('.answer-highlight')) continue;
    const lower = node.nodeValue.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
    const idx = lower.indexOf(target);
    if(idx !== -1){
      const range = document.createRange();
      range.setStart(node, idx); range.setEnd(node, idx + text.length);
      const span = document.createElement('span');
      span.className = 'answer-highlight';
      span.innerHTML = `${esc(node.nodeValue.slice(idx, idx + text.length))}<span class="badge">${n}</span>`;
      range.deleteContents(); range.insertNode(span);
      return true;
    }
  }
  return false;
}

// ---------- highlighter & notes (same as template) ----------
let savedRange = null, activeHLMark = null, notesData = [], noteId = 0;
function handleSelection(){
  const sel = window.getSelection();
  if(!sel.rangeCount || !sel.toString().trim()) return $('hlToolbar').classList.remove('show');
  const range = sel.getRangeAt(0);
  if(!($('passagePanel').contains(range.commonAncestorContainer) || $('questionsPanel').contains(range.commonAncestorContainer))) return $('hlToolbar').classList.remove('show');
  savedRange = range.cloneRange(); activeHLMark = null;
  const r = range.getBoundingClientRect();
  positionToolbar(r.left + r.width / 2, r.top);
}
function positionToolbar(x, y){
  const tb = $('hlToolbar'); tb.classList.add('show');
  const tw = 170, th = 150;
  let lx = x - tw / 2, ly = y - th - 14;
  if(ly < 8) ly = y + 20;
  lx = Math.max(8, Math.min(window.innerWidth - tw - 8, lx));
  tb.style.left = lx + 'px'; tb.style.top = ly + 'px';
}
function applyHL(color){
  const tb = $('hlToolbar');
  if(activeHLMark){ activeHLMark.className = 'hl-' + color; tb.classList.remove('show'); return; }
  if(!savedRange) return;
  const mark = document.createElement('mark'); mark.className = 'hl-' + color;
  try { savedRange.surroundContents(mark); } catch(e){ const f = savedRange.extractContents(); mark.appendChild(f); savedRange.insertNode(mark); }
  window.getSelection().removeAllRanges(); savedRange = null; tb.classList.remove('show');
}
function unwrap(el){ const p = el.parentNode; while(el.firstChild) p.insertBefore(el.firstChild, el); p.removeChild(el); p.normalize(); }
function renderNotes(){
  const list = $('notesList');
  if(!notesData.length){ list.innerHTML = `<div style="text-align:center;padding:28px;color:#999;font-size:14px">📝 No notes yet.<br>Select text and click ✏ Note</div>`; return; }
  list.innerHTML = '';
  notesData.forEach(note => {
    const card = document.createElement('div'); card.className = 'note-card';
    card.innerHTML = `<span class="note-excerpt">${esc(note.excerpt)}</span><div style="font-size:14px;line-height:1.5;margin-bottom:8px">${esc(note.text)}</div>`;
    const b = document.createElement('button'); b.className = 'note-delete'; b.textContent = '🗑 Delete';
    b.addEventListener('click', () => { notesData = notesData.filter(x => x.id !== note.id); renderNotes(); });
    card.appendChild(b); list.appendChild(card);
  });
}
function initDivider(){
  const d = $('divider'), left = $('passagePanel');
  let sx = 0, sw = 0, drag = false;
  d.addEventListener('mousedown', e => { drag = true; sx = e.clientX; sw = left.getBoundingClientRect().width; document.body.style.cursor = 'col-resize'; e.preventDefault(); });
  window.addEventListener('mousemove', e => { if(!drag) return; const cw = $('main').clientWidth; left.style.width = Math.max(240, Math.min(cw - 240, sw + e.clientX - sx)) + 'px'; });
  window.addEventListener('mouseup', () => { drag = false; document.body.style.cursor = ''; });
}

// ---------- events ----------
function bind(){
  $('themeToggle').addEventListener('click', () => {
    const r = document.documentElement, dark = r.getAttribute('data-theme') === 'dark';
    if(dark){ r.removeAttribute('data-theme'); $('themeToggle').textContent = '🌙'; } else { r.setAttribute('data-theme','dark'); $('themeToggle').textContent = '☀️'; }
  });
  $('timerToggle').addEventListener('click', toggleTimer);
  $('timerReset').addEventListener('click', resetTimer);
  $('prevBtn').addEventListener('click', () => step(-1));
  $('nextBtn').addEventListener('click', () => step(1));
  $('checkBtn').addEventListener('click', () => checked ? $('resultsModal').classList.add('show') : checkAnswers());
  $('closeResultsBtn').addEventListener('click', () => $('resultsModal').classList.remove('show'));
  $('retakeBtn').addEventListener('click', () => location.reload());
  document.addEventListener('change', e => {
    const t = e.target;
    if(t.type === 'checkbox' && t.dataset.nums){
      const nums = t.dataset.nums.split(',');
      const boxes = document.querySelectorAll(`input[data-nums="${t.dataset.nums}"]:checked`);
      if(boxes.length > nums.length) t.checked = false;
    }
    if(t.matches('.questions-panel input, .questions-panel select')){ updateAnswered(); updateNavStates(); }
  });
  document.addEventListener('input', e => { if(e.target.classList.contains('gap-input')){ updateAnswered(); updateNavStates(); } });
  document.addEventListener('focusin', e => { const n = Number(e.target.dataset && e.target.dataset.q); if(n && Q[n]){ currentQuestion = n; updateNavStates(); } });
  document.addEventListener('click', e => {
    const btn = e.target.closest('.explain-toggle');
    if(btn){
      const tgt = $(btn.dataset.target); tgt.classList.toggle('show');
      if(!btn.dataset.label) btn.dataset.label = btn.textContent;
      btn.textContent = tgt.classList.contains('show') ? 'Hide explanation' : btn.dataset.label;
    }
    const mark = e.target.closest('mark.hl-y, mark.hl-g, mark.hl-p, mark.hl-b');
    if(mark){ activeHLMark = mark; savedRange = null; positionToolbar(e.clientX, e.clientY); }
  });
  ['resultsModal','noteModalOverlay','notesPanelOverlay'].forEach(id => $(id).addEventListener('click', e => { if(e.target.id === id) e.currentTarget.classList.remove('show'); }));
  $('openNotes').addEventListener('click', () => { renderNotes(); $('notesPanelOverlay').classList.add('show'); });
  $('closeNotesBtn').addEventListener('click', () => $('notesPanelOverlay').classList.remove('show'));
  $('noteBtn').addEventListener('click', () => {
    const ex = activeHLMark ? activeHLMark.textContent : (savedRange ? savedRange.toString() : '');
    $('noteExcerptPreview').textContent = ex || 'Selected text'; $('noteTextarea').value = ''; $('noteModalOverlay').classList.add('show');
  });
  $('cancelNoteBtn').addEventListener('click', () => $('noteModalOverlay').classList.remove('show'));
  $('saveNoteBtn').addEventListener('click', () => {
    const text = $('noteTextarea').value.trim(); if(!text) return;
    notesData.push({id: ++noteId, text, excerpt: $('noteExcerptPreview').textContent.trim()});
    renderNotes(); $('noteModalOverlay').classList.remove('show');
  });
  document.addEventListener('mouseup', () => setTimeout(handleSelection, 10));
  document.addEventListener('mousedown', e => { if(!$('hlToolbar').contains(e.target) && !e.target.closest('mark')) $('hlToolbar').classList.remove('show'); });
  document.querySelectorAll('.hl-dot').forEach(b => b.addEventListener('click', () => applyHL(b.dataset.color)));
  $('removeHlBtn').addEventListener('click', () => { if(activeHLMark) unwrap(activeHLMark); activeHLMark = null; savedRange = null; $('hlToolbar').classList.remove('show'); });
  $('clearAllHlBtn').addEventListener('click', () => { document.querySelectorAll('mark.hl-y, mark.hl-g, mark.hl-p, mark.hl-b').forEach(unwrap); notesData = []; renderNotes(); $('hlToolbar').classList.remove('show'); });
  initDivider();
}

build();
buildQNav();
bind();
populateExplanations();
showPart(0);
updateTimer();
updateAnswered();
if(order.length) { currentQuestion = order[0]; updateNavStates(); }
})();
