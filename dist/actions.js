function handBody(){
 const items=current().filter(e=>e.at.startsWith(today())&&e.shift===db.shift);
 const groups=[['What happened',e=>['Confirmed','Reported','Completed'].includes(e.status)&&e.intent!=='handover note'],['What remains uncertain',e=>['Conflicting','Uncertain'].includes(e.status)],['What needs attention',e=>['Pending','Conflicting','Uncertain'].includes(e.status)||e.intent==='handover note'],['Important observations',e=>e.cat==='Observation']];
 return groups.map(([title,test])=>({title,value:items.filter(test).map(e=>e.title+' ['+e.status+(e.status==='Pending'&&e.intent?' · '+e.intent:'')+'] — '+e.who+', '+time(e)).join('\n')||'No entries for this shift.'}));
}
function handover(){
 if(!hand)hand={sections:handBody(),confirmed:false};
 return title(T().handover,'Review the current shift before sharing with another caregiver.')+'<div class="filters"><label>Current shift<select id="shift">'+['Day','Night'].map(x=>opt(x,db.shift)).join('')+'</select></label></div><div class="card"><div class="sectionhead"><h2>'+esc(db.patient)+'</h2>'+badge(hand.confirmed?'Confirmed':'Draft')+'</div><small>'+esc(today())+' · '+esc(db.shift)+' shift · Prepared by '+esc(db.active)+'</small><div class="gridform">'+hand.sections.map((s,i)=>'<label>'+esc(s.title)+'<textarea data-hand="'+i+'">'+esc(s.value)+'</textarea></label>').join('')+'</div><div class="tabs">'+(hand.confirmed?btn('copy','Copy handover','primary')+btn('share','Share handover'):btn('confirmhand','Confirm reviewed handover','primary','check'))+'</div></div>'
}
function handText(){return [db.patient+' · '+db.shift+' shift · '+today(),...hand.sections.map(s=>s.title+'\n'+s.value)].join('\n\n')}
function profile(setup){dialog('<h2>'+(setup?'Welcome to Bolora':'Patient profile')+'</h2><p>Care information that stays with the patient.</p><form id="profileform" class="gridform"><label>'+esc(T().language)+'<select id="plang">'+languages(db.lang)+'</select></label>'+field('pn','Patient name',setup?'':db.patient)+field('pa','Profile details',setup?'':db.about)+(setup?field('cn','Your name')+field('cr','Caregiver role'):'')+'<small>Speak or type updates. Microphone access is optional. Profiles on this browser can see this care record.</small><label class="check"><input type="checkbox" required>I have permission to record this care information.</label><div class="tabs"><button class="primary">Save profile</button>'+cancel()+'</div></form>')}
function editEntry(e){dialog('<h2>'+esc(e.status==='Conflicting'?'Review conflicting reports':'Review care entry')+'</h2><div class="note">'+esc(e.who)+' · '+esc(e.at.replace('T',' '))+'\n'+esc(e.original)+'</div>'+(e.related||[]).map(id=>{let o=db.entries.find(x=>x.id===id);return o?'<div class="note">'+esc(o.who)+' · '+esc(o.at.replace('T',' '))+'\n'+esc(o.original)+'</div>':''}).join('')+'<form id="resolveform" data-id="'+esc(e.id)+'" class="gridform"><label>Reviewed summary<textarea required id="revised">'+esc(e.title)+'</textarea></label><label>Clarification from '+esc(db.active)+'<input required id="clarify"></label><label>Review outcome<select id="outcome">'+['Uncertain','Confirmed','Reported','Pending'].map(v=>opt(v,e.status)).join('')+'</select></label><div class="tabs"><button class="primary">Save review</button>'+cancel()+'</div></form>')}
function switcher(){dialog('<h2>Current caregiver</h2><div class="gridform">'+db.caregivers.map((c,i)=>btn('choose:'+i,c.name+' · '+c.role,c.name===db.active?'primary':'')).join('')+cancel()+'</div>')}
function run(action){
 if(action==='authmode'){makingAccount=!makingAccount;render();return}
 if(!account)return;
 if(action==='logout'){logOut();return}
 if(action==='reset'){dialog('<h2>Clear this workspace?</h2><p>This removes care profiles, entries and preferences for your local account.</p><label>Type RESET<input id="resetword"></label>'+btn('resetconfirm','Clear workspace')+cancel());return}
 if(action==='resetconfirm'){resetWorkspace();return}
 if(['voice','wake','type','prepare'].includes(action)&&!db.patient){profile(false);return}
 if(voiceAction(action))return;
 const [a,id]=action.split(':');let e=db.entries.find(x=>x.id===id);
 switch(a){
 case 'nav':go(id);break;
 case 'more':dialog('<h2>Workspace</h2><div class="gridform">'+routes.map(nav).join('')+cancel()+'</div>');break;
 case 'close':close();break;
 case 'prepare':hand=null;go('Handover');break;
 case 'switch':switcher();break;
 case 'choose':db.active=db.caregivers[Number(id)].name;hand=null;save();close();render();break;
 case 'profile':profile(false);break;
 case 'setup':profile(true);break;
 case 'add':dialog('<h2>Add caregiver</h2><form id="addform" class="gridform">'+field('cn','Caregiver name')+'<label>Role<select id="cr">'+['Family caregiver','Daughter','Son','Care attendant','Other'].map(v=>opt(v)).join('')+'</select></label><div class="tabs"><button class="primary">Add caregiver</button>'+cancel()+'</div></form>');break;
 case 'edit':editEntry(e);break;
 case 'task':dialog('<h2>Confirm task completion</h2><p class="note">'+esc(e.title)+'</p><p>Did you verify that this task was completed?</p><div class="tabs">'+btn('complete:'+id,'Yes, completed','primary')+cancel()+'</div>');break;
 case 'complete':e.status='Completed';e.resolution=db.active+' confirmed completion at '+now();save();hand=null;close();render();break;
 case 'confirmhand':hand.confirmed=true;render();toast('Handover reviewed and ready to share.');break;
 case 'copy':case 'share':if(!hand?.confirmed)return;shareHand(a);break;
 }}
