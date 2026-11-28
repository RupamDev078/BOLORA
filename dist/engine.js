// Browser speech recognition has a locale hint and no portable acoustic language ID.
// These hints describe the transcript only; they never rewrite the caregiver's words.
function detectLanguage(text, preference = 'en') {
  const fallback = String(preference || 'en').split('-')[0];
  const hints = [];
  const scripts = [
    ['bn', /\p{Script=Bengali}/u], ['ta', /\p{Script=Tamil}/u],
    ['te', /\p{Script=Telugu}/u], ['ja', /[ぁ-ヿ]/u]
  ];
  for (const [language, script] of scripts) {
    if (script.test(text)) hints.push({ language, strong: true });
  }
  if (/\p{Script=Devanagari}/u.test(text)) {
    const hindi = /दवा|दवाई|मुझे|उन्होंने|नहीं|खाया|लिया|उसने|माँ|है/u.test(text);
    const marathi = /औषध|आहे|नाही|आईने|तिने|मला|घेतल/u.test(text);
    const distinct = hindi !== marathi;
    hints.push({ language: distinct ? (hindi ? 'hi' : 'mr') : (fallback === 'mr' ? 'mr' : 'hi'), strong: distinct });
  }
  if (/\p{Script=Arabic}/u.test(text)) {
    hints.push({ language: 'ur', strong: /امی|ناشتہ|انہوں|نہیں|ہے|ہوا/u.test(text) });
  }
  if (/\p{Script=Latin}/u.test(text)) {
    const english = /\b(?:the|she|had|took|not|breakfast|medication[s]?|medicine|dinner|checked|snacks?|at)\b/i.test(text);
    const french = /\b(?:elle|pas|maman|repas|pris|sais|neuf)\b|médicament|déjeuner/i.test(text);
    if (english || french || !hints.length) {
      const language = english !== french ? (french ? 'fr' : 'en') : fallback;
      hints.push({ language, strong: english !== french });
    } else {
      // Roman-script names, identifiers and transliterations do not establish English.
      hints.push({ language: 'und', strong: false });
    }
  }
  const languages = [...new Set(hints.map(hint => hint.language))];
  return {
    language: hints.find(hint => hint.strong)?.language || hints[0]?.language || fallback,
    languages,
    mixed: languages.length > 1,
    confident: hints.length > 0 && hints.every(hint => hint.strong)
  };
}

class VoiceEngine {
  constructor(Engine = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition) {
    this.Engine = Engine;
    this.session = null;
    this.generation = 0;
  }

  get supported() { return typeof this.Engine === 'function'; }
  get active() { return this.session !== null; }

  async start(options = {}) {
    const generation = ++this.generation;
    if (this.session) {
      const disconnected = await this.shutdown(this.session, true);
      if (generation !== this.generation) return false;
      if (!disconnected) {
        options.onError?.('microphone-busy');
        return false;
      }
    }
    if (!this.supported) { options.onError?.('unsupported'); return false; }
    let rec;
    try { rec = new this.Engine(); }
    catch { options.onError?.('unsupported'); return false; }
    const s = { rec, options, discard: false, failed: false, stopping: false };
    this.session = s;
    const current = () => this.session === s && !s.discard && !s.failed;
    s.ended = new Promise(resolve => { s.resolve = resolve; });
    const finish = () => {
      clearTimeout(s.silence);
      clearTimeout(s.disconnectTimer);
      const notifyEnd = current();
      if (this.session === s) this.session = null;
      rec.onstart = rec.onend = rec.onresult = rec.onerror = rec.onnomatch = rec.onspeechstart = null;
      s.resolve(true);
      if (notifyEnd) options.onEnd?.();
    };
    const fail = code => {
      if (!current()) return;
      s.failed = true;
      clearTimeout(s.silence);
      options.onError?.(code);
    };
    const armSilence = milliseconds => {
      clearTimeout(s.silence);
      if (milliseconds > 0 && !s.stopping) {
        s.silence = setTimeout(() => {
          fail('no-speech');
          this.shutdown(s, true);
        }, milliseconds);
      }
    };
    const silenceMs = options.silenceMs ?? (options.continuous ? 0 : 16000);
    rec.lang = options.locale || globalThis.navigator?.language || 'en';
    rec.continuous = Boolean(options.continuous);
    rec.interimResults = true;
    rec.onstart = () => {
      if (!current() || s.stopping) return;
      options.onState?.('listening');
      armSilence(silenceMs);
    };
    rec.onspeechstart = () => { if (current()) armSilence(silenceMs); };
    rec.onresult = event => {
      if (!current()) return;
      armSilence(silenceMs);
      const results = Array.from(event.results);
      const latest = results[results.length - 1];
      if (!latest) return;
      const low = results.some(result => result.isFinal &&
        (!Number.isFinite(result[0]?.confidence) || result[0].confidence < 0.78));
      options.onResult?.({
        text: results.map(result => result[0]?.transcript || '').join(' ').trim(),
        final: results.every(result => result.isFinal), low,
        latest: latest[0]?.transcript || '', latestFinal: latest.isFinal
      });
    };
    rec.onerror = event => fail(event.error || 'recognition-error');
    rec.onnomatch = () => { fail('no-match'); this.shutdown(s, true); };
    rec.onend = finish;
    try {
      options.onState?.('requesting');
      // A browser may leave its permission prompt open without issuing onstart.
      armSilence(options.permissionTimeoutMs ?? 45000);
      rec.start();
      return true;
    } catch (error) {
      fail(error.name === 'NotAllowedError' ? 'not-allowed' : 'start-failed');
      finish();
      return false;
    }
  }

  shutdown(s, discard) {
    if (this.session !== s) return Promise.resolve(true);
    clearTimeout(s.silence);
    // Cancel may supersede a graceful stop while the last result is in flight.
    if (!s.stopping || (discard && !s.discard)) {
      s.stopping = true;
      s.discard ||= discard;
      try {
        if (discard) s.rec.abort();
        else { s.options.onState?.('processing'); s.rec.stop(); }
      } catch { /* An end event may already be queued. */ }
    }
    if (this.session !== s) return Promise.resolve(true);
    if (!s.disconnecting) {
      s.disconnecting = Promise.race([
        s.ended,
        new Promise(resolve => {
          s.disconnectTimer = setTimeout(() => {
            // Keep ownership until the browser actually disconnects.
            if (!s.discard && !s.failed) {
              s.failed = true;
              s.options.onError?.('stop-timeout');
            }
            try { s.rec.abort(); } catch {}
            resolve(false);
          }, 2400);
        })
      ]);
    }
    return s.disconnecting;
  }

  stop() {
    return this.session ? this.shutdown(this.session, false) : Promise.resolve(true);
  }

  cancel() {
    ++this.generation;
    return this.session ? this.shutdown(this.session, true) : Promise.resolve(true);
  }
}

if (typeof module !== 'undefined') module.exports = { VoiceEngine, detectLanguage };
