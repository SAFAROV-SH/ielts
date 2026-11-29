// Synthetic test covering every group type + multi-part + a part without passage. Used for renderer QA.
import { renderHTML } from './render.js';
import { validateTest } from './validate.js';
import fs from 'node:fs';

const test = {
  title: 'Self-test all types', header: 'Self test', kind: 'ielts_reading', duration_minutes: 40, answers_source: 'ai',
  parts: [
    { label: 'Part 1', rubric: 'Questions **1-9**.', passage: { tab: 'Passage 1', title: 'Glass', subtitle: 'Reading Passage 1', paragraphs: [
      { label: 'A', text: 'Glass was first made in Mesopotamia around 3500 BC by skilled workers.' },
      { label: 'B', text: 'Romans used blowpipes to shape it and added lime to the sand.' } ] },
      groups: [
        { type: 'tfng', title: 'Questions 1-2', instructions: ['Write **TRUE**, **FALSE** or **NOT GIVEN**.'], questions: [{ number: 1, text: 'Glass was first made in Egypt.' }, { number: 2, text: 'Romans liked glass.' }] },
        { type: 'matching', title: 'Questions 3-4', instructions: ['Which paragraph contains...'], options: [{ key: 'A', text: '' }, { key: 'B', text: '' }], questions: [{ number: 3, text: 'the origin of glass' }, { number: 4, text: 'a tool' }] },
        { type: 'gap', title: 'Questions 5-7', instructions: ['**ONE WORD ONLY**'], content: [
          { type: 'heading', text: 'Notes' }, { type: 'bullet', text: 'made in {{5}}' },
          { type: 'table', headers: ['Who', 'What'], rows: [['Romans', 'used {{6}}'], ['Romans', 'added {{7}}']] }] },
        { type: 'multi', title: 'Questions 8-9', instructions: ['Choose **TWO** letters.'], questions: [{ numbers: [8, 9], text: 'Which TWO are mentioned?', options: [{ key: 'A', text: 'lime' }, { key: 'B', text: 'iron' }, { key: 'C', text: 'blowpipes' }] }] },
      ] },
    { label: 'Part 2', rubric: 'Grammar', passage: null, groups: [
      { type: 'mcq', title: 'Questions 10-11', instructions: ['Choose.'], questions: [
        { number: 10, text: 'She ___ to school.', options: [{ key: 'A', text: 'go' }, { key: 'B', text: 'goes' }] },
        { number: 11, text: 'They ___ happy.', options: [{ key: 'A', text: 'are' }, { key: 'B', text: 'is' }] }] }] },
  ],
  answers: {
    1: { answer: ['FALSE'], explanation: 'Mesopotamia.', evidence: 'Glass was first made in Mesopotamia' },
    2: { answer: ['NOT GIVEN'], explanation: 'n/a', evidence: '' },
    3: { answer: ['A'], explanation: '', evidence: 'around 3500 BC' }, 4: { answer: ['B'], explanation: '', evidence: 'used blowpipes' },
    5: { answer: ['Mesopotamia'], explanation: '', evidence: '' }, 6: { answer: ['blowpipes', 'blowpipe'], explanation: '', evidence: '' },
    7: { answer: ['lime'], explanation: '', evidence: 'added lime to the sand' },
    8: { answer: ['A'], explanation: '' }, 9: { answer: ['C'], explanation: '' },
    10: { answer: ['B'], explanation: '' }, 11: { answer: ['A'], explanation: '' },
  },
};
console.log(validateTest(test));
fs.writeFileSync(process.argv[2], renderHTML(test));
