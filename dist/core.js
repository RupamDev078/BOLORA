const categories = ['Medication', 'Meals & hydration', 'Observation', 'Sleep & rest', 'Appointment', 'Daily activity', 'Care note', 'Task'];
const today = () => localDay(new Date());

function localDay(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function seed() {
  return {
    patient: '', about: '', caregivers: [], active: '', entries: [],
    lang: 'en', speech: '', voice: false, large: false, dark: false, motion: false,
    shift: 'Day', demo: false
  };
}

// These rules classify the speaker's wording. Original statements are always retained.
const medicationWords = /\b(?:medicines?|medications?|meds?|tablets?|pills?|dose|insulin)\b|ওষুধ|ঔষধ|दवा|दवाई|دوائی|دوا|औषध|médicament|薬|மருந்து|మందు/iu;
const mealWords = /\b(?:snacks?|breakfast|lunch|dinner|meal|ate|food|water|porridge)\b|পানি|জল|ভাত|রুটি|ভোজন|খাবার|নাশতা|নাস্তা|पानी|भोजन|दोपहर का खाना|नाश्ता|खाना|ناشتہ|déjeuner|朝食|朝ごはん|உணவு|అల్పాహారం/iu;
const uncertainWords = /\b(?:guess|think|may|might|maybe|probably|possibly|unsure|uncertain|unclear|apparently|perhaps|seems?|suppose|believe|not (?:(?:really|completely|entirely|quite) )?(?:sure|certain)|(?:don't|do not) know)\b|নিশ্চিত ন|হয়তো|হয়তো|মনে হয়|মনে হয়|জানি না|शायद|पता नहीं|पक्का नहीं|लगता है|यकीन नहीं|یقین نہیں|खात्री नाही|pas sûr|pas certain|わから|分から|தெரிய|తెలియ/iu;
const plannedWords = /\b(?:please|needs? to|should|remember to|will|must|remind|going to|has to|have to|plan to|tomorrow)\b|করতে হবে|খেতে হবে|দিতে হবে|আগামীকাল|পরের বার|देना है|लेना है|करना है|कल जाना|अगली बार/iu;
const checkedWords = /\bI (?:personally )?(?:checked|confirmed|verified|saw|gave|administered|witnessed)\b/i;
const regionalPast = /খে(?:য়|য়)েছে|নে(?:য়|য়)েছে|নি(?:য়|য়)েছে|খেলেন|খেল[।\s.]|করেছেন|করেছে|ঘুমিয়েছেন|ঘুমিয়েছেন|ঘুমিয়েছে|গিয়েছেন|হেঁটেছেন|হেঁটেছে|পান করেছেন|खा(?:या|ई|ए)|पी(?:या|ये)|पिया|(?:ले )?ली(?:ं|ं?|या)?(?:\s|[।.!]|$)|लिया|किया|सोई|सोया|सोए|चली|चला|चले/u;
const pastAction = /\b(?:took|taken|had|ate|given|gave|administered|skipped|missed|did(?:n't| not) (?:take|eat|have))\b/i;
const questionStart = /^(?:did|does|do |is |are |was |were |has |have |when |what |how |who |can |could |should |which |whether )/i;
const references = /\b(?:it|them|that|this)\b/i;
const timeWords = /\b(?:at|around|morning|afternoon|evening|night|noon|yesterday|today)\b|সকাল|বিকেল|সন্ধ্যা|রাত|आज|सुबह|शाम|रात|दोपहर|[০-৯०-९\d]/iu;
const internalDisagreement = /\b(?:took|had|ate)\b[^.!?]*\b(?:and|but)\b[^.!?]*\b(?:did not|didn't|never)\s+(?:take|have|eat)\b|\b(?:did not|didn't|never)\s+(?:take|have|eat)\b[^.!?]*\b(?:and|but)\b[^.!?]*\b(?:took|had|ate)\b/i;

function careCategory(text) {
  if (medicationWords.test(text)) return 'Medication';
  if (mealWords.test(text)) return 'Meals & hydration';
  if (/\b(?:appointment|checkup|check-up|follow-up visit)\b|अपॉइंटमेंट|অ্যাপয়েন্টমেন্ট/iu.test(text)) return 'Appointment';
  if (/\b(?:walk(?:ed|ing)?|mobility|stairs|exercise|bathed|dressed)\b|হাঁট|হেঁট|टहल|चली|चला|चले/iu.test(text)) return 'Daily activity';
  if (/\bsleep|slept|ঘুম|नींद|सोई|सोया|सोए/iu.test(text)) return 'Sleep & rest';
  if (/\b(?:pain|felt|tired|noticed|symptom)|ব্যথা|জ্বর|दर्द|बुखार/iu.test(text)) return 'Observation';
  if (plannedWords.test(text)) return 'Task';
  return 'Care note';
}

function classifyDetail(title, original, language, low, context = {}) {
  const cat = careCategory(title);
  const normalized = title.replace(/[’‘]/g, "'");
  const planned = context.planned || plannedWords.test(normalized) || /^(?:give|take|administer|bring|prepare|offer|avoid|withhold|do not give|don't give)\b/i.test(normalized);
  const uncertain = context.uncertain || uncertainWords.test(normalized) || /\bmust have (?:taken|eaten|had|been)\b/i.test(normalized);
  const describesPast = pastAction.test(normalized) || regionalPast.test(normalized);
  const checked = checkedWords.test(normalized) && describesPast;
  let reason = '';
  let intent = 'report';
  let status = 'Reported';
  if (low) {
    reason = 'Which words, names, amounts or times need correcting in this transcription?';
  } else if (internalDisagreement.test(normalized)) {
    reason = 'This update describes opposing actions. Which part can you verify, if any?';
    intent = 'conflict';
  } else if (/[?？]/.test(normalized) || questionStart.test(normalized)) {
    reason = 'Is this a question for the next caregiver, or an observation you want to record?';
    intent = 'question';
  } else if (/\b(?:correction|actually|I meant|correct my)\b/i.test(normalized)) {
    reason = 'Which earlier report should this correction refer to?';
    intent = 'correction';
  } else if (/\b(?:somebody|someone|they) (?:said|told|thinks?)\b/i.test(normalized)) {
    reason = 'Who reported this, and which part did you observe yourself?';
  } else if (uncertain) {
    reason = cat === 'Medication'
      ? 'What, if anything, can you verify about the medication?'
      : 'Which part did you observe directly, if any?';
  } else if (planned) {
    status = 'Pending';
    intent = cat === 'Appointment' && !/\b(?:must|should|please|remember|needs? to)\b|হবে|करना है/i.test(normalized) ? 'plan' : 'instruction';
  } else if (references.test(normalized) && cat === 'Care note') {
    reason = 'What does the reference in this report stand for?';
    intent = 'clarification';
  } else if (checked && language === 'en') {
    status = 'Confirmed';
    intent = 'caregiver confirmation';
  } else if (cat === 'Medication' && !describesPast) {
    reason = 'What did you observe about the medication?';
  } else if (cat === 'Medication' && !timeWords.test(normalized)) {
    reason = 'When was this reported, if known? You can leave the timing unconfirmed.';
  } else if (language !== 'en' && !(['bn','hi'].includes(language) && cat !== 'Care note' && describesPast)) {
    reason = 'Please check the original wording and choose the status you can support.';
  }
  if (reason) status = 'Uncertain';
  return { title, original, cat, language, intent, status, reason, history: [] };
}

function analyze(raw, lang = 'en', low = false) {
  const source = String(raw || '');
  const details = [];
  // Avoid splitting decimal doses such as 0.5 mg.
  const sentences = source.trim().split(/(?<=[.!?])\s+|[।。]|\s*;\s*|\s+(?:এবং|আর|और)\s+(?=(?:(?:সকালের|দুপুরের|রাতের|তার|সব|सुबह की|अपना|अपनी)\s+)*(?:খাবার|নাশতা|নাস্তা|পানি|জল|ওষুধ|नाश्ता|भोजन|पानी|दवा))/u).filter(Boolean);
  for (const sentence of sentences) {
    const contrast = internalDisagreement.test(sentence.replace(/[’‘]/g, "'"))
      ? [sentence] : sentence.split(/\s+(?:but|however|কিন্তু|তবে|लेकिन|mais|لیکن|पण|ஆனால்|కానీ)\s+|けれど|でも|が、/iu);
    for (const segment of contrast) {
      const clause = segment.trim().replace(/,$/, '');
      if (!clause) continue;
      const pieces = internalDisagreement.test(clause.replace(/[’‘]/g, "'")) ? [clause] :
        clause.split(/\s+and\s+(?=(?:(?:all|her|his|their|the|evening|morning|night|blood pressure)\s+)*(?:medications?|medicines?|pills?|tablets?|meds)\b|(?:she |he |they )?(?:completed|finished|drank|ate|walked|slept|took|had|must|should|will|needs? to|has (?:eaten|taken)|take (?:the |suitable |her |his )?(?:medicines?|medications?))\b)/i);
      const outerUncertainty = pieces.length > 1 && uncertainWords.test(clause);
      let previousPlanned = false;
      for (const piece of pieces) {
        const newSubject = /^(?:she|he|they)\b/i.test(piece);
        const pastEvent = /^(?:completed|finished|drank|ate|walked|slept|took|had)\b/i.test(piece);
        const context = { planned: previousPlanned && !newSubject && !pastEvent, uncertain: outerUncertainty };
        const detail = classifyDetail(piece, source, lang, low, context);
        details.push(detail);
        previousPlanned = detail.status === 'Pending';
      }
    }
  }
  return details;
}

function sameScope(earlier, reply) {
  // Only merge a clear confirmation when the actual object matches. A shared
  // category alone cannot establish that two doses, meals, or medicines match.
  const object = text => text.toLowerCase()
    .replace(/^.*?\b(?:took|had|ate|gave|administered)\s+/i, '')
    .replace(/[,;].*$/, '')
    .replace(/\b(?:her|his|the|their)\b/g, '')
    .replace(/[^\p{Letter}\p{Number}\s]/gu, '')
    .replace(/\s+/g, ' ').trim();
  const negated = text => /\b(?:not|never|skipped|missed|didn't)\b/i.test(text.replace(/[’‘]/g, "'"));
  return negated(earlier) === negated(reply) && object(earlier) === object(reply);
}

function clarifyParts(previous, reply, lang = 'en', low = false) {
  const parts = previous.map(p => ({ ...p, history: [...(p.history || [])] }));
  const at = new Date().toISOString();
  const responses = analyze(reply, lang, low);
  for (const response of responses) {
    const waiting = parts.filter(p => p.status === 'Uncertain');
    if (response.status === 'Pending' || !waiting.length) {
      parts.push(response);
      continue;
    }
    const referenceOnly = response.intent === 'clarification' || /^(?:yes|no|correct|confirmed)[.!]?$/i.test(response.title.trim());
    const candidates = waiting.filter(p => p.cat === response.cat);
    const match = candidates.length === 1 && candidates[0];
    const history = { at, text: reply, language: lang };
    if (referenceOnly) {
      const specific = waiting.length === 1 && parts.filter(p => p.status !== 'Pending').length === 1 && waiting[0];
      if (specific && specific.cat === 'Medication' && !/\ball\b/i.test(specific.title) &&
          !low && !uncertainWords.test(response.title) && !/\b(?:not|never|didn't|missed|skipped)\b/i.test(specific.title + ' ' + response.title) &&
          checkedWords.test(response.title) && pastAction.test(response.title)) {
        specific.title = response.title + ' (refers to the preceding medication report)';
        specific.status = 'Confirmed';
        specific.intent = 'caregiver confirmation';
        specific.reason = '';
        specific.history.push(history);
        continue;
      }
      const reason = waiting.length > 1 ? 'What did you check: the food, a particular medication, or something else?' : 'Which action or item did you check?';
      for (const p of waiting) {
        p.reason = reason;
        p.history.push(history);
      }
    } else if (match && response.status === 'Confirmed') {
      // Confirm the narrower statement as a separate report if the initial scope was broader.
      if (!sameScope(match.title, response.title)) {
        match.reason = 'Which other details, if any, have been verified?';
        match.history.push(history);
        parts.push(response);
      } else {
        match.title = response.title;
        match.status = 'Confirmed';
        match.intent = 'caregiver confirmation';
        match.reason = '';
        match.history.push(history);
      }
    } else {
      // An unrelated report or an unclear answer cannot authenticate an earlier claim.
      parts.push(response);
    }
  }
  return parts;
}

function polarity(s) {
  if (!/breakfast/i.test(s)) return 0;
  if (/skipped|missed|did not eat|didn.t (?:eat|have)|no breakfast/i.test(s)) return -1;
  return /ate|had|finished/i.test(s) ? 1 : 0;
}

function instructionKey(entry) {
  if (entry.intent !== 'instruction') return null;
  const title = entry.title.toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!;:]/g, '').replace(/^please\s+/, '').trim();
  const instruction = title.match(/^(?:(do not|don't|never)\s+)?(give|take|administer|offer)\s+(.+)$/);
  return instruction ? { key: instruction[2] + ' ' + instruction[3], negative: Boolean(instruction[1]) } : null;
}

// Match only a named item and an explicit time or meal to avoid linking unrelated doses.
function disagreementKey(item) {
  const text = item.title.toLowerCase().replace(/[’‘]/g, "'");
  const breakfast = polarity(text);
  if (breakfast) return {key:'meal:breakfast', direction:breakfast};
  const itemTime = text.match(/\b(morning|evening|night|afternoon)\b|\bat\s+(\d+(?::\d{2})?(?:\s*[ap]m)?)\b/);
  if (!itemTime || !medicationWords.test(text)) return null;
  const scope = text.match(/\b(?:(morning|evening|night|afternoon)\s+)?(medicine|medication|tablet|pill|insulin)s?\b/);
  if (!scope) return null;
  const negative = /\b(?:did not|didn't|never) take|\bmissed|\bskipped/.test(text);
  const positive = /\b(?:took|received|administered)\b/.test(text);
  if (!positive && !negative) return null;
  return {key:'med:'+scope[2]+':'+itemTime[0], direction:negative?-1:1};
}
function insertEntry(state, e) {
  const claim = disagreementKey(e);
  const instruction = instructionKey(e);
  const canConflict = item => ['Reported', 'Confirmed', 'Conflicting'].includes(item.status);
  const conflicts = state.entries.filter(other => {
    if (other.patient !== e.patient || other.who === e.who || other.at.slice(0, 10) !== e.at.slice(0, 10)) return false;
    if (instruction && ['Pending','Conflicting'].includes(other.status)) {
      const prior = instructionKey(other);
      if (prior && prior.key === instruction.key && prior.negative !== instruction.negative) return true;
    }
    return claim && canConflict(e) && canConflict(other) && disagreementKey(other)?.key === claim.key && disagreementKey(other)?.direction === -claim.direction;
  });
  if (conflicts.length) {
    for (const item of conflicts) {
      item.status = 'Conflicting';
      item.related = [...new Set([...(item.related || []), e.id])];
    }
    e.status = 'Conflicting';
    e.related = conflicts.map(item => item.id);
  }
  state.entries.unshift(e);
}

if (typeof module !== 'undefined') module.exports = { analyze, clarifyParts, seed, insertEntry, polarity };



