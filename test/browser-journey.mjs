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
 await js("act('wake');act('wake-live')");await until("modal.dataset.phase==='waiting'");
 await js("hear('unrelated words')");assert.equal(await js("modal.dataset.phase"),'waiting');
 await js("hear('Hey Bolora')");await until("modal.dataset.phase==='listening'");
 await js("hear('Maa had snacks and all evening medications, I guess.');fakeMic.stop()");await until("!!document.querySelector('#draft')");
 await js("act('analyze');act('reply-text');document.querySelector('#draft').value='Yes, I checked she had it. Also, she must have dinner by 9 and all her medications properly.';act('analyze')");
 assert.deepEqual(await js('parts.map(p=>p.status)'),['Uncertain','Uncertain','Pending','Pending']);
 await js("act('reply-text');document.querySelector('#draft').value='I checked she took all her evening medications.';act('analyze')");
 assert.equal(await js("parts.filter(p=>p.status==='Confirmed').length"),1);
 await js("window.realStore=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('quota')};act('commit')");
 assert.equal(await js('db.entries.length'),0);
 await js("Storage.prototype.setItem=realStore;act('commit')");await until('db.entries.length===4');
 await js("go('Handover')");assert.ok(await js("hand.sections[1].value.includes('Uncertain')&&hand.sections[0].value.includes('Confirmed')&&hand.sections[2].value.includes('Pending')"));
 await js("run('wake');run('wake-live')");await until("modal.dataset.phase==='waiting'");await js("run('close')");await until("!engine.active");
 await js("run('voice');run('listen')");await until("modal.dataset.phase==='listening'");await js("fakeMic.onerror({error:'not-allowed'});fakeMic.onend?.()");await until("modal.dataset.phase==='permission denied' && !!document.querySelector('#draft')");
 await js("run('listen')");await until("modal.dataset.phase==='listening'");await js("fakeMic.onerror({error:'audio-capture'});fakeMic.onend?.()");await until("modal.innerText.includes('No microphone')");
 await js("const originalEngine=engine.Engine;engine.Engine=null;run('listen')");await until("modal.innerText.includes('does not provide speech recognition')");await js("engine.Engine=originalEngine;run('close')");
 await js("run('voice');run('listen')");await until("modal.dataset.phase==='listening'");await js("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden");await until("!engine.active && !modal.open");
 await js("run('voice');run('listen')");await until("modal.dataset.phase==='listening'");await js("run('logout')");await until("!engine.active && !!document.querySelector('#authform')");
 await js("act('authmode');accountName.value='Other';accountEmail.value='other@example.invalid';accountPass.value='fictional-pass';authform.requestSubmit()");await until("account?.name==='Other'");
 assert.equal(await js('db.entries.length'),0);
 await js("run('logout');accountEmail.value='tester@example.invalid';accountPass.value='fictional-pass';authform.requestSubmit()");await until("account?.name==='Tester'");
 assert.equal(await js('db.entries.length'),4);
 await js("run('reset');resetword.value='RESET';act('resetconfirm')");assert.equal(await js('db.patient'),'');
 await call('Emulation.setDeviceMetricsOverride',{width:360,height:780,deviceScaleFactor:1,mobile:true});await js("run('logout')");assert.ok(await js("document.documentElement.scrollWidth<=360"));
 assert.deepEqual(errors,[]);console.log('Browser journey passed: wake filter, activation, uncertainty, clarification, plans, save failure, handover, isolation, logout, reset, mobile sign-in.');
}finally{clearTimeout(timeout);browser.kill();server.close();await new Promise(r=>setTimeout(r,400));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{})}
