/* Doctor's Academy portal — live version (Firebase Auth + Cloud Firestore) */
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth,initializeAuth,inMemoryPersistence,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,sendEmailVerification,sendPasswordResetEmail,updatePassword,reauthenticateWithCredential,EmailAuthProvider} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {tablePDF,tableDOCX,idCardsPDF,reportCardPDF,jpeg} from './docs.js';
import {getFirestore,doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,collection,query,where,writeBatch,deleteField} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

/* ================= Firebase project ================= */
const firebaseConfig={
  apiKey:"AIzaSyBvWkVt1qeO2ojsv0fJzanm45UFPPST4m0",
  authDomain:"doctor-s-academy.firebaseapp.com",
  projectId:"doctor-s-academy",
  storageBucket:"doctor-s-academy.firebasestorage.app",
  messagingSenderId:"820203406569",
  appId:"1:820203406569:web:43afbd606afe5b70821c78"
};
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
let app2=null,auth2=null;
async function makeAccount(email,pass){ // creates a login for someone else without signing the principal out
  if(!app2){app2=initializeApp(firebaseConfig,'creator');auth2=initializeAuth(app2,{persistence:inMemoryPersistence})}
  const c=await createUserWithEmailAndPassword(auth2,email,pass);await signOut(auth2);return c.user.uid}

/* ================= helpers ================= */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>doc(collection(db,'_')).id;
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>iso(new Date());
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d||1)};
const fd=s=>s?parse(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'—';
const fm=s=>parse(s+'-01').toLocaleDateString('en-GB',{month:'long',year:'numeric'});
const rs=n=>'Rs '+Number(n||0).toLocaleString('en-PK');
const pc=(a,b)=>b?Math.round(a/b*100):0;
const MAXFILE=600*1024,MAXLOGO=300*1024;
const FIELDS=[['name','Student name','text',1],['father','Father’s name','text',1],['cnic','B-Form / CNIC number','text',1],['dob','Date of birth','date',0],['gender','Gender','select',0,['Male','Female']],
 ['phone','Student’s own cell number','tel',0],['fatherPhone','Father’s cell number','tel',1],['motherPhone','Mother’s cell number','tel',1],['guardian','Guardian name (if not father)','text',0],['guardianRel','Guardian relation','text',0],['guardianPhone','Guardian cell number','tel',0],
 ['parentEmail','Parent’s email (for absence and result emails)','email',0],['address','Home address','text',0],['cls','Class applying for','class',1],['email','Email (used to sign in)','email',1]];
const FL=Object.fromEntries(FIELDS.map(f=>[f[0],f[1]]));
const cnicOk=s=>/^\d{5}-?\d{7}-?\d$/.test(String(s).trim());
const phoneOk=s=>!s||/^(\+92|0)3\d{2}-?\d{7}$/.test(String(s).replace(/\s/g,''));
const PERMS=[['students','Students, approvals and change requests'],['fees','Fees and challans'],['marks','Results (all subjects)'],['attendance','Attendance (all subjects)'],['notes','Notes'],['notices','Notices'],['events','Moments (events, photos and videos)']];
const DEFAULTS={name:"Doctor's Academy",tagline:'Disseminating knowledge',fee:6000,logo:null,classes:['1st Year','2nd Year'],subjects:[{id:'phy',name:'Physics'},{id:'che',name:'Chemistry'},{id:'bio',name:'Biology'},{id:'mat',name:'Mathematics'},{id:'eng',name:'English'}]};
function errMsg(e){const c=e?.code||'';return({
 'auth/invalid-credential':'Email or password is not correct.','auth/wrong-password':'Email or password is not correct.','auth/user-not-found':'Email or password is not correct.',
 'auth/email-already-in-use':'An account with this email already exists.','auth/invalid-email':'This email address does not look right.','auth/weak-password':'Password must be at least 6 characters.',
 'auth/too-many-requests':'Too many tries. Please wait a few minutes and try again.','auth/network-request-failed':'No internet connection. Please check and try again.',
 'auth/requires-recent-login':'For safety, sign out and sign in again, then retry.','auth/unauthorized-domain':'This website address is not yet allowed in Firebase (Authentication → Settings → Authorized domains).',
 'permission-denied':'You do not have permission to do that.','unavailable':'No internet connection. Please try again.'}[c])||('Something went wrong'+(c?' ('+c+')':'')+'. Please try again.')}

/* ================= state ================= */
let D={settings:{...DEFAULTS},classes:DEFAULTS.classes,subjects:DEFAULTS.subjects,users:[],tests:[],marks:{},attendance:[],fees:[],notes:[],notices:[],requests:[]};
let me=null,view='home',role='student',flt={},chartData={},drawn={},loginErr='',mode='login',animate=true,needSetup=false,handling=false,busyN=0;

/* ================= access ================= */
const isAdmin=()=>me&&(me.role==='principal'||me.role==='staff');
const isP=()=>me?.role==='principal';
const hasPerm=p=>isP()||(me?.role==='staff'&&(me.perms||[]).includes(p));
const myAssign=()=>me?.role==='teacher'?(me.assign||[]):[];
const mySubs=()=>[...new Set(myAssign().map(a=>a.s))].filter(s=>D.subjects.some(x=>x.id===s));
const can=(sid,area='marks')=>me.role==='teacher'?mySubs().includes(sid):hasPerm(area);
const canTC=(sid,c)=>me.role!=='teacher'||myAssign().some(a=>a.s===sid&&a.c===c);

/* ================= Firestore I/O ================= */
const rows=(c,...w)=>getDocs(w.length?query(collection(db,c),...w):collection(db,c)).then(r=>r.docs.map(d=>({id:d.id,...d.data()})));
function busy(on){busyN+=on?1:-1;let b=$('#busybar');if(busyN>0&&!b){b=document.createElement('div');b.id='busybar';b.className='busy';document.body.append(b)}if(busyN<=0){busyN=0;b?.remove()}}
async function run(fn,ok){busy(true);try{await fn();if(ok)toast(ok);return true}catch(e){console.error(e);toast(errMsg(e));return false}finally{busy(false)}}
function applySettings(s){D.settings={...DEFAULTS,...s};D.classes=D.settings.classes||DEFAULTS.classes;D.subjects=D.settings.subjects||DEFAULTS.subjects}
async function loadAll(){
  D.users=[me];D.tests=[];D.marks={};D.attendance=[];D.fees=[];D.notes=[];D.notices=[];D.requests=[];D.events=[];D.series=[];D.plans=[];
  const s=await getDoc(doc(db,'settings','main'));if(s.exists())applySettings(s.data());
  if(me.role==='student'&&me.status!=='active'){D.requests=await rows('requests',where('userId','==',me.id));return}
  const J=[],addMarks=x=>x.forEach(m=>{(D.marks[m.testId]??={})[m.sid]=m.v});let roster=[];
  J.push(rows('series').then(x=>D.series=x),(me.role==='student'?rows('plans',where('cls','==',me.cls)):rows('plans')).then(x=>D.plans=x),rows('events').then(x=>D.events=x),rows('tests').then(x=>D.tests=x),rows('notices').then(x=>D.notices=x),rows('notes').then(x=>D.notes=x));
  if(me.role==='student'){
    J.push(rows('marks',where('sid','==',me.id)).then(addMarks));
    J.push(rows('att',where('sid','==',me.id)).then(x=>D.attendance=x.map(a=>({id:a.sessionId,subjectId:a.subjectId,cls:a.cls,date:a.date,lecture:a.lecture,records:{[me.id]:a.v}}))));
    J.push(rows('fees',where('studentId','==',me.id)).then(x=>D.fees=x));
    J.push(rows('requests',where('userId','==',me.id)).then(x=>D.requests=x));
  }else{
    J.push(rows('roster').then(x=>roster=x));
    if(me.role==='teacher'){D.attendance=[];(me.assign||[]).map(a=>a.s).filter((s,i,A)=>A.indexOf(s)===i).forEach(s=>{J.push(rows('marks',where('subjectId','==',s)).then(addMarks));J.push(rows('attendance',where('subjectId','==',s)).then(x=>D.attendance.push(...x)))})}
    else{
      if(isP())J.push(rows('users').then(x=>D.users=x));else if(hasPerm('students'))J.push(rows('users',where('role','==','student')).then(x=>D.users=[me,...x]));
      if(hasPerm('marks'))J.push(rows('marks').then(addMarks));
      if(hasPerm('attendance'))J.push(rows('attendance').then(x=>D.attendance=x));
      if(hasPerm('fees'))J.push(rows('fees').then(x=>D.fees=x));
      if(hasPerm('students'))J.push(rows('requests').then(x=>D.requests=x));
    }
  }
  await Promise.all(J);
  roster.forEach(r=>{if(!D.users.some(u=>u.id===r.id))D.users.push({...r,role:'student'})});
  const m=D.users.find(u=>u.id===me.id);if(m&&m!==me)Object.assign(me,m);
}
const photoCache={},pending={};
async function getPhoto(id){if(id in photoCache)return photoCache[id];try{const s=await getDoc(doc(db,'photos',id));photoCache[id]=s.exists()?s.data().data:null}catch(e){photoCache[id]=null}return photoCache[id]}
const photoBox=(id,src,edit,label)=>`<div class="pp" id="${id}prev">${src?`<img src="${esc(src)}" alt="Student photo">`:'<span>Photo</span>'}</div>${edit?`<div><label for="${id}photo">${label||'Passport-size photo'}</label><input id="${id}photo" class="photoIn" data-p="${id}" type="file" accept="image/*"><p class="muted" style="margin:6px 0 0">Clear, front-facing, plain background. It is cropped to passport size automatically.</p></div>`:''}`;
async function fillPhoto(id,uidv){const src=await getPhoto(uidv);const el=$('#'+id+'prev');if(el&&src&&!pending[id])el.innerHTML=`<img src="${esc(src)}" alt="Student photo">`}
const rosterOf=u=>({name:u.name,roll:u.roll||'',cls:u.cls,section:u.section||'',status:u.status,at:u.at||Date.now()});

/* ================= data access ================= */
const subj=id=>D.subjects.find(s=>s.id===id)||{name:'—'};
const subjFor=c=>D.subjects.filter(s=>!s.classes?.length||s.classes.includes(c));
const classesFor=sid=>{const s=D.subjects.find(x=>x.id===sid);return s?.classes?.length?D.classes.filter(c=>s.classes.includes(c)):D.classes};
const myCls=sid=>{if(me?.role!=='teacher')return classesFor(sid);const A=myAssign().filter(a=>!sid||a.s===sid).map(a=>a.c);return[...D.classes.filter(c=>A.includes(c)),...[...new Set(A)].filter(c=>!D.classes.includes(c))]};
const tSec=c=>myAssign().find(a=>a.s===subSel()&&a.c===c)?.sec||'';
const clsLabel=s=>s.classes?.length?s.classes.join(', '):'All classes';
const user=id=>D.users.find(u=>u.id===id)||{name:'—'};
const students=c=>D.users.filter(u=>u.role==='student'&&u.status==='active'&&(me?.role!=='teacher'?(!c||u.cls===c):(c?u.cls===c&&(!tSec(c)||u.section===tSec(c)):myCls().includes(u.cls)))).sort((a,b)=>(a.roll||'').localeCompare(b.roll||'',undefined,{numeric:true}));
const testsFor=(sid,c)=>D.tests.filter(t=>(!sid||t.subjectId===sid)&&(!c||t.cls===c)).sort((a,b)=>a.date.localeCompare(b.date));
const mark=(t,s)=>D.marks[t]?.[s];
const testOf=id=>D.tests.find(t=>t.id===id);
const highest=id=>testOf(id)?.highest??null;
const classAvg=id=>testOf(id)?.avg??null;
function att(sid,subId){const L=D.attendance.filter(a=>(!subId||a.subjectId===subId)&&a.records?.[sid]);let p=0,a=0,l=0;L.forEach(x=>{const v=x.records[sid];v==='P'?p++:v==='A'?a++:l++});return{p,a,l,n:L.length,pct:pc(p+l,L.length)}}
function myResults(sid,subId){const u=user(sid);return testsFor(subId,u.cls).map(t=>({t,m:mark(t.id,sid),h:t.highest??null}))}
function avgPct(sid,subId){const R=myResults(sid,subId).filter(x=>typeof x.m==='number');return R.length?Math.round(R.reduce((a,x)=>a+x.m/x.t.total*100,0)/R.length):null}
const feesOf=sid=>D.fees.filter(f=>f.studentId===sid).sort((a,b)=>b.month.localeCompare(a.month));
const due=sid=>feesOf(sid).filter(f=>f.status!=='paid');
const applicants=()=>D.users.filter(u=>u.role==='student'&&u.status==='pending');
const openReq=()=>D.requests.filter(q=>q.status==='pending');
const clsCode=c=>{c=String(c);if(/^\s*1st\s*year/i.test(c))return'11';if(/^\s*2nd\s*year/i.test(c))return'12';const d=c.match(/\d+/);return d?String(+d[0]):c.replace(/[^A-Za-z]/g,'').slice(0,3).toUpperCase()||'X'};
const nextRoll=c=>{const pre=clsCode(c)+'/';const n=D.users.filter(u=>u.role==='student'&&String(u.roll||'').startsWith(pre)).map(u=>+(String(u.roll).slice(pre.length))||0);return pre+pad((n.length?Math.max(...n):0)+1)};
const dupCnic=u=>D.users.find(x=>x.id!==u.id&&x.role==='student'&&x.cnic&&String(x.cnic).replace(/-/g,'')===String(u.cnic).replace(/-/g,''));

/* ================= ui bits ================= */
function toast(t){document.querySelectorAll('.toast').forEach(x=>x.remove());const e=document.createElement('div');e.className='toast';e.setAttribute('role','status');e.textContent=t;document.body.append(e);setTimeout(()=>e.remove(),3200)}
const LOGO='logo-full.webp';
const crest=()=>`<img src="${esc(D.settings.logo||LOGO)}" alt="${esc(D.settings.name)} logo">`;
const statusBadge=s=>s==='paid'?'<span class="badge b-ok">Paid</span>':s==='partial'?'<span class="badge b-warn">Partly paid</span>':'<span class="badge b-bad">Unpaid</span>';
const attBadge=v=>v==='P'?'<span class="badge b-ok">Present</span>':v==='A'?'<span class="badge b-bad">Absent</span>':'<span class="badge b-warn">Late</span>';
const accBadge=s=>({active:'<span class="badge b-ok">Active</span>',pending:'<span class="badge b-gold">Waiting approval</span>',suspended:'<span class="badge b-bad">Access paused</span>',rejected:'<span class="badge b-bad">Not accepted</span>'}[s]||'');
const opt=(arr,sel)=>arr.map(([v,t])=>`<option value="${esc(v)}"${v===sel?' selected':''}>${esc(t)}</option>`).join('');
const chips=(key,arr,sel)=>`<div class="chips">${arr.map(([v,t])=>`<button class="chip${v===sel?' on':''}" data-act="flt" data-k="${key}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
const barRow=(label,p,extra,lim=[40,60])=>`<div style="margin:10px 0"><div class="row" style="font-size:14px;font-weight:600"><span>${esc(label)}</span><span>${p==null?'—':p+'%'}${extra||''}</span></div><div class="bar"><div data-w="${p||0}" style="background:${p==null?'transparent':p<lim[0]?'var(--bad)':p<lim[1]?'var(--warn)':'linear-gradient(90deg,var(--navy),var(--teal))'}"></div></div></div>`;
const num=(v,pre='',suf='')=>`<b data-count="${v}" data-pre="${esc(pre)}" data-suf="${esc(suf)}">${esc(pre)}${typeof v==='number'?v.toLocaleString('en-PK'):esc(v)}${esc(suf)}</b>`;
function chart(id,pts){chartData[id]=pts;return`<svg id="${id}" data-chart="1" width="100%" height="240" role="img" aria-label="Progress chart"></svg>`}
function drawCharts(){document.querySelectorAll('svg[data-chart]').forEach(svg=>{
  const pts=chartData[svg.id];if(!pts)return;const W=svg.clientWidth||600,H=240,l=40,r=16,t=22,b=34,w=W-l-r,h=H-t-b,first=!drawn[svg.id];drawn[svg.id]=1;
  if(!pts.length){svg.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="currentColor" opacity=".6" font-size="14">No tests yet</text>`;return}
  const X=i=>l+(pts.length===1?w/2:i*w/(pts.length-1)),Y=v=>t+h-(v/100)*h;
  let s=`<defs><linearGradient id="g${svg.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#037087" stop-opacity=".28"/><stop offset="1" stop-color="#037087" stop-opacity="0"/></linearGradient></defs>`;
  [0,25,50,75,100].forEach(g=>s+=`<line x1="${l}" x2="${W-r}" y1="${Y(g)}" y2="${Y(g)}" stroke="currentColor" opacity=".1"/><text x="${l-8}" y="${Y(g)+4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".6">${g}</text>`);
  const P=k=>pts.map((p,i)=>p[k]==null?null:[X(i),Y(p[k])]).filter(Boolean);
  const path=k=>P(k).map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join('');
  const mv=P('v');if(mv.length>1)s+=`<path d="${path('v')}L${mv.at(-1)[0]} ${t+h}L${mv[0][0]} ${t+h}Z" fill="url(#g${svg.id})"/>`;
  s+=`<path class="${first?'draw':''}" d="${path('h')}" fill="none" stroke="#bf9048" stroke-width="2" stroke-dasharray="${first?'':'6 5'}"/>`;
  s+=`<path class="${first?'draw':''}" d="${path('v')}" fill="none" stroke="#037087" stroke-width="3.2" stroke-linejoin="round"/>`;
  P('h').forEach((q,i)=>s+=`<circle class="${first?'dot':''}" style="animation-delay:${.4+i*.12}s" cx="${q[0]}" cy="${q[1]}" r="3" fill="#bf9048"/>`);
  mv.forEach((q,i)=>s+=`<circle class="${first?'dot':''}" style="animation-delay:${.4+i*.12}s" cx="${q[0]}" cy="${q[1]}" r="5.5" fill="#fff" stroke="#037087" stroke-width="3"/>`);
  const step=Math.ceil(pts.length/Math.max(1,Math.floor(w/70)));
  pts.forEach((p,i)=>{if(i%step===0)s+=`<text x="${X(i)}" y="${H-10}" text-anchor="middle" font-size="12" fill="currentColor" opacity=".7">${esc(p.label)}</text>`;if(p.v!=null&&pts.length<=8)s+=`<text x="${X(i)}" y="${Y(p.v)-12}" text-anchor="middle" font-size="12" font-weight="800" fill="#037087">${p.v}%</text>`});
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=s;svg.style.color='var(--ink)';
  svg.querySelectorAll('.draw').forEach(p=>{const L=p.getTotalLength();p.style.setProperty('--len',L);p.addEventListener('animationend',()=>{p.classList.remove('draw');if(p.getAttribute('stroke')==='#bf9048')p.setAttribute('stroke-dasharray','6 5')},{once:true})});
})}
const legend=`<div class="muted" style="display:flex;gap:16px;flex-wrap:wrap"><span><b style="color:#037087">●</b> My score</span><span><b style="color:#bf9048">- -</b> Highest score in class</span></div>`;
function trendWord(R){const v=R.filter(x=>typeof x.m==='number').map(x=>x.m/x.t.total*100);if(v.length<2)return'';const half=Math.floor(v.length/2),a=v.slice(0,half).reduce((x,y)=>x+y,0)/half,b=v.slice(half).reduce((x,y)=>x+y,0)/(v.length-half),d=Math.round(b-a);return d>=3?`<span class="badge b-ok">Improving ▲ ${d}%</span>`:d<=-3?`<span class="badge b-bad">Going down ▼ ${-d}%</span>`:'<span class="badge b-blue">Steady</span>'}
const banner=(h,p)=>`<div class="banner">${D.settings.logo?'':'<img class="wm" src="mark.webp" alt="">'}<h1>${h}</h1>${p?`<p>${p}</p>`:''}</div>`;
function afterPaint(){if(document.querySelector("a.mw"))msgHrefs();
  const m=$('.main');if(m&&animate){m.classList.add('anim');let i=0;m.querySelectorAll('.top,.banner,.card,.stat,.chips,.warnbox,.okbox,.steps,.ev').forEach(e=>e.style.animationDelay=Math.min(i++*55,600)+'ms')}
  requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelectorAll('.bar>div[data-w]').forEach(b=>b.style.width=b.dataset.w+'%')));
  if(animate&&!matchMedia('(prefers-reduced-motion:reduce)').matches)document.querySelectorAll('[data-count]').forEach(el=>{const to=+el.dataset.count;if(!isFinite(to))return;const pre=el.dataset.pre||'',suf=el.dataset.suf||'',t0=performance.now(),dur=900;
    const tick=t=>{const k=Math.min(1,(t-t0)/dur),v=Math.round(to*(1-Math.pow(1-k,3)));el.textContent=pre+v.toLocaleString('en-PK')+suf;if(k<1)requestAnimationFrame(tick)};requestAnimationFrame(tick)});
}

/* ================= login, sign-up, setup ================= */
const HEX=(x,y,s,c,d)=>`<svg class="hex" style="left:${x};top:${y};width:${s}px;animation-delay:${d}s" viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,3 93,27 93,73 50,97 7,73 7,27" fill="none" stroke="${c}" stroke-width="3"/></svg>`;
function loginView(){
  return`<div class="login"><div class="hero">${HEX('72%','6%',150,'#0a8ea6',0)}${HEX('84%','58%',90,'#bf9048',2)}${HEX('-4%','70%',180,'#037087',4)}${HEX('48%','40%',60,'#e2bd7c',1)}
   <div class="crestcard"><div class="tile">${crest()}</div><div class="word"><b>${esc(D.settings.name.toUpperCase())}</b><small>${esc(D.settings.tagline)}</small></div></div>
   <div><p class="moto">Our promise</p><h1>Light the lamp.<br><em>Earn the crown.</em></h1></div>
   <div class="feat"><div><b>Results and analysis</b>Detailed mark sheets with progress charts.</div><div><b>Attendance</b>Marked by the subject teacher, lecture by lecture.</div><div><b>Fees and challans</b>Payment record with date and amount.</div><div><b>Notes</b>Subject notes ready to download.</div></div>
  </div><div class="panel"><div class="box">${needSetup?setupForm():mode==='signup'?signupForm():mode==='forgot'?forgotView():`
   <h2>Welcome</h2><p class="muted">Choose who you are, then sign in.</p>
   <div class="roles" role="tablist">${[['student','Student'],['teacher','Teacher'],['principal','Principal / office']].map(([v,t])=>`<button role="tab" aria-selected="${role===v}" class="${role===v?'on':''}" data-act="role" data-v="${v}">${t}</button>`).join('')}</div>
   <form id="loginForm"><label for="lemail">Email</label><input id="lemail" type="email" autocomplete="username" required placeholder="name@example.com">
   <label for="lpass">Password</label><input id="lpass" type="password" autocomplete="current-password" required>
   <div class="row" style="margin-top:6px"><div class="err" id="lerr" style="margin:0">${esc(loginErr)}</div><a href="#" data-act="forgot" style="color:var(--teal);font-weight:700;font-size:14px">Forgot password?</a></div><button class="btn" style="width:100%;margin-top:10px">Sign in</button></form>
   ${role==='student'?'<div class="note" style="margin-top:16px;text-align:center">New student? <a href="#" data-act="signup" style="color:var(--teal);font-weight:800">Apply for admission online</a></div>':''}`}
  </div></div></div>`;
}
function setupForm(){return`<h2>First-time setup</h2><p class="muted">Create the principal account. Only the first account made here becomes the principal, and this page then disappears for good.</p>
 <form id="setupForm"><label for="pn">Your name</label><input id="pn" required value="Principal"><label for="pe">Email</label><input id="pe" type="email" required autocomplete="username"><label for="pp1">Password (at least 6 characters)</label><input id="pp1" type="password" minlength="6" required autocomplete="new-password"><label for="pp2">Confirm password</label><input id="pp2" type="password" required autocomplete="new-password"><div class="err" id="perr"></div><button class="btn gold" style="width:100%">Create principal account</button></form>`}
