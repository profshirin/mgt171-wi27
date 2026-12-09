/* MGT 171 simulations · shared core
   login, seeded randomness, full event logging to Google Sheets, anti copy, charts */
(function(){
"use strict";
const CFG = window.SIM_CONFIG || {SHEET_URL:"",COURSE:"MGT 171",CLASS_CODE:""};
const $ = (s,r=document)=>r.querySelector(s);
const el = (tag,attrs={},html="")=>{const e=document.createElement(tag);for(const k in attrs)e.setAttribute(k,attrs[k]);e.innerHTML=html;return e;};

/* ---------- random ---------- */
function hash(str){let h=1779033703^str.length;for(let i=0;i<str.length;i++){h=Math.imul(h^str.charCodeAt(i),3432918353);h=h<<13|h>>>19;}
  return function(){h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);return (h^=h>>>16)>>>0;}();}
function RNG(seedStr){
  let a=hash(String(seedStr));
  const r=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
  r.uniform=(lo,hi)=>lo+(hi-lo)*r();
  r.int=(lo,hi)=>Math.floor(lo+(hi-lo+1)*r());
  r.normal=(m=0,s=1)=>{let u=0,v=0;while(u===0)u=r();while(v===0)v=r();return m+s*Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);};
  r.exp=(mean)=>-mean*Math.log(1-r());
  r.poisson=(lam)=>{if(lam>40)return Math.max(0,Math.round(r.normal(lam,Math.sqrt(lam))));let L=Math.exp(-lam),k=0,p=1;do{k++;p*=r();}while(p>L);return k-1;};
  r.pick=(arr)=>arr[Math.floor(r()*arr.length)];
  r.shuffle=(arr)=>{const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  return r;
}

/* ---------- stats helpers ---------- */
const St = {
  sum:a=>a.reduce((s,x)=>s+x,0),
  mean:a=>a.length?St.sum(a)/a.length:0,
  sd:a=>{if(a.length<2)return 0;const m=St.mean(a);return Math.sqrt(St.sum(a.map(x=>(x-m)**2))/(a.length-1));},
  variance:a=>St.sd(a)**2,
  phi:z=>Math.exp(-z*z/2)/Math.sqrt(2*Math.PI),
  Phi:z=>{const t=1/(1+0.2316419*Math.abs(z));const d=0.3989423*Math.exp(-z*z/2);let p=d*t*(0.3193815+t*(-0.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p;},
  invPhi:p=>{if(p<=0)return -8;if(p>=1)return 8;const a=[-39.6968302866538,220.946098424521,-275.928510446969,138.357751867269,-30.6647980661472,2.50662827745924],
    b=[-54.4760987982241,161.585836858041,-155.698979859887,66.8013118877197,-13.2806815528857],c=[-7.78489400243029e-3,-0.322396458041136,-2.40075827716184,-2.54973253934373,4.37466414146497,2.93816398269878],
    d=[7.78469570904146e-3,0.32246712907004,2.445134137143,3.75440866190742],pl=0.02425;let q,r;
    if(p<pl){q=Math.sqrt(-2*Math.log(p));return(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);}
    if(p<=1-pl){q=p-0.5;r=q*q;return(((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);}
    q=Math.sqrt(-2*Math.log(1-p));return-(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);},
  loss:z=>St.phi(z)-z*(1-St.Phi(z)) // standard normal loss function
};

/* ---------- formatting ---------- */
const F = {
  n:(x,d=0)=>(x==null||isNaN(x))?"–":Number(x).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d}),
  $:(x,d=0)=>(x==null||isNaN(x))?"–":(x<0?"−$":"$")+Math.abs(x).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d}),
  pct:(x,d=1)=>(x==null||isNaN(x))?"–":(100*x).toFixed(d)+"%",
  k:(x)=>Math.abs(x)>=1e6?(x/1e6).toFixed(2)+"M":Math.abs(x)>=1e3?(x/1e3).toFixed(1)+"k":Number.isInteger(x)?F.n(x):Math.abs(x)>=10?F.n(x,1):F.n(x,2)
};

/* ---------- logging ---------- */
const S = {student:null,sim:null,attempt:1,session:null,seq:0,tabLeaves:0,blocked:0,secondsAway:0,t0:Date.now()};
const OUTBOX_KEY="mgt171_outbox";
function outbox(){try{return JSON.parse(localStorage.getItem(OUTBOX_KEY)||"[]");}catch(e){return[];}}
function saveOutbox(a){try{localStorage.setItem(OUTBOX_KEY,JSON.stringify(a));}catch(e){}}
function setSync(state,txt){const d=$("#syncDot");if(d){d.className="sync "+state;d.title=txt||state;}}
function log(event,data={},round=""){
  if(!S.student)return;
  if(event.startsWith("blocked_"))S.blocked++;
  if(event==="tab_hidden")S.tabLeaves++;
  if(event==="tab_return")S.secondsAway+=data.secondsAway||0;
  const row={ts:new Date().toISOString(),pid:S.student.pid,name:S.student.name,section:S.student.section,
    sim:S.sim,attempt:S.attempt,session:S.session,seq:++S.seq,event,round:String(round),data:JSON.stringify(data)};
  const ob=outbox();ob.push(row);saveOutbox(ob);setSync("wait","unsent rows: "+ob.length);
  scheduleFlush();
}
let flushTimer=null,flushing=false;
function scheduleFlush(ms=2500){if(flushTimer)return;flushTimer=setTimeout(()=>{flushTimer=null;flush();},ms);}
async function flush(){
  if(flushing)return; const ob=outbox(); if(!ob.length){setSync("ok","all saved");return true;}
  if(!CFG.SHEET_URL){setSync("err","No sheet URL set in config.js · saved in this browser only");return false;}
  flushing=true; const batch=ob.slice(0,60);
  try{
    await fetch(CFG.SHEET_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({rows:batch})});
    const rest=outbox().filter(r=>!batch.some(b=>b.session===r.session&&b.seq===r.seq&&b.pid===r.pid));
    saveOutbox(rest); flushing=false;
    if(rest.length){scheduleFlush(400);setSync("wait","sending");} else setSync("ok","all saved");
    return true;
  }catch(e){flushing=false;setSync("err","offline · will retry");scheduleFlush(8000);return false;}
}
function beacon(){const ob=outbox();if(!ob.length||!CFG.SHEET_URL||!navigator.sendBeacon)return;
  try{navigator.sendBeacon(CFG.SHEET_URL,new Blob([JSON.stringify({rows:ob.slice(0,60)})],{type:"text/plain"}));}catch(e){}}

