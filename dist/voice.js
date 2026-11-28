const engine=new VoiceEngine();
let voiceSession=null;
function endVoice(){
 voiceSession=null;
 $('wakebar')?.remove();
 engine.cancel();
 window.speechSynthesis?.cancel();
 $('modal').classList.remove('immersive');
}
function freshVoice(immersive=false){
 endVoice();draft='';parts=[];low=false;
 voiceSession={immersive,lang:db.speech||db.lang,last:'',source:'Typed',generation:0,reply:false};
}
function panel(phase,heading,body,controls){
 const s=voiceSession;if(!s)return;
 const modal=$('modal');
 modal.classList.toggle('immersive',s.immersive);
 modal.dataset.phase=phase;
 const live=['listening','waiting'].includes(phase);
 dialog((s.immersive?orbMarkup():'')+'<small role="status">'+esc(phase.toUpperCase())+' · '+(live?'Microphone active':phase==='requesting'?'Microphone requested':'Microphone off')+'</small><h2>'+esc(heading)+'</h2>'+body+'<div class="tabs">'+controls+btn('close',s.immersive?'Exit assistant':T().cancel)+'</div>');
}
function speech(text,after){
 const s=voiceSession;if(!s)return;
 const ticket=++s.generation;s.last=text;s.after=after;
 const synth=window.speechSynthesis;
 synth?.cancel();
 if(!synth||!db.voice){s.after=null;after?.();return}
 const msg=new SpeechSynthesisUtterance(text);
 msg.lang=window.LANGS[s.lang]?.locale||T().locale;
 const modal=$('modal'),phase=modal.dataset.phase;
 msg.onstart=()=>{if(s===voiceSession&&s.generation===ticket){modal.dataset.phase='speaking';const label=modal.querySelector('[role=status]');if(label)label.textContent='Speaking · Microphone off'}};
 const finish=()=>{if(voiceSession!==s||s.generation!==ticket)return;s.generation++;s.after=null;modal.dataset.phase=phase;const label=modal.querySelector('[role=status]');if(label)label.textContent=phase+' · Microphone off';after?.()};
 msg.onend=finish;msg.onerror=finish;synth.speak(msg);
}
function greet(){
 const s=voiceSession;s.immersive=true;$('wakebar')?.remove();
 const h=new Date().getHours(),period=h<12?0:h<18?1:2;
 const salutations={en:['Good morning','Good afternoon','Good evening'],bn:['সুপ্রভাত','শুভ অপরাহ্ণ','শুভ সন্ধ্যা'],hi:['सुप्रभात','नमस्कार','शुभ संध्या'],fr:['Bonjour','Bonjour','Bonsoir'],ur:['صبح بخیر','سلام','شام بخیر'],ja:['おはようございます','こんにちは','こんばんは'],mr:['शुभ सकाळ','नमस्कार','शुभ संध्याकाळ'],ta:['காலை வணக்கம்','வணக்கம்','மாலை வணக்கம்'],te:['శుభోదయం','నమస్కారం','శుభ సాయంత్రం']};
 const text=salutations[s.lang][period]+'. '+(s.lang==='en'?'What should I record or keep in mind?':window.LANGS[s.lang].speak);
 panel('activation',text,'',btn('silence','Stop greeting')+btn('type','Type instead'));
 speech(text,()=>{if(s.simulated)editTranscript('Wake activation demonstrated. Type a statement, use the sample or start the microphone.');else capture(false)});
}
function wakeOptions(){
 freshVoice(false);
 panel('idle','Hands-free mode','<p class="note">With your permission, your browser listens for “Hey Bolora” in this visible tab. Its speech service may send audio off-device. Bolora stores no audio. Exit to turn listening off.</p>',(engine.supported?btn('wake-live','Enable wake listening','primary','mic'):'<p>Speech recognition is unavailable here.</p>')+btn('simulate','Demonstrate wake activation'));
}
function armWake(){
 const s=voiceSession;if(!s||document.hidden)return;
 s.armed=true;
 let triggered=false;
 const indicator=message=>{
   if($('modal').open){panel(message.startsWith('Listening')?'waiting':'requesting',message,'<p>Keep this tab visible. Exit to disable listening.</p>','');return}
   let bar=$('wakebar');if(!bar){bar=document.createElement('div');bar.id='wakebar';bar.className='note';$('main').prepend(bar)}
   bar.innerHTML='<span role="status">'+esc(message)+'</span> '+btn('wake-off','Disable listening');
 };
 indicator('Starting hands-free mode');
 engine.start({locale:'en-IN',continuous:true,onState(state){
   if(voiceSession===s&&state==='listening')indicator('Listening for “Hey Bolora” · Microphone active');
 },onResult(result){
   if(!triggered&&result.latestFinal&&/\bhey[ ,]+bolora\b/i.test(result.latest||'')){
     triggered=true;engine.cancel().then(()=>{if(s===voiceSession)greet()});
   }
 },onEnd(){if(s===voiceSession&&!triggered&&!document.hidden)setTimeout(()=>{if(s===voiceSession)armWake()},450)},onError(code){if(s===voiceSession)failure(code,true)}});
}
function failure(code,wake=false){
 const denied=['not-allowed','service-not-allowed'].includes(code);
 const messages={'audio-capture':'No microphone was available. Check the selected input device.','no-speech':'No words were heard. Try again or type your update.',network:'The browser speech service could not connect.',unsupported:'This browser does not provide speech recognition.'};
 const msg=denied?'Allow microphone access in your browser’s site settings, or continue by typing.':messages[code]||'Speech input stopped ('+code+'). Retry or type below.';
 editTranscript(msg,denied?'permission denied':'error',wake);
}
function capture(reply){
 if($('conversationLang'))voiceSession.lang=$('conversationLang').value;
 const s=voiceSession;if(!s)return;
 s.reply=reply;s.source='Speech';s.generation++;window.speechSynthesis?.cancel();
 if(!engine.supported){failure('unsupported');return}
 let heard='',confidenceLow=false;
 panel('requesting','Starting microphone','<p>Your browser may ask permission.</p>','');
 engine.start({locale:window.LANGS[s.lang].locale,continuous:false,onState(state){
   if(s!==voiceSession)return;
   if(state==='listening')panel('listening',reply?'Listening for clarification':'Listening for your care update','<p id="heard" dir="auto" class="note" aria-live="polite"></p>',btn('stop',T().stop));
   if(state==='processing'&&$('heard'))$('modal').dataset.phase='processing';
 },onResult(result){
   heard=result.text;confidenceLow=result.low;if($('heard'))$('heard').textContent=heard;
 },onEnd(){if(s!==voiceSession)return;draft=heard;low=confidenceLow;editTranscript(heard?'Review the transcript before continuing.':'No speech captured. Retry or type your update.')},onError(code){if(s===voiceSession){draft=heard;low=true;failure(code)}}});
}
function editTranscript(msg='',phase='confirmation',wake=false){
 const s=voiceSession;
 panel(phase,s.reply?'Review clarification':T().review,(msg?'<p class="note" role="status">'+esc(msg)+'</p>':'')+'<label>Speech language<select id="conversationLang">'+languages(s.lang)+'</select></label><small>The browser transcribes in this language. Bolora can identify some languages from the resulting text.</small><label>Original wording<textarea dir="auto" id="draft">'+esc(draft)+'</textarea></label>',btn('analyze',s.reply?'Review clarification':'SenseCheck','primary')+btn(wake?'wake-live':'listen','Retry microphone')+(!s.reply?btn('sample','Try sample statement'):''));
}
function syncDetails(){
 for(const [i,p] of parts.entries()){
   const el=document.querySelector('[data-detail="'+i+'"]');
   if(!el)continue;
   const title=el.value.trim();
   if(!title){el.focus();return false}
   const status=document.querySelector('[data-status="'+i+'"]').value;
   if(p.title!==title||p.status!==status)p.history.push({at:new Date().toISOString(),text:'Caregiver review: '+title+' ['+status+']',language:voiceSession.lang});
   p.title=title;p.status=status;p.cat=document.querySelector('[data-cat="'+i+'"]').value;
 }
 return true;
}
function reviewParts(){
 const s=voiceSession,flag=parts.find(p=>p.status==='Uncertain'&&p.cat==='Medication')||parts.find(p=>p.status==='Uncertain');
 const question=flag?(s.lang==='en'?flag.reason:window.LANGS[s.lang].question):window.LANGS[s.lang].review;
 const rows=parts.map((p,i)=>'<section class="gridform"><blockquote dir="auto">'+esc(p.original)+'</blockquote><label>Reviewed detail<textarea data-detail="'+i+'" dir="auto">'+esc(p.title)+'</textarea></label><label>Category<select data-cat="'+i+'">'+categories.map(c=>opt(c,p.cat)).join('')+'</select></label><label>Caregiver status<select data-status="'+i+'">'+['Reported','Uncertain','Pending','Confirmed'].map(c=>opt(c,p.status)).join('')+'</select></label></section>').join('');
 panel(flag?'clarification':'confirmation','SenseCheck','<p class="note">'+esc(question)+'</p><small>'+esc(s.languageNote||'')+' · Review each status before saving. Pending means a future action.</small>'+rows,btn('commit',flag?'Save with unresolved details':T().save,'primary')+btn('reply','Speak clarification')+btn('reply-text','Type clarification')+btn('repeat','Repeat response')+btn('silence','Stop speaking'));
 speech(question);
}
function commit(){
 if(!voiceSession||!parts.length||!syncDetails())return;
 const s=voiceSession;
 const previous=db.entries;
 db.entries=structuredClone(previous);
 for(const p of parts)insertEntry(db,{...p,source:p.source||s.source,id:crypto.randomUUID(),at:now(),who:db.active,patient:db.patient,shift:db.shift});
 if(!save()){db.entries=previous;return}
 parts=[];hand=null;
 const saved=({bn:'ঠিক আছে, নথিভুক্ত হয়েছে।',hi:'ठीक है, दर्ज हो गया।',mr:'नोंद झाली.',fr:'C’est noté.',ur:'درج کر لیا گیا۔',ta:'பதிவு செய்யப்பட்டது.',te:'నమోదైంది.',ja:'記録しました。'})[s.lang]||'Okay, noted.';
 panel('confirmation',saved,'<p>Saved to the care timeline with the reviewed statuses.</p>','');
 const finish=()=>{if(voiceSession!==s)return;let armed=s.armed;close();page='Care timeline';history.replaceState(null,'','#1');render();if(armed&&!document.hidden){freshVoice(false);armWake()}};
 speech(saved,finish);
 setTimeout(finish,2200);
}
function voiceAction(action){
 if(action==='voice'||action==='type'){
   freshVoice(action==='voice');
   if(action==='type')editTranscript();
   else panel('idle',T().speak,'<p class="note">Start to allow microphone access. Your browser may process speech online. Bolora stores no audio.</p>',btn('listen','Start microphone','primary','mic')+btn('type',T().type));
   return true;
 }
 if(action==='wake'){wakeOptions();return true}
 if(!voiceSession)return false;
 const s=voiceSession;
 switch(action){
   case 'wake-off':endVoice();break;
   case 'wake-live':armWake();break;
   case 'simulate':s.simulated=true;s.immersive=true;greet();break;
   case 'listen':capture(s.reply);break;
   case 'stop':engine.stop();break;
   case 'silence':{const after=s.after;s.generation++;s.after=null;window.speechSynthesis?.cancel();const label=$('modal').querySelector('[role=status]');if(label)label.textContent='Speech stopped · Microphone off';$('modal').dataset.phase='confirmation';after?.();break}
   case 'repeat':speech(s.last||T().review);break;
   case 'sample':draft=s.lang==='en'?'Maa had snacks and all evening medications, I guess.':window.LANGS[s.lang].sample;low=false;s.source='Typed sample';editTranscript();break;
   case 'reply':case 'reply-text':
     if(!syncDetails())break;
     s.reply=true;draft='';low=false;
     if(action==='reply')capture(true);else{s.source='Typed';editTranscript()}break;
   case 'analyze':{
     draft=$('draft').value.trim();if(!draft){$('draft').focus();return true}
     s.lang=$('conversationLang').value;
     const identified=detectLanguage(draft,s.lang);
     if(identified.confident)s.lang=identified.language;
     s.languageNote=(identified.mixed?'Mixed wording · ':'')+(identified.confident?'Transcript language: ':'Check language: ')+window.LANGS[s.lang].name;
     parts=s.reply?clarifyParts(parts,draft,s.lang,low):analyze(draft,s.lang,low);
     for(const p of parts)if(!p.source)p.source=s.source;
     if(parts.length)reviewParts();break;
   }
   case 'commit':commit();break;
   default:return false;
 }
 return true;
}