function detailFields(u,pre){return`<div class="form2">${FIELDS.map(([k,l,t,req,o])=>{const v=u?.[k]??'',id=pre+k;
  const ctl=t==='select'?`<select id="${id}"><option value="">Choose</option>${opt(o.map(x=>[x,x]),v)}</select>`:t==='class'?`<select id="${id}">${opt(D.classes.map(c=>[c,c]),v)}</select>`:`<input id="${id}" type="${t==='tel'?'tel':t}" value="${esc(v)}"${req?' required':''}${t==='tel'?' inputmode="tel" placeholder="03xx-xxxxxxx"':''}${k==='cnic'?' placeholder="35202-1234567-1"':''}${t==='date'?` max="${today()}"`:''}>`;
  return`<div${k==='address'?' style="grid-column:1/-1"':''}><label for="${id}">${l}${req?' <span class="req">*</span>':''}</label>${ctl}</div>`}).join('')}</div>`}
const readDetails=pre=>Object.fromEntries(FIELDS.map(([k])=>[k,($('#'+pre+k)?.value||'').trim()]));
function checkDetails(d){if(!d.name||!d.father)return'Please fill in the student and father’s names.';if(!cnicOk(d.cnic))return'B-Form / CNIC must be 13 digits, like 35202-1234567-1.';if(!d.fatherPhone)return'Father’s cell number is required.';if(!d.motherPhone)return'Mother’s cell number is required (for emergencies).';for(const k of['phone','fatherPhone','motherPhone','guardianPhone'])if(!phoneOk(d[k]))return FL[k]+' should look like 0300-1234567.';if(d.parentEmail&&!/^\S+@\S+\.\S+$/.test(d.parentEmail))return'Parent’s email does not look right.';return''}
function signupForm(){return`<h2>Admission application</h2><p class="muted">Fill in your details. We will send a link to your email to prove it is yours. The office then checks your details and opens your account. After approval, details can only be changed through the office.</p>
 <form id="signupForm"><div class="photorow">${photoBox('a_',pending.a_,true,'Passport-size photo <span class="req">*</span>')}</div>${detailFields(null,'a_')}
 <div class="form2"><div><label for="spass">Create password <span class="req">*</span></label><input id="spass" type="password" minlength="6" required autocomplete="new-password"></div><div><label for="spass2">Confirm password <span class="req">*</span></label><input id="spass2" type="password" required autocomplete="new-password"></div></div>
 <div class="err" id="serr"></div><button class="btn teal" style="width:100%">Submit application</button></form>
 <p class="muted" style="text-align:center;margin-top:14px"><a href="#" data-act="signin" style="color:var(--teal);font-weight:700">Back to sign in</a></p>`}
function forgotView(){return`<h2>Reset your password</h2><p class="muted">Type the email of your account. We will send a link to choose a new password.</p><form id="forgotForm"><label for="fgemail">Email</label><input id="fgemail" type="email" required autocomplete="username"><div class="err" id="fgerr"></div><button class="btn teal" style="width:100%">Send reset link</button></form><p class="muted" style="text-align:center;margin-top:14px"><a href="#" data-act="signin" style="color:var(--teal);font-weight:700">Back to sign in</a></p>`}

/* ================= shell ================= */
const NAV={student:[['home','Overview'],['results','Results'],['attendance','Attendance'],['fees','Fees'],['notes','Notes'],['notices','Notices'],['moments','Moments'],['profile','My profile']],
 applicant:[['home','My application']],
 teacher:[['home','Overview'],['attendance','Attendance'],['marks','Tests and marks'],['students','My students'],['notes','Notes'],['notices','Notices'],['moments','Moments'],['profile','My profile']],
 admin:[['home','Overview',''],['approvals','Approvals','students'],['students','Students','students'],['teachers','Teachers','P'],['staff','Staff and access','P'],['marks','Results','marks'],['attendance','Attendance','attendance'],['fees','Fees','fees'],['notes','Notes','notes'],['notices','Notices','notices'],['messages','Messages','students'],['moments','Moments',''],['settings','Settings','P'],['account','My account','']]};
const rkey=()=>isAdmin()?'admin':me.role==='student'&&me.status!=='active'?'applicant':me.role;
const navFor=()=>NAV[rkey()].filter(([,,p])=>!p||(p==='P'?isP():hasPerm(p)));
function shell(){
  const nav=navFor();if(!nav.some(n=>n[0]===view))view='home';
  const sub=me.role==='teacher'?(mySubs().map(s=>subj(s).name).join(', ')||'Teacher')+' teacher':me.role==='student'?(me.status==='active'?me.cls+' · Roll '+me.roll:'Application '+(me.status==='pending'?'under review':'not accepted')):me.role==='staff'?'Office staff':'Full control';
  const badge=v=>v==='approvals'&&isAdmin()&&(applicants().length+openReq().length)?`<i>${applicants().length+openReq().length}</i>`:'';
  const U=updates(),bn=U.badge,title=(nav.find(n=>n[0]===view)||nav[0])[1];
  return`<div class="shell${drawerOpen?' open':''}"><header class="tbar"><button class="hb" data-act="menu" aria-label="Open menu" aria-expanded="${drawerOpen}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>
   <div class="tbrand"><div class="tile">${crest()}</div><div><b>${esc(D.settings.name.toUpperCase())}</b><small>${esc(title)}</small></div></div>
   ${rkey()==='applicant'?'':`<button class="bell" data-act="bell" aria-label="${U.kind==='rem'?'Reminders':'Updates'}${bn?', '+bn+' waiting':''}"><svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path d="M18 16v-5a6 6 0 0 0-12 0v5l-2 2h16zM10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>${bn?`<i>${bn>99?'99+':bn}</i>`:''}</button>`}</header>
   <div class="scrim" data-act="menuClose"></div><aside class="side" id="drawer" aria-label="Menu"><div class="sbrand"><div style="display:flex;gap:12px;align-items:center"><div class="tile">${crest()}</div><div><b>${esc(D.settings.name.toUpperCase())}</b><small>${esc(D.settings.tagline)}</small></div></div><button class="xclose" data-act="menuClose" aria-label="Close menu">✕</button></div>
   <nav class="nav">${nav.map(([v,t])=>`<button class="${view===v?'on':''}" data-act="go" data-v="${v}">${t}${badge(v)}</button>`).join('')}</nav>
   <div class="who"><b>${esc(me.name)}</b><small>${esc(sub)}</small><button class="btn sm" style="margin-top:10px;width:100%;background:rgba(255,255,255,.12)" data-act="refresh">Refresh data</button><button class="btn sm" style="margin-top:8px;width:100%;background:rgba(255,255,255,.12)" data-act="logout">Sign out</button></div></aside>
   <main class="main">${page()}</main></div>`;
}
const V={student:{},applicant:{},teacher:{},admin:{}};
let drawerOpen=false;
function page(){const k=rkey();return(V[k][view]||V[k].home)()}
const top=(t,p,act)=>`<div class="top"><div><h1>${t}</h1>${p?`<p>${p}</p>`:''}</div>${act||''}</div>`;

/* ================= shared pieces ================= */
const can2del=n=>n.by===me.id||hasPerm('notices');
const visibleNotices=()=>D.notices.filter(n=>me.role!=='student'||n.audience==='all'||n.audience===me.cls).sort((a,b)=>b.date.localeCompare(a.date));
function noticesList(list){return list.length?`<div class="list">${list.map(n=>`<div><div class="row"><b>${esc(n.title)}</b><span class="muted">${fd(n.date)}</span></div><div style="margin-top:4px">${esc(n.body)}</div><div class="muted" style="margin-top:4px">${esc(n.byName||'')}${n.subjectId?' · '+esc(subj(n.subjectId).name):''} · ${n.audience==='all'?'Everyone':esc(n.audience)}${me.role!=='student'&&can2del(n)?` · <a href="#" data-act="delNotice" data-id="${n.id}" style="color:var(--bad)">Delete</a>`:''}</div></div>`).join('')}</div>`:'<p class="muted">No notices yet.</p>'}
const safeUrl=u=>/^https:\/\//i.test(u||'')?u:'';
function notesList(list,mine){return list.length?list.map(n=>`<div class="file"><div class="ficon">${n.file?esc((n.file.name.split('.').pop()||'FILE').slice(0,4).toUpperCase()):'LINK'}</div><div style="flex:1"><b>${esc(n.title)}</b><div class="muted">${esc(subj(n.subjectId).name)} · ${esc(n.cls)} · ${fd(n.date)}${n.desc?' · '+esc(n.desc):''}</div></div>${n.file?`<button class="btn sm ghost" data-act="dl" data-kind="note" data-id="${n.id}">Download</button>`:''}${safeUrl(n.link)?`<a class="btn sm ghost" href="${esc(safeUrl(n.link))}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">Open link</a>`:''}${mine&&can(n.subjectId,'notes')?`<button class="btn sm red" data-act="delNote" data-id="${n.id}">Delete</button>`:''}</div>`).join(''):'<p class="muted">No notes uploaded yet.</p>'}
const detailsList=u=>`<div class="dl">${FIELDS.map(([k,l,t])=>`<div><span>${esc(l.replace(' (used to sign in)','').replace(' (if not father)',''))}</span><b>${esc(t==='date'?fd(u[k]):u[k])||'—'}</b></div>`).join('')}${u.roll?`<div><span>Roll number</span><b>${esc(u.roll)}</b></div>`:''}${u.section?`<div><span>Section</span><b>${esc(u.section)}</b></div>`:''}</div>`;
function pwCard(){return`<div class="card"><h3>Change password</h3><form id="pwForm"><label for="pw0">Current password</label><input id="pw0" type="password" required autocomplete="current-password"><label for="pw1">New password</label><input id="pw1" type="password" minlength="6" required autocomplete="new-password"><label for="pw2">Confirm new password</label><input id="pw2" type="password" required autocomplete="new-password"><div class="err" id="pwerr"></div><button class="btn">Update password</button></form></div>`}

/* ================= APPLICANT ================= */
V.applicant.home=()=>{const pend=me.status==='pending',ver=me.emailVerified;
  return banner(`Assalam-o-Alaikum, ${esc(me.name.split(' ')[0])}`,pend?'Your admission application is with the office.':'Your application needs attention.')+
  `<div class="steps"><div class="${ver?'done':'now'}"><b>1</b>${ver?'Email verified':'Verify your email'}</div><div class="${ver&&pend?'now':ver?'done':''}"><b>2</b>${pend?'Office checks your details':'Office reviewed it'}</div><div><b>3</b>Account opens</div></div>`+
  (ver?'':`<div class="warnbox">We sent a link to <b>${esc(me.email)}</b>. Open that email (check Spam too), tap the link, then come back and press “I have verified”. The office can only approve verified emails.<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn sm teal" data-act="checkVerify">I have verified</button><button class="btn sm ghost" data-act="resendVerify">Send the link again</button></div></div>`)+
  (pend?'<div class="note" style="margin-bottom:16px">While your application is waiting, you can still correct your details below. Once it is approved, changes go through the office.</div>':`<div class="warnbox">The office did not accept this application${me.rejectReason?': '+esc(me.rejectReason):'.'} Correct your details and submit again.</div>`)+
  `<div class="card"><h3>My details</h3><form id="appForm"><div class="photorow">${photoBox('e_',pending.e_||photoCache[me.id],true,'Passport-size photo')}</div>${detailFields(me,'e_')}<div class="err" id="aerr"></div><button class="btn teal">${pend?'Save corrections':'Submit again'}</button></form></div>`};

/* ================= STUDENT ================= */
V.student.home=()=>{
  const a=att(me.id),avg=avgPct(me.id),R=myResults(me.id).filter(x=>x.m!=null).sort((x,y)=>y.t.date.localeCompare(x.t.date)),dues=due(me.id),dueAmt=dues.reduce((s,f)=>s+f.amount-f.paidAmount,0);
  return banner(`Assalam-o-Alaikum, ${esc(me.name.split(' ')[0])}`,`${esc(me.cls)} · Roll number ${esc(me.roll)}`)+
  (a.pct<75&&a.n?`<div class="warnbox">Your attendance is ${a.pct}%. Try to keep it above 75%.</div>`:'')+
  `<div class="grid g4"><div class="stat hero2"><span>Overall average</span>${avg==null?'<b>—</b>':num(avg,'','%')}<small>Across all subjects</small></div>
   <div class="stat"><span>Attendance</span>${a.n?num(a.pct,'','%'):'<b>—</b>'}<small>${a.p+a.l} of ${a.n} lectures</small></div>
   <div class="stat"><span>Tests taken</span>${num(R.length)}<small>${trendWord(myResults(me.id).sort((x,y)=>x.t.date.localeCompare(y.t.date)))||'&nbsp;'}</small></div>
   <div class="stat"><span>Fee</span>${dues.length?`<b style="color:var(--bad)" data-count="${dueAmt}" data-pre="Rs ">${rs(dueAmt)}</b>`:'<b style="color:var(--ok)">Clear</b>'}<small>${dues.length?dues.length+' month(s) due':'Nothing due'}</small></div></div>
  <div class="grid g2" style="margin-top:16px"><div class="card"><h3>Subject averages</h3>${subjFor(me.cls).map(s=>barRow(s.name,avgPct(me.id,s.id))).join('')}</div>
   <div class="card"><h3>Latest results <button class="btn sm ghost" data-act="go" data-v="results">All results</button></h3><div class="list">${R.slice(0,5).map(x=>`<div class="row"><div><b>${esc(subj(x.t.subjectId).name)}</b> · ${esc(x.t.title)}<div class="muted">${fd(x.t.date)} · Highest ${x.h??'—'}/${x.t.total}</div></div><b style="font-size:18px">${x.m==='A'?'Absent':x.m+'/'+x.t.total}</b></div>`).join('')||'<p class="muted">No results yet.</p>'}</div></div></div>
  <div class="card" style="margin-top:16px"><h3>Notices</h3>${noticesList(visibleNotices().slice(0,3))}</div>`};
V.student.results=()=>{
  const sel=subjFor(me.cls).some(s=>s.id===flt.rs)?flt.rs:subjFor(me.cls)[0]?.id,R=myResults(me.id,sel),tot=R.filter(x=>typeof x.m==='number');
  const best=tot.length?Math.max(...tot.map(x=>Math.round(x.m/x.t.total*100))):null;let prev=null;const av=avgPct(me.id,sel);
  return top('Results and analysis','Only your own marks. The highest score in class is shown without names.')+chips('rs',subjFor(me.cls).map(s=>[s.id,s.name]),sel)+
  `<div class="grid g4" style="margin-bottom:16px"><div class="stat hero2"><span>${esc(subj(sel).name)} average</span>${av==null?'<b>—</b>':num(av,'','%')}<small>${trendWord(R)||'&nbsp;'}</small></div><div class="stat"><span>Best test</span>${best==null?'<b>—</b>':num(best,'','%')}</div><div class="stat"><span>Tests taken</span>${num(tot.length)}<small>${R.filter(x=>x.m==='A').length} absent</small></div></div>
  ${plansCard(me.cls)}${rcSeriesFor(me).length?`<div class="card" style="margin-bottom:16px"><h3>Report card</h3><div class="row" style="justify-content:flex-start"><select id="rcser" style="max-width:280px">${opt(rcSeriesFor(me).map(s=>[s.id,s.name]))}</select><button class="btn teal" data-act="rcMine">⬇ Download PDF</button></div></div>`:''}
  <div class="card"><h3>Progress over tests</h3>${legend}${chart('c1',R.map((x,i)=>({label:'T'+(i+1),v:typeof x.m==='number'?Math.round(x.m/x.t.total*100):null,h:x.h!=null?Math.round(x.h/x.t.total*100):null})))}<p class="muted" style="margin:4px 0 0">A missed test is skipped in the line.</p></div>
  <div class="card" style="margin-top:16px"><h3>Detailed mark sheet</h3><div class="scroll"><table class="stack"><thead><tr><th>Test</th><th>Date</th><th>My marks</th><th>Percentage</th><th>Highest in class</th><th>Change</th></tr></thead><tbody>${R.map((x,i)=>{const p=typeof x.m==='number'?Math.round(x.m/x.t.total*100):null;const ch=p!=null&&prev!=null?p-prev:null;if(p!=null)prev=p;return`<tr><td><b>T${i+1}</b> ${esc(x.t.title)}</td><td>${fd(x.t.date)}</td><td><b>${x.m==null?'—':x.m==='A'?'<span class="badge b-bad">Absent</span>':x.m+' / '+x.t.total}</b></td><td>${x.m==='A'?'<span class="down">Absent</span>':p==null?'—':p+'%'}</td><td>${x.h??'—'} / ${x.t.total}</td><td>${ch==null?'—':ch>0?`<span class="up">▲ ${ch}%</span>`:ch<0?`<span class="down">▼ ${-ch}%</span>`:'Same'}</td></tr>`}).join('')}</tbody></table></div>${R.length?'':'<p class="muted">No tests yet.</p>'}</div>`};
V.student.attendance=()=>{const a=att(me.id),L=D.attendance.filter(x=>x.records[me.id]).sort((x,y)=>y.date.localeCompare(x.date)||y.lecture-x.lecture).slice(0,40);
  return top('Attendance','Marked by your subject teachers, lecture by lecture.')+`<div class="grid g4" style="margin-bottom:16px"><div class="stat hero2"><span>Overall</span>${a.n?num(a.pct,'','%'):'<b>—</b>'}</div><div class="stat"><span>Present</span>${num(a.p)}</div><div class="stat"><span>Late</span>${num(a.l)}</div><div class="stat"><span>Absent</span><b style="color:var(--bad)">${a.a}</b></div></div>
  <div class="grid g2"><div class="card"><h3>By subject</h3>${subjFor(me.cls).map(s=>{const x=att(me.id,s.id);return barRow(s.name,x.n?x.pct:null,` <span class="muted">(${x.a} absent)</span>`,[50,75])}).join('')}<p class="muted">Late counts as attended. Below 75% shows in orange, below 50% in red.</p></div>
  <div class="card"><h3>Recent lectures</h3><div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Subject</th><th>Lecture</th><th>Status</th></tr></thead><tbody>${L.map(x=>`<tr><td>${fd(x.date)}</td><td>${esc(subj(x.subjectId).name)}</td><td>${x.lecture}</td><td>${attBadge(x.records[me.id])}</td></tr>`).join('')}</tbody></table></div>${L.length?'':'<p class="muted">No attendance yet.</p>'}</div></div>`};
V.student.fees=()=>{const F=feesOf(me.id),paid=F.reduce((s,f)=>s+(f.paidAmount||0),0),d=due(me.id),out=d.reduce((s,f)=>s+f.amount-f.paidAmount,0);
  return top('Fees','Your fee record. Download a challan when the office uploads it.')+`<div class="grid g4" style="margin-bottom:16px"><div class="stat hero2"><span>Total paid</span>${num(paid,'Rs ')}</div><div class="stat"><span>Outstanding</span><b style="color:${d.length?'var(--bad)':'var(--ok)'}">${rs(out)}</b></div></div>
  <div class="card"><h3>Monthly record</h3><div class="scroll"><table class="stack"><thead><tr><th>Month</th><th>Fee</th><th>Status</th><th>Paid</th><th>Remaining</th><th>Paid on</th><th>Method</th><th>Challan</th></tr></thead><tbody>${F.map(f=>`<tr><td><b>${fm(f.month)}</b></td><td>${rs(f.amount)}</td><td>${statusBadge(f.status)}</td><td>${rs(f.paidAmount)}</td><td>${f.amount>(f.paidAmount||0)?`<b class="down">${rs(f.amount-(f.paidAmount||0))}</b>${f.dueBy?`<div class="muted">pay by ${fd(f.dueBy)}</div>`:''}`:'—'}</td><td>${fd(f.paidOn)}</td><td>${esc(f.method||'—')}</td><td>${f.challan?`<button class="btn sm ghost" data-act="dl" data-kind="challan" data-id="${f.id}">Download</button>`:'<span class="muted">Not uploaded yet</span>'}</td></tr>`).join('')}</tbody></table></div>${F.length?'':'<p class="muted">No fee records yet.</p>'}</div>`};
V.student.notes=()=>{const sel=flt.ns||'';const L=D.notes.filter(n=>n.cls===me.cls&&(!sel||n.subjectId===sel)).sort((a,b)=>b.date.localeCompare(a.date));
  return top('Notes','Uploaded by your teachers.')+chips('ns',[['','All subjects'],...subjFor(me.cls).map(s=>[s.id,s.name])],sel)+`<div class="card">${notesList(L)}</div>`};
V.student.notices=()=>top('Notices')+`<div class="card">${noticesList(visibleNotices())}</div>`;
V.student.profile=()=>{const q=D.requests.filter(x=>x.userId===me.id).sort((a,b)=>b.date.localeCompare(a.date)),open=q.find(x=>x.status==='pending');
  return top('My profile','Verified by the office. Your details are locked.',open?'':'<button class="btn teal" data-act="reqChange">Request a change</button>')+
  (open?'<div class="note" style="margin-bottom:16px"><b>Change request waiting for approval.</b> The office will update your profile once it is approved.</div>':'')+
  `<div class="grid g2"><div class="card"><h3>My details <span class="badge b-ok">🔒 Locked</span></h3><div class="photorow">${photoBox('p_',photoCache[me.id],false)}<div><b style="font-size:18px">${esc(me.name)}</b><p class="muted" style="margin:2px 0 0">${esc(me.cls)} · Roll ${esc(me.roll)}</p></div></div>${detailsList(me)}</div>
  <div style="display:grid;gap:16px;align-content:start"><div class="card"><h3>My change requests</h3>${q.length?`<div class="list">${q.map(r=>`<div><div class="row"><b>${fd(r.date)}</b>${r.status==='pending'?'<span class="badge b-gold">Waiting</span>':r.status==='approved'?'<span class="badge b-ok">Approved</span>':'<span class="badge b-bad">Not approved</span>'}</div><div class="muted">${[...Object.keys(r.changes||{}).map(k=>esc(FL[k])),...(r.photo?['Photo']:[])].join(', ')}</div></div>`).join('')}</div>`:'<p class="muted">No requests yet.</p>'}</div>
  <div class="card"><h3>My ID card</h3>${idCardHtml(me,photoCache[me.id])}<p class="muted" style="margin:10px 0 0">The printed card is issued by the academy office.</p></div>${pwCard()}</div></div>`};