/* ---------- integrity: anti copy, paste block, focus tracking ---------- */
function guard(){
  const isField=t=>t&&(t.tagName==="INPUT"||t.tagName==="TEXTAREA"||t.tagName==="SELECT");
  ["copy","cut","contextmenu","dragstart"].forEach(ev=>document.addEventListener(ev,e=>{
    e.preventDefault(); if(ev!=="contextmenu"&&ev!=="dragstart")log("blocked_"+ev,{});
  }));
  document.addEventListener("selectstart",e=>{if(!isField(e.target))e.preventDefault();});
  document.addEventListener("paste",e=>{
    if(e.target&&e.target.tagName==="TEXTAREA"){e.preventDefault();toast("Pasting is turned off. Type your answer.");log("blocked_paste",{field:e.target.id||""});}
  });
  document.addEventListener("keydown",e=>{
    const k=(e.key||"").toLowerCase(),mod=e.ctrlKey||e.metaKey;
    if((mod&&["c","x","a","p","s","u"].includes(k)&&!isField(e.target))||k==="printscreen"||(mod&&e.shiftKey&&["i","j","c","s","4","3"].includes(k))||k==="f12"){
      e.preventDefault();log("blocked_key",{key:(mod?"mod+":"")+(e.shiftKey?"shift+":"")+k});
    }
  });
  document.addEventListener("toggle",e=>{if(e.target.classList&&e.target.classList.contains("hint")&&e.target.open)log("hint_opened",{text:e.target.textContent.slice(7,80)});},true);
  let away=null;
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){away=Date.now();log("tab_hidden",{});beacon();}
    else if(away){log("tab_return",{secondsAway:Math.round((Date.now()-away)/1000)});away=null;}
  });
  window.addEventListener("pagehide",()=>{log("page_exit",{});beacon();});
}
function watermark(){
  const w=el("div",{class:"watermark"});
  const t=(S.student.name+" · "+S.student.pid+" ").repeat(1);
  w.innerHTML=Array(60).fill("<span>"+t.replace(/</g,"")+"</span>").join("");
  document.body.appendChild(w);
}

