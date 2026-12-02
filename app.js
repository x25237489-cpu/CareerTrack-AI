import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import {SUPABASE_URL,SUPABASE_PUBLIC_KEY} from './config.js';
import {renderDocumentPreview,safeFileStem,makeWordBlob,makePdfBlob} from './documents.js';
const $=id=>document.getElementById(id);
const statuses=['Saved','Applied','Acknowledged','Assessment','Interview','Final interview','Offer','Rejected','Withdrawn'];
const form=$('record'), fields=['company','role','sector','status','applied_on','deadline','location','sponsorship','next_action','notes'];
let db, user=null, records=[], editing=null, generation=0, packages=[], selectedPackage=null, packageGeneration=0;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Dublin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function el(tag,text,cls){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;}
function msg(id,value){$(id).textContent=value;}
function options(target,values){for(const v of values){const o=el('option',v);o.value=v;target.append(o);}}
options($('filter'),['All statuses',...statuses]);options(form.elements.status,statuses);
function render(){
 const active=records.filter(r=>!['Rejected','Withdrawn','Offer','Saved'].includes(r.status));
 const upcoming=active.filter(r=>r.deadline).sort((a,b)=>a.deadline.localeCompare(b.deadline));
 $('stats').replaceChildren(...[['Total records',records.length],['Active applications',active.length],['Assessment / interview',active.filter(r=>['Assessment','Interview','Final interview'].includes(r.status)).length],['Offers',records.filter(r=>r.status==='Offer').length]].map(([k,v])=>{const n=el('div','','stat');n.append(el('small',k),el('strong',v));return n;}));
 $('actions').replaceChildren(...(upcoming.length?upcoming.slice(0,6).map(r=>el('div',r.company+' · '+(r.next_action||r.status)+' · '+r.deadline+(r.deadline<today()?' · Overdue':''),'action')):[el('p','No dated actions. Add a deadline to an application.','muted')]));
 const q=$('search').value.toLowerCase(), s=$('filter').value;
 const visible=records.filter(r=>(s==='All statuses'||r.status===s)&&[r.company,r.role,r.sector].join(' ').toLowerCase().includes(q));
 $('rows').replaceChildren(...visible.map(r=>{const tr=el('tr',''),first=el('td','');first.append(el('strong',r.company),el('small',r.role+' · '+(r.sector||'Uncategorised')));const status=el('td','');status.append(el('span',r.status,'pill'));const end=el('td',''),b=el('button','Edit');b.onclick=()=>openEditor(r);end.append(b);tr.append(first,status,el('td',r.deadline||'—'),el('td',r.next_action||'—'),end);return tr;}));
 if(!visible.length){const tr=el('tr',''),td=el('td','No matching applications.');td.colSpan=5;tr.append(td);$('rows').append(tr);}
}
async function load(){const version=++generation,uid=user?.id;if(!uid)return;const {data,error}=await db.from('applications').select('*').order('updated_at',{ascending:false});if(version!==generation||user?.id!==uid)return;if(error){msg('message',error.message);return;}records=data;render();}
function openEditor(r=null,importText=''){editing=r?.id||null;form.reset();for(const f of fields)form.elements[f].value=r?.[f]??(f==='status'?'Applied':f==='sponsorship'?'Unknown':'');$('remove').hidden=!r;msg('editorTitle',r?'Edit application':'New application');msg('editmsg','');msg('review',importText?'Review the pasted message below, enter the relevant details and remove anything sensitive before saving.':'');if(importText)form.elements.notes.value=importText;$('history').replaceChildren();$('editor').showModal();if(r)db.from('application_history').select('event,recorded_at,before_data,after_data').eq('application_id',r.id).order('recorded_at',{ascending:false}).limit(30).then(({data,error})=>{if(editing!==r.id||!$('editor').open)return;$('history').replaceChildren(el('h3','Recent history'),...(error?[el('p',error.message)]:data.map(h=>el('p',new Date(h.recorded_at).toLocaleString('en-IE')+' · '+h.event+' · '+(h.before_data?.status||'—')+' → '+(h.after_data?.status||'—')))));});}
$('search').oninput=render;$('filter').onchange=render;$('add').onclick=()=>openEditor();$('cancel').onclick=()=>$('editor').close();$('import').onclick=()=>{if($('mail').value.trim())openEditor(null,$('mail').value.trim());};
form.onsubmit=async e=>{e.preventDefault();if(!user)return;const btn=form.querySelector('button.primary');btn.disabled=true;try{const payload=Object.fromEntries(fields.map(f=>[f,form.elements[f].value.trim()]));for(const f of ['deadline','applied_on'])if(!payload[f])payload[f]=null;const result=editing?await db.from('applications').update(payload).eq('id',editing):await db.from('applications').insert(payload);if(result.error){msg('editmsg',result.error.code==='23505'?'A matching company and role already exists. Edit that record instead.':result.error.message);return;}$('editor').close();$('mail').value='';await load();}finally{btn.disabled=false;}};
$('remove').onclick=async()=>{if(!editing||!confirm('Remove this application from the dashboard? Its audit history is retained.'))return;const {error}=await db.from('applications').delete().eq('id',editing);if(error){msg('editmsg',error.message);return;}$('editor').close();await load();};
$('export').onclick=()=>{const quote=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};const csv=[fields.join(','),...records.map(r=>fields.map(f=>quote(r[f])).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='careertrack.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
function renderPackages(){
 const pending=packages.filter(p=>p.status==='pending_review').length;
 msg('packageCount',`${pending} awaiting review`);
 $('packages').replaceChildren(...packages.map(p=>{const row=el('div','','package-row'),info=el('div',''),button=el('button','Review package');info.append(el('strong',`${p.company} — ${p.title}`),el('small',`${p.location||'Location not stated'} · ${p.status.replaceAll('_',' ')}`));button.type='button';button.onclick=()=>openPackage(p);row.append(info,button);return row;}));
 if(!packages.length)$('packages').append(el('p','No application packages yet. New drafts will appear here after the private worker is connected.','muted'));
}
async function loadPackages(){
 const version=++packageGeneration,uid=user?.id;if(!uid)return;
 const {data,error}=await db.from('careeragent_packages').select('*').order('created_at',{ascending:false}).limit(50);
 if(version!==packageGeneration||user?.id!==uid)return;
 if(error){msg('packagemsg',`Approval centre unavailable: ${error.message}`);return;}
 packages=data||[];msg('packagemsg','');renderPackages();
}
function openPackage(p){
 selectedPackage=p;msg('packageTitle',`${p.company} — ${p.title}`);msg('packageMeta',`${p.location||'Location not stated'} · ${p.start_date} · ${p.status.replaceAll('_',' ')}`);
 for(const [id,value] of [['packageReview',p.review_text],['packageDescription',p.job_description]])msg(id,value||'Not supplied.');
 renderDocumentPreview($('packageCv'),p.cv_draft||'Not supplied.');renderDocumentPreview($('packageLetter'),p.cover_letter||'Not supplied.');
 const link=$('packageJobLink');try{const url=new URL(p.job_url);if(url.protocol!=='https:')throw Error();link.href=url.href;link.hidden=false;}catch{link.removeAttribute('href');link.hidden=true;}
 $('approvePackage').hidden=p.status!=='pending_review';$('rejectPackage').hidden=p.status!=='pending_review';msg('packageDecisionMsg','');$('packageDialog').showModal();
}
const libraryPromises=new Map();
function loadLibrary(name,path,integrity){
 if(!libraryPromises.has(name))libraryPromises.set(name,new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=path;script.integrity=integrity;script.crossOrigin='anonymous';script.onload=resolve;script.onerror=()=>reject(new Error('Document converter could not load. Try again online.'));document.head.append(script);
 }).catch(error=>{libraryPromises.delete(name);throw error;}));
 return libraryPromises.get(name);
}
function saveBlob(blob,filename){const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function downloadPackage(kind,format,button){
 const p=selectedPackage;if(!user||!p||!$('packageDialog').open)return;
 button.disabled=true;msg('packageDecisionMsg',`Creating ${format.toUpperCase()}…`);
 try{
  const value=kind==='cv'?p.cv_draft:p.cover_letter;
  if(!value?.trim())throw new Error('This draft is empty.');
  let blob;
  if(format==='docx'){
   await loadLibrary('docx','https://cdn.jsdelivr.net/npm/docx@9.16.2/dist/index.iife.js','sha256-EoCyALc4TIg6ZOUk7JKBwJ6S0+ABbUWdH1iiwwti7Ao=');
   blob=await makeWordBlob(value,window.docx);
  }else{
   await loadLibrary('jspdf','https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js','sha256-5lUfzcMvCdaFOyxRJtGNAdlEfg2mGKQaEevu4PbCDVQ=');
   const response=await fetch('https://raw.githubusercontent.com/google/fonts/main/ofl/lato/Lato-Regular.ttf');
   if(!response.ok)throw new Error('PDF font could not load.');
   const font=await response.arrayBuffer();
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',font)),b=>b.toString(16).padStart(2,'0')).join('');
   if(hash!=='d636e4683231f931eda222d588e944d082bfd3bdba02f928bee461c0f185b251')throw new Error('PDF font verification failed.');
   blob=makePdfBlob(value,window.jspdf.jsPDF,font);
  }
  saveBlob(blob,`${safeFileStem(p,kind)}.${format}`);
  msg('packageDecisionMsg',`${kind==='cv'?'CV':'Cover letter'} ${format.toUpperCase()} downloaded. This is still a draft.`);
 }catch(error){msg('packageDecisionMsg',`Download failed: ${error.message}`);}finally{button.disabled=false;}
}
for(const [id,kind,format] of [['cvWord','cv','docx'],['cvPdf','cv','pdf'],['letterWord','letter','docx'],['letterPdf','letter','pdf']])$(id).onclick=()=>downloadPackage(kind,format,$(id));
async function decidePackage(decision){
 const p=selectedPackage;if(!user||!p||p.status!=='pending_review')return;
 $('approvePackage').disabled=true;$('rejectPackage').disabled=true;msg('packageDecisionMsg','Recording your decision…');
 try{
  const {error}=await db.rpc('careeragent_decide_package',{p_package_id:p.id,p_expected_hash:p.payload_hash,p_decision:decision});
  if(error){msg('packageDecisionMsg',error.message);return;}
  $('packageDialog').close();selectedPackage=null;await loadPackages();
 }finally{$('approvePackage').disabled=false;$('rejectPackage').disabled=false;}
}
$('approvePackage').onclick=()=>decidePackage('approved');$('rejectPackage').onclick=()=>decidePackage('rejected');$('closePackage').onclick=()=>$('packageDialog').close();
function session(s){const previous=user?.id;user=s?.user||null;if(previous!==user?.id){generation++;packageGeneration++;records=[];packages=[];selectedPackage=null;render();renderPackages();$('mail').value='';form.reset();$('history').replaceChildren();if($('editor').open)$('editor').close();if($('packageDialog').open)$('packageDialog').close();}$('login').hidden=!!user;$('workspace').hidden=!user;$('logout').hidden=!user;if(user)setTimeout(()=>{load();loadPackages();},0);}
if(!SUPABASE_URL||!SUPABASE_PUBLIC_KEY){msg('loginmsg','Database setup required. See SETUP.md in the repository.');$('signin').querySelector('button').disabled=true;}else{db=createClient(SUPABASE_URL,SUPABASE_PUBLIC_KEY,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}});db.auth.onAuthStateChange((_event,s)=>session(s));$('signin').onsubmit=async e=>{e.preventDefault();const btn=$('signin').querySelector('button');btn.disabled=true;try{const {error}=await db.auth.signInWithPassword({email:$('email').value,password:$('password').value});$('password').value='';msg('loginmsg',error?error.message:'');}finally{btn.disabled=false;}};$('logout').onclick=async()=>{const {error}=await db.auth.signOut();if(error)msg('message',error.message);};}

