// Builds the original template test (Musical expert, Q27-40) from JSON — regression check for the renderer.
import { saveTest } from './render.js';
import { validateTest } from './validate.js';
import { cfg } from './config.js';

const P = [
  'How does someone become expert in music? And is it really possible to have a “talent” for music?',
  'Does that class of people acknowledged to be musical experts just have more of the same basic skills we are all endowed with, or do they have a set of abilities — or neural structures — that are totally different from those of the rest of us? Are high levels of musical achievement simply the result of training and practice, or are they based on innate brain structure — what we refer to as “talent”? Talent can be defined as something that originates in genetic structures and that is identifiable by trained people who can recognize its existence before a person has achieved exceptional levels of performance. The emphasis on early identification means that to investigate it, we study the development of skills in children.',
  'It is evident that some children acquire skills more rapidly than others: the age of onset for walking and talking varies widely, even between children in the same household. There may be genetic factors at work, but these are closely linked with other factors — with a presumably environmental component — such as motivation and family dynamics. Similar factors can influence musical development and can mask the contribution of genetics to musical ability.',
  'Brain studies, so far, haven’t been of much use in sorting out the issues. Gottfried Schlaug at Harvard collected brain scans of individuals with absolute pitch (AP) and showed that a region in the brain called the planum temporale is larger in these people than in others. This suggests that the planum is involved in AP, but it’s not clear if it starts out larger in people who eventually acquire AP, or if the acquisition of AP makes the planum increase in size.',
  'Results of research into the areas of the brain involved in skilled motor movement are more conclusive. Studies of violin players have shown that the region of the brain responsible for controlling the movement of the left hand (the hand that requires greater precision in violin playing) increases in size as a result of practice. We do not know yet if the propensity for increase pre-exists in some people and not others.',
  'The evidence against talent comes from research on how much training the experts do. Like experts in mathematics, chess, or sports, experts in music require lengthy periods of instruction and practice. In several studies, the very best music students were found to have practiced more than twice as much as the others. In another study, students were secretly divided into two groups based on teachers’ perceptions of their talent. Several years later, it was found that the students who achieved the highest performance ratings had practiced the most, irrespective of which “talent” group they had been assigned to, suggesting that practice does not merely correlate with achievement, but causes it.',
  'Anders Ericsson, at Florida State University, approaches the topic of musical expertise as a general problem in cognitive psychology. He takes as a starting point the assumption that there are certain issues involved in becoming an expert at anything; that we can learn about musical expertise by studying expert chess players, athletes, artists, mathematicians, as well as the musicians themselves. The emerging picture from such studies is that ten thousand hours of practice is required to achieve the level of mastery associated with being a world-class expert — in anything. In study after study, of composers, ice skaters, concert pianists, chess players and master criminals, this number comes up again and again. Someone would do this amount of practice if they practiced, for example, roughly 20 hours a week for ten years. Of course, this does not address why some people do not seem to get anywhere when they practice, and why some people get more out of their practice sessions than others. But no-one has yet found a case in which true world-class expertise was accomplished in less time. It seems that it takes the brain this long to assimilate all that it needs to know to achieve true mastery.',
  'The ten-thousand-hour theory is consistent with what we know about how the brain learns. Learning requires the assimilation and consolidation of information in neural tissue. The more experiences we have with something, the stronger the memory or learning trace for that experience becomes. Although people differ in how long it takes them to consolidate information neurally, it remains true that increased practice leads to a greater number of neural traces, which create stronger memory representation.',
  'The classic rebuttal to this theory goes something like this: “What about Mozart? I hear that he composed his first symphony at the age of four!” First, there is a factual error here: Mozart did not write it until he was eight, still, this is unusual, to say the least. However, this early work received little acclaim and was not performed very often. In fact, the only reason we know about it is because the child who wrote it grew up to become Mozart. And Mozart had an expert teacher in his father, who was renowned as a teacher of musicians all over Europe. We do not know how much Mozart practiced, but if he started at age two and worked thirty-two hours a week (quite possible, given that his father was a stern taskmaster) he would have made his ten thousand hours by the time he composed his first symphony. This does not mean that there are no genetic factors involved in Mozart’s greatness, but that inborn traits may not be the only cause.',
];
const opt = arr => arr.map((t, i) => ({ key: 'ABCD'[i], text: t }));
const A = (answer, explanation, evidence = '') => ({ answer: [answer], explanation, evidence });