/* ---------- time windows (schedule.json, San Diego time, server clock) ---------- */
let CLOCK_OFFSET=0;
function now(){return Date.now()+CLOCK_OFFSET;}
function laDate(str){ // "YYYY-MM-DD HH:MM" in America/Los_Angeles -> Date
  if(!str)return null;const m=String(str).trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/);if(!m)return null;
  const [_,y,mo,d,h,mi]=m.map(Number);
  for(const off of [8,7]){const t=new Date(Date.UTC(y,mo-1,d,h+off,mi));
    const p=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",hour12:false,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}).formatToParts(t).reduce((a,x)=>(a[x.type]=x.value,a),{});
    if(+p.day===d&&(+p.hour%24)===h&&+p.minute===mi)return t;}
  return new Date(Date.UTC(y,mo-1,d,h+8,mi));
}
function fmtLA(d){return d?d.toLocaleString("en-US",{timeZone:"America/Los_Angeles",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"";}
async function loadSchedule(url){
  try{const r=await fetch(url+"?v="+Date.now(),{cache:"no-store"});const sd=r.headers.get("Date");
    if(sd){const t=Date.parse(sd);if(!isNaN(t))CLOCK_OFFSET=t-Date.now();}
    return await r.json();}catch(e){return {sims:{},graceMinutes:0};}
}
function windowFor(sched,simId){const w=(sched.sims||{})[simId]||{};return {open:laDate(w.open),close:laDate(w.close),grace:(sched.graceMinutes||0)*60000};}
function status(w){const t=now();if(w.open&&t<w.open)return "before";if(w.close&&t>=w.close)return "after";return "open";}
function lockScreen(title,html){
  const m=document.querySelector("main")||document.body;
  const c=el("div",{class:"card gold",id:"lockCard",style:"max-width:640px;margin:40px auto;text-align:center"},`<h2>${title}</h2>${html}<p style="margin-top:18px"><a href="../index.html">Back to all simulations</a></p>`);
  m.prepend(c);return c;
}
async function gate(simId){
  const sched=await loadSchedule("../schedule.json"),w=windowFor(sched,simId);
  const q=new URLSearchParams(location.search);
  w.preview=!!(sched.previewKey&&q.get("preview")===sched.previewKey);
  if(w.preview){toast("Instructor preview: time window ignored.",3500);return w;}
  let st=status(w);
  if(st==="after"){lockScreen("This simulation is closed",`<p>It closed on <b>${fmtLA(w.close)}</b> (San Diego time).</p>`);return new Promise(()=>{});}
  if(st==="before"){
    const card=lockScreen("Not open yet",`<p>Opens <b>${fmtLA(w.open)}</b> (San Diego time).</p><p class="kpi" style="display:inline-block;margin-top:8px"><span class="v" id="cd"></span></p>`);
    await new Promise(res=>{const tick=()=>{const ms=w.open-now();if(ms<=0){res();return;}
      const h=Math.floor(ms/3.6e6),m=Math.floor(ms%3.6e6/6e4),s=Math.floor(ms%6e4/1000);$("#cd").textContent=(h?h+"h ":"")+m+"m "+s+"s";setTimeout(tick,1000);};tick();});
    card.remove();
  }
  return w;
}
function watchClose(w){
  if(!w.close||w.preview)return;
  let warned10=false,warned2=false,closed=false;
  const bar=el("div",{class:"alert hidden",id:"closeBar",style:"position:sticky;top:58px;z-index:19;margin:0;border-radius:0"});
  document.body.insertBefore(bar,document.querySelector("main"));
  const tick=()=>{const left=w.close-now();
    if(left<=10*60000&&left>0){bar.classList.remove("hidden");bar.innerHTML=`This simulation closes at <b>${fmtLA(w.close)}</b> · ${Math.ceil(left/60000)} min left.`;
      if(!warned10){warned10=true;log("close_warning",{minutesLeft:10});}
      if(left<=2*60000&&!warned2){warned2=true;toast("2 minutes left. Finish and submit.",5000);}}
    if(left<=0&&!closed){closed=true;bar.classList.remove("hidden");bar.innerHTML=w.grace?`The window closed at ${fmtLA(w.close)}. You have ${Math.round(w.grace/60000)} minutes of grace to submit. Work saved after the close is flagged.`:"The window has closed.";log("window_closed",{});}
    if(left<=-w.grace){log("time_up",{});flush();
      const o=el("div",{class:"overlay"},`<div class="modal"><h2>Time is up</h2><p>This simulation closed at ${fmtLA(w.close)}. Everything you did up to now was saved for your instructor.</p></div>`);document.body.appendChild(o);return;}
    setTimeout(tick,5000);};
  tick();
}

/* ---------- attempts (max 3, best counts) via the sheet ---------- */
const MAX_ATTEMPTS=CFG.MAX_ATTEMPTS||3;
function remoteStatus(pid,sim){
  return new Promise(res=>{
    if(!CFG.SHEET_URL){res(null);return;}
    const cb="mgtcb"+Date.now()+Math.floor(Math.random()*1e4),sc=document.createElement("script");let done=false;
    const fin=v=>{if(done)return;done=true;try{delete window[cb];}catch(e){}sc.remove();res(v);};
    window[cb]=d=>fin(d);sc.onerror=()=>fin(null);setTimeout(()=>fin(null),7000);
    sc.src=CFG.SHEET_URL+(CFG.SHEET_URL.includes("?")?"&":"?")+"action=status&pid="+encodeURIComponent(pid)+"&sim="+encodeURIComponent(sim)+"&callback="+cb;
    document.head.appendChild(sc);
  });
}
/* ---------- grading: generous and fully automatic ---------- */
// completion 20, performance 40 (80% of the way to the benchmark earns all 40), checkpoints 25 (90% earns all 25), quiz 15
function grade(p){
  const c=x=>Math.max(0,Math.min(1,isFinite(x)?x:0));
  const perf=Math.round(40*c(c(p.perf)/0.8)),check=Math.round(25*c(c(p.check)/0.9)),quiz=Math.round(15*c(p.quiz));
  return {score:20+perf+check+quiz,parts:{completion:20,performance:perf,checkpoints:check,quiz},raw:{perf:p.perf,check:p.check,quiz:p.quiz}};
}
function gradingBox(){
  return `<div class="card gold" style="margin-top:16px"><h2>How you are graded</h2>
   <div class="grid g4"><div class="kpi good"><div class="l">Finish it</div><div class="v">20 pts</div></div>
   <div class="kpi"><div class="l">Performance</div><div class="v">40 pts</div></div><div class="kpi blue"><div class="l">Checkpoints</div><div class="v">25 pts</div></div><div class="kpi"><div class="l">Short quiz</div><div class="v">15 pts</div></div></div>
   <ul style="margin-bottom:0"><li><b>Grading is generous.</b> Just finishing earns 20 points. You do not need to match the benchmark. Getting 80% of the way from a do nothing plan to the benchmark earns all 40 performance points, and 90% right on the checkpoints earns all 25.</li>
   <li><b>You get ${MAX_ATTEMPTS} attempts and your best score counts.</b> Each attempt has new numbers. Closing or refreshing the page uses up the attempt, so finish in one sitting.</li>
   <li><b>Hints are free.</b> Open any 💡 hint. It never costs points.</li>
   <li>Everything is graded automatically and saved for your instructor.</li></ul></div>`;
}
function hint(text){return `<details class="hint"><summary>💡 Hint</summary><div>${text}</div></details>`;}
/* multiple choice quiz. qs: [{q, o:[options], a:index, why}] */
function quiz(container,qs,onDone){
  container.innerHTML=`<div class="card"><h2>Quick quiz (${qs.length} questions, 15 points)</h2>${qs.map((x,i)=>`<div class="q"><div class="qt">${i+1}. ${x.q}</div>
    ${x.o.map((o,j)=>`<label class="opt"><input type="radio" name="qz${i}" value="${j}"> ${o}</label>`).join("")}<div class="small" id="qzf${i}"></div></div>`).join("")}
    <div class="row" style="justify-content:flex-end"><button class="gold" id="qzGo">Submit quiz and finish</button></div></div>`;
  $("#qzGo",container).onclick=()=>{
    const ans=qs.map((_,i)=>{const r=container.querySelector(`input[name=qz${i}]:checked`);return r?+r.value:null;});
    if(ans.some(a=>a===null)){toast("Answer every question.");return;}
    let right=0;qs.forEach((x,i)=>{const ok=ans[i]===x.a;if(ok)right++;const f=$("#qzf"+i,container);f.innerHTML=(ok?'<b style="color:var(--good)">Correct.</b> ':'<b style="color:var(--bad)">Not quite.</b> Answer: '+x.o[x.a]+'. ')+(x.why||"");});
    container.querySelectorAll("input[type=radio]").forEach(r=>r.disabled=true);$("#qzGo",container).disabled=true;
    log("quiz",{answers:ans,correct:qs.map(x=>x.a),right,total:qs.length},"quiz");
    onDone(right/qs.length,{answers:ans,right});
  };
}
async function finishGraded(parts,extra){
  const g=grade(parts);extra=extra||{};
  const saved=await finish({...extra,score:g.score,scoreDetail:{...g.parts,max:100},raw:g.raw});
  const best=Math.max(g.score,S.best||0),left=MAX_ATTEMPTS-S.attempt;
  await modal(`<h2>Your score: ${g.score} / 100</h2><table class="t"><tr><td>Finishing</td><td>${g.parts.completion} / 20</td></tr><tr><td>Performance</td><td>${g.parts.performance} / 40</td></tr>
    <tr><td>Checkpoints</td><td>${g.parts.checkpoints} / 25</td></tr><tr><td>Quiz</td><td>${g.parts.quiz} / 15</td></tr></table>
    <p>Best score so far: <b>${best}</b>. ${S.preview?"Instructor preview.":left>0?`You have ${left} attempt${left>1?"s":""} left. Your best one counts.`:"That was your last attempt."}</p>
    <p class="small">${saved?"Your results were sent.":"Saved in this browser. Keep this tab open until the dot by your name turns green."}</p>`,[{label:left>0&&!S.preview?"Try again":"Done",cls:"gold"}]);
  if(left>0||S.preview)location.reload();
  return g;
}

/* ---------- UI ---------- */
function toast(msg,ms=2600){const t=el("div",{class:"toast"},msg);document.body.appendChild(t);setTimeout(()=>t.remove(),ms);}
function modal(html,buttons=[{label:"OK",cls:"gold"}]){
  return new Promise(res=>{
    const o=el("div",{class:"overlay"});const m=el("div",{class:"modal"},html);
    const row=el("div",{class:"row",style:"justify-content:flex-end;margin-top:16px"});
    buttons.forEach((b,i)=>{const x=el("button",{class:b.cls||""},b.label);x.onclick=()=>{o.remove();res(i);};row.appendChild(x);});
    m.appendChild(row);o.appendChild(m);document.body.appendChild(o);
  });
}
function header(title){
  const h=el("header",{class:"top"},
    `<a href="../index.html" style="text-decoration:none;color:#fff" class="brand">UC San Diego <b>RADY</b></a>
     <div class="title">${title}</div>
     <div class="who" id="who">${CFG.COURSE}</div>`);
  document.body.prepend(h);
}
function login(){
  return new Promise(res=>{
    let saved=null;try{saved=JSON.parse(localStorage.getItem("mgt171_student")||"null");}catch(e){}
    const o=el("div",{class:"overlay"});
    const m=el("div",{class:"modal"},`
      <h2>Sign in to start</h2>
      <p class="muted small">Your name and student ID are saved with every decision you make. Your scenario is generated from your student ID, so it is different from your classmates'.</p>
      <label>Full name</label><input id="lgName" type="text" value="${saved?saved.name:""}">
      <label>Student ID (TSS ID, 9 digits)</label><input id="lgPid" type="text" inputmode="numeric" maxlength="9" placeholder="200123456" value="${saved?saved.pid:""}">
      <label>Section</label><select id="lgSec"><option>A01</option><option>A02</option><option>A03</option><option>A04</option></select>
      ${CFG.CLASS_CODE?'<label>Class code (from your instructor)</label><input id="lgCode" type="text">':""}
      <p class="small muted" style="margin-top:12px">Copying, printing and pasting are turned off. Leaving this tab is recorded. Use only your own reasoning, your notes and a calculator.</p>
      <p id="lgErr" class="small" style="color:var(--bad)"></p>
      <div class="row" style="justify-content:flex-end"><button class="gold" id="lgGo">Start</button></div>`);
    o.appendChild(m);document.body.appendChild(o);
    if(saved)$("#lgSec",m).value=saved.section;
    $("#lgGo",m).onclick=()=>{
      const name=$("#lgName",m).value.trim(),pid=$("#lgPid",m).value.replace(/\s/g,""),section=$("#lgSec",m).value;
      if(name.split(/\s+/).length<2){$("#lgErr",m).textContent="Enter your first and last name.";return;}
      if(!/^200\d{6}$/.test(pid)){$("#lgErr",m).textContent="Student ID should be 9 digits starting with 200, like 200123456.";return;}
      if(CFG.CLASS_CODE&&$("#lgCode",m).value.trim().toUpperCase()!==CFG.CLASS_CODE.toUpperCase()){$("#lgErr",m).textContent="Class code is not correct.";return;}
      const st={name,pid,section};localStorage.setItem("mgt171_student",JSON.stringify(st));o.remove();res(st);
    };
  });
}
async function init(simId,title){
  S.sim=simId; header(title); guard();
  const W=await gate(simId); S.window=W;
  S.student=await login();
  const ak="mgt171_attempt_"+simId+"_"+S.student.pid;
  const rs=await remoteStatus(S.student.pid,simId),used=Math.max(+localStorage.getItem(ak)||0,rs&&rs.used||0);
  S.best=Math.max(rs&&rs.best||0,+localStorage.getItem(ak+"_best")||0);S.preview=!!W.preview;
  if(used>=MAX_ATTEMPTS&&!W.preview){
    lockScreen("All attempts used",`<p>You have used all ${MAX_ATTEMPTS} attempts for this simulation.</p><p>Your best score: <b>${S.best||"not finished"}</b>${S.best?" / 100":""}</p>`);
    log("blocked_no_attempts",{used,best:S.best});flush();return new Promise(()=>{});}
  S.attempt=used+1; localStorage.setItem(ak,S.attempt);
  S.session=simId+"-"+S.student.pid+"-"+Date.now().toString(36);
  $("#who").innerHTML=`${S.student.name} · ${S.student.pid} · attempt ${S.attempt} of ${MAX_ATTEMPTS}${S.best?` · best ${S.best}`:""}<span id="syncDot" class="sync"></span>`;
  watermark();
  log("start",{userAgent:navigator.userAgent,screen:screen.width+"x"+screen.height,tz:Intl.DateTimeFormat().resolvedOptions().timeZone,
    window:{open:W.open&&W.open.toISOString(),close:W.close&&W.close.toISOString(),preview:W.preview},clockOffsetSec:Math.round(CLOCK_OFFSET/1000)});
  watchClose(W);
  flush(); setInterval(flush,15000);
  return {student:S.student,attempt:S.attempt,seed:S.student.pid+"|"+simId+"|"+S.attempt,rng:RNG(S.student.pid+"|"+simId+"|"+S.attempt)};
}
async function finish(summary){
  const Wn=S.window||{};summary.window={afterClose:!!(Wn.close&&now()>Wn.close),preview:!!Wn.preview,submittedAt:new Date(now()).toISOString()};
  summary.integrity={tabLeaves:S.tabLeaves,secondsAway:S.secondsAway,blocked:S.blocked,minutesOnTask:+((Date.now()-S.t0)/60000).toFixed(1)};
  log("final",summary,"final");
  if(summary.score!=null){const k="mgt171_attempt_"+S.sim+"_"+S.student.pid+"_best";localStorage.setItem(k,Math.max(+localStorage.getItem(k)||0,summary.score));}
  const ok=await flush(); await new Promise(r=>setTimeout(r,600)); await flush();
  return ok;
}

/* ---------- charts (canvas, no libraries) ---------- */
const COLORS=["#182B49","#C69214","#00629B","#00C6D7","#c62828","#2e7d32","#6a1b9a","#ef6c00"];
function nice(lo,hi,n=5){if(lo===hi){hi=lo+1;lo=lo-1;}const span=hi-lo,step0=span/n,mag=Math.pow(10,Math.floor(Math.log10(step0))),
  err=step0/mag,step=(err>=7.5?10:err>=3.5?5:err>=1.5?2:1)*mag;return{lo:Math.floor(lo/step)*step,hi:Math.ceil(hi/step)*step,step};}
function chart(cv,o){
  const dpr=window.devicePixelRatio||1,W=cv.clientWidth||600,H=cv.clientHeight||240;
  cv.width=W*dpr;cv.height=H*dpr;const g=cv.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
  const series=(o.series||[]).filter(s=>s&&s.data);
  const L=54,R=14,T=o.title?26:12,B=34;
  let xs=o.x||null; const N=Math.max(1,...series.map(s=>s.data.length));
  if(!xs){xs=[];for(let i=0;i<N;i++)xs.push(i+(o.x0||0));}
  let ys=[];series.forEach(s=>s.data.forEach(v=>{if(v!=null&&isFinite(v))ys.push(v);}));
  (o.hlines||[]).forEach(h=>ys.push(h.y));
  if(!ys.length)ys=[0,1];
  let ymin=o.ymin!=null?o.ymin:Math.min(...ys),ymax=o.ymax!=null?o.ymax:Math.max(...ys);
  if(o.ymin==null&&ymin>0&&ymin<0.35*ymax)ymin=0;
  const ny=nice(ymin,ymax);ymin=o.ymin!=null?o.ymin:ny.lo;ymax=o.ymax!=null?o.ymax:ny.hi;
  const xmin=xs[0],xmax=o.xmax!=null?o.xmax:xs[xs.length-1]+(o.bars?1:0);
  const px=x=>L+(W-L-R)*((x-xmin)/((xmax-xmin)||1)),py=y=>T+(H-T-B)*(1-(y-ymin)/((ymax-ymin)||1));
  g.font="11px Segoe UI,Arial";g.fillStyle="#5b6577";g.strokeStyle="#e6e9ef";g.lineWidth=1;
  for(let y=ymin;y<=ymax+1e-9;y+=ny.step){g.beginPath();g.moveTo(L,py(y));g.lineTo(W-R,py(y));g.stroke();g.textAlign="right";g.fillText(F.k(+y.toFixed(6)),L-6,py(y)+4);}
  const nx=nice(xmin,xmax,Math.min(10,Math.max(2,Math.round((W-L)/70))));if(xs.every(v=>Number.isInteger(v)))nx.step=Math.max(1,nx.step);
  g.textAlign="center";for(let x=Math.max(nx.lo,xmin);x<=xmax+1e-9;x+=nx.step){if(x<xmin)continue;g.fillText(F.k(x),px(x),H-B+16);}
  if(o.title){g.textAlign="left";g.font="600 12.5px Segoe UI,Arial";g.fillStyle="#182B49";g.fillText(o.title,L,16);}
  if(o.xLabel){g.font="11px Segoe UI";g.fillStyle="#5b6577";g.textAlign="center";g.fillText(o.xLabel,(L+W-R)/2,H-4);}
  (o.bands||[]).forEach(b=>{g.fillStyle=b.color;g.fillRect(px(b.x0),T,px(b.x1)-px(b.x0),H-T-B);});
  (o.hlines||[]).forEach(h=>{g.save();g.strokeStyle=h.color||"#c62828";g.lineWidth=h.width||1.3;g.setLineDash(h.dash||[6,4]);
    g.beginPath();g.moveTo(L,py(h.y));g.lineTo(W-R,py(h.y));g.stroke();g.restore();
    if(h.label){g.fillStyle=h.color||"#c62828";g.textAlign="right";g.font="10.5px Segoe UI";g.fillText(h.label,W-R-2,py(h.y)-3);}});
  (o.vlines||[]).forEach(v=>{g.save();g.strokeStyle=v.color||"#C69214";g.setLineDash(v.dash||[3,3]);g.beginPath();g.moveTo(px(v.x),T);g.lineTo(px(v.x),H-B);g.stroke();g.restore();
    if(v.label){g.fillStyle=v.color||"#C69214";g.textAlign="left";g.font="10.5px Segoe UI";g.fillText(v.label,px(v.x)+3,T+10);}});
  series.forEach((s,si)=>{
    const c=s.color||COLORS[si%COLORS.length];g.strokeStyle=c;g.fillStyle=c;g.lineWidth=s.width||2;g.setLineDash(s.dash||[]);
    if(s.bars||o.bars){const unit=(W-L-R)/((xmax-xmin)||1),bw=Math.max(1,unit*0.7/(o.bars?series.length:1));
      s.data.forEach((v,i)=>{if(v==null)return;const x0=px(xs[i])+unit*.15+(o.bars?si*bw:0);g.fillRect(x0,py(Math.max(v,ymin<0?0:ymin)),bw,Math.abs(py(v)-py(Math.max(ymin,0))));});return;}
    g.beginPath();let started=false;
    s.data.forEach((v,i)=>{if(v==null||!isFinite(v)){started=false;return;}const X=px(xs[i]),Y=py(v);
      if(!started){g.moveTo(X,Y);started=true;}else if(s.step){g.lineTo(X,py(s.data[i-1]));g.lineTo(X,Y);}else g.lineTo(X,Y);});
    g.stroke();g.setLineDash([]);
    if(s.points){s.data.forEach((v,i)=>{if(v==null)return;const pc=s.pointColor?s.pointColor(v,i):c;g.fillStyle=pc;g.beginPath();g.arc(px(xs[i]),py(v),s.r||3,0,7);g.fill();});}
  });
  g.strokeStyle="#9aa3b2";g.lineWidth=1;g.beginPath();g.moveTo(L,T);g.lineTo(L,H-B);g.lineTo(W-R,H-B);g.stroke();
  if(o.legendEl){o.legendEl.innerHTML=series.filter(s=>s.name).map((s,i)=>`<span><i style="background:${s.color||COLORS[i%COLORS.length]}"></i>${s.name}</span>`).join("");}
}

window.Core={grade,gradingBox,hint,quiz,finishGraded,loadSchedule,windowFor,status:status,fmtLA,laDate,now,init,log,flush,finish,RNG,St,F,chart,modal,toast,COLORS,$,el,state:S};
})();