async function shareHand(a){const text=handText();try{if(a==='share'&&navigator.share){await navigator.share({title:'Bolora care handover',text});return}if(navigator.clipboard){await navigator.clipboard.writeText(text);toast('Reviewed handover copied.');return}}catch(err){if(err.name==='AbortError')return}
 dialog('<h2>Copy reviewed handover</h2><label>Select and copy this text<textarea readonly id="manualcopy">'+esc(text)+'</textarea></label>'+cancel());$('manualcopy').select()}
document.addEventListener('click',ev=>{let b=ev.target.closest('[data-a]');if(b)run(b.dataset.a)});
document.addEventListener('input',ev=>{if(ev.target.id==='draft'&&voiceSession)voiceSession.typed=ev.target.value;if(ev.target.id==='search')filter();if(ev.target.dataset.hand!==undefined){hand.sections[Number(ev.target.dataset.hand)].value=ev.target.value;if(hand.confirmed){hand.confirmed=false;const card=ev.target.closest('.card');card.querySelector('.badge').textContent='Draft';card.querySelector('.tabs').innerHTML=btn('confirmhand','Confirm reviewed handover','primary','check')}}});
document.addEventListener('change',ev=>{let el=ev.target;
 if(['date','who','cat','status'].includes(el.id)){filter();return}
 if(['lang','toplang'].includes(el.id))db.lang=el.value;
 else if(el.id==='speech')db.speech=el.value;
 else if(el.id==='shift'){db.shift=el.value;hand=null}
 else if(['voice','large','motion','dark'].includes(el.id))db[el.id]=el.checked;
 else return;
 save();render()});
document.addEventListener('submit',ev=>{ev.preventDefault();let form=ev.target;
 if(form.id==='authform'){authenticate(form);return}if(!account)return;
 if(form.id==='profileform'){let pn=$('pn').value.trim(),pa=$('pa').value.trim();if(!pn||!pa)return;
 if($('cn')){let name=$('cn').value.trim(),role=$('cr').value.trim();if(!name||!role)return;if(db.demo&&pn===db.patient){toast('Choose a name distinct from the demo patient.');return}db.caregivers=[{name,role}];db.active=name;db.demo=false}
 else for(const e of current())e.patient=pn;
 db.patient=pn;db.about=pa;db.lang=$('plang').value}
 else if(form.id==='addform'){let name=$('cn').value.trim();if(!name||db.caregivers.some(c=>c.name===name)){toast('Choose a distinct caregiver name.');return}db.caregivers.push({name,role:$('cr').value})}
 else if(form.id==='resolveform'){let e=db.entries.find(x=>x.id===form.dataset.id),msg=$('clarify').value.trim(),title=$('revised').value.trim();if(!msg||!title)return;e.history=[...(e.history||[]),{at:new Date().toISOString(),text:db.active+' corrected '+e.title+' → '+title+' · '+msg,language:db.lang}];e.title=title;e.resolution=db.active+' · '+now()+' · '+msg;e.status=$('outcome').value;e.reason=''}
 else return;
 if(!save())return;hand=null;close();render();toast('Changes saved.')});
$('modal').addEventListener('close',()=>{if(!$('modal').open)mountVoice()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){endVoice();paintPanel()}else mountVoice()});
window.addEventListener('pagehide',halt);
function route(){const n=Number(location.hash.slice(1));page=routes[n]||'Home';close();render()}
window.addEventListener('hashchange',route);route();