function idCardHtml(s,src){return`<div class="idc"><div class="idh"><div class="tile">${crest()}</div><div><b>${esc(D.settings.name.toUpperCase())}</b><small>Student identity card</small></div></div><div class="idb"><div class="idp">${src?`<img src="${esc(src)}" alt="">`:'<span>Photo</span>'}</div><div class="idf"><span>Name</span><b class="big">${esc(s.name)}</b><span>Father's name</span><b>${esc(s.father||'—')}</b><div class="two"><div><span>Roll no.</span><b>${esc(s.roll||'—')}</b></div><div><span>Class</span><b>${esc(s.cls)}</b></div></div><div class="two"><div><span>B-Form / CNIC</span><b>${esc(s.cnic||'—')}</b></div>${idPhones(s)[0]?`<div><span>${idPhones(s)[0][0]}</span><b>${esc(idPhones(s)[0][1])}</b></div>`:''}</div>${idPhones(s)[1]?`<span>${idPhones(s)[1][0]}</span><b>${esc(idPhones(s)[1][1])}</b>`:''}</div></div><div class="idf2">${esc([D.settings.phone,D.settings.address].filter(Boolean).join('  |  ')||D.settings.tagline)}</div></div>`}

/* ================= TEACHER (and admin reuse) ================= */
const subSel=()=>{if(me.role!=='teacher')return flt.sub||D.subjects[0]?.id;const S=mySubs();return S.includes(flt.sub)?flt.sub:S[0]};
const filterBar=(sid,c)=>`<div class="card" style="margin-bottom:14px"><div class="form2"><div><label for="fsub">Subject</label><select id="fsub" data-f="sub">${opt((me.role==='teacher'?mySubs().map(s=>[s,subj(s).name]):D.subjects.map(s=>[s.id,s.name])),sid)}</select></div><div><label for="fcls">Class</label><select id="fcls" data-f="cls">${opt(myCls(sid).map(x=>[x,x]),c)}</select></div></div></div>`;
const clsBar=(key,val,all)=>`<div class="form2" style="margin-bottom:12px"><div><label for="cb_${key}">Class</label><select id="cb_${key}" data-f="${key}">${opt([...(all?[['','All classes']]:[]),...D.classes.map(x=>[x,x])],val)}</select></div></div>`;
const subChips=()=>me.role!=='teacher'?chips('sub',D.subjects.map(s=>[s.id,s.name]),subSel()):'';
const clsSel=()=>{const L=myCls(subSel());return L.includes(flt.cls)?flt.cls:L[0]};
V.teacher.home=()=>{const A=myAssign(),T=D.tests.filter(t=>mySubs().includes(t.subjectId)).sort((a,b)=>a.date.localeCompare(b.date)).slice(-4).reverse(),td=today();
  if(!A.length)return banner(esc(me.name),'No class has been given to you yet.')+'<div class="card"><p style="margin:0">Please ask the principal to assign your subjects and classes. They will appear here.</p></div>';
  return banner(esc(me.name),`You teach ${A.map(a=>`<b>${esc(subj(a.s).name)}</b> to ${esc(a.c)}${a.sec?' (Section '+esc(a.sec)+')':''}`).join(', ')}. Everything else stays closed to you.`)+`<div class="grid g4">
  ${A.map(a=>{const st=D.users.filter(u=>u.role==='student'&&u.status==='active'&&u.cls===a.c&&(!a.sec||u.section===a.sec));const av=st.map(u=>avgPct(u.id,a.s)).filter(x=>x!=null);const done=D.attendance.some(x=>x.subjectId===a.s&&x.cls===a.c&&x.date===td);return`<div class="stat"><span>${esc(subj(a.s).name)} · ${esc(a.c)}${a.sec?' · '+esc(a.sec):''}</span>${num(st.length)}<small>students · average ${av.length?Math.round(av.reduce((x,y)=>x+y,0)/av.length)+'%':'—'} · ${done?'attendance ✓ today':'attendance not marked today'}</small></div>`}).join('')}</div>
  <div class="grid g2" style="margin-top:16px"><div class="card"><h3>Recent tests <button class="btn sm ghost" data-act="go" data-v="marks">Manage</button></h3><div class="list">${T.map(t=>`<div class="row"><div><b>${esc(t.title)}</b><div class="muted">${esc(t.cls)} · ${fd(t.date)}</div></div><span class="muted">Highest ${t.highest??'—'}/${t.total} · average ${t.avg!=null?Number(t.avg).toFixed(1):'—'}</span></div>`).join('')||'<p class="muted">No tests yet.</p>'}</div></div>
  <div class="card"><h3>Quick actions</h3><div style="display:grid;gap:10px"><button class="btn" data-act="go" data-v="attendance">Mark attendance</button><button class="btn ghost" data-act="newTest">Add a new test</button><button class="btn ghost" data-act="go" data-v="notes">Upload notes</button></div></div></div>`};
const mySec=()=>me?.role==='teacher'?tSec(clsSel())||'':'';
const sessId=(sid,c,dt,l,sec=mySec())=>`${sid}_${String(c).replace(/[^A-Za-z0-9]+/g,'-')}${sec?'-'+String(sec).replace(/[^A-Za-z0-9]+/g,''):''}_${dt}_L${l}`;
// students present (or late) in an earlier lecture but absent in a later one, same day
function gaps(dt){const S=D.attendance.filter(a=>a.date===dt),by={};
  S.forEach(a=>Object.entries(a.records||{}).forEach(([s,v])=>{(by[s]=by[s]||[]).push({l:a.lecture,v,sub:a.subjectId,id:a.id})}));
  const out=[];Object.entries(by).forEach(([s,L])=>{L.sort((x,y)=>x.l-y.l);const fi=L.findIndex(x=>x.v!=='A');if(fi<0)return;const ab=L.slice(fi+1).filter(x=>x.v==='A'&&x.l>L[fi].l);if(!ab.length)return;const u=user(s);if(!u.name)return;out.push({u,was:L[fi],ab})});
  return out.sort((a,b)=>String(a.u.cls).localeCompare(b.u.cls)||String(a.u.roll).localeCompare(String(b.u.roll),undefined,{numeric:true}))}
const lecTxt=x=>`L${x.l} (${subj(x.sub).name})`;
function gapsCard(dt){if(me.role==='teacher'||!hasPerm('attendance'))return'';const G=gaps(dt);if(!G.length)return'';
  return`<div class="card" style="margin-bottom:14px;border-color:var(--bad)"><h3>⚠ Present earlier, absent later · ${fd(dt)}</h3><p class="muted" style="margin-top:-6px">These students were in an earlier lecture but missing from a later one.</p><div class="list">${G.map(g=>`<div><div class="row"><span><b>${esc(g.u.name)}</b> <span class="muted">${esc(g.u.roll||'')} · ${esc(g.u.cls)}</span><br><span style="color:var(--ok)">present ${lecTxt(g.was)}</span> → <span class="down">absent ${g.ab.map(lecTxt).join(', ')}</span></span>${hasPerm('students')?`<span style="display:flex;gap:6px;flex-wrap:wrap">${waBtns(g.u,`Assalam-o-Alaikum. ${g.u.name} (${g.u.cls}, roll ${g.u.roll}) attended lecture ${g.was.l} today, ${fd(dt)}, but was absent from lecture ${g.ab.map(x=>x.l).join(' and ')}. Please contact the academy. ${sign()}`)}</span>`:''}</div></div>`).join('')}</div></div>`}
function attendanceView(){
  const sid=subSel(),c=clsSel(),dt=flt.adate||today(),lec=+(flt.alec||1),st=students(c);
  const ex=D.attendance.find(a=>a.id===sessId(sid,c,dt,lec)),key=[sid,c,dt,lec].join();
  const rec=flt.arec&&flt.arecKey===key?flt.arec:{...Object.fromEntries(st.map(u=>[u.id,'P'])),...(ex?.records||{})};flt.arec=rec;flt.arecKey=key;
  const past=D.attendance.filter(a=>a.subjectId===sid&&a.cls===c).sort((a,b)=>b.date.localeCompare(a.date)||b.lecture-a.lecture).slice(0,15);
  const cnt=v=>st.filter(u=>rec[u.id]===v).length;
  return top('Attendance',me.role==='teacher'?`${esc(subj(sid).name)} · only you can mark this subject`:'Any subject, any class','<button class="btn ghost" data-act="register">⬇ Blank register</button>')+gapsCard(dt)+filterBar(sid,c)+
  `<div class="card"><div class="form2"><div><label for="adate">Date</label><input id="adate" type="date" value="${dt}" max="${today()}" data-f="adate"></div><div><label for="alec">Lecture number</label><select id="alec" data-f="alec">${opt([1,2,3].map(n=>[String(n),'Lecture '+n]),String(lec))}</select></div></div>
   ${ex?'<p class="note" style="margin-top:12px">Attendance for this lecture is already saved. Saving again updates it.</p>':''}
   <div class="row" style="margin:16px 0 6px"><b>${esc(c)} · ${st.length} students</b><span class="muted">Present ${cnt('P')} · Late ${cnt('L')} · Absent ${cnt('A')}</span><div style="display:flex;gap:8px"><button class="btn sm ghost" data-act="allP">All present</button><button class="btn sm ghost" data-act="allA">All absent</button></div></div>
   <div class="list">${st.map(u=>`<div class="row"><div><b>${esc(u.name)}</b> <span class="muted">${esc(u.roll)}</span></div><div class="seg" role="group" aria-label="Attendance for ${esc(u.name)}">${['P','L','A'].map(v=>`<button class="${v}${rec[u.id]===v?' on':''}" data-act="mark" data-s="${u.id}" data-v="${v}" aria-pressed="${rec[u.id]===v}" title="${v==='P'?'Present':v==='L'?'Late':'Absent'}">${v}</button>`).join('')}</div></div>`).join('')||'<p class="muted">No students in this class yet.</p>'}</div>
   <div class="note" style="margin-top:14px"><b>Same attendance for other lectures?</b> Tick a lecture to save this same attendance for it too.<div class="chips" style="margin:10px 0 0">${[1,2,3].filter(n=>n!==lec).map(n=>`<label style="margin:0;display:flex;gap:6px;align-items:center;font-weight:600;color:var(--ink)"><input type="checkbox" class="copylec" value="${n}" style="width:20px;height:20px"> Lecture ${n}</label>`).join('')}</div></div>
   <button class="btn teal" style="margin-top:16px" data-act="saveAtt"${st.length?'':' disabled'}>Save attendance</button></div>
  <div class="card" style="margin-top:16px"><h3>Recent attendance · ${esc(subj(sid).name)} · ${esc(c)}</h3><div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Lecture</th><th>Present</th><th>Late</th><th>Absent</th><th></th></tr></thead><tbody>${past.map(a=>{const v=Object.values(a.records||{});return`<tr><td>${fd(a.date)}</td><td>${a.lecture}</td><td>${v.filter(x=>x==='P').length}</td><td>${v.filter(x=>x==='L').length}</td><td>${v.filter(x=>x==='A').length}</td><td><button class="btn sm ghost" data-act="editAtt" data-id="${a.id}">Open</button> ${hasPerm('students')&&v.includes('A')?`<button class="btn sm teal" data-act="notifyAbs" data-id="${a.id}">📲 Parents</button> `:''}<button class="btn sm red" data-act="delAtt" data-id="${a.id}">Delete</button></td></tr>`}).join('')}</tbody></table></div>${past.length?'':'<p class="muted">Nothing saved yet.</p>'}</div>`}
function marksView(){const sid=subSel(),c=clsSel(),ser=flt.ser||'',T=testsFor(sid,c).filter(t=>!ser||t.seriesId===ser).reverse(),ns=students(c).length;
  const cnt=t=>{const m=D.marks[t.id]||{},v=Object.values(m);return{mk:v.filter(x=>typeof x==='number').length,ab:v.filter(x=>x==='A').length}};
  return top(me.role==='teacher'?'Tests and marks':'Results',me.role==='teacher'?`${esc(subj(sid).name)} only. Students can see these marks but never change them.`:'Every subject. You can open and correct any test.',`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-act="award">⬇ Award list</button><button class="btn teal" data-act="newTest">+ New test</button></div>`)+
  (hasPerm('marks')?`<div class="card" style="margin-bottom:14px"><h3>Test series <button class="btn sm gold" data-act="newSeries">+ New series</button></h3>${seriesList().length?`<div class="chips" style="margin:0">${seriesList().map(s=>`<span class="chip" style="display:inline-flex;gap:8px;align-items:center">${esc(s.name)} <span class="muted" style="font-size:12px">${fd(s.date)}</span>${D.tests.some(t=>t.seriesId===s.id)?'':`<a href="#" data-act="delSeries" data-id="${s.id}" aria-label="Remove ${esc(s.name)}" style="color:var(--bad);text-decoration:none;font-weight:800">✕</a>`}</span>`).join('')}</div>`:'<p class="muted" style="margin:0">Create a series, e.g. “Series 1 – January”. Teachers then pick it when adding a test, and report cards are made per series.</p>'}</div>`:'')+
  `<div class="card" style="margin-bottom:14px"><div class="form2">${me.role==='teacher'?`<div><label>Subject</label><input value="${esc(subj(sid).name)}" disabled></div>`:`<div><label for="rsub">Subject</label><select id="rsub" data-f="sub">${opt(D.subjects.map(s=>[s.id,s.name]),sid)}</select></div>`}
   <div><label for="rcls">Class</label><select id="rcls" data-f="cls">${opt(myCls(sid).map(x=>[x,x]),c)}</select></div>
   <div><label for="rser">Test series</label><select id="rser" data-f="ser"><option value="">All tests</option>${opt(seriesList().map(s=>[s.id,s.name]),ser)}</select></div></div></div>`+plansCard(c)+
  `<div class="card"><h3>${esc(subj(sid).name)} · ${esc(c)}${ser?' · '+esc(serName(ser)):''}</h3><div class="scroll"><table class="stack"><thead><tr><th>Test</th><th>Series</th><th>Date</th><th>Total</th><th>Entered</th><th>Highest</th><th>Average</th><th></th></tr></thead><tbody>${T.map(t=>{const k=cnt(t);return`<tr><td><b>${esc(t.title)}</b></td><td>${esc(serName(t.seriesId)||'—')}</td><td>${fd(t.date)}</td><td>${t.total}</td><td>${k.mk} of ${ns} marked${k.ab?` · <span class="down">${k.ab} absent</span>`:''}</td><td>${t.highest??'—'}</td><td>${t.avg!=null?Number(t.avg).toFixed(1):'—'}</td><td><button class="btn sm" data-act="openTest" data-id="${t.id}">Enter marks</button> ${hasPerm('students')&&(k.mk||k.ab)?`<button class="btn sm teal" data-act="shareRes" data-id="${t.id}">📲 Parents</button> `:''}<button class="btn sm red" data-act="delTest" data-id="${t.id}">Delete</button></td></tr>`}).join('')}</tbody></table></div>${T.length?'':`<p class="muted">${ser?'No tests in this series yet.':'No tests yet. Add one with “New test”.'}</p>`}</div>`}
function studentsView(){const sid=subSel(),c=clsSel(),st=students(c);
  return top('My students',`${esc(subj(sid).name)} performance by student`)+filterBar(sid,c)+`<div class="card"><div class="scroll"><table class="stack"><thead><tr><th>Roll</th><th>Name</th><th>Average</th><th>Trend</th><th>Attendance</th></tr></thead><tbody>${st.map(u=>{const a=att(u.id,sid),av=avgPct(u.id,sid);return`<tr><td>${esc(u.roll)}</td><td><b>${esc(u.name)}</b></td><td>${av==null?'—':av+'%'}</td><td>${trendWord(myResults(u.id,sid))||'—'}</td><td>${a.n?`<span class="${a.pct<75?'down':''}">${a.pct}%</span>`:'—'}</td></tr>`}).join('')}</tbody></table></div>${st.length?'':'<p class="muted">No students in this class yet.</p>'}</div>`}
function notesView(){const sid=subSel(),L=D.notes.filter(n=>me.role!=='teacher'||n.subjectId===sid).sort((a,b)=>b.date.localeCompare(a.date));
  return top('Notes',me.role==='teacher'?`Upload ${esc(subj(sid).name)} notes for your classes`:'Upload notes for any subject')+`<div class="grid g2"><div class="card"><h3>Upload notes</h3><form id="noteForm"><label for="nsub">Subject</label>${me.role==='teacher'?`<select id="nsub" class="tsubpick" data-for="ncls">${opt(mySubs().map(s=>[s,subj(s).name]),sid)}</select>`:`<select id="nsub">${opt(D.subjects.map(s=>[s.id,s.name]))}</select>`}<label for="ncls">Class</label><select id="ncls">${opt((me.role==='teacher'?myCls(sid):D.classes).map(x=>[x,x]))}</select><label for="ntitle">Title</label><input id="ntitle" required placeholder="Chapter 3 summary"><label for="ndesc">Short description</label><input id="ndesc">
  <label for="nfile">File (PDF, Word or picture, up to 600 KB)</label><input id="nfile" type="file"><label for="nlink">…or a link, e.g. a Google Drive file for bigger PDFs</label><input id="nlink" type="url" placeholder="https://drive.google.com/…"><div class="err" id="nerr"></div><button class="btn teal">Upload</button></form></div>
  <div class="card"><h3>Uploaded</h3>${notesList(L,true)}</div></div>`}
function noticesView(){return top('Notices')+`<div class="grid g2"><div class="card"><h3>Post a notice</h3><form id="noticeForm"><label for="ntt">Title</label><input id="ntt" required><label for="ntb">Message</label><textarea id="ntb" rows="4" required></textarea><label for="nta">Who should see it</label><select id="nta">${opt([...(me.role!=='teacher'?[['all','Everyone']]:[]),...D.classes.map(x=>[x,x+' students'])])}</select><button class="btn teal" style="margin-top:12px">Post notice</button></form></div><div class="card"><h3>All notices</h3>${noticesList(visibleNotices())}</div></div>`}
Object.assign(V.teacher,{attendance:attendanceView,marks:marksView,students:studentsView,notes:notesView,notices:noticesView,profile:()=>top('My profile')+`<div class="grid g2"><div class="card"><h3>Details</h3><div class="dl"><div><span>Name</span><b>${esc(me.name)}</b></div><div><span>Email</span><b>${esc(me.email)}</b></div><div><span>Teaches</span><b>${myAssign().map(x=>esc(subj(x.s).name+' · '+x.c+(x.sec?' ('+x.sec+')':''))).join('<br>')||'Not assigned yet'}</b></div></div><p class="muted">The principal manages your details and access.</p></div>${pwCard()}</div>`});

/* ================= ADMIN (principal + office staff) ================= */
V.admin.home=()=>{const st=students(),m=today().slice(0,7),F=D.fees.filter(f=>f.month===m),coll=F.reduce((s,f)=>s+(f.paidAmount||0),0),exp=F.reduce((s,f)=>s+(f.amount||0),0),un=F.filter(f=>f.status!=='paid').length;
  const withAtt=st.filter(u=>att(u.id).n),avA=withAtt.length?Math.round(withAtt.reduce((s,u)=>s+att(u.id).pct,0)/withAtt.length):null,ap=applicants().length,rq=openReq().length;
  const first=isP()&&!D.users.some(u=>u.role==='teacher');
  return banner(isP()?'Principal’s office':'Office portal',`${fd(today())} · ${isP()?'You have full control of the academy.':'Access given by the principal: '+(me.perms||[]).map(p=>PERMS.find(x=>x[0]===p)?.[1].split(' (')[0]).join(', ')}`)+
  (first?`<div class="okbox">Welcome! Start here: 1) check <a href="#" data-act="go" data-v="settings">Settings</a> (classes, subjects, fee), 2) add your <a href="#" data-act="go" data-v="teachers">teachers</a>, 3) share the portal link with students so they can apply.</div>`:'')+
  `<div class="grid g4"><div class="stat hero2"><span>Students</span>${num(st.length)}<small>${D.classes.map(c=>students(c).length+' in '+c).join(' · ')}</small></div>${isP()?`<div class="stat"><span>Teachers</span>${num(D.users.filter(u=>u.role==='teacher'&&u.status==='active').length)}<small>${D.subjects.length} subjects</small></div>`:''}
  ${hasPerm('fees')?`<div class="stat"><span>Fee collected · ${fm(m).split(' ')[0]}</span>${num(coll,'Rs ')}<small>of ${rs(exp)} · ${un} unpaid</small></div>`:''}${hasPerm('attendance')?`<div class="stat"><span>Average attendance</span>${avA==null?'<b>—</b>':num(avA,'','%')}</div>`:''}</div>
  ${hasPerm('students')&&(ap||rq)?`<div class="card" style="margin-top:16px;border-color:var(--gold)"><h3>Waiting for you <button class="btn sm gold" data-act="go" data-v="approvals">Open approvals</button></h3><p style="margin:0">${ap?`<b>${ap}</b> new admission application${ap>1?'s':''}`:''}${ap&&rq?' and ':''}${rq?`<b>${rq}</b> profile change request${rq>1?'s':''}`:''}.</p></div>`:''}
  <div class="grid g2" style="margin-top:16px">${hasPerm('marks')?`<div class="card"><h3>Subject averages</h3>${D.subjects.map(s=>{const v=st.map(u=>avgPct(u.id,s.id)).filter(x=>x!=null);const tn=D.users.find(u=>u.role==='teacher'&&u.subjectId===s.id)?.name;return barRow(s.name+(tn?' · '+tn:''),v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length):null)}).join('')}</div>`:''}
  <div class="card"><h3>Needs attention</h3><div class="list">${st.filter(u=>(att(u.id).n&&att(u.id).pct<75)||due(u.id).length>1).map(u=>`<div class="row"><a href="#" data-act="stu" data-id="${u.id}" style="color:inherit;font-weight:700">${esc(u.name)}</a><span>${att(u.id).n&&att(u.id).pct<75?`<span class="badge b-warn">Attendance ${att(u.id).pct}%</span> `:''}${due(u.id).length>1?`<span class="badge b-bad">${due(u.id).length} months fee due</span>`:''}</span></div>`).join('')||'<p class="muted">Everyone is on track.</p>'}</div></div></div>`};
