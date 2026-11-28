const categories=['Medication','Meals & hydration','Observation','Sleep & rest','Appointment','Daily activity','Care note','Task'];
const today=()=>localDay(new Date());
function localDay(date){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')}
function seed(){
 const patient='Meera Sen', caregivers=[{name:'Ananya Sen',role:'Daughter'},{name:'Ravi Sen',role:'Son'},{name:'Mina Das',role:'Care attendant'}];
 const rows=[
 ['10:30','Mina Das','Daily activity','Morning walk in the garden','We walked together in the garden for ten minutes.','Reported'],
 ['09:15','Ananya Sen','Medication','Morning medication','I think Ma took her medicine, but I did not see her take it.','Uncertain'],
 ['09:00','Ravi Sen','Meals & hydration','Had breakfast and a glass of water','Ma ate porridge and drank a glass of water at breakfast.','Reported'],
 ['08:20','Mina Das','Sleep & rest','Rested well overnight','Meera said she slept well last night.','Reported'],
 ['08:10','Ananya Sen','Task','Refill the water bottle','Please refill the bedside water bottle.','Pending'],
 ['08:00','Ravi Sen','Task','Bring the appointment notebook','Set out the notebook for the next visit.','Pending']];
 return {patient,about:'Mother · 72 years',caregivers,active:'Ananya Sen',lang:'en',speech:'',voice:false,large:false,dark:false,motion:false,entries:rows.map(([time,who,cat,title,original,status],i)=>({id:'demo'+i,at:today()+'T'+time,patient,who,cat,title,original,status,shift:'Day'})),shift:'Day',demo:true};
}
function analyze(raw,lang,low=false){
 const pieces=raw.trim().split(/\s+(?:but|however)\s+|[।。]|\s+(?:কিন্তু|তবে|लेकिन|mais|لیکن|पण|ஆனால்|కానీ)\s+|けれど|でも|が、/i).map(s=>s.trim().replace(/,$/,'')).filter(Boolean);
 return pieces.map(title=>{
 const med=/medicin|medicat|tablet|pill|ওষুধ|दवा|دوا|औषध|médicament|薬|மருந்து|మందు/i.test(title);
 const meal=/breakfast|ate |meal|water|porridge|খাবার|নাশতা|নাস্তা|नाश्ता|ناشتہ|déjeuner|朝食|朝ごはん|உணவு|అల్పాహారం/i.test(title);
 const pending=/\b(please|need to|should|remember to|will|must)\b/i.test(title);
 const missingTime=med&&!pending&&!/\b(at|around|morning|afternoon|evening|night|noon|yesterday|today)\b|\d/i.test(title);
 const uncertain=low||missingTime||/think|not know|don.t know|unsure|uncertain|not sure|maybe|probably|might|not certain|নিশ্চিত|पता नहीं|यकीन नहीं|یقین نہیں|खात्री नाही|pas sûr|pas certain|わから|分から|தெரிய|తెలియ/i.test(title)||lang!=='en';
 return {title,original:raw,cat:med?'Medication':meal?'Meals & hydration':pending?'Task':/sleep|slept/i.test(title)?'Sleep & rest':/pain|felt|tired/i.test(title)?'Observation':'Care note',status:uncertain?'Uncertain':pending?'Pending':'Reported',reason:low?'Speech recognition confidence was low.':missingTime?'Medication time is missing. Record the time if known, or leave this uncertain.':uncertain?'Please verify the wording and details.':''};
 });
}
function polarity(s){if(!/breakfast/i.test(s))return 0;if(/skipped|missed|did not eat|didn.t (?:eat|have)|no breakfast/i.test(s))return -1;return /ate|had|finished/i.test(s)?1:0}
function insertEntry(state,e){
 const opposite=polarity(e.title);
 const conflicts=opposite && !['Pending','Uncertain'].includes(e.status)?state.entries.filter(other=>other.patient===e.patient&&other.at.slice(0,10)===e.at.slice(0,10)&&other.who!==e.who&&!['Pending','Uncertain'].includes(other.status)&&polarity(other.title)===-opposite):[];
 if(conflicts.length){for(const item of conflicts){item.status='Conflicting';item.related=[...new Set([...(item.related||[]),e.id])]}e.status='Conflicting';e.related=conflicts.map(x=>x.id)}
 state.entries.unshift(e);
}
if(typeof module!=='undefined')module.exports={analyze,seed,insertEntry,polarity};

