let account=null,makingAccount=false;
const sessionKey='bolora.tab';
const userKey=email=>'bolora.account.'+email;
const careKey=()=>'bolora.workspace.'+account.id;
function openWorkspace(user){
 const raw=localStorage.getItem('bolora.workspace.'+user.id);
 const workspace=raw?JSON.parse(raw):seed();
 if(!raw){
   workspace.active=user.name;
   workspace.caregivers=[{name:user.name,role:'Account owner'}];
   const lang=navigator.language.split('-')[0];
   workspace.lang=window.LANGS[lang]?lang:'en';workspace.voice=true;
 }
 db=workspace;account=user;
}
function restoreAccount(){
 try{const email=sessionStorage.getItem(sessionKey);if(email){const user=JSON.parse(localStorage.getItem(userKey(email)));if(user)openWorkspace(user)}}catch{account=null}
}
async function verifier(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:Uint8Array.from(salt),iterations:210000,hash:'SHA-256'},key,256);
 return Array.from(new Uint8Array(bytes)).join('.');
}
function signedOutScreen(){
 document.body.className='signedout';document.documentElement.lang='en';document.documentElement.dir='ltr';
 $('sidebar').replaceChildren();$('top').replaceChildren();
 $('main').innerHTML='<section class="welcome"><div class="welcome-story"><div class="brand"><b><img src="bolora-mark.svg" alt="" width="39" height="39"></b>Bolora</div><div><h1>Care should never lose its context.</h1><p>Speak a care update. Check the details together. Leave a clear handover.</p></div><img src="care-art.svg" alt=""></div><div class="welcome-form"><h2>'+(makingAccount?'Create your workspace':'Welcome back')+'</h2><p class="sub">'+(makingAccount?'Start with an empty care workspace on this device.':'Sign in to your local care workspace.')+'</p><form class="gridform" id="authform">'+(makingAccount?'<label>Your name<input id="accountName" autocomplete="name" required maxlength="80"></label>':'')+'<label>Email<input id="accountEmail" type="email" required maxlength="200" autocomplete="username"></label><label>Password<input type="password" required id="accountPass" '+(makingAccount?'minlength="8" autocomplete="new-password"':'autocomplete="current-password"')+'></label><p id="autherror" role="alert"></p><button class="primary">'+(makingAccount?'Create local account':'Sign in')+'</button></form>'+btn('authmode',makingAccount?'Already registered? Sign in':'Create a local account','link')+'<div class="note">Device-local prototype. Accounts and records stay in this browser. People with access to browser storage can read them. Use fictional information for demonstrations.</div></div></section>';
}
async function authenticate(form){
 const error=$('autherror'),button=form.querySelector('button');
 if(button.disabled)return;button.disabled=true;error.textContent='';
 try{
   const email=$('accountEmail').value.trim().toLowerCase(),password=$('accountPass').value;
   let user=JSON.parse(localStorage.getItem(userKey(email)));
   if(makingAccount){
     if(user)throw Error('This local account already exists. Sign in instead.');
     const name=$('accountName').value.trim();if(!name)throw Error('Enter your name.');
     const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)));
     user={id:crypto.randomUUID(),name,email,salt,hash:await verifier(password,salt)};
     localStorage.setItem(userKey(email),JSON.stringify(user));
   }else if(!user||await verifier(password,user.salt)!==user.hash)throw Error('Email or password does not match a local account.');
   sessionStorage.setItem(sessionKey,email);openWorkspace(user);makingAccount=false;page='Home';render();
 }catch(e){error.textContent=e.name==='Error'?e.message:'Could not open this workspace. Check browser storage and use HTTPS or localhost.'}
 finally{button.disabled=false}
}
function logOut(){
 leaveVoiceAccount();
 close();sessionStorage.removeItem(sessionKey);account=null;db=seed();draft='';parts=[];hand=null;page='Home';
 $('modal').replaceChildren();$('notice').replaceChildren();render();
}
function resetWorkspace(){
 if($('resetword').value!=='RESET'){toast('Type RESET to clear your care workspace.');return}
 leaveVoiceAccount();localStorage.removeItem(careKey());openWorkspace(account);close();hand=null;draft='';parts=[];page='Home';render();toast('Your local care workspace was cleared.');
}
function emptyHome(){
 return title('Welcome, '+account.name,'Your workspace is ready.')+'<section class="card emptycare"><img src="care-art.svg" alt=""><div><h2>Create a care profile</h2><p>Choose who you are caring for before recording your first update.</p>'+btn('profile','Create care profile','primary','team')+'</div></section>';
}
