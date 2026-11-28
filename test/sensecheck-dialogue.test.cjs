const { test } = require('node:test');
const assert = require('node:assert/strict');
const { analyze, clarifyParts, seed } = require('../dist/core.js');

test('a new workspace has no invented people or care records', () => {
  const workspace = seed();
  assert.equal(workspace.patient, '');
  assert.equal(workspace.active, '');
  assert.deepEqual(workspace.caregivers, []);
  assert.deepEqual(workspace.entries, []);
});

test('an ambiguous guess and subsequent plans stay distinct throughout the demonstration', () => {
  const original = 'Maa had snacks and all evening medications, I guess.';
  const first = analyze(original, 'en');
  assert.deepEqual(first.map(p => [p.cat, p.status]), [
    ['Meals & hydration', 'Uncertain'], ['Medication', 'Uncertain']
  ]);
  const reply = 'Yes, I checked she had it. Also, she must have dinner by 9 and all her medications properly.';
  const second = clarifyParts(first, reply, 'en');
  assert.deepEqual(second.map(p => p.status), ['Uncertain', 'Uncertain', 'Pending', 'Pending']);
  assert.equal(second[0].original, original);
  assert.equal(second[1].history[0].text, reply);
  assert.match(second[1].reason, /What did you check/);
  assert.match(second[2].title, /dinner by 9/);
  assert.match(second[3].title, /medications/);
  assert.equal(second[2].intent, 'instruction');
  const final = clarifyParts(second, 'I checked she took all her evening medications.', 'en');
  assert.deepEqual(final.map(p => p.status), ['Uncertain', 'Confirmed', 'Pending', 'Pending']);
  assert.equal(final[1].original, original);
  assert.equal(final[1].history.length, 2);
  assert.equal(first[1].history.length, 0);
});

test('checking one item never confirms an entire medication list', () => {
  const first = analyze('I think she took all evening medications.', 'en');
  const next = clarifyParts(first, 'I checked she took one tablet.', 'en');
  assert.deepEqual(next.map(p => p.status), ['Uncertain', 'Confirmed']);
  assert.equal(next[1].title, 'I checked she took one tablet.');
});

test('safety cues take precedence over apparent affirmation', () => {
  for (const input of [
    'She may have taken it.', "She didn't take it, I think.", 'She took it at 8 and did not take it at 8.',
    'Did she take her medication at noon?', 'Someone said she took her evening meds.',
    'She must have taken her morning medication.'
  ]) assert.equal(analyze(input, 'en')[0].status, 'Uncertain', input);
  assert.equal(analyze('She must take her medicine at 9.', 'en')[0].status, 'Pending');
  assert.equal(analyze('I checked she took the evening medication.', 'en', true)[0].status, 'Uncertain');
});

test('Bengali, Hindi and code-switched uncertainty retain their words and language', () => {
  for (const [lang, input] of [['bn', 'হয়তো মা ওষুধ খেয়েছেন'], ['hi', 'शायद माँ ने दवा ली'], ['bn', 'মনে হয় মা medication took at nine']]) {
    const [entry] = analyze(input, lang);
    assert.equal(entry.status, 'Uncertain');
    assert.equal(entry.original, input);
    assert.equal(entry.language, lang);
    assert.equal(entry.cat, 'Medication');
  }
});
