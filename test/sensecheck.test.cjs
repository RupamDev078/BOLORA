const { test } = require('node:test');
const assert = require('node:assert/strict');
const { analyze, seed, insertEntry } = require('../dist/core.js');

test('separates reported breakfast from uncertain medication without editing the transcript', () => {
  const source = 'Ma had breakfast at nine, but I am not sure if she took her medicine.';
  const entries = analyze(source, 'en');
  assert.deepEqual(entries.map(e => e.cat), ['Meals & hydration', 'Medication']);
  assert.deepEqual(entries.map(e => e.status), ['Reported', 'Uncertain']);
  for (const entry of entries) assert.equal(entry.original, source);
});

test('preserves ambiguity about medication time', () => {
  const [entry] = analyze('Ma took her medicine at eight, I think, or maybe nine.', 'en');
  assert.equal(entry.status, 'Uncertain');
  assert.equal(entry.cat, 'Medication');
});

test('low-confidence speech requires review', () => {
  assert.equal(analyze('She walked in the garden.', 'en', true)[0].status, 'Uncertain');
});

test('a requested action remains pending', () => {
  assert.equal(analyze('Please refill the water bottle.', 'en')[0].status, 'Pending');
});

test('opposing caregiver reports retain both statements and a two-way link', () => {
  const state = seed();
  state.entries = [];
  const exemplar = {at:'2026-11-28T09:00',patient:state.patient,status:'Reported'};
  const first = {...exemplar,id:'a',who:'Ananya',title:'Ma had breakfast.'};
  const second = {...exemplar,id:'b',who:'Ravi',title:'Ma skipped breakfast.'};
  insertEntry(state,first);
  insertEntry(state,second);
  assert.equal(first.status,'Conflicting');
  assert.equal(second.status,'Conflicting');
  assert.deepEqual(first.related,['b']);
  assert.deepEqual(second.related,['a']);
  assert.equal(state.entries.length,2);
});

test('reports from different days do not conflict', () => {
  const state = seed();
  state.entries = [];
  insertEntry(state,{id:'a',who:'A',patient:'M',at:'2026-11-27T09:00',title:'Ma had breakfast.',status:'Reported'});
  const second = {id:'b',who:'B',patient:'M',at:'2026-11-28T09:00',title:'Ma skipped breakfast.',status:'Reported'};
  insertEntry(state,second);
  assert.equal(second.status,'Reported');
});