V.admin.approvals=()=>{const A=applicants(),Q=openReq();
  return top('Approvals','New admissions and profile change requests. Nothing changes on a student’s profile until it is approved.')+
  `<div class="card"><h3>New admission applications <span class="badge b-gold">${A.length}</span></h3>${A.length?`<div class="scroll"><table class="stack"><thead><tr><th>Applied</th><th>Name</th><th>Father’s name</th><th>B-Form / CNIC</th><th>Class</th><th>Email</th><th></th></tr></thead><tbody>${A.map(u=>`<tr><td>${fd(u.appliedOn)}</td><td><b>${esc(u.name)}</b></td><td>${esc(u.father)}</td><td>${esc(u.cnic)}${dupCnic(u)?' <span class="badge b-bad">Same CNIC as '+esc(dupCnic(u).name)+'</span>':''}</td><td>${esc(u.cls)}</td><td>${u.emailVerified?'<span class="badge b-ok">Verified</span>':'<span class="badge b-warn">Not verified yet</span>'}</td><td><button class="btn sm gold" data-act="review" data-id="${u.id}">Review</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">No applications waiting.</p>'}</div>
  <div class="card" style="margin-top:16px"><h3>Profile change requests <span class="badge b-gold">${Q.length}</span></h3>${Q.length?Q.map(q=>{const u=user(q.userId);return`<div style="padding:14px 0;border-bottom:1px solid var(--line)"><div class="row"><div><b>${esc(u.name||q.name)}</b> <span class="muted">${esc(u.cls||'')} · ${esc(u.roll||'')} · ${fd(q.date)}</span></div><div style="display:flex;gap:8px"><button class="btn sm teal" data-act="reqOk" data-id="${q.id}">Approve</button><button class="btn sm red" data-act="reqNo" data-id="${q.id}">Decline</button></div></div>
   ${q.reason?`<p class="muted" style="margin:6px 0">Reason: ${esc(q.reason)}</p>`:''}<div class="diff" style="margin-top:8px"><span class="muted">Detail</span><span class="muted">Now</span><span class="muted">Requested</span>${Object.entries(q.changes||{}).map(([k,v])=>`<b>${esc(FL[k])}</b><s>${esc(u[k])||'—'}</s><ins>${esc(v)||'—'}</ins>`).join('')}${q.photo?`<b>Photo</b><span class="muted">current photo stays until approved</span><span><img src="${esc(q.photo)}" alt="Requested photo" style="width:60px;aspect-ratio:3/4;object-fit:cover;border-radius:6px;border:2px solid var(--gold)"></span>`:''}</div></div>`}).join(''):'<p class="muted">No change requests waiting.</p>'}</div>`};
V.admin.students=()=>{const c=flt.pc||'',s=flt.ps||'active',q=(flt.q||'').toLowerCase(),L=D.users.filter(u=>u.role==='student'&&(!c||u.cls===c)&&(s==='all'||u.status===s)&&(!q||[u.name,u.roll,u.email,u.father,u.cnic].join(' ').toLowerCase().includes(q))).sort((a,b)=>(a.roll||'zz').localeCompare(b.roll||'zz',undefined,{numeric:true}));
  return top('Students','Open any student to see the full record, edit details or pause access.',`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn gold" data-act="idClass">🪪 ID cards</button><button class="btn teal" data-act="addStudent">+ Add student</button></div>`)+chips('ps',[['active','Active'],['pending','Waiting approval'],['suspended','Access paused'],['rejected','Not accepted'],['all','All']],s)+clsBar('pc',c,true)+
  `<div class="card"><input id="sq" type="search" placeholder="Search name, roll number, father’s name or CNIC" value="${esc(flt.q||'')}" style="margin-bottom:12px"><div class="scroll"><table class="stack"><thead><tr><th>Roll</th><th>Name</th><th>Class</th><th>Status</th>${hasPerm('marks')?'<th>Average</th>':''}${hasPerm('attendance')?'<th>Attendance</th>':''}<th></th></tr></thead><tbody>${L.map(u=>`<tr><td>${esc(u.roll||'—')}</td><td><b>${esc(u.name)}</b><div class="muted">s/o ${esc(u.father||'—')}</div></td><td>${esc(u.cls)}</td><td>${accBadge(u.status)}</td>${hasPerm('marks')?`<td>${u.status==='active'&&avgPct(u.id)!=null?avgPct(u.id)+'%':'—'}</td>`:''}${hasPerm('attendance')?`<td>${u.status==='active'&&att(u.id).n?att(u.id).pct+'%':'—'}</td>`:''}<td>${['pending','rejected'].includes(u.status)?`<button class="btn sm gold" data-act="review" data-id="${u.id}">Review</button>`:`<button class="btn sm ghost" data-act="stu" data-id="${u.id}">Open</button>`}</td></tr>`).join('')}</tbody></table></div>${L.length?'':'<p class="muted">No students here.</p>'}</div>`};
V.admin.teachers=()=>{const T=D.users.filter(u=>u.role==='teacher');return top('Teachers','Each teacher sees only the subjects and classes you assign. Switch access off to block sign-in at once.',`<button class="btn teal" data-act="addTeacher">+ Add teacher</button>`)+`<div class="card"><div class="scroll"><table class="stack"><thead><tr><th>Name</th><th>Teaches</th><th>Email</th><th>Access</th><th></th></tr></thead><tbody>${T.map(u=>`<tr><td><b>${esc(u.name)}</b></td><td>${u.assign?.length?u.assign.map(a=>`<div><span class="badge b-blue">${esc(subj(a.s).name)}</span> <span class="muted">${esc(a.c)}${a.sec?' · Section '+esc(a.sec):''}</span></div>`).join(''):'<span class="down">Not assigned yet. Tap Edit and Save.</span>'}</td><td>${esc(u.email)}</td><td><button class="sw${u.status==='active'?' on':''}" data-act="toggle" data-id="${u.id}" role="switch" aria-checked="${u.status==='active'}" aria-label="Access for ${esc(u.name)}"></button></td><td><button class="btn sm ghost" data-act="editTeacher" data-id="${u.id}">Edit</button> <button class="btn sm red" data-act="delUser" data-id="${u.id}">Remove</button></td></tr>`).join('')}</tbody></table></div>${T.length?'':'<p class="muted">No teachers yet. Add one with “Add teacher”.</p>'}</div>`};
V.admin.staff=()=>{const S=D.users.filter(u=>u.role==='staff');return top('Staff and access','Give office staff only the parts of the principal’s portal they need.',`<button class="btn teal" data-act="addStaff">+ Add staff</button>`)+`<div class="grid g2">${S.map(u=>`<div class="card"><h3>${esc(u.name)} <button class="sw${u.status==='active'?' on':''}" data-act="toggle" data-id="${u.id}" role="switch" aria-checked="${u.status==='active'}" aria-label="Access for ${esc(u.name)}"></button></h3><p class="muted" style="margin-top:-6px">${esc(u.email)}</p>${PERMS.map(([p,l])=>`<label class="perm"><input type="checkbox" data-act="perm" data-id="${u.id}" data-p="${p}"${(u.perms||[]).includes(p)?' checked':''}> ${esc(l)}</label>`).join('')}<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm ghost" data-act="editStaff" data-id="${u.id}">Edit name</button><button class="btn sm ghost" data-act="resetPw" data-id="${u.id}">Send password reset</button><button class="btn sm red" data-act="delUser" data-id="${u.id}">Remove</button></div></div>`).join('')||'<div class="card"><p class="muted">No staff yet.</p></div>'}</div>
  <p class="muted" style="margin-top:14px">Only the principal can manage teachers, staff and settings. Ticks save at once.</p>`};
Object.assign(V.admin,{marks:marksView,attendance:attendanceView,notes:notesView,notices:noticesView});
V.admin.fees=()=>{const m=flt.fm||today().slice(0,7),c=flt.pc||'',st=students(c);const months=[...new Set([today().slice(0,7),...D.fees.map(f=>f.month)])].sort().reverse();
  const F=st.map(u=>({u,f:D.fees.find(f=>f.studentId===u.id&&f.month===m)}));const coll=F.reduce((s,x)=>s+(x.f?.paidAmount||0),0),exp=F.reduce((s,x)=>s+(x.f?.amount||0),0);
  return top('Fees','Record payments, see who has paid, and upload challans.',`<button class="btn teal" data-act="genFees" data-m="${m}">Create ${esc(fm(m))} fee for all</button>`)+
  `<div class="form2" style="margin-bottom:12px"><div><label for="fmsel">Month</label><select id="fmsel" data-f="fm">${opt(months.map(x=>[x,fm(x)]),m)}</select></div><div><label for="cb_pc">Class</label><select id="cb_pc" data-f="pc">${opt([['','All classes'],...D.classes.map(x=>[x,x])],c)}</select></div></div>`+
  `<div class="grid g4" style="margin-bottom:16px"><div class="stat hero2"><span>Collected</span>${num(coll,'Rs ')}<small>of ${rs(exp)}</small></div><div class="stat"><span>Paid</span>${num(F.filter(x=>x.f?.status==='paid').length)}</div><div class="stat"><span>Unpaid</span><b style="color:var(--bad)">${F.filter(x=>x.f&&x.f.status!=='paid').length}</b></div><div class="stat"><span>No fee created</span>${num(F.filter(x=>!x.f).length)}</div></div>
  <div class="card"><div class="scroll"><table class="stack"><thead><tr><th>Student</th><th>Fee</th><th>Status</th><th>Paid</th><th>Remaining</th><th>Paid on</th><th>Challan</th><th></th></tr></thead><tbody>${F.map(({u,f})=>`<tr><td><b>${esc(u.name)}</b><div class="muted">${esc(u.roll)}</div></td><td>${f?rs(f.amount):'—'}</td><td>${f?statusBadge(f.status):'<span class="muted">Not created</span>'}</td><td>${f?rs(f.paidAmount):''}</td><td>${f&&f.amount>(f.paidAmount||0)?`<b class="down">${rs(f.amount-(f.paidAmount||0))}</b>${f.dueBy?`<div class="muted">by ${fd(f.dueBy)}</div>`:''}`:f?'—':''}</td><td>${f?fd(f.paidOn):''}</td><td>${f?(f.challan?`<button class="btn sm ghost" data-act="dl" data-kind="challan" data-id="${f.id}">View</button> <button class="btn sm red" data-act="rmChallan" data-id="${f.id}">Remove</button>`:`<button class="btn sm ghost" data-act="upChallan" data-id="${f.id}">Upload</button>`):''}</td><td>${f?`<button class="btn sm" data-act="pay" data-id="${f.id}">${f.status==='paid'?'Edit':f.status==='partial'?'Add payment':'Record payment'}</button>`:`<button class="btn sm ghost" data-act="mkFee" data-s="${u.id}" data-m="${m}">Create</button>`}</td></tr>`).join('')}</tbody></table></div>${F.length?'':'<p class="muted">No active students yet.</p>'}</div><input type="file" id="challanFile" hidden accept="image/*,.pdf">`};
V.admin.settings=()=>{const s=D.settings;return top('Settings','Academy name, logo, classes and subjects.')+`<div class="grid g2"><div class="card"><h3>Academy</h3><form id="setForm"><label for="stname">Academy name</label><input id="stname" value="${esc(s.name)}" required><label for="sttag">Motto</label><input id="sttag" value="${esc(s.tagline)}"><label for="stadr">Academy address (shown on ID cards and sheets)</label><input id="stadr" value="${esc(s.address||'')}" placeholder="e.g. Main Boulevard, Johar Town, Lahore"><label for="stph">Academy phone</label><input id="stph" value="${esc(s.phone||'')}" placeholder="e.g. 0300-1234567" inputmode="tel"><label for="stsec">Sections (e.g. A, B; leave empty if you have none)</label><input id="stsec" value="${esc((s.sections||[]).join(', '))}" placeholder="A, B"><label class="perm" style="margin-top:14px"><input type="checkbox" id="stmail"${s.emailOn?' checked':''}> Send automatic emails (absence and new marks). Turn on only after setting up the Gmail helper.</label><label for="stfee">Default monthly fee (Rs)</label><input id="stfee" type="number" min="0" value="${s.fee}"><label for="stlogo">Logo (up to 300 KB)</label><div style="display:flex;gap:12px;align-items:center"><div class="sbrand" style="border:0;padding:0"><div class="tile" style="width:54px">${crest()}</div></div><input id="stlogo" type="file" accept="image/*"></div>${s.logo?'<button type="button" class="btn sm red" style="margin-top:8px" data-act="rmLogo">Use the original logo</button>':''}<button class="btn" style="margin-top:16px">Save</button></form></div>
  <div class="card"><h3>Classes and their subjects <span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm gold" data-act="quickCls">⚡ Standard classes</button><button class="btn sm teal" data-act="addCls">+ Add class</button></span></h3>
  <div class="list">${D.classes.map(c=>{const S=D.subjects.filter(s=>!s.classes?.length||s.classes.includes(c));return`<div><div class="row"><b>${esc(c)}</b><span style="display:flex;gap:6px"><button class="btn sm ghost" data-act="editCls" data-v="${esc(c)}">Subjects</button><button class="btn sm red" data-act="rmCls" data-v="${esc(c)}" aria-label="Remove ${esc(c)}">✕</button></span></div><div class="muted" style="margin-top:4px">${S.length?S.map(s=>esc(s.name)).join(' · '):'No subjects yet'}</div></div>`}).join('')}</div>
  <p class="muted" style="margin:16px 0 6px">All subjects (tap to rename)</p><div class="chips">${D.subjects.map(s=>`<span class="chip" style="display:inline-flex;gap:8px;align-items:center"><a href="#" data-act="editSub" data-id="${esc(s.id)}" style="color:inherit;text-decoration:none">${esc(s.name)}</a> <a href="#" data-act="rmSub" data-id="${esc(s.id)}" aria-label="Remove ${esc(s.name)}" style="color:var(--bad);text-decoration:none;font-weight:800">✕</a></span>`).join('')}</div>
  <form id="subForm" class="row" style="flex-wrap:nowrap"><input id="newsub" placeholder="Add a subject, e.g. Computer Science" required><button class="btn">Add</button></form></div></div>`};
V.admin.account=()=>top('My account','Your own sign-in details.')+`<div class="grid g2"><div class="card"><h3>Details</h3>${isP()?`<form id="acctForm"><label for="acname">Name shown in the portal</label><input id="acname" value="${esc(me.name)}" required><label for="acph">My WhatsApp / phone number (shown to parents in messages)</label><input id="acph" value="${esc(me.phone||'')}" inputmode="tel" placeholder="03xx-xxxxxxx"><label>Email</label><input value="${esc(me.email)}" disabled><button class="btn" style="margin-top:12px">Save</button></form>`:`<div class="dl"><div><span>Name</span><b>${esc(me.name)}</b></div><div><span>Email</span><b>${esc(me.email)}</b></div></div>`}</div>${pwCard()}</div>`;

/* ================= modals ================= */
function modal(h){closeModal();const m=document.createElement('div');m.className='modal';m.id='modal';m.innerHTML=`<div role="dialog" aria-modal="true">${h}</div>`;m.addEventListener('click',e=>{if(e.target===m)closeModal()});document.body.append(m);m.querySelector('input:not([disabled]),select,button')?.focus()}
function closeModal(){$('#modal')?.remove()}
const mfoot=label=>`<div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap"><button class="btn">${label}</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div>`;
const lockEmail=p=>{const e=$('#'+p+'email');if(e){e.disabled=true;e.title='The sign-in email cannot be changed here'}};
function testModal(t){const sid=t?.subjectId||subSel();modal(`<h2>${t?'Edit test':'New test'}</h2><p class="muted">${esc(subj(sid).name)}</p><form id="testForm" data-id="${t?.id||''}" data-sub="${sid}"><div class="form2"><div><label for="tt">Test title</label><input id="tt" required value="${esc(t?.title||'')}" placeholder="Chapter 4 test"></div><div><label for="tsub">Subject</label>${me.role==='teacher'?`<select id="tsub" class="tsubpick" data-for="tc">${opt(mySubs().map(s=>[s,subj(s).name]),sid)}</select>`:`<select id="tsub">${opt(D.subjects.map(s=>[s.id,s.name]),sid)}</select>`}</div></div><div class="form2"><div><label for="tc">Class</label><select id="tc">${opt((me.role==='teacher'?myCls(sid):D.classes).map(x=>[x,x]),t?.cls||clsSel())}</select></div><div><label for="td">Date</label><input id="td" type="date" required value="${t?.date||today()}"></div><div><label for="tm">Total marks</label><input id="tm" type="number" min="1" required value="${t?.total||25}"></div><div><label for="tser">Test series</label><select id="tser"><option value="">Not part of a series</option>${opt(seriesList().map(s=>[s.id,s.name]),t?.seriesId||flt.ser||'')}</select></div></div>${mfoot('Save test')}</form>`)}
function marksModal(t){if(!can(t.subjectId,'marks'))return toast('You can only manage your own subject.');const st=students(t.cls),m=D.marks[t.id]||{};
  modal(`<h2>${esc(t.title)}</h2><p class="muted">${esc(subj(t.subjectId).name)} · ${esc(t.cls)} · ${fd(t.date)} · out of ${t.total} · <a href="#" data-act="editTest" data-id="${t.id}" style="color:var(--teal)">Edit details</a></p><form id="marksForm" data-id="${t.id}"><div class="list">${st.map(u=>`<div class="row"><div><b>${esc(u.name)}</b> <span class="muted">${esc(u.roll)}</span>${m[u.id]==='A'?' <span class="badge b-bad">Absent</span>':''}</div><div style="display:flex;gap:10px;align-items:center"><input type="number" min="0" max="${t.total}" step="0.5" style="width:96px" id="mk_${u.id}" value="${typeof m[u.id]==='number'?m[u.id]:''}" ${m[u.id]==='A'?'disabled':''} aria-label="Marks for ${esc(u.name)}"><label style="margin:0;display:flex;gap:6px;align-items:center;color:var(--ink)"><input type="checkbox" id="ab_${u.id}" ${m[u.id]==='A'?'checked':''} style="width:20px;height:20px" data-act="absent" data-s="${u.id}"> Absent</label></div></div>`).join('')||'<p class="muted">No students in this class yet.</p>'}</div><div class="err" id="merr"></div>${mfoot('Save marks')}</form>`)}
function reviewModal(u){const dup=dupCnic(u);modal(`<div class="row"><h2>Review application</h2>${u.emailVerified?'<span class="badge b-ok">Email verified ✓</span>':'<span class="badge b-warn">Email not verified yet</span>'}</div><p class="muted">Applied ${fd(u.appliedOn)}. Correct anything that is wrong, give a roll number, then approve.</p>${dup?`<div class="warnbox">Another student (${esc(dup.name)}) has the same B-Form / CNIC number.</div>`:''}
  <form id="reviewForm" data-id="${u.id}"><div class="photorow">${photoBox('r_',null,false)}<p class="muted" style="margin:0">Check that the photo matches the student before approving.</p></div>${detailFields(u,'r_')}<div class="form2"><div><label for="r_roll">Roll number <span class="req">*</span></label><input id="r_roll" required value="${esc(u.roll||nextRoll(u.cls))}"></div>${secSelect('r_sec',u.section)}<div><label for="r_reason">Reason if not accepting</label><input id="r_reason" placeholder="e.g. CNIC number does not match"></div></div><div class="err" id="rerr"></div>
  ${u.emailVerified?'':'<p class="note" style="margin-top:12px">The student has not tapped the link in their email yet. Approve only once the email shows as verified, so you know it is really theirs.</p>'}
  <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap"><button class="btn teal" data-mode="approve"${u.emailVerified?'':' disabled'}>Approve and open account</button><button class="btn ghost" data-mode="save">Save changes only</button><button class="btn red" data-mode="reject">Do not accept</button></div></form>`);lockEmail('r_');fillPhoto('r_',u.id)}
function studentModal(u){const F=feesOf(u.id);modal(`<div class="photorow">${photoBox('m_',null,hasPerm('students'),'Change photo')}<div><div class="row" style="justify-content:flex-start"><h2>${esc(u.name)}</h2>${accBadge(u.status)}</div><p class="muted" style="margin:0">${esc(u.cls)} · Roll ${esc(u.roll)} · approved ${fd(u.approvedOn)}</p></div></div><input type="hidden" id="m_uid" value="${u.id}">
  ${hasPerm('marks')||hasPerm('attendance')||hasPerm('fees')?`<div class="grid g4" style="margin:14px 0">${hasPerm('marks')?`<div class="stat"><span>Average</span><b>${avgPct(u.id)??'—'}${avgPct(u.id)!=null?'%':''}</b></div>`:''}${hasPerm('attendance')?`<div class="stat"><span>Attendance</span><b>${att(u.id).n?att(u.id).pct+'%':'—'}</b></div>`:''}${hasPerm('fees')?`<div class="stat"><span>Fee months due</span><b>${due(u.id).length}</b></div>`:''}</div>`:''}
  <h3 style="font-size:16px;margin-top:10px">Details</h3>${detailsList(u)}
  ${hasPerm('marks')?`<h3 style="font-size:16px;margin-top:16px">Subjects</h3><table><thead><tr><th>Subject</th><th>Average</th><th>Trend</th>${hasPerm('attendance')?'<th>Attendance</th>':''}</tr></thead><tbody>${subjFor(u.cls).map(s=>`<tr><td>${esc(s.name)}</td><td>${avgPct(u.id,s.id)??'—'}${avgPct(u.id,s.id)!=null?'%':''}</td><td>${trendWord(myResults(u.id,s.id))||'—'}</td>${hasPerm('attendance')?`<td>${att(u.id,s.id).n?att(u.id,s.id).pct+'%':'—'}</td>`:''}</tr>`).join('')}</tbody></table>`:''}
  ${hasPerm('fees')?`<h3 style="font-size:16px;margin-top:16px">Fees</h3><table><tbody>${F.map(f=>`<tr><td>${fm(f.month)}</td><td>${statusBadge(f.status)}</td><td>${rs(f.paidAmount)} / ${rs(f.amount)}</td></tr>`).join('')}</tbody></table>`:''}
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px"><button class="btn" data-act="editStudent" data-id="${u.id}">Edit details</button>${hasPerm('students')?`<button class="btn gold" data-act="idOne" data-id="${u.id}">ID card (PDF)</button>`:''}${hasPerm('marks')?`<button class="btn ghost" data-act="rcPick" data-id="${u.id}">Report card</button>`:''}<button class="btn ghost" data-act="resetPw" data-id="${u.id}">Send password reset</button><button class="btn ghost" data-act="toggle" data-id="${u.id}">${u.status==='active'?'Pause access':'Restore access'}</button><button class="btn red" data-act="delUser" data-id="${u.id}">Remove student</button><button class="btn ghost" data-act="close">Close</button></div>`);fillPhoto('m_',u.id)}
function studentForm(u){modal(`<h2>${u?'Edit student':'Add student'}</h2><p class="muted">${u?'Changes you save here apply at once.':'Added by the office, so no approval is needed. Give the student this email and password to sign in.'}</p><form id="stuForm" data-id="${u?.id||''}">${u?'':`<div class="photorow">${photoBox('f_',pending.f_,true,'Passport-size photo <span class="req">*</span>')}</div>`}${detailFields(u,'f_')}<div class="form2"><div><label for="f_roll">Roll number <span class="req">*</span></label><input id="f_roll" required value="${esc(u?.roll||nextRoll(D.classes[0]))}"></div>${secSelect('f_sec',u?.section)}${u?'':'<div><label for="fpw">Password <span class="req">*</span></label><input id="fpw" type="password" required minlength="6" autocomplete="new-password"></div>'}</div><div class="err" id="ferr"></div>${mfoot('Save')}</form>`);if(u)lockEmail('f_')}
function changeModal(){delete pending.q_;modal(`<h2>Request a change</h2><p class="muted">Edit only what is wrong. The office approves it before your profile changes.</p><form id="reqForm"><div class="photorow">${photoBox('q_',photoCache[me.id],true,'New photo (only if it needs changing)')}</div>${detailFields(me,'q_')}<label for="q_reason">Why do you need this change? <span class="req">*</span></label><input id="q_reason" required placeholder="e.g. new phone number"><div class="err" id="qerr"></div>${mfoot('Send request')}</form>`);lockEmail('q_');const c=$('#q_cls');if(c)c.disabled=true}
const legacyAssign=u=>u?.assign||(u?.subjectId?((u.tclasses||[]).length?u.tclasses:classesFor(u.subjectId)).map(c=>({s:u.subjectId,c,sec:u.section||''})):[]);
const arow=a=>{const c=a?.c||D.classes[0],secs=D.settings.sections||[];return`<div class="arow"><div><label>Class</label><select class="ac">${opt(D.classes.map(x=>[x,x]),c)}</select></div><div><label>Subject</label><select class="as">${opt(subjFor(c).map(x=>[x.id,x.name]),a?.s)}</select></div>${secs.length?`<div><label>Section</label><select class="asec"><option value="">All sections</option>${opt(secs.map(x=>[x,'Section '+x]),a?.sec||'')}</select></div>`:''}<button type="button" class="btn sm red" data-act="rmArow" aria-label="Remove this row">✕</button></div>`};
function teacherForm(u){const A=legacyAssign(u);modal(`<h2>${u?'Edit teacher':'Add teacher'}</h2><form id="tchForm" data-id="${u?.id||''}"><label for="hn">Name</label><input id="hn" required value="${esc(u?.name||'')}"><label for="he">Email</label><input id="he" type="email" required value="${esc(u?.email||'')}"${u?' disabled':''}><label>What does this teacher teach?</label><p class="muted" style="margin:0 0 6px">One row for each subject and class. The teacher sees only these, nothing else.</p><div id="arows">${(A.length?A:[null]).map(arow).join('')}</div><button type="button" class="btn sm ghost" data-act="addArow">+ Add another subject or class</button>${u?`<div><button type="button" class="btn sm ghost" style="margin-top:12px" data-act="resetPw" data-id="${u.id}">Send password reset email</button></div>`:'<label for="hpw">Password (give this to the teacher)</label><input id="hpw" type="password" required minlength="6" autocomplete="new-password">'}<div class="err" id="herr"></div>${mfoot('Save')}</form>`)}
function staffForm(u){modal(`<h2>${u?'Edit staff':'Add office staff'}</h2><form id="staffForm" data-id="${u?.id||''}"><label for="gn">Name</label><input id="gn" required value="${esc(u?.name||'')}"><label for="ge">Email</label><input id="ge" type="email" required value="${esc(u?.email||'')}"${u?' disabled':''}>${u?'':`<label for="gpw">Password (give this to the staff member)</label><input id="gpw" type="password" required minlength="6" autocomplete="new-password"><label>What can this person do?</label>${PERMS.map(([p,l])=>`<label class="perm"><input type="checkbox" class="np" value="${p}"${p==='students'?' checked':''}> ${esc(l)}</label>`).join('')}`}<div class="err" id="gerr"></div>${mfoot('Save')}</form>`)}
function subModal(s){modal(`<h2>${esc(s.name)}</h2><p class="muted">Rename the subject, or choose its classes. Leave all unticked to show it in every class.</p><form id="subEdit" data-id="${esc(s.id)}"><label for="se_name">Subject name</label><input id="se_name" required value="${esc(s.name)}"><label>Classes</label>${D.classes.map(c=>`<label class="perm"><input type="checkbox" class="sc" value="${esc(c)}"${s.classes?.includes(c)?' checked':''}> ${esc(c)}</label>`).join('')}${mfoot('Save')}</form>`)}
/* ================= MOMENTS (events, photos, videos) ================= */
(()=>{const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600&display=swap';document.head.append(l);
 const s=document.createElement('style');s.textContent=`.ur{font-family:"Noto Nastaliq Urdu",serif;direction:rtl;text-align:right;line-height:2.1}
 .evgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:16px}
 .ev{background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;cursor:pointer;text-align:start;padding:0;transition:transform .25s,box-shadow .25s}
 .ev:hover{transform:translateY(-4px);box-shadow:0 14px 30px rgba(9,39,73,.14)}
 .ev .cov{aspect-ratio:4/3;background:linear-gradient(140deg,#037087,#092749);display:grid;place-items:center;color:#fff;overflow:hidden}.ev .cov img{width:100%;height:100%;object-fit:cover;transition:transform .5s}.ev:hover .cov img{transform:scale(1.05)}
 .ev .bd{padding:12px 14px}.ev .bd b{display:block;font-size:16px}.ev .bd .ur{font-size:15px;color:var(--mute);margin-top:2px;text-align:left}.ur.l{text-align:left}
 .ph{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,180px),1fr));gap:8px}
 .ph button{padding:0;border:0;border-radius:10px;overflow:hidden;aspect-ratio:1;cursor:zoom-in;background:var(--sky);position:relative}.ph img{width:100%;height:100%;object-fit:cover;transition:transform .4s}.ph button:hover img{transform:scale(1.06)}
 .ph .x{position:absolute;top:6px;right:6px;width:30px;height:30px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;display:grid;place-items:center;font-weight:800;cursor:pointer}
 .vid{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000}.vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
 .lb{position:fixed;inset:0;background:rgba(3,10,22,.94);z-index:40;display:grid;place-items:center;animation:fade .2s both}.lb img{max-width:94vw;max-height:84vh;border-radius:8px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
 .lb button{position:absolute;min-width:48px;min-height:48px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;font-size:22px;cursor:pointer}.lb .p{left:14px;top:50%}.lb .n{right:14px;top:50%}.lb .c{right:14px;top:14px}.lb span{position:absolute;bottom:16px;color:#cfe0ea;font-size:14px}`;document.head.append(s)})();
const canEv=()=>hasPerm('events');
let evPhotos={};
const ytId=u=>{const m=String(u).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/))([\w-]{11})/);return m?m[1]:null};
function compress(file,max,q){return new Promise((ok,no)=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{let w=img.naturalWidth,h=img.naturalHeight,k=Math.min(1,max/Math.max(w,h));
  const c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
  let d=c.toDataURL('image/jpeg',q);while(d.length>850000&&q>.35){q-=.1;d=c.toDataURL('image/jpeg',q)}ok({data:d,w:c.width,h:c.height})};img.onerror=()=>{URL.revokeObjectURL(url);no(new Error('Not a picture: '+file.name))};img.src=url})}