const test = {
  title: 'IELTS Reading Test - What makes a musical expert? (Questions 27-40)',
  header: 'IELTS Reading Test', kind: 'ielts_reading', duration_minutes: 20, answers_source: 'key',
  brand: cfg.brand,
  parts: [{
    label: 'Part 3',
    rubric: 'You should spend about 20 minutes on Questions 27-40, which are based on Reading Passage 3 below.',
    passage: { tab: 'Passage 3', title: 'What makes a musical expert?', subtitle: 'Reading Passage 3', paragraphs: P.map(text => ({ label: null, text })) },
    groups: [
      { type: 'mcq', title: 'Questions 27-30', instructions: ['Choose the correct letter, **A, B, C or D**.'], questions: [
        { number: 27, text: 'In the first paragraph, the writer suggests that a musician who is talented is someone', options: opt(['who is aware of being set apart from other people.', 'whose brain structure is unlike that of other people.', 'who can perform extremely well in early childhood.', 'whose essential skills are more varied than those of ordinary people.']) },
        { number: 28, text: 'According to the writer, what is unclear about the findings of Gottfried Schlaug?', options: opt(['which part of the brain is linked to a particular musical skill.', 'which type of musical skill leads to the greatest change in the brain.', 'whether a feature of the brain is a cause or an effect of a musical skill.', 'whether the acquisition of a musical skill is easier for some people than others.']) },
        { number: 29, text: 'According to the writer, what has been established by studies of violin players?', options: opt(['Changes may occur in the brain following violin practice.', 'Left-handed violinists have a different brain structure from other people.', 'A violinist’s hand size is not due to practice but to genetic factors.', 'Violinists are born with brains that have a particular structure.']) },
        { number: 30, text: 'According to the writer, findings on the amount of practice done by expert musicians suggest that', options: opt(['talent may have little to do with expertise.', 'practice may actually prevent the development of talent.', 'talent may not be recognised by teachers.', 'expertise may be related to quality of instruction.']) },
      ] },
      { type: 'ynng', title: 'Questions 31-36', instructions: ['Do the following statements agree with the claims of the writer in Reading Passage?', 'Write **YES** if the statement agrees with the claims of the writer, **NO** if the statement contradicts the claims of the writer, and **NOT GIVEN** if it is impossible to say what the writer thinks about this.'], questions: [
        { number: 31, text: 'Anders Ericsson’s work with cognitive psychology has influenced other researchers.' },
        { number: 32, text: 'Different areas of expertise seem to have one specific thing in common.' },
        { number: 33, text: 'In order to be useful, practice must be carried out regularly every day.' },
        { number: 34, text: 'Anyone who practices for long enough can reach the level of a world-class expert.' },
        { number: 35, text: 'Occasionally, someone can become an expert at global level with fewer than 10,000 hours’ practice.' },
        { number: 36, text: 'Existing knowledge of learning and cognitive skills supports the importance of practice.' },
      ] },
      { type: 'summary_select', title: 'Questions 37-40', instructions: ['Complete the summary using the list of words, **A-J**, below.'],
        options_title: 'Mozart', options: ['popular', 'artistic', 'completed', 'eight', 'tuition', 'encouragement', 'inherited', 'four', 'practice', 'two'].map((t, i) => ({ key: 'ABCDEFGHIJ'[i], text: t })),
        content: [{ type: 'heading', text: 'Mozart' }, { type: 'paragraph', text: 'The case of Mozart could be quoted as evidence against the 10,000-hour-practice theory. However, the writer points out that the young Mozart received a lot of {{37}} from his father, and that the symphony he wrote at the age of {{38}} was not {{39}} and may be of only academic interest. The case therefore supports the view that expertise is not solely the result of {{40}} characteristics.' }] },
    ],
  }],
  answers: {
    27: A('C', 'The passage defines talent as something that can be identified very early, before exceptional achievement is fully developed.', 'identifiable by trained people who can recognize its existence before a person has achieved exceptional levels of performance'),
    28: A('C', 'It is unclear whether the brain feature came first or resulted from acquiring the skill.', 'it’s not clear if it starts out larger in people who eventually acquire AP, or if the acquisition of AP makes the planum increase in size'),
    29: A('A', 'The area controlling the left hand increases in size as a result of practice.', 'increases in size as a result of practice'),
    30: A('A', 'The strongest students practiced the most, regardless of teachers’ views of their talent.', 'the students who achieved the highest performance ratings had practiced the most'),
    31: A('NOT GIVEN', 'The passage does not say his work influenced other researchers.'),
    32: A('YES', 'The shared factor is the long practice needed for mastery.', 'ten thousand hours of practice is required to achieve the level of mastery associated with being a world-class expert — in anything'),
    33: A('NOT GIVEN', 'The writer never says practice must happen every day.'),
    34: A('NO', 'Some people do not seem to get anywhere when they practice.', 'some people do not seem to get anywhere when they practice'),
    35: A('NO', 'No one has found a case of world-class expertise achieved in less time.', 'no-one has yet found a case in which true world-class expertise was accomplished in less time'),
    36: A('YES', 'The theory fits what we know about how the brain learns.', 'The ten-thousand-hour theory is consistent with what we know about how the brain learns'),
    37: A('E', 'Mozart’s father was an expert teacher — tuition.', 'Mozart had an expert teacher in his father'),
    38: A('D', 'He wrote it at eight, not four.', 'Mozart did not write it until he was eight'),
    39: A('A', 'Little acclaim, rarely performed — not popular.', 'this early work received little acclaim and was not performed very often'),
    40: A('G', 'Inborn traits are not the only cause — inherited.', 'inborn traits may not be the only cause'),
  },
};

const v = validateTest(test);
console.log('validation:', v);
test.id = 'demo-musical-expert';
console.log(saveTest(test));
