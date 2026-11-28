const { test } = require('node:test');
const assert = require('node:assert/strict');
const { VoiceEngine, detectLanguage } = require('../dist/engine.js');

function createHarness() {
  const instances = [];
  class BrowserRecognizer {
    constructor() { instances.push(this); }
    start() { this.onstart(); }
    stop() { this.stopped = true; }
    abort() { this.aborted = true; }
  }
  return { engine: new VoiceEngine(BrowserRecognizer), instances };
}

test('waits for wake microphone disconnect before dictation starts', async () => {
  const { engine, instances } = createHarness();
  const states = [];
  await engine.start({ continuous:true });
  const wake = instances[0];
  const next = engine.start({ locale:'bn-IN', onState: value => states.push(value) });
  assert.equal(wake.aborted, true);
  assert.equal(instances.length, 1);
  wake.onend();
  assert.equal(await next, true);
  assert.equal(instances[1].lang, 'bn-IN');
  assert.deepEqual(states, ['requesting','listening']);
  instances[1].onend();
});

test('logout cancels a pending handoff and discards stale results', async () => {
  const { engine, instances } = createHarness();
  const words = [];
  await engine.start({ onResult: value => words.push(value) });
  const stale = instances[0].onresult;
  const handoff = engine.start({});
  const logout = engine.cancel();
  instances[0].onend();
  assert.equal(await handoff, false);
  assert.equal(await logout, true);
  stale({results:[{0:{transcript:'unwanted'}, isFinal:true}]});
  assert.deepEqual(words, []);
  assert.equal(engine.active, false);
});

test('a manual stop accepts the final result and reports missing confidence', async () => {
  const { engine, instances } = createHarness();
  const words = [];
  let ends = 0;
  await engine.start({onResult:r => words.push(r), onEnd:() => ends++});
  const stopping = engine.stop();
  assert.equal(instances[0].stopped,true);
  instances[0].onresult({results:[{0:{transcript:'she had snacks'},isFinal:true}]});
  instances[0].onend();
  await stopping;
  assert.equal(words[0].text, 'she had snacks');
  assert.equal(words[0].final, true);
  assert.equal(words[0].low, true);
  assert.equal(ends, 1);
});

test('permission denial reaches the error handler once and a retry can start', async () => {
  const { engine, instances } = createHarness();
  const errors = [];
  let ends = 0;
  await engine.start({onError:e => errors.push(e), onEnd:() => ends++});
  const failed = instances[0];
  failed.onerror({error:'not-allowed'});
  failed.onerror({error:'aborted'});
  failed.onend();
  assert.deepEqual(errors,['not-allowed']);
  assert.equal(ends,0);
  assert.equal(await engine.start({}),true);
  instances[1].onend();
});

test('one-shot silence expires and aborts microphone capture', async () => {
  const { engine, instances } = createHarness();
  let signal;
  const result = new Promise(resolve => { signal = resolve; });
  await engine.start({silenceMs:4,onError:signal});
  assert.equal(await result,'no-speech');
  assert.equal(instances[0].aborted,true);
  instances[0].onend();
});

test('detects common language cues and distinguishes ambiguous script', () => {
  for (const [text,language] of [
    ['মা খাবার খেয়েছেন','bn'],['माँ ने दवा ली','hi'],['आईने औषध घेतले','mr'],
    ['She checked at eight','en'],['Elle a pris son repas','fr']
  ]) {
    const hint = detectLanguage(text);
    assert.equal(hint.language,language);
    assert.equal(hint.confident,true);
  }
  assert.equal(detectLanguage('राम','mr').confident,false);
  assert.equal(detectLanguage('123','bn').language,'bn');
  assert.equal(detectLanguage('123','bn').confident,false);
  for (const text of ['মা had snacks','माँ had snacks']) {
    assert.equal(detectLanguage(text).mixed,true);
    assert.ok(detectLanguage(text).languages.includes('en'));
  }
});