async function loadPhotos(eid){if(evPhotos[eid])return;const x=await rows('eventPhotos',where('eventId','==',eid));evPhotos[eid]=x.sort((a,b)=>(a.order||0)-(b.order||0))}
function momentsView(){const ev=flt.ev&&D.events.find(e=>e.id===flt.ev);if(ev)return eventView(ev);
  const L=[...D.events].sort((a,b)=>b.date.localeCompare(a.date));
  return`<div class="banner">${D.settings.logo?'':'<img class="wm" src="mark.webp" alt="">'}<div class="row" style="align-items:flex-end"><div><h1>Academy Moments</h1><p class="ur l" style="font-size:20px;margin:6px 0 0;color:var(--gold2)">یادگار لمحات</p></div>${canEv()?'<button class="btn gold" data-act="newEvent">+ New event</button>':''}</div></div>`+
  (L.length?`<div class="evgrid">${L.map(e=>`<button class="ev" data-act="openEvent" data-id="${e.id}"><div class="cov">${e.cover?`<img src="${esc(e.cover)}" alt="" loading="lazy">`:'<b style="font-size:40px">✦</b>'}</div><div class="bd"><b>${esc(e.title)}</b>${e.titleUr?`<div class="ur">${esc(e.titleUr)}</div>`:''}<div class="muted">${fd(e.date)} · ${e.photoCount||0} photo${e.photoCount===1?'':'s'}${e.videos?.length?` · ${e.videos.length} video${e.videos.length>1?'s':''}`:''}</div></div></button>`).join('')}</div>`
  :`<div class="card" style="text-align:center;padding:40px 18px"><p style="font-size:18px;margin:0 0 6px"><b>No events yet</b></p><p class="muted" style="margin:0">${canEv()?'Add your first event with “New event”: a party, a prize day, a trip.':'Photos and videos of academy events will appear here.'}</p></div>`)}
function eventView(e){const P=evPhotos[e.id];if(!P){loadPhotos(e.id).then(()=>{if(flt.ev===e.id&&view==='moments')rerender()}).catch(x=>toast(errMsg(x)))}
  const vids=(e.videos||[]).filter(v=>safeUrl(v.url));
  return`<div class="top"><div><a href="#" data-act="flt" data-k="ev" data-v="" style="color:var(--teal);font-weight:700;text-decoration:none">← All events</a><h1 style="margin-top:8px">${esc(e.title)}</h1>${e.titleUr?`<p class="ur l" style="font-size:22px;margin:4px 0 0;color:var(--ink)">${esc(e.titleUr)}</p>`:''}<p>${fd(e.date)}</p></div>${canEv()?`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-act="editEvent" data-id="${e.id}">Edit</button><button class="btn teal" data-act="addPhotos" data-id="${e.id}">+ Add photos</button><button class="btn red" data-act="delEvent" data-id="${e.id}">Delete event</button></div>`:''}</div>
  ${e.descEn||e.descUr?`<div class="grid g2" style="margin-bottom:16px">${e.descEn?`<div class="card"><h3>About this event</h3><p style="margin:0;white-space:pre-line">${esc(e.descEn)}</p></div>`:''}${e.descUr?`<div class="card"><h3 class="ur" style="display:block;font-size:18px">تفصیل</h3><p class="ur" style="margin:0;white-space:pre-line;font-size:17px">${esc(e.descUr)}</p></div>`:''}</div>`:''}
  ${vids.length?`<div class="card" style="margin-bottom:16px"><h3>Videos</h3><div class="grid g2">${vids.map(v=>{const y=ytId(v.url);return y?`<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/${y}" title="Event video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>`:`<a class="btn ghost" href="${esc(v.url)}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center">▶ Watch video</a>`}).join('')}</div></div>`:''}
  <div class="card"><h3>Photos <span class="muted" style="font-weight:600">${P?P.length:e.photoCount||0}</span></h3>${!P?'<p class="muted">Loading photos…</p>':P.length?`<div class="ph">${P.map((x,i)=>`<button data-act="lb" data-i="${i}" aria-label="Open photo ${i+1}"><img src="${esc(x.data)}" alt="" loading="lazy">${canEv()?`<span class="x" data-act="delPhoto" data-id="${x.id}" role="button" aria-label="Delete photo">✕</span>`:''}</button>`).join('')}</div>`:'<p class="muted">No photos yet.</p>'}</div><input type="file" id="morePhotos" hidden multiple accept="image/*">`}
function eventForm(e){modal(`<h2>${e?'Edit event':'New event'}</h2><form id="eventForm" data-id="${e?.id||''}"><div class="form2"><div><label for="evt">Event name (English) <span class="req">*</span></label><input id="evt" required value="${esc(e?.title||'')}" placeholder="Annual prize day"></div><div><label for="evtu">Event name (Urdu)</label><input id="evtu" class="ur" dir="rtl" value="${esc(e?.titleUr||'')}" placeholder="سالانہ تقسیم انعامات"></div></div>
  <label for="evd">Date <span class="req">*</span></label><input id="evd" type="date" required value="${e?.date||today()}" max="${today()}">
  <label for="eve">What happened (English)</label><textarea id="eve" rows="4" placeholder="Students received prizes for…">${esc(e?.descEn||'')}</textarea>
  <label for="evu">تفصیل (Urdu)</label><textarea id="evu" class="ur" dir="rtl" rows="4">${esc(e?.descUr||'')}</textarea>
  ${e?'':'<label for="evp">Photos (choose as many as you like; they are made smaller automatically)</label><input id="evp" type="file" multiple accept="image/*">'}
  <label for="evv">Videos: paste YouTube or Google Drive links, one per line</label><textarea id="evv" rows="3" placeholder="https://youtu.be/…">${esc((e?.videos||[]).map(v=>v.url).join('\n'))}</textarea>
  <p class="muted" style="margin:6px 0 0">Tip: upload a video to YouTube as “Unlisted” so only people with the link can see it, then paste the link here.</p>
  <div class="err" id="everr"></div><p class="muted" id="evprog"></p>${mfoot(e?'Save':'Create event')}</form>`)}
async function uploadPhotos(eid,files,start){const prog=t=>{const p=$('#evprog');if(p)p.textContent=t;else toast(t)};let n=0,cover=null;
  for(const f of files){prog(`Uploading photo ${n+1} of ${files.length}…`);const big=await compress(f,1600,.82);if(!cover)cover=(await compress(f,520,.7)).data;
    const pid=uid();await setDoc(doc(db,'eventPhotos',pid),{eventId:eid,data:big.data,w:big.w,h:big.h,order:start+n,by:me.id});(evPhotos[eid]??=[]).push({id:pid,eventId:eid,data:big.data,order:start+n});n++}
  return{n,cover}}
function lightbox(i){const P=evPhotos[flt.ev]||[];if(!P.length)return;let k=i;const el=document.createElement('div');el.className='lb';el.setAttribute('role','dialog');el.setAttribute('aria-label','Photo viewer');
  const show=()=>{el.innerHTML=`<img src="${esc(P[k].data)}" alt="Event photo ${k+1}"><button class="p" aria-label="Previous">‹</button><button class="n" aria-label="Next">›</button><button class="c" aria-label="Close">✕</button><span>${k+1} / ${P.length}</span>`};
  const go=d=>{k=(k+d+P.length)%P.length;show()},close=()=>{el.remove();removeEventListener('keydown',key)},key=e=>{if(e.key==='ArrowLeft')go(-1);else if(e.key==='ArrowRight')go(1);else if(e.key==='Escape')close()};
  el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b){if(e.target===el)close();return}b.classList.contains('p')?go(-1):b.classList.contains('n')?go(1):close()});
  let x0=null;el.addEventListener('touchstart',e=>x0=e.touches[0].clientX,{passive:true});el.addEventListener('touchend',e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>50)go(dx<0?1:-1);x0=null});
  addEventListener('keydown',key);show();document.body.append(el);el.querySelector('.c').focus()}
V.student.moments=momentsView;V.teacher.moments=momentsView;V.admin.moments=momentsView;
/* ================= SERIES, DOWNLOADS, ID CARDS, REPORT CARDS ================= */
const seriesList=()=>[...(D.series||[])].sort((a,b)=>(b.date||'').localeCompare(a.date||''));
const serName=id=>(D.series||[]).find(s=>s.id===id)?.name||'';
const rcSeriesFor=u=>seriesList().filter(s=>D.tests.some(t=>t.seriesId===s.id&&t.cls===u.cls));
let logoJ=null;
async function acad(){if(!logoJ)logoJ=await jpeg(D.settings.logo||LOGO,600).catch(()=>null);const s=D.settings;return{name:s.name,tagline:s.tagline,address:s.address||'',phone:s.phone||'',logo:logoJ}}
function saveFile(bytes,name,mime){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:mime}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
const fname=(...p)=>p.filter(Boolean).join('_').replace(/[^A-Za-z0-9_-]+/g,'-').replace(/-+/g,'-');
const PDFM='application/pdf',DOCM='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
function seriesModal(){modal(`<h2>New test series</h2><form id="seriesForm"><label for="sn">Name</label><input id="sn" required placeholder="Series ${(D.series||[]).length+1} – ${new Date().toLocaleDateString('en-GB',{month:'long'})}" value="Series ${(D.series||[]).length+1}"><label for="sd">Starts on</label><input id="sd" type="date" required value="${today()}">${mfoot('Create series')}</form>`)}
function awardModal(){const T=me.role==='teacher',cls=T?myCls(subSel()):D.classes;
  modal(`<h2>Download award list</h2><p class="muted">A blank sheet with every student's name, to write marks by hand.</p><form id="awardForm"><div class="form2">
  <div><label for="aw_c">Class</label><select id="aw_c">${opt(cls.map(c=>[c,c]),clsSel())}</select></div>
  <div><label for="aw_s">Subject</label>${T?`<select id="aw_s" class="tsubpick" data-for="aw_c">${opt(mySubs().map(s=>[s,subj(s).name]),subSel())}</select>`:`<select id="aw_s"><option value="all">All subjects (one sheet)</option>${opt(D.subjects.map(s=>[s.id,s.name]),flt.sub||'')}</select>`}</div>
  <div><label for="aw_ser">Test series</label><select id="aw_ser"><option value="">Leave blank to write by hand</option>${opt(seriesList().map(s=>[s.id,s.name]))}</select></div>
  <div><label for="aw_d">Date</label><input id="aw_d" type="date" value="${today()}"></div>
  <div><label for="aw_t">Total marks per subject</label><input id="aw_t" type="number" min="1" placeholder="Leave blank to write by hand"></div></div>
  <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap"><button class="btn" data-mode="pdf">⬇ PDF</button><button class="btn teal" data-mode="docx">⬇ Word (editable)</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div></form>`)}
function registerModal(){const T=me.role==='teacher',cls=T?myCls(subSel()):D.classes,m=today().slice(0,7);
  modal(`<h2>Blank attendance register</h2><p class="muted">A monthly grid with every student's name. Sundays are shaded.</p><form id="regForm"><div class="form2">
  <div><label for="rg_c">Class</label><select id="rg_c">${opt(cls.map(c=>[c,c]),clsSel())}</select></div>
  <div><label for="rg_s">Subject</label>${T?`<select id="rg_s" class="tsubpick" data-for="rg_c">${opt(mySubs().map(s=>[s,subj(s).name]),subSel())}</select>`:`<select id="rg_s"><option value="">General (no subject)</option>${opt(D.subjects.map(s=>[s.id,s.name]),flt.sub||'')}</select>`}</div>
  <div><label for="rg_m">Month</label><input id="rg_m" type="month" value="${m}"></div></div>
  <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap"><button class="btn" data-mode="pdf">⬇ PDF</button><button class="btn teal" data-mode="docx">⬇ Word (editable)</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div></form>`)}
function awardSpec(cls,sel,serId,date,total){const st=students(cls),T=me.role==='teacher',ser=serName(serId),tt=total?'Total: '+total:'Total: ____';
  const base=st.map((u,i)=>[i+1,u.roll||'',u.name]),foot=[['Total students',String(st.length)],['Present',null],['Absent',null]];
  if(sel==='all'){const S=subjFor(cls);return{land:true,title:'AWARD LIST  -  ALL SUBJECTS',meta:[['Class',cls],['Test series',ser],['Date',fd(date)]],cols:[{t:'Sr',w:10},{t:'Roll no.',w:18},{t:'Student name',w:56,al:'left'},...S.map(s=>({t:s.name,t2:tt})),{t:'Grand total',t2:total?'Total: '+total*S.length:'Total: ____',w:24}],rows:base,foot,sigs:["Class in-charge's signature","Principal's signature"]}}
  const s=subj(sel),tn=D.users.find(u=>u.role==='teacher'&&u.subjectId===sel)?.name||(T?me.name:'');
  return{title:'AWARD LIST',meta:[['Class',cls],['Subject',s.name],['Test series',ser],['Date',fd(date)]],cols:[{t:'Sr',w:12},{t:'Roll no.',w:22},{t:'Student name',al:'left'},{t:s.name,t2:tt,w:42}],rows:base,foot,sigs:T?["Teacher's signature"]:[`Subject teacher's signature${tn?' ('+tn+')':''}`,"Principal's signature"]}}
function registerSpec(cls,sid,month){const st=students(cls),[y,mo]=month.split('-').map(Number),n=new Date(y,mo,0).getDate(),cols=[{t:'Sr',w:8},{t:'Roll',w:15},{t:'Student name',w:50,al:'left'}],shade=[];
  for(let d=1;d<=n;d++){const wd=new Date(y,mo-1,d).getDay();cols.push({t:String(d),t2:'SMTWTFS'[wd],w:5.5});if(wd===0)shade.push(cols.length-1)}cols.push({t:'Total',w:0});
  const tn=sid?D.users.find(u=>u.role==='teacher'&&u.subjectId===sid)?.name||(me.role==='teacher'?me.name:''):'';
  return{land:true,title:'ATTENDANCE REGISTER  -  '+fm(month).toUpperCase(),meta:[['Class',cls],['Subject',sid?subj(sid).name:'General'],['Teacher',tn]],cols,shade,rows:st.map((u,i)=>[i+1,u.roll||'',u.name]),rowH:6.6,font:8,foot:[['Total students',String(st.length)]],sigs:[sid?"Teacher's signature":"Class in-charge's signature","Principal's signature"]}}
async function idCards(list){const A=await acad(),out=[];for(const u of list){const src=await getPhoto(u.id);out.push({name:u.name,father:u.father,roll:u.roll,cls:u.cls,cnic:u.cnic,phones:idPhones(u).map(([k,v])=>[k.replace('’',"'"),v]),photo:src?await jpeg(src,420).catch(()=>null):null})}return idCardsPDF(A,out)}
const grade=p=>p>=80?'A1':p>=70?'A':p>=60?'B':p>=50?'C':p>=40?'D':p>=33?'E':'F';
async function reportCard(u,serId){const ser=(D.series||[]).find(s=>s.id===serId),T=D.tests.filter(t=>t.seriesId===serId&&t.cls===u.cls).sort((a,b)=>subj(a.subjectId).name.localeCompare(subj(b.subjectId).name)||a.date.localeCompare(b.date));
  if(!T.length)throw new Error('No tests in this series for '+u.cls);let tot=0,ob=0;
  const rows=T.map(t=>{const m=mark(t.id,u.id);tot+=t.total;if(typeof m==='number')ob+=m;return[subj(t.subjectId).name,t.title,fd(t.date),t.total,m==null?'-':m==='A'?'Absent':m,typeof m==='number'?Math.round(m/t.total*100)+'%':'-',t.highest??'-']});
  const pct=tot?Math.round(ob/tot*100):0,a=att(u.id),src=await getPhoto(u.id);
  return reportCardPDF(await acad(),{series:ser?.name||'',name:u.name,father:u.father,roll:u.roll,cls:u.cls,date:fd(today()),photo:src?await jpeg(src,420).catch(()=>null):null,rows,total:tot,obtained:ob,pct:pct+'%',grade:grade(pct),att:a.n?a.pct+'%':'-',result:pct>=33?'Pass':'Fail'})}
function rcPickModal(u){const S=rcSeriesFor(u);if(!S.length)return toast('No test series with tests for '+u.cls+' yet.');modal(`<h2>Report card · ${esc(u.name)}</h2><form id="rcForm" data-id="${u.id}"><label for="rc_s">Test series</label><select id="rc_s">${opt(S.map(s=>[s.id,s.name]))}</select>${mfoot('⬇ Download PDF')}</form>`)}
function idClassModal(){modal(`<h2>Print ID cards</h2><p class="muted">10 cards per A4 page, credit-card size. Cut along the borders.</p><form id="idForm"><label for="id_c">Class</label><select id="id_c">${opt(D.classes.map(c=>[c,c]))}</select>${mfoot('⬇ Download PDF')}</form>`)}

