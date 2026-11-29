// The dashboard owns one recognizer. Each asynchronous callback also belongs to
// one session, so navigation, disabling listening, and logout invalidate it.
const engine = new VoiceEngine();
let voiceSession = null;
let allowedAccount = null;
let wakePaused = false;
let resumeTimer = 0;
let permissionQuery = null;

function eligible() {
  return !!(account && db.patient && page === 'Home' && $('voicePanel') && !$('modal').open && !document.hidden);
}
function endVoice() {
  clearTimeout(resumeTimer);
  const old=voiceSession;
  voiceSession=null;
  if(old){clearTimeout(old.timer);clearTimeout(old.speechTimer)}
  engine.cancel();
  window.speechSynthesis?.cancel();
}
function leaveVoiceAccount() {
  endVoice();allowedAccount=null;wakePaused=false;permissionQuery=null;
}
function newSession(kind) {
  endVoice();
  voiceSession={kind,lang:db.speech||db.lang,ctx:newCareConversation(),phase:'idle',prompt:'',error:'',heard:'',typed:'',restarts:0};
  return voiceSession;
}
function voiceRoot(){return '<section id="voicePanel" class="hero" aria-label="Voice assistant"></section>'}
function paintPanel() {
  const el=$('voicePanel');if(!el)return;
  const s=voiceSession,active=s?.kind==='conversation',phase=s?.phase||'idle';
  el.dataset.phase=phase;el.dataset.active=String(active);
  const enabled=db.handsFree===true;
  const waiting=s?.kind==='wake'&&s.listening;
  const language=s?.lang||db.lang;
  const status=active?phase+(phase==='listening'?' · Microphone active':''):waiting?'Hands-free on · Microphone active':s?.error?'Microphone paused':enabled?'Hands-free paused':'Hands-free off';
  const badge='<span class="voice-status" role="status">'+esc(status)+'</span>';
  const controls=(markup)=>'<div class="voice-controls">'+markup+'</div>';
  const enable=engine.supported?btn('wake-live',enabled?'Resume hands-free':'Enable hands-free','ghost','wave'):'';
  const disclosure='When enabled, this dashboard listens for “Hey Bolora” while visible. Your browser may process audio online. Bolora stores no audio. Finishing a conversation saves your report and handover message.';
  if(!active){
    const opt=enabled?btn('wake-off','Disable hands-free','ghost'):enable;
    const disabledReason=!engine.supported?'Speech recognition is unavailable here. Type a care update instead.':!db.patient?'Create a care profile to start recording.':s?.error||'';
    el.innerHTML=panelWave()+'<div class="eyebrow">'+icon('wave')+' Voice assistant</div>'+badge+'<div class="herotitle">'+(waiting?'Say “Hey Bolora”':'Record a care update')+'</div><p>'+esc(disabledReason||'Speak naturally. Bolora helps you check the details.')+'</p>'+controls((db.patient?btn('voice',T().speak,'','mic')+btn('type',T().type,'ghost','write'):'')+opt+(enabled&&!waiting&&!s?.starting&&db.patient?enable:''))+'<small class="voice-consent">'+esc(disclosure)+'</small>';
    return;
  }
  const records=s.ctx.parts.map(p=>'<li><b>'+esc(p.status)+'</b> · '+esc(p.title)+'</li>').join('');
  const typing=s.mode==='text'&&phase!=='finished';
  const ask=s.ctx.stage==='update'?voicePrompt('update',language):voicePrompt(s.ctx.questionKey==='next'?'handoverText':s.ctx.questionKey,language);
  el.innerHTML=badge+panelWave()+'<h2 class="voice-prompt" aria-live="polite">'+esc(s.error||s.prompt||ask)+'</h2>'+
   '<p dir="auto" id="heard">'+esc(s.heard)+'</p>'+
   (typing?'<label>'+esc(voicePrompt('reply',language))+'<textarea id="draft" dir="auto">'+esc(s.typed)+'</textarea></label>':'')+
   (records?'<details><summary>Care update so far ('+s.ctx.parts.length+')</summary><ul>'+records+'</ul></details>':'')+
   controls((phase==='finished'?'':s.ctx.stage==='done'?btn('commit','Retry save'):typing?btn('send-turn',voicePrompt('next',language),'primary')+btn('listen','Use microphone'):phase==='error'?btn('listen','Retry microphone'):phase==='listening'?btn('stop',T().stop):phase==='speaking'?btn('silence','Skip spoken response'):'')+
   (!typing&&phase!=='finished'&&s.ctx.stage!=='done'?btn('type-turn','Type instead','ghost'):'')+
   (s.ctx.stage==='handover'&&phase!=='finished'?btn('no-message',voicePrompt('skip',language),'ghost'):'')+
   (phase!=='finished'?btn('voice-exit','Cancel update','ghost'):'')+(enabled?btn('wake-off','Disable hands-free','ghost'):'')); 
}
function mountVoice() {
  if(!$('voicePanel'))return;
  paintPanel();
  if(!eligible()||!db.handsFree||wakePaused||voiceSession||!engine.supported)return;
  const id=account.id;
  if(allowedAccount===id){armWake();return}
  // Restore a saved opt-in only when the browser confirms a standing grant.
  if(permissionQuery===id)return;
  permissionQuery=id;
  navigator.permissions?.query({name:'microphone'}).then(p=>{
    if(account?.id===id&&db.handsFree&&p.state==='granted'){
      allowedAccount=id;
      if(!voiceSession&&eligible()&&!wakePaused)armWake();
    }
  }).catch(()=>{});
}
function enableWake(){
  db.handsFree=true;allowedAccount=account.id;wakePaused=false;save();
  if(eligible())armWake();else paintPanel();
}
function resumeIdle(){
  endVoice();paintPanel();
  if(eligible()&&db.handsFree&&allowedAccount===account.id&&!wakePaused)armWake();
}
function armWake(previous){
  if(!eligible()||!db.handsFree||wakePaused)return;
  const s=previous||newSession('wake');if(s!==voiceSession)return;
  s.listening=false;s.starting=true;s.error='';paintPanel();
  let detected=false;
  const since=Date.now();
  engine.start({locale:'en-IN',continuous:true,onState(state){
    if(s!==voiceSession||state!=='listening')return;
    s.listening=true;s.starting=false;paintPanel();
  },onResult(result){
    if(s!==voiceSession||detected||!result.latestFinal)return;
    const match=result.latest.trim().match(/^hey[\s,]+bolora\b[\s,.!?]*(.*)$/i);
    if(!match)return;
    detected=true;
    engine.cancel().then(released=>{
      if(s!==voiceSession||!eligible())return;
      if(!released){wakeError(s,'microphone-busy');return}
      const update=match[1].replace(/^(?:hey[\s,]+bolora\b[\s,.!?]*)+/i,'').trim();
      beginConversation('speech',update,result.low);
    });
  },onEnd(){if(s===voiceSession&&!detected)restart()},onError(code){
    if(s!==voiceSession||detected)return;
    if(code==='no-speech'||code==='aborted'){restart();return}
    wakeError(s,code);
  }});
  function restart(){
    if(!eligible())return;
    s.listening=false;s.starting=false;
    s.restarts=Date.now()-since>60000?1:s.restarts+1;
    if(s.restarts>3){wakeError(s,'interrupted');return}
    paintPanel();clearTimeout(s.timer);s.timer=setTimeout(()=>armWake(s),500*2**(s.restarts-1));
  }
}
function errorText(code){
 return ({'not-allowed':'Microphone permission denied. Allow access in site settings, or type instead.','service-not-allowed':'The browser blocked its speech service. You can type instead.','audio-capture':'No microphone was available. Check the selected input device.','microphone-busy':'The microphone is busy. Retry when it is available.',unsupported:'Speech recognition is unavailable in this browser. Type instead.',interrupted:'The browser interrupted listening repeatedly. Resume when ready.','no-speech':'No speech detected. Retry or type your answer.',network:'Speech service connection failed. Retry or type instead.'})[code]||'Speech input interrupted. Retry or type instead.';
}
function wakeError(s,code){
  wakePaused=true;s.phase='error';s.listening=false;s.starting=false;s.error=errorText(code);engine.cancel();paintPanel();
}
function beginConversation(mode,initial='',low=false){
  const s=newSession('conversation');s.mode=mode;
  if(mode==='text'){s.phase='clarifying';paintPanel();$('draft')?.focus();return}
  if(initial){handleTurn(s,initial,low);return}
  listenTurn(s);
}
function listenTurn(s){
 if(s!==voiceSession||!eligible())return;
 if(!engine.supported){inputError(s,'unsupported');return}
 s.mode='speech';s.error='';s.heard='';s.phase='processing';paintPanel();
 let text='',low=false,final=false;
 engine.start({locale:window.LANGS[s.lang].locale,onState(state){
   if(s!==voiceSession)return;
   s.phase=state==='listening'?'listening':'processing';paintPanel();
 },onResult(r){if(s!==voiceSession)return;text=r.text;low=r.low;final=r.final;s.heard=text;if($('heard'))$('heard').textContent=text;
   $('voicePanel')?.style.setProperty('--voice-activity',String(Math.min(1,text.length/60)));
   if(r.final&&text.trim())engine.stop();
 },onEnd(){
   if(s!==voiceSession)return;
   if(!text.trim()){inputError(s,'no-speech');return}
   const cleaned=text.replace(/^(?:hey[\s,]+bolora\b[\s,.!?]*)+/i,'').trim();
   if(!cleaned){inputError(s,'no-speech');return}
   handleTurn(s,cleaned,low||!final);
 },onError(code){if(s===voiceSession)inputError(s,code)}});
}
function inputError(s,code){s.phase='error';s.error=errorText(code);s.typed=s.heard;paintPanel()}
function handleTurn(s,text,low=false){
 if(s!==voiceSession||!text.trim())return;
 const lang=detectLanguage(text,s.lang);
 if(lang.confident&&window.LANGS[lang.language])s.lang=lang.language;
 s.phase='processing';s.error='';s.heard=text;s.typed='';paintPanel();
 clearTimeout(s.timer);
 s.timer=setTimeout(()=>{
   if(s!==voiceSession)return;
   applyCareTurn(s.ctx,text,s.lang,low);
   for(const part of s.ctx.parts)if(!part.source)part.source=s.mode==='speech'?'Speech':'Typed';
   if(s.ctx.stage==='done'){persistTurn(s);return}
   s.phase='clarifying';s.prompt=voicePrompt(s.ctx.questionKey==='next'?'handoverText':s.ctx.questionKey,s.lang);paintPanel();
   if(s.mode==='speech')say(s,s.prompt,()=>listenTurn(s));
   else $('draft')?.focus();
 },100);
}
function say(s,text,next){
 const synth=window.speechSynthesis;
 if(!db.voice||!synth){next();return}
 s.after=next;
 let called=false;
 const finish=()=>{if(called||s!==voiceSession||s.after!==next)return;called=true;s.after=null;clearTimeout(s.speechTimer);next()};
 const message=new SpeechSynthesisUtterance(text);message.lang=window.LANGS[s.lang].locale;
 message.onstart=()=>{if(s===voiceSession&&s.after===next){s.phase='speaking';paintPanel()}};
 message.onend=finish;message.onerror=finish;
 s.speechTimer=setTimeout(()=>{if(s===voiceSession&&s.after===next){synth.cancel();finish()}},Math.max(8000,text.length*160));
 synth.speak(message);
}
function persistTurn(s){
 if(s.saved||s!==voiceSession)return;
 const previous=db.entries;db.entries=structuredClone(previous);
 s.phase='saving';s.error='';paintPanel();
 for(const p of s.ctx.parts)insertEntry(db,{...p,id:crypto.randomUUID(),at:now(),shift:db.shift,who:db.active,patient:db.patient,source:p.source||(s.mode==='speech'?'Speech':'Typed')});
 if(!save()){db.entries=previous;s.phase='error';s.error='Could not save this update. Your draft is here for a retry.';paintPanel();return}
 s.saved=true;hand=null;s.phase='finished';s.prompt=voicePrompt('saved',s.lang);render();
 const finish=()=>{if(s===voiceSession){s.phase='finished';paintPanel();s.timer=setTimeout(()=>{if(s===voiceSession)resumeIdle()},450)}};
 if(s.mode==='speech')say(s,s.prompt,finish);else finish();
}
function voiceAction(action){
 if(!['wake','wake-live','wake-off','voice','type','listen','type-turn','send-turn','stop','silence','commit','no-message','voice-exit'].includes(action))return false;
 if(action==='wake'&&page!=='Home'){go('Home');return true}
 if(action==='wake'||action==='wake-live'){enableWake();return true}
 if(action==='wake-off'){db.handsFree=false;wakePaused=true;save();endVoice();paintPanel();return true}
 if(action==='voice'||action==='type'){if(page!=='Home')go('Home');beginConversation(action==='voice'?'speech':'text');return true}
 if(action==='voice-exit'){resumeIdle();return true}
 const s=voiceSession;if(!s||s.kind!=='conversation')return true;
 if(action==='commit'){if(s.ctx.stage==='done')persistTurn(s);return true}
 if(action==='stop'){engine.stop();return true}
 if(action==='silence'){const next=s.after;s.after=null;clearTimeout(s.speechTimer);window.speechSynthesis?.cancel();next?.();return true}
 if(action==='type-turn'||action==='no-message'){
   s.after=null;clearTimeout(s.speechTimer);window.speechSynthesis?.cancel();
   // Detach pending results before accepting a typed answer.
   engine.cancel();s.mode='text';s.typed=s.phase==='error'||s.phase==='listening'?s.heard:'';s.error='';s.phase='clarifying';paintPanel();
   if(action==='type-turn'){$('draft')?.focus();return true}
   handleTurn(s,'No',false);return true;
 }
 if(action==='listen'){listenTurn(s);return true}
 if(action==='send-turn'&&$('draft'))handleTurn(s,$('draft').value.trim());
 return true;
}
