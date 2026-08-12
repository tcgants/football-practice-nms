
const $ = s => document.querySelector(s);

let periods = [
  {name:"Dynamic Warmup", minutes:10},
  {name:"Indy", minutes:15},
  {name:"Group", minutes:15},
  {name:"Inside Run", minutes:10},
  {name:"7-on-7", minutes:15},
  {name:"Special Teams", minutes:15},
  {name:"Team", minutes:25},
  {name:"Conditioning", minutes:10},
];

let current = 0;
let remaining = periods[0].minutes * 60;
let running = false;
let tickHandle = null;
let lastTick = null;
let wakeLock = null;

function fmt(sec, long=false){
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec/3600);
  const m = Math.floor((sec%3600)/60);
  const s = sec%60;
  if(long || h>0) return `${h}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
  return `${m}:${String(s).padStart(2,"0")}`;
}

function totalLeft(){
  let total = remaining;
  for(let i=current+1;i<periods.length;i++) total += periods[i].minutes*60;
  return total;
}

function renderClock(){
  const p = periods[current] || {name:"Practice Complete", minutes:0};
  $("#currentName").textContent = p.name;
  $("#timer").textContent = fmt(remaining);
  $("#practiceLeft").textContent = fmt(totalLeft(), true);
  $("#nextName").textContent = periods[current+1]?.name || "Done";
  $("#statusPill").textContent = running ? "RUNNING" : (remaining===0 && current===periods.length-1 ? "COMPLETE" : "READY");
  $("#startPauseBtn").textContent = running ? "Pause" : "Start";
  document.querySelectorAll(".period-row").forEach((r,i)=>r.classList.toggle("active",i===current));
}

function horn(){
  try{
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type="square"; o.frequency.value=520;
    g.gain.setValueAtTime(.0001,ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(.35,ctx.currentTime+.02);
    g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.75);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime+.8);
  }catch(e){}
}

function speak(text){
  if(!$("#voiceToggle").checked || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = .95; u.pitch = .9;
  speechSynthesis.speak(u);
}

async function requestWakeLock(){
  if(!$("#wakeToggle").checked || !("wakeLock" in navigator)) return;
  try{ wakeLock = await navigator.wakeLock.request("screen"); }catch(e){}
}

function start(){
  if(!periods.length) return;
  running = true;
  lastTick = performance.now();
  requestWakeLock();
  if(!tickHandle) tickHandle = requestAnimationFrame(tick);
  renderClock();
}

function pause(){
  running = false;
  lastTick = null;
  if(wakeLock){ wakeLock.release().catch(()=>{}); wakeLock=null; }
  renderClock();
}

function tick(now){
  if(running){
    if(lastTick==null) lastTick=now;
    const delta=(now-lastTick)/1000;
    lastTick=now;
    remaining -= delta;
    if(remaining <= 0){
      remaining = 0;
      horn();
      if(current < periods.length-1 && $("#autoToggle").checked){
        current++;
        remaining = periods[current].minutes*60;
        speak(periods[current].name);
      } else {
        pause();
        if(current === periods.length-1) speak("Practice complete");
      }
    }
    renderClock();
  }
  tickHandle=requestAnimationFrame(tick);
}

function next(){
  horn();
  if(current < periods.length-1){
    current++;
    remaining=periods[current].minutes*60;
    speak(periods[current].name);
  }else{
    remaining=0; pause();
  }
  renderClock();
}

function prev(){
  if(current>0) current--;
  remaining=periods[current].minutes*60;
  renderClock();
}

function reset(){
  pause(); current=0; remaining=(periods[0]?.minutes||0)*60; renderClock();
}

function renderPeriods(){
  const list=$("#periodList");
  list.innerHTML="";
  periods.forEach((p,i)=>{
    const node=$("#periodTemplate").content.cloneNode(true);
    const row=node.querySelector(".period-row");
    row.dataset.index=i;
    const n=node.querySelector(".period-name");
    const m=node.querySelector(".period-min");
    n.value=p.name; m.value=p.minutes;
    n.addEventListener("change",()=>{periods[i].name=n.value.trim()||`Period ${i+1}`; renderClock();});
    m.addEventListener("change",()=>{
      periods[i].minutes=Math.max(1,Number(m.value)||1);
      if(i===current && !running) remaining=periods[i].minutes*60;
      renderClock();
    });
    node.querySelector(".remove").addEventListener("click",()=>{
      periods.splice(i,1);
      if(!periods.length) periods.push({name:"New Period",minutes:5});
      current=Math.min(current,periods.length-1);
      remaining=periods[current].minutes*60;
      renderPeriods(); renderClock();
    });
    list.appendChild(node);
  });
  renderClock();
}

function refreshSaved(){
  const select=$("#savedPlans");
  const plans=JSON.parse(localStorage.getItem("footballPracticePlans")||"{}");
  select.innerHTML='<option value="">Saved plans…</option>';
  Object.keys(plans).sort().forEach(name=>{
    const opt=document.createElement("option"); opt.value=name; opt.textContent=name; select.appendChild(opt);
  });
}

$("#startPauseBtn").onclick=()=>running?pause():start();
$("#plusBtn").onclick=()=>{remaining+=60; renderClock();};
$("#nextBtn").onclick=next;
$("#prevBtn").onclick=prev;
$("#resetBtn").onclick=reset;
$("#hornBtn").onclick=horn;
$("#addBtn").onclick=()=>{
  periods.push({name:`Period ${periods.length+1}`,minutes:5});
  renderPeriods();
};
$("#savePlanBtn").onclick=()=>{
  const name=$("#planName").value.trim() || "My Practice";
  const plans=JSON.parse(localStorage.getItem("footballPracticePlans")||"{}");
  plans[name]=periods;
  localStorage.setItem("footballPracticePlans",JSON.stringify(plans));
  refreshSaved(); $("#savedPlans").value=name;
};
$("#loadPlanBtn").onclick=()=>{
  const name=$("#savedPlans").value; if(!name)return;
  const plans=JSON.parse(localStorage.getItem("footballPracticePlans")||"{}");
  periods=JSON.parse(JSON.stringify(plans[name]));
  current=0; remaining=periods[0].minutes*60; pause(); renderPeriods();
};
$("#deletePlanBtn").onclick=()=>{
  const name=$("#savedPlans").value; if(!name)return;
  const plans=JSON.parse(localStorage.getItem("footballPracticePlans")||"{}");
  delete plans[name]; localStorage.setItem("footballPracticePlans",JSON.stringify(plans)); refreshSaved();
};
$("#fullscreenBtn").onclick=async()=>{
  try{
    if(!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  }catch(e){}
};

document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="visible" && running){
    lastTick=performance.now(); requestWakeLock();
  }
});

if("serviceWorker" in navigator){
  window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}

renderPeriods();
refreshSaved();
renderClock();