/* ================= CLASSES ⇄ SUBJECTS, SECTIONS, SERIES PLANS, WHATSAPP, EMAIL ================= */
const secSelect=(id,val)=>(D.settings.sections||[]).length?`<div><label for="${id}">Section</label><select id="${id}"><option value="">No section</option>${opt(D.settings.sections.map(x=>[x,'Section '+x]),val||'')}</select></div>`:'';
const explicit=subs=>subs.map(s=>s.classes?.length?s:{...s,classes:[...D.classes]});
function classModal(c){const isNew=!c,S=D.subjects;modal(`<h2>${isNew?'Add class':esc(c)}</h2><form id="clsEdit" data-c="${esc(c||'')}">${isNew?'<label for="ce_n">Class name</label><input id="ce_n" required placeholder="e.g. 9th Science, 1st Year ICS">':''}
  <label>Subjects taught in this class</label><div class="chips" style="margin:0">${S.map(s=>`<label class="perm" style="margin:0 12px 0 0"><input type="checkbox" class="cs" value="${esc(s.id)}"${!isNew&&(!s.classes?.length||s.classes.includes(c))?' checked':''}> ${esc(s.name)}</label>`).join('')}</div>
  <label for="ce_new">New subjects for this class (optional, separate with commas)</label><input id="ce_new" placeholder="e.g. Statistics, Economics">${mfoot(isNew?'Add class':'Save')}</form>`)}
const STD=(()=>{const C=['English','Urdu','Islamiyat','Tarjama-tul-Quran'],P='Pakistan Studies',L=[];
  for(let n=1;n<=8;n++)L.push([`Class ${n}`,[...C,'Mathematics','General Science','Social Studies']]);
  for(const g of['9th','10th']){L.push([`${g} Science`,[...C,P,'Mathematics','Physics','Chemistry','Biology','Computer Science']]);L.push([`${g} Arts`,[...C,P,'General Mathematics','General Science']])}
  for(const y of['1st Year','2nd Year']){L.push([`${y} Pre-Medical`,[...C,P,'Physics','Chemistry','Biology']]);L.push([`${y} Pre-Engineering`,[...C,P,'Physics','Chemistry','Mathematics']]);L.push([`${y} ICS`,[...C,P,'Mathematics','Computer Science','Physics']])}
  return L})();
function quickModal(){const add=STD.filter(([c])=>!D.classes.includes(c));if(!add.length)return toast('All standard classes are already added.');
  modal(`<h2>Add standard classes</h2><p class="muted">These ${add.length} classes will be added with their usual subjects. Your current classes stay as they are. You can change any class's subjects afterwards.</p><div class="list" style="max-height:45vh;overflow:auto">${add.map(([c,s])=>`<div><b>${esc(c)}</b><div class="muted">${s.map(esc).join(' · ')}</div></div>`).join('')}</div><form id="quickForm">${mfoot('Add these classes')}</form>`)}
function plansFor(c){return(D.plans||[]).filter(x=>!c||x.cls===c).sort((a,b)=>(b.rows?.[0]?.date||'').localeCompare(a.rows?.[0]?.date||''))}
function plansCard(c){const L=plansFor(c),edit=hasPerm('marks');if(!L.length&&!edit)return'';
  return`<div class="card" style="margin-bottom:14px"><h3>Series plan${c?' · '+esc(c):''}${edit?' <button class="btn sm gold" data-act="newPlan">+ New series plan</button>':''}</h3>${L.length?L.map(x=>`<div style="padding:10px 0;border-top:1px solid var(--line)"><div class="row"><b>${esc(x.name)}</b><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm ghost" data-act="planPdf" data-id="${x.id}">⬇ PDF</button>${edit?`<button class="btn sm ghost" data-act="editPlan" data-id="${x.id}">Edit</button><button class="btn sm red" data-act="delPlan" data-id="${x.id}">Delete</button>`:''}</span></div>
   <div class="scroll" style="margin-top:6px"><table class="stack"><thead><tr><th>Date</th><th>Day</th><th>Subject</th><th>Syllabus</th></tr></thead><tbody>${(x.rows||[]).map(r=>`<tr><td>${fd(r.date)}</td><td>${dayName(r.date)}</td><td><b>${esc(subj(r.subjectId).name)}</b></td><td>${esc(r.syllabus)}</td></tr>`).join('')}</tbody></table></div></div>`).join(''):'<p class="muted" style="margin:0">No series plan for this class yet. Make one with dates, subjects and syllabus; only this class\u2019s students will see it.</p>'}</div>`}
const dayName=d=>d?parse(d).toLocaleDateString('en-GB',{weekday:'long'}):'';
function planRow(r,cls){return`<div class="prow form2" style="border-top:1px dashed var(--line);padding-top:6px"><div><label>Date</label><input type="date" class="pdate" value="${esc(r.date||'')}" required><small class="pday muted">${dayName(r.date)}</small></div><div><label>Subject</label><select class="psub">${opt(subjFor(cls).map(s=>[s.id,s.name]),r.subjectId)}</select></div><div style="grid-column:span 2"><label>Syllabus</label><input class="psyl" value="${esc(r.syllabus||'')}" placeholder="e.g. Chapters 1–3, exercises 1.1–1.4"></div></div>`}
function planModal(x){const cls=x?.cls||clsSel()||D.classes[0],rows=x?.rows?.length?x.rows:[{date:today()},{},{}];
  modal(`<h2>${x?'Edit series plan':'New series plan'}</h2><p class="muted">Only students of the chosen class will see it, plus teachers and the office.</p><form id="planForm" data-id="${x?.id||''}"><div class="form2"><div><label for="pl_c">Class</label><select id="pl_c">${opt(D.classes.map(c=>[c,c]),cls)}</select></div><div><label for="pl_s">Test series</label><select id="pl_s"><option value="">Not linked</option>${opt(seriesList().map(s=>[s.id,s.name]),x?.seriesId||'')}</select></div><div style="grid-column:1/-1"><label for="pl_n">Plan name</label><input id="pl_n" required value="${esc(x?.name||(seriesList()[0]?.name||'Series 1')+' – date sheet')}"></div></div>
  <div id="prows">${rows.map(r=>planRow(r,cls)).join('')}</div><button type="button" class="btn sm ghost" style="margin-top:10px" data-act="addPRow">+ Add row</button><div class="err" id="plerr"></div>${mfoot(x?'Save plan':'Create plan')}</form>`)}
const waNum=p=>{let d=String(p||'').replace(/\D/g,'');if(d.startsWith('0092'))d=d.slice(2);if(d.startsWith('0'))d='92'+d.slice(1);else if(d.length===10&&d.startsWith('3'))d='92'+d;return/^923\d{9}$/.test(d)?d:''};
const contactsOf=u=>{const out=[],seen=new Set;[['Father',u.fatherPhone],['Mother',u.motherPhone],['Guardian',u.guardianPhone],['Student',u.phone]].forEach(([k,p])=>{const n=waNum(p);if(n&&!seen.has(n)){seen.add(n);out.push([k,n])}});return out};
const sign=()=>`– ${D.settings.name}${(me.phone||D.settings.phone)?' ('+(me.phone||D.settings.phone)+')':''}`;
const waBtns=(u,msg)=>{const C=contactsOf(u);return C.length?C.map(([k,n])=>`<a class="btn sm teal wa" target="_blank" rel="noopener" href="https://wa.me/${n}?text=${encodeURIComponent(msg)}">${k}</a>`).join(' '):'<span class="muted">No valid phone number</span>'};
function notifyAbsModal(sessIdv){const a=D.attendance.find(x=>x.id===sessIdv);if(!a)return;const L=Object.entries(a.records||{}).filter(([,v])=>v==='A').map(([s])=>user(s)).filter(u=>u.name);
  modal(`<h2>Tell parents · absent students</h2><p class="muted">${esc(subj(a.subjectId).name)} · ${esc(a.cls)} · ${fd(a.date)} · lecture ${a.lecture}. Tap a button: WhatsApp opens with the message ready, then press send.</p><div class="list">${L.map(u=>`<div><div class="row"><b>${esc(u.name)} <span class="muted">${esc(u.roll)}</span></b><span style="display:flex;gap:6px;flex-wrap:wrap">${waBtns(u,`Assalam-o-Alaikum. ${u.name} (${u.cls}, roll ${u.roll}) was absent today, ${fd(a.date)}, in ${subj(a.subjectId).name} (lecture ${a.lecture}). Please make sure they attend regularly. ${sign()}`)}</span></div></div>`).join('')||'<p class="muted">No absent students.</p>'}</div><p class="muted" style="margin-top:10px">Buttons you have used turn grey so you can see who is done.</p><button class="btn ghost" style="margin-top:6px" data-act="close">Close</button>`)}
const idPhones=u=>{const L=[];if(u.fatherPhone)L.push(['Father’s cell',u.fatherPhone]);if(u.motherPhone)L.push(['Mother’s cell',u.motherPhone]);if(L.length<2&&u.guardianPhone)L.push(['Guardian’s cell',u.guardianPhone]);return L};
const MTPL=[['custom','Write my own message',''],
 ['absent','Absent today','{name} ({class}, roll {roll}) was absent from the academy today, {date}. Please make sure {name} attends regularly.'],
 ['fee','Fee reminder','This is a reminder that the academy fee of {name} ({class}, roll {roll}) is still pending{fee}. Please pay at the office as soon as possible.'],
 ['meet','Ask parent to meet','We would like to meet you about {name} ({class}, roll {roll}). Please visit the academy at your earliest convenience.'],
 ['behave','Behaviour / complaint','We want to inform you about the behaviour of {name} ({class}, roll {roll}) at the academy. Please talk to {name} and contact us.'],
 ['holiday','Holiday / notice','Please note: ']];
const absToday=u=>D.attendance.some(a=>a.date===today()&&a.records?.[u.id]==='A');
const feeLeft=u=>hasPerm('fees')?due(u.id).reduce((s,f)=>s+((f.amount||0)-(f.paidAmount||0)),0):0;
const fillMsg=(t,u)=>{const f=feeLeft(u);return`Assalam-o-Alaikum. ${t.replace(/\{name\}/g,u.name).replace(/\{class\}/g,u.cls).replace(/\{roll\}/g,u.roll||'—').replace(/\{date\}/g,fd(today())).replace(/\{fee\}/g,f?' (Rs '+f.toLocaleString('en-PK')+')':'')} ${sign()}`};
const msgList=()=>{const c=flt.msc||D.classes[0],sec=flt.msec||'',sh=flt.msh||'all';return students(c).filter(u=>(!sec||(sec==='-'?!u.section:u.section===sec))&&(sh!=='abs'||absToday(u))&&(sh!=='fee'||feeLeft(u)>0))};
function msgHrefs(){const t=flt.mtxt??'';document.querySelectorAll('a.mw').forEach(a=>{const u=user(a.dataset.id);a.href=`https://wa.me/${a.dataset.n}?text=${encodeURIComponent(fillMsg(t,u))}`})}
V.admin.messages=()=>{const c=flt.msc||D.classes[0],secs=D.settings.sections||[],L=msgList(),t=flt.mtxt??'';
  const shows=[['all','All students'],...(hasPerm('attendance')?[['abs','Absent today']]:[]),...(hasPerm('fees')?[['fee','Fee pending']]:[])];
  return top('Messages','Send a WhatsApp message to any student, father or guardian. Choose the class, write the message once, then tap who should get it.')+
  `<div class="card" style="margin-bottom:14px"><div class="form2"><div><label for="msc">Class</label><select id="msc" data-f="msc">${opt(D.classes.map(x=>[x,x]),c)}</select></div>${secs.length?`<div><label for="msec">Section</label><select id="msec" data-f="msec">${opt([['','All sections'],...secs.map(x=>[x,'Section '+x]),['-','No section']],flt.msec||'')}</select></div>`:''}<div><label for="msh">Show</label><select id="msh" data-f="msh">${opt(shows,flt.msh||'all')}</select></div><div><label for="mtpl">Message type</label><select id="mtpl">${opt(MTPL.map(x=>[x[0],x[1]]),flt.mtpl||'custom')}</select></div></div>
  <label for="mtxt">Message</label><textarea id="mtxt" rows="4" placeholder="Type your message. Write {name} and it changes to each student's name.">${esc(t)}</textarea>
  <p class="muted" style="margin:6px 0 0">“Assalam-o-Alaikum” is added at the start and your academy name and number at the end. You can use {name}, {class} and {roll}. You can still change the text in WhatsApp before pressing send.</p></div>
  <div class="card"><h3>${esc(c)}${flt.msec&&flt.msec!=='-'?' · Section '+esc(flt.msec):''} · ${L.length} student${L.length===1?'':'s'}</h3><div class="list">${L.map(u=>{const C=contactsOf(u);return`<div><div class="row"><b>${esc(u.name)} <span class="muted">${esc(u.roll||'')}${u.section?' · '+esc(u.section):''}${absToday(u)?' · <span class="down">absent today</span>':''}</span></b><span style="display:flex;gap:6px;flex-wrap:wrap">${C.length?C.map(([k,n])=>`<a class="btn sm teal wa mw" target="_blank" rel="noopener" data-id="${u.id}" data-n="${n}" href="#">${k}</a>`).join(' '):'<span class="muted">No valid phone number</span>'}</span></div></div>`}).join('')||'<p class="muted">No students here.</p>'}</div><p class="muted" style="margin-top:10px">Only the numbers saved in each student’s details appear. A button you have used turns grey.</p></div>`};
function shareResModal(tid){const t=testOf(tid),m=D.marks[tid]||{},L=Object.keys(m).map(user).filter(u=>u.name).sort((a,b)=>String(a.roll).localeCompare(String(b.roll),undefined,{numeric:true}));
  modal(`<h2>Send results to parents</h2><p class="muted">${esc(subj(t.subjectId).name)} · ${esc(t.title)} · ${esc(t.cls)}${t.seriesId?' · '+esc(serName(t.seriesId)):''}. Tap a button: WhatsApp opens with the result written, then press send.</p><div class="list">${L.map(u=>{const x=m[u.id],txt=x==='A'?`was absent in the ${subj(t.subjectId).name} test "${t.title}" on ${fd(t.date)}.`:`scored ${x} out of ${t.total} (${Math.round(x/t.total*100)}%) in the ${subj(t.subjectId).name} test "${t.title}" on ${fd(t.date)}. Highest in class: ${t.highest??'-'}.`;
    return`<div><div class="row"><b>${esc(u.name)} <span class="muted">${x==='A'?'Absent':x+'/'+t.total}</span></b><span style="display:flex;gap:6px;flex-wrap:wrap">${waBtns(u,`Assalam-o-Alaikum. Result: ${u.name} (${u.cls}) ${txt}${t.seriesId?' ['+serName(t.seriesId)+']':''} ${sign()}`)}</span></div></div>`}).join('')}</div><button class="btn ghost" style="margin-top:12px" data-act="close">Close</button>`)}
document.addEventListener('click',e=>{const a=e.target.closest('a.wa');if(a){a.style.opacity=.45;a.textContent='✓ '+a.textContent.replace(/^✓ /,'')}},true);
async function queueMail(list){if(!D.settings.emailOn||!list.length)return;try{for(let i=0;i<list.length;i+=400){const B=writeBatch(db);list.slice(i,i+400).forEach(([id,d])=>B.set(doc(db,'mailQueue',id),{...d,at:Date.now()}));await B.commit()}}catch(e){console.error('mail queue',e)}}

/* ================= WHAT'S NEW (students, teachers) and REMINDERS (principal, office) ================= */
let prevSeen=0,popShown=false,popDone=false;
const DAY=864e5;
function updates(){const L=[],rec=x=>x&&x>Date.now()-14*DAY,nw=x=>x>prevSeen&&!popDone;
  if(!me||rkey()==='applicant')return{kind:'new',items:L,badge:0};
  if(isAdmin()){const add=(t,txt,go,c)=>L.push({t,txt,go,c,sticky:1});
    if(hasPerm('students')){const a=applicants().length,q=openReq().length;if(a)add('Admissions waiting',`${a} new application${a>1?'s':''} to review`,'approvals','gold');if(q)add('Change requests',`${q} profile change request${q>1?'s':''} waiting`,'approvals','gold')}
    if(hasPerm('fees')){const m=today().slice(0,7),U=D.fees.filter(f=>f.month===m&&f.status!=='paid'&&user(f.studentId).status==='active');if(U.length)add('Unpaid fees · '+fm(m),`${U.length} student${U.length>1?'s':''} · ${rs(U.reduce((s,f)=>s+(f.amount-(f.paidAmount||0)),0))} outstanding`,'fees','bad')}
    if(hasPerm('attendance')&&new Date().getDay()!==0){const miss=[];D.users.filter(u=>u.role==='teacher'&&u.status==='active').forEach(t=>(t.assign||[]).forEach(a=>{if(D.users.some(u=>u.role==='student'&&u.status==='active'&&u.cls===a.c&&(!a.sec||u.section===a.sec))&&!D.attendance.some(x=>x.subjectId===a.s&&x.cls===a.c&&x.date===today()&&(!a.sec||!x.section||x.section===a.sec)))miss.push(subj(a.s).name+' · '+a.c+(a.sec?' '+a.sec:''))}));const M=[...new Set(miss)];if(M.length)add("Today's attendance not marked",M.slice(0,6).join(', ')+(M.length>6?` and ${M.length-6} more`:''),'attendance','warn')}
    if(hasPerm('attendance')){const G=gaps(today());if(G.length)add('Present earlier, absent later',G.slice(0,4).map(g=>`${g.u.name} (${g.u.cls}): present L${g.was.l}, absent L${g.ab.map(x=>x.l).join(', L')}`).join(' · ')+(G.length>4?` and ${G.length-4} more`:''),'attendance','bad')}
    if(hasPerm('marks')){const T=D.tests.filter(t=>t.date<=today()&&(t.entered||0)<students(t.cls).length);if(T.length)add('Marks missing',`${T.length} test${T.length>1?'s':''} with marks not entered for every student`,'marks','warn')}
    if(hasPerm('attendance')){const low=students().filter(u=>att(u.id).n>=5&&att(u.id).pct<75).length;if(low)add('Low attendance',`${low} student${low>1?'s':''} below 75%`,'home','warn')}
    return{kind:'rem',items:L,badge:L.length}}
  const add=(at,t,txt,go,c)=>{if(rec(at))L.push({at,t,txt,go,c,isNew:nw(at)})};
  if(me.role==='student'){const d=due(me.id);if(d.length)L.push({t:'Fee pending',txt:`${d.length} month${d.length>1?'s':''} · ${rs(d.reduce((s,f)=>s+f.amount-(f.paidAmount||0),0))} due. Please pay at the office.`,go:'fees',c:'bad',sticky:1});
    D.tests.forEach(t=>{const m=mark(t.id,me.id);if(t.cls===me.cls&&m!=null)add(t.marksAt,'Marks uploaded',`${subj(t.subjectId).name} · ${t.title}: ${m==='A'?'Absent':m+' / '+t.total}`,'results','teal')});
    D.fees.forEach(f=>add(f.challanAt,'Challan ready',`Fee challan for ${fm(f.month)} can be downloaded`,'fees','gold'));
    D.notes.forEach(n=>{if(n.cls===me.cls)add(n.at,'New notes',`${subj(n.subjectId).name}: ${n.title}`,'notes','teal')});
    D.requests.forEach(r=>{if(r.status!=='pending')add(r.doneAt,'Change request '+(r.status==='approved'?'approved':'declined'),r.status==='approved'?'Your profile has been updated.':'Please contact the office for details.','profile',r.status==='approved'?'ok':'bad')})}
  if(me.role==='teacher'){const C=myCls();D.users.forEach(u=>{if(u.role==='student'&&u.status==='active'&&C.includes(u.cls))add(u.at,'New student',`${u.name} joined ${u.cls}`,'students','teal')})}
  D.notices.forEach(n=>{if(n.by!==me.id&&(me.role!=='student'||n.audience==='all'||n.audience===me.cls))add(n.at,'New notice',n.title,'notices','navy')});
  D.events.forEach(e=>add(e.at,'New in Moments',e.title,'moments','gold'));
  (D.plans||[]).forEach(x=>{if(me.role!=='student'||x.cls===me.cls)add(x.at,'Series plan',`${x.name} · ${x.cls}`,me.role==='student'?'results':'marks','gold')});
  L.sort((a,b)=>(b.sticky?1e15:b.at||0)-(a.sticky?1e15:a.at||0));
  return{kind:'new',items:L,badge:L.filter(x=>x.isNew||x.sticky).length}}
function showUpdates(fromBell){const U=updates();let items=U.items;
  if(!fromBell){items=U.kind==='rem'?items:items.filter(x=>x.isNew||x.sticky);if(!items.length)return}
  const rem=U.kind==='rem';
  modal(`<div class="upd"><h2>${rem?'Reminders':'What’s new'}</h2><p class="muted">${rem?'Things waiting for action. They stay here until they are done.':fromBell?'Updates from the last two weeks.':'Since your last visit.'}</p>
   ${items.length?`<div class="ulist">${items.map((x,i)=>`<button class="uitem c-${x.c||'navy'}${x.isNew?' new':''}" data-act="updGo" data-v="${x.go}" style="animation-delay:${i*60}ms"><span class="udot"></span><span class="utx"><b>${esc(x.t)}${x.isNew?' <em>New</em>':''}</b><span>${esc(x.txt)}</span>${x.at?`<small>${new Date(x.at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</small>`:''}</span><span class="ugo">›</span></button>`).join('')}</div>`:`<p style="margin:18px 0">${rem?'All clear. Nothing is waiting.':'Nothing new right now.'}</p>`}
   <button class="btn" style="width:100%;margin-top:14px" data-act="close">Got it</button></div>`);
  if(!rem&&!fromBell){popDone=true;const bt=$('.bell i');if(bt){const n=updates().badge;n?bt.textContent=n:bt.remove()}}}
async function markSeen(){const now=Date.now();prevSeen=me.lastSeen||now-14*DAY;popDone=false;me.lastSeen=now;try{await updateDoc(doc(db,'users',me.id),{lastSeen:now})}catch(e){}}

function payModal(f){const u=user(f.studentId),paid=f.paidAmount||0,left=Math.max(0,f.amount-paid),P=f.payments||[];
  modal(`<h2>Fee · ${esc(u.name)}</h2><p class="muted">${fm(f.month)} · Roll ${esc(u.roll)}</p>
  <div class="grid g4" style="margin:12px 0"><div class="stat"><span>Fee</span><b style="font-size:22px">${rs(f.amount)}</b></div><div class="stat"><span>Paid so far</span><b style="font-size:22px;color:var(--ok)">${rs(paid)}</b></div><div class="stat"><span>Remaining</span><b style="font-size:22px;color:${left?'var(--bad)':'var(--ok)'}">${rs(left)}</b></div></div>
  ${P.length||paid?`<p class="muted" style="margin:0 0 4px"><b>Payments</b></p><div class="list" style="margin-bottom:8px">${P.map(x=>`<div class="row"><span>${fd(x.date)} · ${esc(x.method)}</span><b>${rs(x.amt)}</b></div>`).join('')||`<div class="row"><span>Earlier payment</span><b>${rs(paid)}</b></div>`}</div>`:''}
  <form id="payForm" data-id="${f.id}"><div class="form2"><div><label for="pa">Total fee for the month</label><input id="pa" type="number" min="0" value="${f.amount}"></div><div><label for="pp">Paying now (Rs)</label><input id="pp" type="number" min="0" value="${left}"></div><div><label for="pd">Paid on</label><input id="pd" type="date" value="${today()}"></div><div><label for="pmeth">Method</label><select id="pmeth">${opt([['Cash','Cash'],['Bank challan','Bank challan'],['Online transfer','Online transfer']],f.method||'Cash')}</select></div><div><label for="pdue">If partly paid: will pay the rest by</label><input id="pdue" type="date" value="${f.dueBy||''}"></div></div>
  <p class="muted" style="margin:8px 0 0">For a partial payment, enter only the amount received now. The remaining balance is worked out automatically.</p>
  ${paid?'<button type="button" class="btn sm red" style="margin-top:12px" data-act="unpay" data-id="'+f.id+'">Clear all payments</button>':''}${mfoot('Save payment')}</form>`)}

/* ================= files ================= */
const readFile=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});
async function download(name,dataUrl){const blob=await (await fetch(dataUrl)).blob();const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}

