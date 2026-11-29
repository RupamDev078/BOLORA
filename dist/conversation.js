// A foreground conversation collects a draft; the user still reviews it before saving.
const conversationRules = typeof module !== 'undefined' && module.exports
  ? require('./core.js') : { analyze, clarifyParts };

function newCareConversation() {
  return { stage: 'update', parts: [], turns: [], questionKey: 'update', focusIndex: -1, asked: [], language: '' };
}

const declineAnswer = /^(?:(?:no[, ]+)?(?:nothing(?: else)?|no more|none|no thanks|skip(?: it)?|that's all|that is all|all done|no|nope|finish|done)|না|নেই|नहीं|नही|कुछ नहीं|non|rien|いいえ|இல்லை|లేదు)[ .!।。]*$/iu;
const unsureAnswer = /^(?:i(?:['’]m| am)?\s*)?(?:not (?:(?:really|completely|quite|entirely) )?sure|unsure|don't know|do not know|can't (?:say|confirm)|cannot confirm|leave (?:it )?unconfirmed|not known|unknown|(?:আমি )?(?:মনে নেই|জানি না|নিশ্চিত নই)|(?:मुझे )?(?:पता नहीं|मालूम नहीं|पक्का नहीं))[ .!।]*$/iu;
const plainYes = /^(?:yes|yeah|yep|sure|okay|ok|হ্যাঁ|हाँ|हां|oui|はい|ஆம்|అవును)[ .!।。]*$/iu;
const approximateQuantity = /(?:\d+(?:[.,]\d+)?|\b(?:half|one|two|three|four|five|six|seven|eight|nine|ten|a few|several|a)\b|[০-৯]|[०-९]|এক|দুই|তিন|চার|পাঁচ|আধা|एक|दो|तीन|चार|पाँच|आधा)\s*(?:small\s+|large\s+)?(?:glasses|glass|cups?|bottles?|ml|millilit(?:er|re)s?|lit(?:er|re)s?|sips?|গ্লাস|কাপ|বোতল|कप|गिलास|बोतल)/iu;
const mealLabel = /\b(breakfast|lunch|dinner|snacks?)\b/i;
const mealPositive = /\b(?:finished|completed|ate (?:all|everything))\b/i;
const mealNegative = /\b(?:barely ate|hardly ate|skipped|did(?:n't| not) (?:eat|finish)|ate (?:nothing|very little)|only (?:ate |had )?(?:a few|two|three) bites?)\b/i;

function followupFor(part) {
  if (part.status === 'Uncertain') {
    if (/transcription/i.test(part.reason)) return 'recognition';
    if (part.intent === 'conflict') return 'conflict';
    if (part.intent === 'correction') return 'correction';
    if (/who reported/i.test(part.reason)) return 'attribution';
    if (part.intent === 'clarification' || /what did you check|which action or item/i.test(part.reason)) return 'reference';
    if (/when was/i.test(part.reason)) return 'time';
    if (part.cat === 'Medication') return 'uncertain';
    return 'detail';
  }
  if (part.status === 'Conflicting') return 'conflict';
  if (part.status === 'Pending') return null;
  if (part.cat === 'Medication' && /\b(?:medicines|medications|pills|tablets|meds)\b|ওষুধ(?:গুলো|গুলি|গুলোর)|সব ওষুধ|दवाइयाँ|दवाइयां|दवाइयों|दवाएँ|दवाएं|सारी दवा/iu.test(part.title) &&
      !/\d|\b(?:two|three|four|five|including|named|called)\b|[০-৯०-९]|দুটি|দুই|তিন|দুটো|दो|तीन|चार/iu.test(part.title)) return 'medicine';
  if (/\b(?:water|hydrated|fluids?)\b|পানি|জল|पानी/iu.test(part.title) && !approximateQuantity.test(part.title)) return 'water';
  if (/\b(?:walked|went for a walk)\b/i.test(part.title) && !/\b(?:with|without|alone|comfortably|independent|minutes?|steps?)\b/i.test(part.title)) return 'mobility';
  if (/\blunch\b/i.test(part.title) && !mealPositive.test(part.title) && !mealNegative.test(part.title) &&
      !/\b(?:half|some|little|portion|rice|bread|fruit|porridge|eggs?)\b/i.test(part.title)) return 'food';
  return null;
}

function nextCareQuestion(ctx) {
  let best;
  const priority = { conflict:0, recognition:1, reference:2, uncertain:3, medicine:4, time:5, attribution:6, correction:7, detail:8, water:9, mobility:10, food:11 };
  for (const [index, part] of ctx.parts.entries()) {
    if (part.reviewedInConversation) continue;
    const key = followupFor(part);
    if (!key || ctx.asked.includes(index + ':' + key)) continue;
    if (!best || priority[key] < priority[best.key]) best = {index,key};
  }
  if (best) {
    ctx.stage = 'clarify';
    ctx.focusIndex = best.index;
    ctx.questionKey = best.key;
    ctx.asked.push(best.index + ':' + best.key);
  } else {
    ctx.stage = 'handover';
    ctx.focusIndex = -1;
    ctx.questionKey = 'handover';
  }
}

function appendAnswer(part, turn, addToSummary = false) {
  part.history.push({ ...turn });
  if (addToSummary) part.title += '\n' + turn.text;
}

function resolveDraftCorrection(ctx, turn, low) {
  if (!/^(?:no[, ]+)?(?:actually|correction|I meant|to correct)\b/i.test(turn.text)) return false;
  const namedMeal = turn.text.match(mealLabel)?.[1]?.toLowerCase();
  const meals = ctx.parts.filter(p => p.cat === 'Meals & hydration' && mealLabel.test(p.title) && p.intent !== 'instruction' &&
    (!namedMeal || p.title.toLowerCase().includes(namedMeal)));
  if (meals.length !== 1) return false;
  const earlier = meals[0];
  if (low || !(mealNegative.test(turn.text) && mealPositive.test(earlier.title) ||
      mealPositive.test(turn.text) && mealNegative.test(earlier.title))) return false;
  earlier.status = 'Conflicting';
  earlier.reason = 'The later account differs from the earlier meal report.';
  earlier.reviewedInConversation = false;
  appendAnswer(earlier, turn);
  const updated = conversationRules.analyze(turn.text, turn.language)[0];
  updated.cat = earlier.cat;
  updated.status = 'Conflicting';
  updated.intent = 'correction';
  updated.reason = earlier.reason;
  updated.reviewedInConversation = true;
  ctx.parts.push(updated);
  return true;
}

function appendHandover(ctx, turn, previous) {
  const notes = conversationRules.analyze(turn.text, turn.language, turn.low);
  for (const note of notes) {
    if (note.status !== 'Pending') {
      note.intent = 'handover note';
      if (note.status === 'Confirmed') note.status = 'Reported';
    }
    if (previous) note.history.push({ ...previous });
    ctx.parts.push(note);
  }
}

function applyCareTurn(ctx, input, lang = 'en', low = false) {
  const text = String(input || '').trim();
  if (!text || ctx.stage === 'done') return ctx;
  const turn = { text, language: lang, at: new Date().toISOString(), low: Boolean(low) };
  ctx.turns.push(turn);
  ctx.language = lang;
  if (ctx.stage === 'update') {
    ctx.parts = conversationRules.analyze(text, lang, low);
    if (ctx.parts.length) nextCareQuestion(ctx);
    return ctx;
  }
  if (ctx.pendingHandover) {
    const previous = ctx.pendingHandover;
    delete ctx.pendingHandover;
    if (low || (!declineAnswer.test(text) && !unsureAnswer.test(text))) {
      if (!low && plainYes.test(text)) appendHandover(ctx, previous);
      else appendHandover(ctx, turn, previous);
    }
    ctx.stage = 'done';
    ctx.questionKey = 'done';
    return ctx;
  }
  if (resolveDraftCorrection(ctx, turn, low)) {
    nextCareQuestion(ctx);
    return ctx;
  }
  if (ctx.stage === 'handover') {
    if (low) {
      ctx.pendingHandover = turn;
      ctx.stage = 'clarify';
      ctx.focusIndex = -1;
      ctx.questionKey = 'recognition';
      return ctx;
    }
    if (!low && plainYes.test(text)) { ctx.questionKey = 'next'; return ctx; }
    if (!declineAnswer.test(text) && !unsureAnswer.test(text)) appendHandover(ctx, turn);
    ctx.stage = 'done';
    ctx.questionKey = 'done';
    return ctx;
  }

  const part = ctx.parts[ctx.focusIndex];
  if (!part) { nextCareQuestion(ctx); return ctx; }
  const key = ctx.questionKey;
  if (!low && (declineAnswer.test(text) || unsureAnswer.test(text) || plainYes.test(text))) {
    appendAnswer(part, turn);
    part.reviewedInConversation = true;
  } else if (['medicine','water','food','mobility','time','attribution'].includes(key) && !plainYes.test(text)) {
    const specificity = {
      medicine: /\b(?:pills?|tablets?|medicines?|medications?|took|two|one)\b|\d|ওষুধ|দুটি|দুটো|দুই|दवा|दवाइ|दो|तीन/iu,
      water: approximateQuantity,
      food: /\b(?:ate|finished|everything|half|portion|rice|bread|eggs?|fruit|some|little|bites?)\b/i,
      mobility: /\b(?:with|without|walk|support|assistance|independent|alone|comfortably|unsteady|help)\b/i,
      time: /\d|\b(?:morning|evening|noon|night|yesterday|today|o'clock|eight|nine)\b/i,
      attribution: /\b(?:said|reported|told|observed|saw)\b/i
    };
    if (specificity[key].test(text) && !low && !/\b(?:maybe|not sure|guess|probably|might|don't know)\b/i.test(text)) {
      appendAnswer(part, turn, true);
      part.reviewedInConversation = true;
      // An answer about timing or source cannot verify that an event occurred.
    } else {
      appendAnswer(part, turn);
      part.status = 'Uncertain';
      part.reason = low ? 'Please check the wording of the reply.' : 'The requested detail remains unconfirmed.';
      part.reviewedInConversation = true;
    }
  } else {
    ctx.parts = conversationRules.clarifyParts(ctx.parts, text, lang, low);
    // Asking a new, specifically relevant question is useful; repeating an answered one is not.
    if (followupFor(ctx.parts[ctx.focusIndex]) === key) ctx.parts[ctx.focusIndex].reviewedInConversation = true;
  }
  nextCareQuestion(ctx);
  return ctx;
}

if (typeof module !== 'undefined') module.exports = { newCareConversation, applyCareTurn };

