// Run explicitly with a Chrome executable. The server and browser profile are isolated.
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
if(!process.argv[2]) process.exit(0);
const profile=await mkdtemp(join(tmpdir(),'bolora-browser-'));
const server=createServer(async(req,res)=>{
 try{const path=req.url==='/'?'index.html':req.url.slice(1);
 if(!/^[\w.-]+$/.test(path))throw Error();
 const type=path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':path.endsWith('.svg')?'image/svg+xml':'text/javascript';
 res.setHeader('Content-Type',type+'; charset=utf-8');res.end(await readFile(new URL('../dist/'+path,import.meta.url)))}
 catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=spawn(process.argv[2],['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+profile,'--remote-debugging-pipe','about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
let seq=0,buffer='',session;
const waits=new Map(),errors=[];
browser.stdio[4].on('data',chunk=>{buffer+=chunk;let i;while((i=buffer.indexOf('\0'))>=0){const m=JSON.parse(buffer.slice(0,i));buffer=buffer.slice(i+1);
 if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description);
 if(waits.has(m.id)){waits.get(m.id)(m);waits.delete(m.id)}
}});
async function call(method,params={},sid=session){const id=++seq;const pending=new Promise(r=>waits.set(id,r));browser.stdio[3].write(JSON.stringify({id,method,params,sessionId:sid})+'\0');const m=await pending;if(m.error)throw Error(m.error.message);return m.result}
async function js(expression){const v=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(v.exceptionDetails)throw Error(v.exceptionDetails.exception?.description||v.exceptionDetails.text);return v.result.value}
async function until(expression){for(let i=0;i<80;i++){if(await js(expression))return;await new Promise(r=>setTimeout(r,75))}throw Error('Timed out: '+expression+' '+await js('document.body.innerText.slice(-500)'))}
const timeout=setTimeout(()=>{browser.kill();process.exitCode=1;console.error('Browser test timed out')},55000);
try{
 const {targetId}=await call('Target.createTarget',{url:'about:blank'});session=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId;
 await call('Runtime.enable');await call('Page.enable');
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`window.SpeechRecognition=class { start(){window.fakeMic=this;queueMicrotask(()=>this.onstart?.())}stop(){queueMicrotask(()=>this.onend?.())}abort(){this.stop()} }; window.hear=(text)=>{let r=[{transcript:text,confidence:.96}];r.isFinal=true;fakeMic.onresult({results:[r]})};window.act=a=>document.querySelector('[data-a="'+a+'"]').click();`});
 await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
 await until("!!document.querySelector('#authform')");
 await js("act('authmode');accountName.value='Tester';accountEmail.value='tester@example.invalid';accountPass.value='fictional-pass';authform.requestSubmit()");
 await until("!!window.document.querySelector('[data-a=profile]')");
 assert.equal(await js('db.patient'),'');
 await js("act('profile');pn.value='Test profile';pa.value='Fictional';profileform.querySelector('[type=checkbox]').checked=true;profileform.requestSubmit(); db.voice=false;save()");
 await js("act('wake-live')");await until("voiceSession?.listening");
 await js("hear('unrelated words')");assert.equal(await js("voiceSession.kind"),'wake');
 await js("hear('Hey Bolora')");await until("voicePanel.dataset.phase==='listening' && voiceSession.kind==='conversation'");
 assert.equal(await js('modal.open'),false);
 await js("hear('Hey Bolora');fakeMic.stop()");await until("voicePanel.dataset.phase==='error'");assert.equal(await js('voiceSession.ctx.parts.length'),0);
 await js("act('listen')");await until("voicePanel.dataset.phase==='listening'");
 await js("hear('She has taken the morning medicines on time and completed her breakfast.');fakeMic.stop()");await until("voiceSession.ctx.questionKey==='medicine' && voicePanel.dataset.phase==='listening'");
 await js("hear('Yes, she took two medicines, Paracetamol and Pan D.');fakeMic.stop()");await until("voiceSession.ctx.stage==='handover' && voicePanel.dataset.phase==='listening'");
 await js("window.realStore=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('quota')};hear('Yes, she must complete her lunch on time and take suitable medicines.');fakeMic.stop()");
 await until("voicePanel.dataset.phase==='error'");assert.equal(await js('db.entries.length'),0);
 await js("Storage.prototype.setItem=realStore;act('commit')");await until("voiceSession?.kind==='wake' && voiceSession.listening");
 const recordCount=await js('db.entries.length');assert.ok(recordCount>=3);
 assert.ok(await js("db.entries.some(p=>p.status==='Reported'&&p.title.includes('Pan D')) && db.entries.some(p=>p.status==='Pending'&&p.original.includes('suitable medicines'))"));
 assert.equal(await js('page'),'Home');
 for(const name of ['Care timeline','SenseCheck','Care circle','Settings']){await js('go('+JSON.stringify(name)+')');assert.ok(await js('document.querySelector(\'#main\').innerText.trim().length>10'))}
 await js("go('Handover')");assert.ok(await js("hand.sections[0].value.includes('Pan D')&&hand.sections[2].value.includes('suitable medicines')"));
 await js("go('Home')");await until("voiceSession?.listening");
 for(let n=0;n<4;n++){await js("fakeMic.stop()");if(n<3){await until("voiceSession?.listening")}else await until("wakePaused")}
 assert.equal(await js("engine.active"),false);
 await js("act('wake-live')");await until("voiceSession.listening");await js("act('wake-off')");await until("!engine.active");
 await js("act('voice')");await until("voicePanel.dataset.phase==='listening'");await js("fakeMic.onerror({error:'not-allowed'});fakeMic.onend?.()");await until("voicePanel.innerText.includes('permission denied')");
 await js("act('listen')");await until("voicePanel.dataset.phase==='listening'");await js("fakeMic.onerror({error:'audio-capture'});fakeMic.onend?.()");await until("voicePanel.innerText.includes('No microphone')");
 await js("const originalEngine=engine.Engine;engine.Engine=null;act('listen')");await until("voicePanel.innerText.includes('unavailable in this browser')");await js("engine.Engine=originalEngine;act('voice-exit')");
 await js("act('voice')");await until("voicePanel.dataset.phase==='listening'");await js("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden");await until("!engine.active && !modal.open");
 await call('Emulation.setDeviceMetricsOverride',{width:360,height:780,deviceScaleFactor:1,mobile:true});
 await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await js("act('voice')");await until("voicePanel.dataset.phase==='listening'");
 assert.ok(await js("document.documentElement.scrollWidth<=360 && getComputedStyle(voicePanel.querySelector('.panel-wave-line')).animationName==='none'"));
 await js("act('voice-exit');db.voice=true;Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{cancel(){},speak(u){window.testUtterance=u;u.onstart?.()}}});act('voice')");
 await until("voicePanel.dataset.phase==='listening'");await js("hear('She completed her morning routine.');fakeMic.stop()");await until("voicePanel.dataset.phase==='speaking'");
 assert.ok(await js("!engine.active&&!modal.open && page==='Home'"));
 await js("testUtterance.onend()");await until("voicePanel.dataset.phase==='listening'");await js("act('voice-exit');db.voice=false");
 await js("act('type');document.querySelector('#draft').value='She completed her morning routine.';act('send-turn')");await until("voiceSession.ctx.stage==='handover'");await js("act('no-message')");await until("db.entries.length>"+recordCount);await until("!!document.querySelector('[data-a=voice]')");
 await js("act('voice')");await until("voicePanel.dataset.phase==='listening'");await js("run('logout')");await until("!engine.active && !!document.querySelector('#authform')");
 await js("act('authmode');accountName.value='Other';accountEmail.value='other@example.invalid';accountPass.value='fictional-pass';authform.requestSubmit()");await until("account?.name==='Other'");
 assert.equal(await js('db.entries.length'),0);
 await js("run('logout');accountEmail.value='tester@example.invalid';accountPass.value='fictional-pass';authform.requestSubmit()");await until("account?.name==='Tester'");
 assert.equal(await js('db.entries.length'),recordCount+1);
 await js("run('reset');resetword.value='RESET';act('resetconfirm')");assert.equal(await js('db.patient'),'');
 await call('Emulation.setDeviceMetricsOverride',{width:360,height:780,deviceScaleFactor:1,mobile:true});await js("run('logout')");assert.ok(await js("document.documentElement.scrollWidth<=360"));
 assert.deepEqual(errors,[]);console.log('Browser journey passed: wake filter, activation, uncertainty, clarification, plans, save failure, handover, isolation, logout, reset, mobile sign-in.');
}finally{clearTimeout(timeout);browser.kill();server.close();await new Promise(r=>setTimeout(r,400));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{})}
