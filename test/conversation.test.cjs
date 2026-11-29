const { test } = require('node:test');
const assert = require('node:assert/strict');
const { newCareConversation, applyCareTurn } = require('../dist/conversation.js');
const turn = (c, text, low = false) => applyCareTurn(c, text, 'en', low);

test('morning medication clarification and next-caregiver instructions', () => {
  const c = newCareConversation();
  const first = 'She has taken the morning medicines on time and completed her breakfast.';
  const reply = 'Yes, she took two medicines, Paracetamol and Pan D.';
  const instructions = 'Yes, she must complete her lunch on time and take suitable medicines.';
  turn(c, first);
  assert.equal(c.stage, 'clarify');
  assert.equal(c.questionKey, 'medicine');
  assert.deepEqual(c.parts.map(p => p.cat), ['Medication', 'Meals & hydration']);
  turn(c, reply);
  assert.equal(c.stage, 'handover');
  assert.equal(c.parts[0].history[0].text, reply);
  assert.equal(c.parts[0].original, first);
  assert.equal(c.parts[0].status, 'Reported');
  turn(c, instructions);
  assert.equal(c.stage, 'done');
  assert.deepEqual(c.parts.map(p => p.status), ['Reported','Reported','Pending','Pending']);
  assert.equal(c.parts[3].original, instructions);
  assert.match(c.parts[3].title, /suitable medicines/);
  const count = c.parts.length;
  turn(c, instructions);
  assert.equal(c.parts.length, count);
});

test('approximate hydration, walking assistance and meal descriptions are accepted verbatim', () => {
  for (const [first, key, reply] of [
    ['She drank water.', 'water', 'About four glasses.'],
    ['She walked today.', 'mobility', 'She walked comfortably with my support.'],
    ['She had lunch.', 'food', 'Yes, she finished everything.']
  ]) {
    const c = newCareConversation();
    turn(c, first);
    assert.equal(c.questionKey, key);
    turn(c, reply);
    assert.equal(c.stage, 'handover');
    assert.equal(c.parts.length, 1);
    assert.equal(c.parts[0].history[0].text, reply);
    assert.equal(c.parts[0].status, 'Reported');
    turn(c, 'No thanks.');
    assert.equal(c.stage, 'done');
    assert.equal(c.parts.length, 1);
  }
});

test('a contradictory meal correction exposes both accounts', () => {
  const c = newCareConversation();
  turn(c, 'She had lunch.');
  turn(c, 'Yes, she finished everything.');
  turn(c, 'Actually, she barely ate anything.');
  assert.equal(c.questionKey, 'conflict');
  assert.deepEqual(c.parts.map(p => p.status), ['Conflicting','Conflicting']);
  assert.match(c.parts[0].title, /finished everything/);
  assert.equal(c.parts[1].original, 'Actually, she barely ate anything.');
  turn(c, 'I am not sure.');
  assert.equal(c.stage, 'handover');
});

test('clear routine is reported and future appointment is pending', () => {
  const c = newCareConversation();
  turn(c, 'She slept well last night.');
  assert.equal(c.stage, 'handover');
  turn(c, 'Her appointment is tomorrow at nine.');
  assert.deepEqual(c.parts.map(p => [p.cat,p.status]), [['Sleep & rest','Reported'],['Appointment','Pending']]);
});

test('free-form handover preserves the message; a low-confidence decline is checked', () => {
  const c = newCareConversation();
  turn(c, 'She slept well last night.');
  turn(c, 'No.', true);
  assert.equal(c.questionKey, 'recognition');
  turn(c, 'Her notebook is on the kitchen table.');
  assert.equal(c.stage, 'done');
  assert.equal(c.parts[1].intent, 'handover note');
  assert.equal(c.parts[1].history[0].text, 'No.');
  assert.equal(c.parts[1].original, 'Her notebook is on the kitchen table.');
});

test('declining an uncertain detail preserves the caregiver statement and avoids repeat questions', () => {
  const c = newCareConversation();
  turn(c, 'I think she took the evening medication.');
  assert.equal(c.questionKey, 'uncertain');
  turn(c, "I don't know.");
  assert.equal(c.stage, 'handover');
  assert.equal(c.parts[0].status, 'Uncertain');
  turn(c, 'Nothing else.');
  assert.equal(c.parts.length, 1);
});

test('Bengali and Hindi morning medicines and meals use separate reported details', () => {
  for (const [lang, report, names] of [
    ['bn','মা সকালের ওষুধগুলো খেয়েছেন এবং নাশতা করেছেন।','মা দুটি ওষুধ খেয়েছেন, প্যারাসিটামল আর প্যান ডি।'],
    ['hi','माँ ने सुबह की दवाइयाँ लीं और नाश्ता किया।','दो दवाइयाँ लीं, पैरासिटामोल और पैन डी।']
  ]) {
    const c = newCareConversation();
    applyCareTurn(c, report, lang);
    assert.equal(c.questionKey, 'medicine');
    assert.deepEqual(c.parts.map(p => p.status), ['Reported','Reported']);
    assert.deepEqual(c.parts.map(p => p.cat), ['Medication','Meals & hydration']);
    applyCareTurn(c, names, lang);
    assert.equal(c.stage, 'handover');
    assert.equal(c.parts[0].history[0].text, names);
    assert.equal(c.parts[0].original, report);
  }
});

test('hydration in Bengali and Hindi accepts approximate quantities', () => {
  for (const [lang, report, quantity] of [
    ['bn','মা পানি পান করেছেন।','প্রায় চার গ্লাস।'],
    ['hi','माँ ने पानी पिया।','करीब चार गिलास।']
  ]) {
    const c = newCareConversation();
    applyCareTurn(c, report, lang);
    assert.equal(c.questionKey, 'water');
    applyCareTurn(c, quantity, lang);
    assert.equal(c.stage, 'handover');
    assert.equal(c.parts[0].status, 'Reported');
    assert.equal(c.parts[0].history[0].text, quantity);
  }
});

test('indirect uncertainty remains visible and never triggers the same question again', () => {
  const c = newCareConversation();
  turn(c, 'Maybe she took her medication this morning.');
  turn(c, "I'm not completely sure.");
  assert.equal(c.stage, 'handover');
  assert.equal(c.parts.length, 1);
  assert.equal(c.parts[0].status, 'Uncertain');
  assert.equal(c.parts[0].history.length, 1);
});

test('appointments remain future plans and explicit handover imperatives remain pending tasks', () => {
  const c = newCareConversation();
  turn(c, 'Her appointment is tomorrow.');
  turn(c, 'Prepare the bag.');
  assert.deepEqual(c.parts.map(p => [p.intent,p.status]), [['plan','Pending'],['instruction','Pending']]);
  for (const [lang, text] of [['bn','কাল ওষুধ দিতে হবে।'],['hi','शाम को दवा देना है।']]) {
    const other = newCareConversation();
    applyCareTurn(other, text, lang);
    assert.equal(other.parts[0].intent, 'instruction');
    assert.equal(other.parts[0].status, 'Pending');
  }
});