/* ================= render ================= */
function render(){animate=true;chartData={};drawn={};$('#app').innerHTML=me?shell():loginView();drawCharts();afterPaint();if(me&&rkey()==='applicant')lockEmail('e_');window.scrollTo?.(0,0)}
function rerender(){const y=scrollY;animate=false;$('#app').innerHTML=me?shell():loginView();drawCharts();afterPaint();if(me&&rkey()==='applicant')lockEmail('e_');scrollTo(0,y)}
const ro=new ResizeObserver(()=>drawCharts());ro.observe(document.body);
const confirm2=(b,t)=>{if(b.dataset.ok==='1')return true;b.dataset.ok='1';b.textContent=t;return false};
const newFee=sid=>({studentId:sid,month:today().slice(0,7),amount:D.settings.fee,status:'unpaid',paidAmount:0,paidOn:'',method:'',challan:null});
async function enter(u,want){
  const p=await getDoc(doc(db,'users',u.uid));
  if(!p.exists()){await signOut(auth);loginErr='This account is not registered in the portal. Please contact the office.';me=null;return render()}
  const prof={id:u.uid,...p.data()};
  if(want&&!want.includes(prof.role)){await signOut(auth);loginErr=`This is a ${prof.role==='staff'?'principal / office':prof.role} account. Choose that tab above.`;me=null;return render()}
  if(prof.status==='suspended'){await signOut(auth);loginErr='Your access is paused. Please contact the academy office.';me=null;return render()}
  me=prof;loginErr='';
  if(prof.role==='student'&&!prof.emailVerified&&u.emailVerified){try{await u.getIdToken(true);await updateDoc(doc(db,'users',u.uid),{emailVerified:true});me.emailVerified=true}catch(e){}}
  await loadAll();await markSeen();if(me.role==='student')getPhoto(me.id).then(()=>{if(['profile','home'].includes(view)&&!$('#modal'))rerender()});view='home';flt={};drawerOpen=false;render();setTimeout(()=>showUpdates(false),700)}

/* ================= events ================= */
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=b.dataset.id;
  if(a==='absent'){$('#mk_'+b.dataset.s).disabled=b.checked;return}
  if(a==='perm'){if(!isP())return;const u=user(id),perms=b.checked?[...new Set([...(u.perms||[]),b.dataset.p])]:(u.perms||[]).filter(p=>p!==b.dataset.p);
    if(await run(()=>updateDoc(doc(db,'users',id),{perms}),'Access updated for '+u.name))u.perms=perms;else b.checked=!b.checked;return}
  if(b.tagName==='A'&&!b.dataset.act)return;e.preventDefault();if(busyN&&!['go','flt','close','mark','allP','allA'].includes(a))return;
  const A={
    role:()=>{role=b.dataset.v;loginErr='';render()},
    signup:()=>{mode='signup';render()},signin:()=>{mode='login';render()},forgot:()=>{mode='forgot';render()},
    logout:async()=>{drawerOpen=false;await signOut(auth);me=null;mode='login';render()},
    refresh:()=>run(async()=>{await loadAll();rerender()},'Up to date'),
    go:()=>{view=b.dataset.v;flt.arec=null;flt.ev='';drawerOpen=false;render()},
    menu:()=>{drawerOpen=true;$('.shell')?.classList.add('open');$('.hb')?.setAttribute('aria-expanded','true');setTimeout(()=>$('#drawer .nav button.on, #drawer .nav button')?.focus(),300)},
    menuClose:()=>{drawerOpen=false;$('.shell')?.classList.remove('open');$('.hb')?.setAttribute('aria-expanded','false')},
    bell:()=>showUpdates(true),
    updGo:()=>{closeModal();view=b.dataset.v;flt.arec=null;flt.ev='';drawerOpen=false;render()},
    flt:()=>{flt[b.dataset.k]=b.dataset.v;flt.arec=null;rerender()},
    close:closeModal,
    mark:()=>{flt.arec[b.dataset.s]=b.dataset.v;rerender()},
    allP:()=>{students(clsSel()).forEach(u=>flt.arec[u.id]='P');rerender()},
    allA:()=>{students(clsSel()).forEach(u=>flt.arec[u.id]='A');rerender()},
    checkVerify:()=>run(async()=>{await auth.currentUser.reload();if(!auth.currentUser.emailVerified)return toast('Not verified yet. Open the link in your email first.');await auth.currentUser.getIdToken(true);await updateDoc(doc(db,'users',me.id),{emailVerified:true});me.emailVerified=true;rerender();toast('Email verified ✓')}),
    resendVerify:()=>run(()=>sendEmailVerification(auth.currentUser),'Link sent again. Check your inbox and Spam.'),
    saveAtt:()=>{const sid=subSel(),c=clsSel();if(!c)return toast('No class is assigned to you yet.');if(!can(sid,'attendance')||!canTC(sid,c))return toast('Not allowed');const dt=flt.adate||today(),lec=+(flt.alec||1),st=students(c),rec=Object.fromEntries(st.map(u=>[u.id,flt.arec[u.id]||'P']));
      const L=[lec,...[...document.querySelectorAll('.copylec:checked')].map(x=>+x.value)].sort((x,y)=>x-y);
      return run(async()=>{const B=writeBatch(db);const S=[];
        L.forEach(l=>{const id=sessId(sid,c,dt,l),s={subjectId:sid,cls:c,section:mySec(),date:dt,lecture:l,records:rec,by:me.id,byName:me.name||''};B.set(doc(db,'attendance',id),s);S.push({id,...s});
          st.forEach(u=>B.set(doc(db,'att',id+'__'+u.id),{sessionId:id,sid:u.id,subjectId:sid,cls:c,date:dt,lecture:l,v:rec[u.id]}))});
        await B.commit();S.forEach(s=>{D.attendance=D.attendance.filter(x=>x.id!==s.id);D.attendance.push(s)});rerender();
        const ab=st.filter(u=>rec[u.id]==='A');queueMail(ab.map(u=>[`abs_${dt}_${sid}_${u.id}`,{type:'absent',sid:u.id,name:u.name,cls:c,subject:subj(sid).name,date:fd(dt),lecture:lec}]));
        if(ab.length&&hasPerm('students'))setTimeout(()=>notifyAbsModal(S[0].id),600)},`Attendance saved for lecture ${L.join(', ')}`)},
    editAtt:()=>{const x=D.attendance.find(y=>y.id===id);flt.cls=x.cls;flt.adate=x.date;flt.alec=String(x.lecture);if(me.role!=='teacher')flt.sub=x.subjectId;flt.arec=null;render()},
    delAtt:()=>{const x=D.attendance.find(y=>y.id===id);if(!can(x.subjectId,'attendance')||!confirm2(b,'Confirm delete'))return;
      return run(async()=>{const B=writeBatch(db);B.delete(doc(db,'attendance',id));Object.keys(x.records||{}).forEach(s=>B.delete(doc(db,'att',id+'__'+s)));await B.commit();D.attendance=D.attendance.filter(y=>y.id!==id);rerender()},'Deleted')},
    newTest:()=>testModal(),editTest:()=>testModal(testOf(id)),openTest:()=>marksModal(testOf(id)),
    delTest:()=>{const t=testOf(id);if(!can(t.subjectId,'marks')||!confirm2(b,'Confirm delete'))return;
      return run(async()=>{const B=writeBatch(db);B.delete(doc(db,'tests',id));Object.keys(D.marks[id]||{}).forEach(s=>B.delete(doc(db,'marks',id+'_'+s)));await B.commit();D.tests=D.tests.filter(x=>x.id!==id);delete D.marks[id];rerender()},'Test deleted')},
    dl:()=>run(async()=>{if(b.dataset.kind==='note'){const n=D.notes.find(x=>x.id===id);const f=await getDoc(doc(db,'noteFiles',id));if(!f.exists())return toast('File not found');await download(n.file.name,f.data().data)}
      else{const fee=D.fees.find(x=>x.id===id);const f=await getDoc(doc(db,'challans',id));if(!f.exists())return toast('Challan not found');await download(fee.challan.name,f.data().data)}}),
    delNote:()=>{const n=D.notes.find(x=>x.id===id);if(!can(n.subjectId,'notes'))return;return run(async()=>{const B=writeBatch(db);B.delete(doc(db,'notes',id));if(n.file)B.delete(doc(db,'noteFiles',id));await B.commit();D.notes=D.notes.filter(x=>x.id!==id);rerender()},'Deleted')},
    delNotice:()=>run(async()=>{await deleteDoc(doc(db,'notices',id));D.notices=D.notices.filter(x=>x.id!==id);rerender()},'Deleted'),
    review:()=>reviewModal(user(id)),
    reqChange:()=>changeModal(),
    reqOk:()=>{if(!hasPerm('students'))return;const q=D.requests.find(x=>x.id===id),u=user(q.userId);
      return run(async()=>{const B=writeBatch(db);B.update(doc(db,'users',u.id),q.changes);B.update(doc(db,'requests',id),{status:'approved',by:me.id,done:today(),doneAt:Date.now()});if(q.changes.name)B.set(doc(db,'roster',u.id),rosterOf({...u,...q.changes}));if(q.photo){B.set(doc(db,'photos',u.id),{data:q.photo});photoCache[u.id]=q.photo}await B.commit();Object.assign(u,q.changes);q.status='approved';rerender()},'Profile updated for '+u.name)},
    reqNo:()=>{if(!hasPerm('students')||!confirm2(b,'Tap again to decline'))return;const q=D.requests.find(x=>x.id===id);return run(async()=>{await updateDoc(doc(db,'requests',id),{status:'declined',by:me.id,done:today(),doneAt:Date.now()});q.status='declined';rerender()},'Declined')},
    stu:()=>studentModal(user(id)),editStudent:()=>studentForm(user(id)),addStudent:()=>studentForm(),addTeacher:()=>teacherForm(),addArow:()=>{$('#arows').insertAdjacentHTML('beforeend',arow())},rmArow:()=>{if(document.querySelectorAll('#arows .arow').length>1)b.closest('.arow').remove();else toast('Keep at least one row.')},editTeacher:()=>teacherForm(user(id)),addStaff:()=>staffForm(),editStaff:()=>staffForm(user(id)),
    resetPw:()=>{const u=user(id);return run(()=>sendPasswordResetEmail(auth,u.email),`Reset link sent to ${u.email}`)},
    toggle:()=>{const u=user(id);if(u.role!=='student'&&!isP())return;if(u.role==='student'&&!hasPerm('students'))return;const ns=u.status==='active'?'suspended':'active';
      return run(async()=>{const B=writeBatch(db);B.update(doc(db,'users',id),{status:ns});if(u.role==='student')B.set(doc(db,'roster',id),rosterOf({...u,status:ns}));await B.commit();u.status=ns;closeModal();rerender()},`${u.name}: access ${ns==='active'?'on':'paused'}`)},
    delUser:()=>{const u=user(id);if((u.role!=='student'&&!isP())||!confirm2(b,'Tap again to remove'))return;
      return run(async()=>{const B=writeBatch(db);B.delete(doc(db,'users',id));if(u.role==='student')B.delete(doc(db,'roster',id));await B.commit();D.users=D.users.filter(x=>x.id!==id);closeModal();rerender()},u.name+' removed')},
    pay:()=>payModal(D.fees.find(f=>f.id===id)),
    unpay:()=>{const f=D.fees.find(x=>x.id===id),ch={status:'unpaid',paidAmount:0,paidOn:'',method:'',payments:[],dueBy:''};return run(async()=>{await updateDoc(doc(db,'fees',id),ch);Object.assign(f,ch);closeModal();rerender()},'Marked as unpaid')},
    mkFee:()=>run(async()=>{const f={...newFee(b.dataset.s),month:b.dataset.m},nid=uid();await setDoc(doc(db,'fees',nid),f);D.fees.push({id:nid,...f});rerender()}),
    genFees:()=>run(async()=>{const m=b.dataset.m,todo=students().filter(u=>!D.fees.some(f=>f.studentId===u.id&&f.month===m));if(!todo.length)return toast('Every student already has this month');
      const B=writeBatch(db),add=[];todo.forEach(u=>{const nid=uid(),f={...newFee(u.id),month:m};B.set(doc(db,'fees',nid),f);add.push({id:nid,...f})});await B.commit();D.fees.push(...add);rerender();toast(`${add.length} fee record(s) created`)}),
    upChallan:()=>{const inp=$('#challanFile');inp.dataset.id=id;inp.click()},
    rmChallan:()=>run(async()=>{const B=writeBatch(db);B.update(doc(db,'fees',id),{challan:null});B.delete(doc(db,'challans',id));await B.commit();D.fees.find(x=>x.id===id).challan=null;rerender()},'Challan removed'),
    editSub:()=>subModal(subj(id)),
    newSeries:()=>seriesModal(),
    addCls:()=>classModal(),editCls:()=>classModal(b.dataset.v),quickCls:()=>quickModal(),
    newPlan:()=>planModal(),editPlan:()=>planModal(D.plans.find(x=>x.id===id)),
    addPRow:()=>{const c=$('#pl_c').value;$('#prows').insertAdjacentHTML('beforeend',planRow({},c))},
    delPlan:()=>{if(!hasPerm('marks')||!confirm2(b,'Tap again to delete'))return;return run(async()=>{await deleteDoc(doc(db,'plans',id));D.plans=D.plans.filter(x=>x.id!==id);rerender()},'Plan deleted')},
    planPdf:()=>{const x=D.plans.find(y=>y.id===id);return run(async()=>{const A=await acad();saveFile(tablePDF(A,{title:'SERIES PLAN  -  '+x.name.toUpperCase(),meta:[['Class',x.cls],['Test series',serName(x.seriesId)],['Issued',fd(today())]],cols:[{t:'Sr',w:10},{t:'Date',w:28},{t:'Day',w:24},{t:'Subject',w:38,al:'left'},{t:'Syllabus',al:'left'}],rows:(x.rows||[]).map((r,i)=>[i+1,fd(r.date),dayName(r.date),subj(r.subjectId).name,r.syllabus||'']),rowH:9,sigs:["Principal's signature"]}),fname('Series-plan',x.cls,x.name)+'.pdf',PDFM)},'Plan downloaded')},
    notifyAbs:()=>notifyAbsModal(id),shareRes:()=>shareResModal(id),
    delSeries:()=>{if(!hasPerm('marks'))return;const s=(D.series||[]).find(x=>x.id===id);return run(async()=>{await deleteDoc(doc(db,'series',id));D.series=D.series.filter(x=>x.id!==id);rerender()},s.name+' removed')},
    award:()=>awardModal(),register:()=>registerModal(),idClass:()=>idClassModal(),
    idOne:()=>{const u=user(id);return run(async()=>{saveFile(await idCards([u]),fname('ID-card',u.name,u.roll)+'.pdf',PDFM)},'ID card downloaded')},
    rcPick:()=>rcPickModal(user(id)),
    rcMine:()=>{const s=$('#rcser').value;return run(async()=>{saveFile(await reportCard(me,s),fname('Report-card',serName(s),me.name)+'.pdf',PDFM)},'Report card downloaded')},
    rmCls:()=>{const c=b.dataset.v,n=D.users.filter(u=>u.role==='student'&&u.cls===c).length+D.tests.filter(t=>t.cls===c).length;
      if(n)return toast(`“${c}” is in use (students or tests), so it cannot be removed.`);if(D.classes.length<2)return toast('Keep at least one class.');if(!confirm2(b,'Remove?'))return;
      const classes=D.classes.filter(x=>x!==c),subjects=D.subjects.map(s=>s.classes?{...s,classes:s.classes.filter(x=>x!==c)}:s);return run(async()=>{await updateDoc(doc(db,'settings','main'),{classes,subjects});D.classes=D.settings.classes=classes;D.subjects=D.settings.subjects=subjects;rerender()},c+' removed')},
    rmSub:()=>{const s=subj(id),n=D.tests.filter(t=>t.subjectId===id).length+D.users.filter(u=>u.role==='teacher'&&u.subjectId===id).length+D.notes.filter(x=>x.subjectId===id).length;
      if(n)return toast(`${s.name} is in use (a teacher, tests or notes), so it cannot be removed.`);if(D.subjects.length<2)return toast('Keep at least one subject.');if(!confirm2(b,'Remove?'))return;
      const subjects=D.subjects.filter(x=>x.id!==id);return run(async()=>{await updateDoc(doc(db,'settings','main'),{subjects});D.subjects=D.settings.subjects=subjects;rerender()},s.name+' removed')},
    newEvent:()=>eventForm(),editEvent:()=>eventForm(D.events.find(x=>x.id===id)),
    openEvent:()=>{flt.ev=id;render()},
    lb:()=>{if(e.target.closest('.x'))return;lightbox(+b.dataset.i)},
    delPhoto:()=>{if(!canEv())return;e.stopPropagation();const ev=D.events.find(x=>x.id===flt.ev);return run(async()=>{const left=(evPhotos[ev.id]||[]).filter(x=>x.id!==id);const B=writeBatch(db);B.delete(doc(db,'eventPhotos',id));B.update(doc(db,'events',ev.id),{photoCount:left.length});await B.commit();evPhotos[ev.id]=left;ev.photoCount=left.length;rerender()},'Photo deleted')},
    addPhotos:()=>{const i=$('#morePhotos');i.dataset.id=id;i.click()},
    delEvent:()=>{if(!canEv()||!confirm2(b,'Tap again to delete'))return;return run(async()=>{await loadPhotos(id);const P=evPhotos[id]||[];for(let i=0;i<P.length;i+=400){const B=writeBatch(db);P.slice(i,i+400).forEach(x=>B.delete(doc(db,'eventPhotos',x.id)));await B.commit()}
      await deleteDoc(doc(db,'events',id));D.events=D.events.filter(x=>x.id!==id);delete evPhotos[id];flt.ev='';render()},'Event deleted')},
    rmLogo:()=>run(async()=>{await updateDoc(doc(db,'settings','main'),{logo:null});D.settings.logo=null;rerender()},'Original logo restored')
  };
  await A[a]?.();
});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.classList.contains('photoIn')&&t.files[0]){const pre=t.dataset.p,f=t.files[0];t.value='';try{const j=await jpeg(URL.createObjectURL(f),420,3/4);pending[pre]=j.data;const el=$('#'+pre+'prev');if(el)el.innerHTML=`<img src="${esc(j.data)}" alt="New photo">`;
      if(pre==='m_'){const id=$('#m_uid').value;await run(async()=>{await setDoc(doc(db,'photos',id),{data:j.data});photoCache[id]=j.data;delete pending.m_},'Photo saved')}}catch(x){toast('That file is not a picture. Please choose a photo.')}return}
  if(t.classList.contains('tsubpick')){const c=$('#'+t.dataset.for);if(c){const val=c.value;c.innerHTML=opt(myCls(t.value).map(x=>[x,x]),val)}return}
  if(t.id==='ac'||t.classList.contains('ac')){const s=t.closest('.arow')?.querySelector('.as');if(s){const val=s.value;s.innerHTML=opt(subjFor(t.value).map(x=>[x.id,x.name]),val)}return}
  if(t.id==='mtpl'){flt.mtpl=t.value;flt.mtxt=MTPL.find(x=>x[0]===t.value)[2];rerender();return}
  if(t.dataset.f){flt[t.dataset.f]=t.value;if(['adate','alec'].includes(t.dataset.f))flt.arec=null;rerender();return}
  if(t.classList.contains('pdate')){const d=t.closest('.prow')?.querySelector('.pday');if(d)d.textContent=dayName(t.value);return}
  if(t.id==='pl_c'){document.querySelectorAll('.prow .psub').forEach(s=>{const val=s.value;s.innerHTML=opt(subjFor(t.value).map(x=>[x.id,x.name]),val)});return}
  if(t.id==='r_cls'||(t.id==='f_cls'&&!$('#stuForm')?.dataset.id)){const r=$(t.id==='r_cls'?'#r_roll':'#f_roll');if(r)r.value=nextRoll(t.value)}
  if(t.id==='challanFile'&&t.files[0]){const f=t.files[0],id=t.dataset.id;t.value='';if(f.size>MAXFILE)return toast('Please choose a file under 600 KB (a phone photo of the challan works well).');
    await run(async()=>{const data=await readFile(f),meta={name:f.name,type:f.type||'application/octet-stream'};const B=writeBatch(db);B.set(doc(db,'challans',id),{data,...meta});B.update(doc(db,'fees',id),{challan:meta,challanAt:Date.now()});await B.commit();Object.assign(D.fees.find(x=>x.id===id),{challan:meta,challanAt:Date.now()});rerender()},'Challan uploaded')}
});
document.addEventListener('input',e=>{if(e.target.id==='mtxt'){flt.mtxt=e.target.value;msgHrefs();return}if(e.target.id==='sq'){flt.q=e.target.value;clearTimeout(window._q);window._q=setTimeout(()=>{rerender();const s=$('#sq');s.focus();s.setSelectionRange(s.value.length,s.value.length)},250)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('.lb')){if(drawerOpen){drawerOpen=false;$('.shell')?.classList.remove('open')}else closeModal()}});
{let sx=null;document.addEventListener('touchstart',e=>{sx=e.target.closest('#drawer')?e.touches[0].clientX:null},{passive:true});document.addEventListener('touchend',e=>{if(sx!=null&&e.changedTouches[0].clientX-sx<-60){drawerOpen=false;$('.shell')?.classList.remove('open')}sx=null},{passive:true})}
document.addEventListener('change',async e=>{const t=e.target;if(t.id!=='morePhotos'||!t.files.length)return;const files=[...t.files],eid=t.dataset.id;t.value='';const ev=D.events.find(x=>x.id===eid);
  await run(async()=>{await loadPhotos(eid);const {n,cover}=await uploadPhotos(eid,files,(evPhotos[eid]||[]).length);const ch={photoCount:(evPhotos[eid]||[]).length};if(!ev.cover&&cover)ch.cover=cover;await updateDoc(doc(db,'events',eid),ch);Object.assign(ev,ch);rerender();toast(n+' photo(s) added')})});
