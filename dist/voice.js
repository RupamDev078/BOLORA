// Foreground wake listening always starts from an explicit consent button.
function startWake(){
 const Engine=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Engine){readyVoice(true);return}
 halt();
 const listener=new Engine();
 recognition=listener;
 listener.lang='en-IN';
 listener.continuous=true;
 listener.interimResults=false;
 dialog('<h2 class="listening">'+icon('wave')+' Listening for “Hey Bolora”</h2><p class="note">Keep this tab visible. Your browser’s speech service processes audio while this indicator is visible.</p>'+btn('close',T().stop,'primary'));
 listener.onresult=event=>{
   for(let index=event.resultIndex;index<event.results.length;index++){
     const transcript=event.results[index][0].transcript;
     if(/\bhey\s+bolora\b/i.test(transcript)){
       halt();
       listen();
       return;
     }
   }
 };
 listener.onerror=event=>{
   const reason=event.error;
   halt();
   editor('Wake listening stopped ('+reason+'). Type an update or try the sample.');
 };
 listener.onend=()=>{
   recognition=null;
   readyVoice(true);
 };
 try{listener.start()}catch{halt();editor('Wake listening unavailable. You can type or try the sample.')}
}
function wakeOptions(){
 readyVoice(true);
 if(window.SpeechRecognition||window.webkitSpeechRecognition){
   $('modal').querySelector('.note').textContent='Choose foreground listening to allow your browser’s speech service to listen for “Hey Bolora” while this tab is visible. You can stop at any time. Or try the simulation without a microphone.';
   $('modal').querySelector('.tabs').insertAdjacentHTML('afterbegin',btn('wake-live','Allow foreground listening','primary','mic'));
 }
}
function detectScript(text){
 const scripts=[
   [/\p{Script=Bengali}/u,'bn'],[/\p{Script=Tamil}/u,'ta'],[/\p{Script=Telugu}/u,'te'],
   [/[ぁ-んァ-ヴ]/u,'ja']
 ];
 const hits=scripts.filter(([pattern])=>pattern.test(text));
 return hits.length===1?hits[0][1]:null;
}