document.addEventListener('submit',async e=>{
  e.preventDefault();if(busyN)return;const f=e.target,v=i=>($('#'+i)?.value||'').trim(),smode=e.submitter?.dataset.mode;
  const F={
    loginForm:async()=>{handling=true;busy(true);try{const c=await signInWithEmailAndPassword(auth,v('lemail'),$('#lpass').value);await enter(c.user,role==='principal'?['principal','staff']:[role])}
      catch(x){loginErr=errMsg(x);const l=$('#lerr');if(l)l.textContent=loginErr}finally{busy(false);handling=false}},
    setupForm:async()=>{if($('#pp1').value!==$('#pp2').value)return $('#perr').textContent='The two passwords do not match.';handling=true;busy(true);
      try{const c=await createUserWithEmailAndPassword(auth,v('pe'),$('#pp1').value),u=c.user;const B=writeBatch(db);
        B.set(doc(db,'settings','main'),{...DEFAULTS,principal:u.uid});B.set(doc(db,'users',u.uid),{role:'principal',status:'active',name:v('pn'),email:u.email});await B.commit();
        needSetup=false;await enter(u);toast('Principal account ready. Welcome!')}catch(x){console.error(x);$('#perr').textContent=errMsg(x)}finally{busy(false);handling=false}},
    signupForm:async()=>{const d=readDetails('a_'),err=$('#serr'),msg=checkDetails(d);if(msg)return err.textContent=msg;if(!pending.a_)return err.textContent='Please add a passport-size photo.';if($('#spass').value!==$('#spass2').value)return err.textContent='The two passwords do not match.';
      handling=true;busy(true);try{const c=await createUserWithEmailAndPassword(auth,d.email,$('#spass').value),u=c.user;
        const prof={role:'student',...d,email:u.email,roll:'',status:'pending',emailVerified:false,appliedOn:today()};await setDoc(doc(db,'users',u.uid),prof);
        try{await setDoc(doc(db,'photos',u.uid),{data:pending.a_});photoCache[u.uid]=pending.a_;delete pending.a_}catch(x){console.error(x)}
        try{await sendEmailVerification(u)}catch(x){console.error(x)}me={id:u.uid,...prof};D.users=[me];mode='login';view='home';drawerOpen=false;render();toast('Application submitted. Check your email for the link.')}
      catch(x){console.error(x);err.textContent=errMsg(x)}finally{busy(false);handling=false}},
    forgotForm:()=>run(async()=>{await sendPasswordResetEmail(auth,v('fgemail'));mode='login';render()},'If that email has an account, a reset link is on its way. Check Spam too.'),
    appForm:()=>{const d=readDetails('e_'),msg=checkDetails(d);if(msg)return $('#aerr').textContent=msg;delete d.email;const ch={...d,status:'pending'};if(me.status==='rejected'){ch.appliedOn=today();ch.rejectReason=deleteField()}
      return run(async()=>{await updateDoc(doc(db,'users',me.id),ch);if(pending.e_){await setDoc(doc(db,'photos',me.id),{data:pending.e_});photoCache[me.id]=pending.e_;delete pending.e_}Object.assign(me,d,{status:'pending'});delete me.rejectReason;render()},'Your details are saved.')},
    reqForm:()=>{const d=readDetails('q_');delete d.cls;delete d.email;const ch={};Object.entries(d).forEach(([k,x])=>{if(x!==(me[k]||''))ch[k]=x});if(!Object.keys(ch).length&&!pending.q_)return $('#qerr').textContent='You have not changed anything yet.';
      const msg=checkDetails({...me,...ch});if(msg)return $('#qerr').textContent=msg;const r={userId:me.id,name:me.name,changes:ch,reason:v('q_reason'),date:today(),at:Date.now(),status:'pending'},nid=uid();if(pending.q_){r.photo=pending.q_;delete pending.q_}
      return run(async()=>{await setDoc(doc(db,'requests',nid),r);D.requests.push({id:nid,...r});closeModal();rerender()},'Request sent to the office')},
    reviewForm:()=>{if(!hasPerm('students'))return;const u=user(f.dataset.id),d=readDetails('r_');delete d.email;
      if(smode==='reject')return run(async()=>{const ch={status:'rejected',rejectReason:v('r_reason')};await updateDoc(doc(db,'users',u.id),ch);Object.assign(u,ch);closeModal();rerender()},u.name+' was not accepted');
      const msg=checkDetails({...d,email:u.email});if(msg)return $('#rerr').textContent=msg;const ch={...d,roll:v('r_roll'),section:v('r_sec')};
      if(smode==='approve'){if(!u.emailVerified)return $('#rerr').textContent='Email is not verified yet.';Object.assign(ch,{status:'active',approvedOn:today(),approvedBy:me.id});
        return run(async()=>{const B=writeBatch(db),nid=uid(),fee=newFee(u.id);B.update(doc(db,'users',u.id),ch);B.set(doc(db,'roster',u.id),rosterOf({...u,...ch}));if(hasPerm('fees'))B.set(doc(db,'fees',nid),fee);await B.commit();Object.assign(u,ch);if(hasPerm('fees'))D.fees.push({id:nid,...fee});closeModal();rerender()},u.name+' approved · account is open')}
      return run(async()=>{await updateDoc(doc(db,'users',u.id),ch);Object.assign(u,ch);closeModal();rerender()},'Changes saved')},
    pwForm:()=>{if($('#pw1').value!==$('#pw2').value)return $('#pwerr').textContent='New passwords do not match.';
      return run(async()=>{try{await reauthenticateWithCredential(auth.currentUser,EmailAuthProvider.credential(auth.currentUser.email,$('#pw0').value))}catch(x){$('#pwerr').textContent='Current password is not correct.';throw x}
        await updatePassword(auth.currentUser,$('#pw1').value);f.reset();$('#pwerr').textContent=''},'Password updated')},
    acctForm:()=>{if(v('acph')&&!phoneOk(v('acph')))return toast('Phone should look like 0300-1234567');return run(async()=>{await updateDoc(doc(db,'users',me.id),{name:v('acname'),phone:v('acph')});me.name=v('acname');me.phone=v('acph');rerender()},'Saved')},
    testForm:()=>{const sid=v('tsub')||f.dataset.sub;if(!can(sid,'marks')||!canTC(sid,v('tc')))return toast('You can only add tests for your own subject and class.');const d={subjectId:sid,cls:v('tc'),title:v('tt'),date:v('td'),total:+v('tm'),seriesId:v('tser')||null};
      if(f.dataset.id){const t=testOf(f.dataset.id);return run(async()=>{await updateDoc(doc(db,'tests',t.id),d);Object.assign(t,d);rerender();marksModal(t)},'Test saved')}
      const nid=uid(),t={...d,highest:null,avg:null,entered:0};return run(async()=>{await setDoc(doc(db,'tests',nid),t);D.tests.push({id:nid,...t});flt.cls=t.cls;rerender();marksModal(testOf(nid))},'Test added')},
    marksForm:()=>{const t=testOf(f.dataset.id);if(!can(t.subjectId,'marks'))return;const m={};let bad='';
      students(t.cls).forEach(u=>{if($('#ab_'+u.id).checked){m[u.id]='A';return}const raw=$('#mk_'+u.id).value;if(raw==='')return;const n=+raw;if(isNaN(n)||n<0||n>t.total)bad=u.name;else m[u.id]=n});
      if(bad)return $('#merr').textContent=`Marks for ${bad} must be between 0 and ${t.total}.`;
      const vals=Object.values(m).filter(x=>typeof x==='number'),stats={highest:vals.length?Math.max(...vals):null,avg:vals.length?Math.round(vals.reduce((a,b)=>a+b,0)/vals.length*10)/10:null,entered:Object.keys(m).length,marksAt:Date.now()};
      return run(async()=>{const B=writeBatch(db),old=D.marks[t.id]||{};
        Object.entries(m).forEach(([s,x])=>B.set(doc(db,'marks',t.id+'_'+s),{testId:t.id,sid:s,subjectId:t.subjectId,cls:t.cls,v:x}));
        Object.keys(old).filter(s=>!(s in m)).forEach(s=>B.delete(doc(db,'marks',t.id+'_'+s)));if(!t.mailed)stats.mailed=true;B.update(doc(db,'tests',t.id),stats);await B.commit();const first=!t.mailed;D.marks[t.id]=m;Object.assign(t,stats);closeModal();rerender();
        if(first)queueMail(Object.entries(m).map(([s,x])=>[`mk_${t.id}_${s}`,{type:'marks',sid:s,name:user(s).name,cls:t.cls,subject:subj(t.subjectId).name,title:t.title,series:serName(t.seriesId),date:t.date,mark:x==='A'?'Absent':String(x),total:t.total,highest:t.highest??null}]));
        if(hasPerm('students'))setTimeout(()=>shareResModal(t.id),600)},'Marks saved')},
    noteForm:()=>{const file=$('#nfile').files[0],link=v('nlink');if(!file&&!link)return $('#nerr').textContent='Choose a file or paste a link.';if(link&&!safeUrl(link))return $('#nerr').textContent='The link must start with https://';
      if(file&&file.size>MAXFILE)return $('#nerr').textContent='This file is over 600 KB. Put it on Google Drive and paste the share link instead.';
      const sid=v('nsub');if(!can(sid,'notes')||!canTC(sid,v('ncls')))return toast('This class is not assigned to you for that subject.');
      return run(async()=>{const nid=uid(),n={subjectId:sid,cls:v('ncls'),title:v('ntitle'),desc:v('ndesc'),link:link||'',file:file?{name:file.name,type:file.type||'application/octet-stream',size:file.size}:null,date:today(),at:Date.now(),by:me.id};
        const B=writeBatch(db);B.set(doc(db,'notes',nid),n);if(file)B.set(doc(db,'noteFiles',nid),{data:await readFile(file)});await B.commit();D.notes.push({id:nid,...n});rerender()},'Notes uploaded')},
    noticeForm:()=>{const n={title:v('ntt'),body:v('ntb'),audience:v('nta'),date:today(),at:Date.now(),by:me.id,byName:me.name,subjectId:me.role==='teacher'?subSel():null},nid=uid();
      return run(async()=>{await setDoc(doc(db,'notices',nid),n);D.notices.push({id:nid,...n});rerender()},'Notice posted')},
    stuForm:()=>{if(!hasPerm('students'))return;const id=f.dataset.id,d=readDetails('f_'),msg=checkDetails(d);if(msg)return $('#ferr').textContent=msg;d.roll=v('f_roll');d.section=v('f_sec');if(!id&&!pending.f_)return $('#ferr').textContent='Please add a passport-size photo.';
      if(id){delete d.email;return run(async()=>{const u=user(id),B=writeBatch(db);B.update(doc(db,'users',id),d);if(u.status==='active'||u.status==='suspended')B.set(doc(db,'roster',id),rosterOf({...u,...d}));await B.commit();Object.assign(u,d);closeModal();rerender()},'Student saved')}
      return run(async()=>{let nu;try{nu=await makeAccount(d.email,$('#fpw').value)}catch(x){$('#ferr').textContent=errMsg(x);throw x}
        const prof={role:'student',...d,status:'active',emailVerified:false,approvedOn:today(),approvedBy:me.id,appliedOn:today()},B=writeBatch(db),fid=uid(),fee=newFee(nu);
        B.set(doc(db,'users',nu),prof);B.set(doc(db,'roster',nu),rosterOf(prof));B.set(doc(db,'photos',nu),{data:pending.f_});photoCache[nu]=pending.f_;delete pending.f_;if(hasPerm('fees'))B.set(doc(db,'fees',fid),fee);await B.commit();D.users.push({id:nu,...prof});if(hasPerm('fees'))D.fees.push({id:fid,...fee});closeModal();rerender()},'Student added')},
    tchForm:()=>{if(!isP())return;const id=f.dataset.id,A=[...document.querySelectorAll('#arows .arow')].map(r=>({c:r.querySelector('.ac').value,s:r.querySelector('.as').value,sec:r.querySelector('.asec')?.value||''})).filter(a=>a.c&&a.s);
      if(!A.length)return $('#herr').textContent='Add at least one subject and class.';const keys=A.map(a=>a.s+'|'+a.c);if(new Set(keys).size!==keys.length)return $('#herr').textContent='The same subject and class is added twice. Please remove one row.';
      const d={name:v('hn'),assign:A,akeys:keys,subs:[...new Set(A.map(a=>a.s))],subjectId:A[0].s,tclasses:[],section:''};
      if(id)return run(async()=>{await updateDoc(doc(db,'users',id),d);Object.assign(user(id),d);closeModal();rerender()},'Teacher saved');
      return run(async()=>{const email=v('he');let nu;try{nu=await makeAccount(email,$('#hpw').value)}catch(x){$('#herr').textContent=errMsg(x);throw x}
        const prof={role:'teacher',status:'active',email,...d};await setDoc(doc(db,'users',nu),prof);D.users.push({id:nu,...prof});closeModal();rerender()},'Teacher added. Give them their email and password.')},
    staffForm:()=>{if(!isP())return;const id=f.dataset.id,name=v('gn');
      if(id)return run(async()=>{await updateDoc(doc(db,'users',id),{name});user(id).name=name;closeModal();rerender()},'Saved');
      return run(async()=>{const email=v('ge');let nu;try{nu=await makeAccount(email,$('#gpw').value)}catch(x){$('#gerr').textContent=errMsg(x);throw x}
        const prof={role:'staff',status:'active',name,email,perms:[...document.querySelectorAll('.np:checked')].map(x=>x.value)};await setDoc(doc(db,'users',nu),prof);D.users.push({id:nu,...prof});closeModal();rerender()},'Staff added. Give them their email and password.')},
    payForm:()=>{const x=D.fees.find(y=>y.id===f.dataset.id),amt=+v('pa'),now=+v('pp')||0,tot=(x.paidAmount||0)+now;if(now<0)return toast('Amount cannot be negative');
      const pays=[...(x.payments||[]),...(now?[{amt:now,date:v('pd')||today(),method:v('pmeth')}]:[])],ch={amount:amt,paidAmount:tot,paidOn:now?v('pd')||today():x.paidOn||'',method:now?v('pmeth'):x.method||'',payments:pays,dueBy:tot<amt?v('pdue'):'',status:tot>=amt?'paid':tot>0?'partial':'unpaid'};
      return run(async()=>{await updateDoc(doc(db,'fees',x.id),ch);Object.assign(x,ch);closeModal();rerender()},'Payment saved')},
    setForm:async()=>{const ch={name:v('stname')||D.settings.name,tagline:v('sttag'),address:v('stadr'),phone:v('stph'),fee:+v('stfee')||0,sections:v('stsec').split(/[,،\s]+/).map(x=>x.trim().toUpperCase()).filter(Boolean),emailOn:$('#stmail').checked},lf=$('#stlogo').files[0];
      if(lf){if(lf.size>MAXLOGO)return toast('Please use a logo under 300 KB');ch.logo=await readFile(lf);logoJ=null}
      return run(async()=>{await updateDoc(doc(db,'settings','main'),ch);Object.assign(D.settings,ch);rerender()},'Settings saved')},
    subEdit:()=>{const sid=f.dataset.id,cls=[...document.querySelectorAll('.sc:checked')].map(x=>x.value),name=v('se_name');const subjects=D.subjects.map(s=>s.id===sid?{...s,name,classes:cls}:s);
      return run(async()=>{await updateDoc(doc(db,'settings','main'),{subjects});D.subjects=D.settings.subjects=subjects;closeModal();rerender()},'Subject saved')},
    eventForm:async()=>{if(!canEv())return;const id=f.dataset.id,vids=v('evv').split(/\s+/).filter(Boolean);const bad=vids.find(u=>!safeUrl(u));if(bad)return $('#everr').textContent='Video links must start with https://';
      const d={title:v('evt'),titleUr:v('evtu'),date:v('evd'),descEn:$('#eve').value.trim(),descUr:$('#evu').value.trim(),videos:vids.map(url=>({url}))};
      if(id)return run(async()=>{await updateDoc(doc(db,'events',id),d);Object.assign(D.events.find(x=>x.id===id),d);closeModal();rerender()},'Event saved');
      const files=[...($('#evp')?.files||[])];busy(true);f.querySelectorAll('button').forEach(x=>x.disabled=true);
      try{const nid=uid(),ev={...d,cover:null,photoCount:0,by:me.id,byName:me.name,created:today(),at:Date.now()};await setDoc(doc(db,'events',nid),ev);D.events.push({id:nid,...ev});
        if(files.length){const {n,cover}=await uploadPhotos(nid,files,0);const ch={photoCount:n,cover};await updateDoc(doc(db,'events',nid),ch);Object.assign(D.events.find(x=>x.id===nid),ch)}
        closeModal();flt.ev=nid;view='moments';render();toast('Event created')}
      catch(x){console.error(x);const er=$('#everr');if(er)er.textContent=errMsg(x)+(x.message?.startsWith('Not a picture')?' '+x.message:'');f.querySelectorAll('button').forEach(y=>y.disabled=false)}finally{busy(false)}},
    clsEdit:()=>{if(!isP())return;const old=f.dataset.c,name=old||v('ce_n'),tick=new Set([...document.querySelectorAll('.cs:checked')].map(x=>x.value));if(!name)return;if(!old&&D.classes.includes(name))return toast(name+' already exists');
      let subs=explicit(D.subjects).map(s=>({...s,classes:tick.has(s.id)?[...new Set([...s.classes,name])]:s.classes.filter(c=>c!==name)}));
      v('ce_new').split(',').map(x=>x.trim()).filter(Boolean).forEach(n=>{const ex=subs.find(s=>s.name.toLowerCase()===n.toLowerCase());if(ex)ex.classes=[...new Set([...ex.classes,name])];else subs.push({id:uid(),name:n,classes:[name]})});
      const classes=old?D.classes:[...D.classes,name];return run(async()=>{await updateDoc(doc(db,'settings','main'),{classes,subjects:subs});D.classes=D.settings.classes=classes;D.subjects=D.settings.subjects=subs;closeModal();rerender()},old?'Subjects saved for '+name:name+' added')},
    quickForm:()=>{if(!isP())return;const add=STD.filter(([c])=>!D.classes.includes(c));let subs=explicit(D.subjects);const find=n=>subs.find(s=>s.name.toLowerCase()===n.toLowerCase()||(n==='Pakistan Studies'&&/mutala|pak(istan)?\s*stud/i.test(s.name)));
      add.forEach(([c,L])=>L.forEach(n=>{let s=find(n);if(!s){s={id:uid(),name:n,classes:[]};subs.push(s)}s.classes=[...new Set([...s.classes,c])]}));
      const classes=[...D.classes,...add.map(x=>x[0])];return run(async()=>{await updateDoc(doc(db,'settings','main'),{classes,subjects:subs});D.classes=D.settings.classes=classes;D.subjects=D.settings.subjects=subs;closeModal();rerender()},add.length+' classes added')},
    planForm:()=>{if(!hasPerm('marks'))return;const rows=[...document.querySelectorAll('.prow')].map(r=>({date:r.querySelector('.pdate').value,subjectId:r.querySelector('.psub').value,syllabus:r.querySelector('.psyl').value.trim()})).filter(r=>r.date&&r.subjectId).sort((a,b)=>a.date.localeCompare(b.date));
      if(!rows.length)return $('#plerr').textContent='Add at least one row with a date and subject.';const id=f.dataset.id,x={cls:v('pl_c'),seriesId:v('pl_s')||null,name:v('pl_n'),rows,at:Date.now(),by:me.id};
      return run(async()=>{const nid=id||uid();await setDoc(doc(db,'plans',nid),x);D.plans=(D.plans||[]).filter(y=>y.id!==nid);D.plans.push({id:nid,...x});closeModal();rerender()},id?'Plan saved':'Series plan created and shared with '+x.cls)},
    seriesForm:()=>{if(!hasPerm('marks'))return;const s={name:v('sn'),date:v('sd'),at:Date.now()},nid=uid();return run(async()=>{await setDoc(doc(db,'series',nid),s);(D.series??=[]).push({id:nid,...s});closeModal();rerender()},'Series created')},
    awardForm:()=>{const cls=v('aw_c'),sel=v('aw_s');if(!canTC(sel,cls))return toast('This class is not assigned to you for that subject.');const fmt=smode||'pdf';if(!students(cls).length)return toast('No active students in '+cls+' yet.');
      return run(async()=>{const A=await acad(),sp=awardSpec(cls,sel,v('aw_ser'),v('aw_d')||today(),+v('aw_t')||0),nm=fname('Award-list',cls,sel==='all'?'All-subjects':subj(sel).name,serName(v('aw_ser')));
        fmt==='docx'?saveFile(tableDOCX(A,sp),nm+'.docx',DOCM):saveFile(tablePDF(A,sp),nm+'.pdf',PDFM);closeModal()},'Award list downloaded')},
    regForm:()=>{const cls=v('rg_c'),sid=v('rg_s');if(me.role==='teacher'&&!canTC(sid,cls))return toast('This class is not assigned to you for that subject.');const mon=v('rg_m')||today().slice(0,7),fmt=smode||'pdf';if(!students(cls).length)return toast('No active students in '+cls+' yet.');
      return run(async()=>{const A=await acad(),sp=registerSpec(cls,sid,mon),nm=fname('Attendance-register',cls,sid?subj(sid).name:'',mon);
        fmt==='docx'?saveFile(tableDOCX(A,sp),nm+'.docx',DOCM):saveFile(tablePDF(A,sp),nm+'.pdf',PDFM);closeModal()},'Register downloaded')},
    idForm:()=>{if(!hasPerm('students'))return;const cls=v('id_c'),L=students(cls);if(!L.length)return toast('No active students in '+cls+' yet.');
      return run(async()=>{saveFile(await idCards(L),fname('ID-cards',cls)+'.pdf',PDFM);closeModal()},`${L.length} ID card${L.length>1?'s':''} downloaded`)},
    rcForm:()=>{const u=user(f.dataset.id),s=v('rc_s');return run(async()=>{saveFile(await reportCard(u,s),fname('Report-card',serName(s),u.name)+'.pdf',PDFM);closeModal()},'Report card downloaded')},
    clsForm:()=>{const c=v('newcls');if(!c||D.classes.includes(c))return;const classes=[...D.classes,c];return run(async()=>{await updateDoc(doc(db,'settings','main'),{classes});D.classes=D.settings.classes=classes;rerender()},'Class added')},
    subForm:()=>{const n=v('newsub');if(!n||D.subjects.some(s=>s.name.toLowerCase()===n.toLowerCase()))return;const subjects=[...D.subjects,{id:uid(),name:n}];return run(async()=>{await updateDoc(doc(db,'settings','main'),{subjects});D.subjects=D.settings.subjects=subjects;rerender()},'Subject added')}
  };
  await F[f.id]?.();
});

/* ================= boot ================= */
(async()=>{
  try{const s=await getDoc(doc(db,'settings','main'));if(s.exists())applySettings(s.data());else needSetup=true}
  catch(e){console.error(e);const m=$('#bootmsg');if(m)m.textContent='Could not connect. Check the internet and reload the page.';return}
  let first=true;
  onAuthStateChanged(auth,async u=>{if(handling)return;if(!u){if(first||me){me=null;render()}first=false;return}if(!first&&me)return;first=false;
    busy(true);try{await enter(u)}catch(e){console.error(e);toast(errMsg(e));me=null;render()}finally{busy(false)}});
})();
