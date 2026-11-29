const $=id=>document.getElementById(id);const KEY='runcoach_pro_v1';const DEFAULT_PROFILE={name:'',target:'5K',pbTarget:'21:15',customDistance:'',weeklyGoal:20};
function loadState(){try{const s=JSON.parse(localStorage.getItem(KEY)||'{}')||{};return Object.assign({},s,{runs:Array.isArray(s.runs)?s.runs:[],profile:Object.assign({},DEFAULT_PROFILE,s.profile||{})})}catch(e){return{runs:[],profile:{...DEFAULT_PROFILE}}}}
let state=loadState();let deferredPrompt=null;
function persist(){try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){toast('Penyimpanan penuh/diblokir. Ekspor CSV untuk cadangan.')}}function save(){persist();render()};function dateISO(d=new Date()){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}function pace(r){if(!r.distance||!r.duration)return'—';let sec=Math.round(r.duration*60/r.distance);return `${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`}function fmtDate(s){return new Date(s+'T12:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})}function weekStart(){let d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return dateISO(d)}function weekRuns(){return state.runs.filter(r=>r.date>=weekStart()&&r.date<=dateISO())}function toast(t){$('toast').textContent=t;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2200)}function typeIcon(t){return ({'Easy Run':'◉','Recovery Run':'↘','Long Run':'↗','Tempo':'⌁','Interval':'ϟ','Race / Time Trial':'★'})[t]||'•'}
function activityHTML(r){return `<div class="activity"><div class="activity-icon">${typeIcon(r.type)}</div><div class="activity-main"><b>${r.type}</b><small>${fmtDate(r.date)} · ${pace(r)} /km${r.heartRate?' · '+r.heartRate+' bpm':''}</small></div><div class="activity-distance">${Number(r.distance).toFixed(2)}<small>km</small></div></div>`}
function coach(){
 const all=[...state.runs].sort((a,b)=>a.date.localeCompare(b.date));
 const runs=weekRuns(),km=runs.reduce((a,r)=>a+Number(r.distance||0),0);
 const hard=runs.filter(r=>['Tempo','Interval','Race / Time Trial'].includes(r.type)).length;
 const last=all[all.length-1];
 const profile=state.profile||{};
 const target=profile.target||'5K';
 const advice=[]; let headline='Belum cukup data untuk evaluasi';
 let detail='Catat beberapa sesi dengan jarak, durasi, RPE, tidur, dan kondisi kaki agar analisis lokal lebih berguna.';
 let evaluation='Data latihan masih terbatas.';
 if(last){
  const paceText=pace(last);
  headline=`${last.type} · ${Number(last.distance).toFixed(2)} km`;
  evaluation=`Sesi terakhir: ${last.type}, ${Number(last.distance).toFixed(2)} km dengan pace ${paceText}/km${last.rpe?`, RPE ${last.rpe}/10`:''}${last.heartRate?`, HR rata-rata ${last.heartRate} bpm`:''}.`;
  detail=evaluation;
  if(last.legs==='pain') advice.push('Kamu mencatat nyeri. Jangan lakukan sesi cepat atau long run saat nyeri masih ada. Hentikan lari bila nyeri memburuk atau mengubah langkah, dan bicarakan dengan orang dewasa tepercaya serta tenaga kesehatan bila menetap.');
  else if(last.legs==='tired') advice.push('Kaki terasa lelah. Prioritaskan istirahat atau aktivitas ringan; lanjutkan lari hanya saat langkah terasa normal dan tubuh pulih.');
  else advice.push('Jika tubuh terasa normal, pilih easy run yang nyaman atau istirahat sesuai pemulihan. Jangan menambah intensitas hanya karena satu sesi terasa mudah.');
  if(last.sleep!==''&&last.sleep!==null&&Number(last.sleep)<7) advice.push('Tidur tercatat kurang dari 7 jam. Utamakan tidur yang cukup dan hindari latihan intensitas saat mengantuk atau belum pulih.');
  if(Number(last.rpe)>=8) advice.push('RPE sesi terakhir tinggi. Beri ruang pemulihan sebelum mempertimbangkan sesi berat berikutnya.');
 }
 if(hard>=2) advice.push('Sudah ada dua atau lebih sesi intensitas minggu ini. Jangan menambah sesi keras; sisakan hari ringan atau istirahat.');
 if(runs.length>=1) advice.push(`Volume minggu ini ${km.toFixed(1)} km dari ${runs.length} sesi. Bandingkan dengan minggu-minggu sebelumnya dan hindari lonjakan jarak mendadak.`);
 if(runs.length===0) advice.push('Belum ada sesi minggu ini. Mulai kembali dengan latihan ringan yang sudah biasa kamu toleransi.');
 const targetAdvice={
  '800m':'Untuk target 800 m, dasar aerobik, teknik, dan kecepatan perlu dikembangkan bertahap; jangan menumpuk interval cepat.',
  '1500m':'Untuk target 1500 m, bangun konsistensi easy run dan teknik sebelum menambah sesi kualitas.',
  '3000m':'Untuk target 3000 m, kombinasikan dasar aerobik dan latihan terstruktur secara bertahap.',
  '5K':'Untuk target 5K, prioritaskan konsistensi easy running; sesi tempo/interval hanya saat sudah pulih dan siap.',
  '10K':'Untuk target 10K, kembangkan dasar aerobik dan long run secara bertahap sebelum menambah volume.',
  'Half Marathon':'Untuk half marathon, fondasi aerobik dan peningkatan long run bertahap lebih penting daripada mengejar pace setiap hari.',
  'Marathon':'Untuk marathon, perlu persiapan panjang, pemulihan cukup, dan peningkatan volume bertahap; jangan mulai long run jauh di atas kebiasaan saat ini.',
  'Ultra Marathon':'Untuk ultra, prioritaskan fondasi jangka panjang, ketahanan, pemulihan, dan pendampingan pelatih berpengalaman.',
  'Custom':'Untuk jarak custom, tingkatkan fondasi dan volume secara bertahap sesuai jarak sasaran.',
  'General Fitness':'Untuk kebugaran umum, utamakan konsistensi, variasi ringan, dan pemulihan.'
 };
 advice.push(targetAdvice[target]||targetAdvice['5K']);
 if(all.length>=4){
  const recent=all.slice(-4); const avg=recent.reduce((a,r)=>a+Number(r.distance||0),0)/recent.length;
  detail+=` Rata-rata jarak pada ${recent.length} sesi terakhir ${avg.toFixed(1)} km per sesi.`;
 }
 return {headline,detail,advice,km,hard,runs:runs.length,evaluation,target};
}

function addDays(iso,n){const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return dateISO(d)}
function targetKm(){const p=state.profile||{};if(p.target==='Custom')return Math.max(1,Number(p.customDistance)||5);return ({'800m':.8,'1500m':1.5,'3000m':3,'5K':5,'10K':10,'Half Marathon':21.1,'Marathon':42.195,'Ultra Marathon':50})[p.target]||5}
function generateSimplePlan(){
 const weeks=Number($('planWeeks').value),start=$('planStart').value||dateISO(),level=$('planLevel').value,p=state.profile||{},target=p.target||'5K';
 const recent=state.runs.filter(r=>r.date>=addDays(dateISO(),-28)).reduce((a,r)=>a+Number(r.distance||0),0)/4;
 const base=recent>0?recent:Math.min(Number(p.weeklyGoal)||15,15);
 const factor=level==='beginner'?.85:level==='advanced'?1.05:1;
 const days=[{day:'Senin',kind:'Easy run',desc:'Lari sangat nyaman; harus bisa berbicara dalam kalimat penuh.',mult:.22},{day:'Selasa',kind:'Easy + strides opsional',desc:'Easy run; 4 akselerasi santai 15 detik hanya jika bebas nyeri dan sudah terbiasa.',mult:.18},{day:'Rabu',kind:'Istirahat',desc:'Tidak ada lari. Mobilitas ringan opsional.',mult:0},{day:'Kamis',kind:'Easy aerobic',desc:'Lari nyaman dan stabil. Jangan mengejar pace.',mult:.20},{day:'Jumat',kind:'Istirahat',desc:'Fokus tidur, makan cukup, dan pemulihan.',mult:0},{day:'Sabtu',kind:'Long easy',desc:'Lari panjang dengan intensitas percakapan; boleh run-walk.',mult:.28},{day:'Minggu',kind:'Recovery run',desc:'Sangat ringan; ganti jalan santai atau istirahat jika lelah.',mult:.12}];
 const plan=[];
 for(let w=1;w<=weeks;w++){const recovery=w%4===0,progress=recovery?Math.max(.75,1-(w/4)*.025):Math.min(1.25,1+(w-1)*.025),weekly=Math.max(6,base*factor*progress*(recovery?.8:1));
 const sessions=days.map((d,i)=>({...d,km:d.mult?Math.max(1,Math.round(weekly*d.mult*10)/10):0,date:addDays(start,(w-1)*7+i),done:false}));
 plan.push({week:w,weekly:sessions.reduce((a,x)=>a+x.km,0),recovery,sessions});}
 state.plan={weeks,start,target,level,baseline:base,plan,created:dateISO()};persist();renderPlan();toast('Program berhasil dibuat');
}
let planDistTouched=false;
function syncPlanDist(){const e=$('planDist');if(!e||planDistTouched)return;const t=(state.profile||{}).target||'5K';const m={'Ultra Marathon':'Ultra50'};const v=m[t]||t;if([...e.options].some(o=>o.value===v)){e.value=v}if(t==='Custom'&&$('planCustom')&&!$('planCustom').value)$('planCustom').value=(state.profile||{}).customDistance||''}
function generatePlan(){
 if(!window.PlanEngine)return generateSimplePlan();
 const p=state.profile||{},sel=$('planDist')?$('planDist').value:(p.target||'5K');
 const gs=($('planGoal')&&$('planGoal').value||'').trim(),days=Number($('planDays').value)||0,weeks=Number($('planWeeks').value)||0,start=$('planStart').value||dateISO();
 const recent=state.runs.filter(r=>r.date>=addDays(dateISO(),-28)).reduce((a,r)=>a+Number(r.distance||0),0)/4;
 try{
  if(sel==='starter'){state.plan=PlanEngine.buildStarter({today:dateISO(),start})}
  else if(sel==='General Fitness'){state.plan=PlanEngine.buildFitness({weeks,days,baseKm:recent,today:dateISO(),start})}
  else{
   const map={'800m':0.8,'1500m':1.5,'3000m':3,'5K':5,'10K':10,'Half Marathon':21.0975,'Marathon':42.195,'Ultra50':50,'Ultra100':100};
   let dist=map[sel],label=sel;
   if(sel==='Custom'){dist=Number(String($('planCustom').value).replace(',','.'));label=dist+'K'}
   else if(sel==='Ultra50'||sel==='Ultra100')label='Ultra '+dist+'K';
   else if(dist<3)label=Math.round(dist*1000)+' m';
   if(!dist||dist<0.8||dist>100)return toast('Isi jarak lain yang valid (0,8–100 km)');
   const g=gs?PlanEngine.parseGoalTime(gs,dist):null;
   if(gs&&!g)return toast('Format target waktu tidak dikenali. Contoh: 19:59, sub 20, atau 1:45:00');
   state.plan=PlanEngine.build({label,distKm:dist,level:$('planLevel').value,weeks,days,goalSec:g?g.sec:null,baseKm:recent,runs:state.runs,today:dateISO(),start});
  }
  persist();renderPlan();toast('Program berhasil dibuat');window.scrollTo({top:document.getElementById('planSummary').offsetTop-80,behavior:'smooth'})
 }catch(e){alert(e&&e.message?e.message:'Gagal membuat program')}
}
const MON=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
function shortDate(s){if(!s)return'';const p=String(s).split('-');return Number(p[2])+' '+MON[Number(p[1])-1]}
function kindClass(k){k=String(k||'');return /LOMBA|TES AKHIR/i.test(k)?'k-race':/Interval|Hill/i.test(k)?'k-interval':/Tempo|Threshold|Steady|Progression|Pace/i.test(k)?'k-tempo':/Long/i.test(k)?'k-long':/Kekuatan|Mobilitas/i.test(k)?'k-str':/Istirahat/i.test(k)?'k-rest':'k-easy'}
const KCOL={'k-interval':'--c-interval','k-tempo':'--c-tempo','k-long':'--c-long','k-easy':'--c-easy','k-str':'--c-str','k-rest':'--c-rest','k-race':'--c-race'};
function renderPlan(){const summary=$('planSummary'),out=$('planOutput');if(!summary||!out)return;
 if(!state.plan){summary.className='card analysis-card';summary.innerHTML='<b>Belum ada program</b><p>Atur jarak dan target di atas, lalu tekan Buat Program Latihan. Atau cukup tulis di tab Coach, misalnya "10K sub 50".</p>';out.innerHTML='';return}
 const pl=state.plan;if(window.PlanEngine&&PlanEngine.autoMark(pl,state.runs,dateISO()))persist();
 const esc=t=>String(t).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);const today=dateISO();
 let tot=0,done=0;pl.plan.forEach(w=>w.sessions.forEach(s=>{if(s.km>0){tot++;if(s.done)done++}}));const pct=tot?Math.round(done/tot*100):0;
 const goal=pl.goalSec&&window.PlanEngine?PlanEngine.fmtTime(pl.goalSec):null;
 summary.className='card plan-hero';
 summary.innerHTML=`<div class="ph-top"><small>${esc(pl.target)} · ${pl.weeks} minggu · level ${esc(pl.level||'-')}</small><div class="ph-goal">${goal?esc(goal)+'<span>target</span>':pl.weeks+'<span>minggu</span>'}</div><div class="ph-meta">${fmtDate(pl.start||pl.created)}${pl.raceDate?' → lomba ±'+fmtDate(pl.raceDate):''}</div></div>`
 +(pl.paces?`<div class="paces"><div style="--c:var(--c-easy)"><b>${esc(pl.paces.easy)}</b><small>Easy /km</small></div><div style="--c:var(--c-tempo)"><b>${esc(pl.paces.tempo)}</b><small>Tempo</small></div><div style="--c:var(--c-interval)"><b>${esc(pl.paces.interval)}</b><small>Interval</small></div><div style="--c:var(--c-race)"><b>${esc(pl.paces.race)}</b><small>Lomba</small></div></div>`:'')
 +`<div class="ph-stats"><div><b>${pl.daysPerWeek||'-'}</b><small>hari lari/minggu</small></div><div><b>${pl.peakWeekly?pl.peakWeekly+' km':'—'}</b><small>puncak mingguan</small></div><div><b>${pl.longestRun?pl.longestRun+' km':'—'}</b><small>long run terpanjang</small></div></div>`
 +`<div class="ph-prog"><div class="muted-row"><span>Progres program</span><b>${done}/${tot} sesi</b></div><div class="progress"><i style="width:${pct}%"></i></div></div>`
 +((pl.notes||[]).length?`<details class="ph-notes"><summary>Catatan coach (${pl.notes.length})</summary><ul>${pl.notes.map(n=>'<li>'+esc(n)+'</li>').join('')}</ul></details>`:'')
 +`<div class="ph-disc">${esc(pl.disclaimer||'Rancangan ini bukan penilaian medis atau jaminan kesiapan lomba.')}</div>`;
 const curIdx=pl.plan.findIndex(w=>w.sessions[0].date<=today&&today<=w.sessions[6].date);
 out.innerHTML=pl.plan.map((w,wi)=>{const isCur=wi===curIdx,open=isCur||(curIdx<0&&wi===0);
  const seg={};w.sessions.forEach(s=>{if(s.km>0){const c=kindClass(s.kind);seg[c]=(seg[c]||0)+s.km}});const sum=Object.values(seg).reduce((a,x)=>a+x,0)||1;
  const bar=Object.keys(seg).map(c=>`<i style="width:${(seg[c]/sum*100).toFixed(1)}%;background:var(${KCOL[c]})"></i>`).join('');
  const days=w.sessions.map((d,i)=>{const kc=kindClass(d.kind);return `<label class="plan-day ${kc}${d.done?' done':''}${d.date===today?' today':''}"><input type="checkbox" data-week="${w.week}" data-day="${i}" ${d.done?'checked':''}><div class="pd-day"><b>${esc(String(d.day).slice(0,3))}</b><small>${shortDate(d.date)}</small></div><div><span class="pd-kind">${esc(d.kind)}</span><span class="pd-desc">${esc(d.desc)}</span></div><div class="pd-km">${d.km?d.km.toFixed(1)+'<small>km</small>':''}</div></label>`}).join('');
  return `<details class="wk${isCur?' current':''}"${open?' open':''}><summary><div class="wk-num"><small>MINGGU</small>${w.week}</div><div class="wk-phase">${esc(w.phase||(w.recovery?'Pemulihan':'Pembangunan'))}${isCur?'<i>minggu ini</i>':''}</div><div class="wk-bar">${bar}</div><div class="wk-km">${w.weekly.toFixed(1)}<small>km</small></div></summary>${w.tip?'<p class="wk-tip">'+esc(w.tip)+'</p>':''}${days}</details>`}).join('');
 out.querySelectorAll('input[type=checkbox]').forEach(cb=>cb.addEventListener('change',()=>{const w=pl.plan.find(x=>x.week===Number(cb.dataset.week));if(w){w.sessions[Number(cb.dataset.day)].done=cb.checked;cb.closest('.plan-day').classList.toggle('done',cb.checked);persist();}}));
}
function render(){let runs=[...state.runs].sort((a,b)=>b.date.localeCompare(a.date)),wr=weekRuns(),km=wr.reduce((a,r)=>a+r.distance,0),dur=wr.reduce((a,r)=>a+r.duration,0),pct=Math.min(100,Math.round(km/(Number(state.profile.weeklyGoal)||20)*100));$('weekKm').textContent=km.toFixed(1);$('weekRuns').textContent=wr.length;$('avgPace').textContent=dur&&km?(()=>{let s=Math.round(dur*60/km);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')})():'—';$('totalKm').textContent=km.toFixed(1);$('goalPct').textContent=pct+'%';$('goalBar').style.width=pct+'%';$('goalText').textContent=(state.profile.weeklyGoal||20)+' km';$('recentList').className='activity-list'+(runs.length?'':' empty-state');$('recentList').innerHTML=runs.length? runs.slice(0,3).map(activityHTML).join(''):'Belum ada latihan. Catat sesi pertamamu.';$('historyList').className='activity-list'+(runs.length?'':' empty-state');$('historyList').innerHTML=runs.length?runs.map(activityHTML).join(''):'Belum ada aktivitas.';let c=coach();$('overviewAdvice').innerHTML=`<div class="coach-icon">✦</div><div><b>${c.advice[0]}</b><p>${c.detail}</p></div>`;$('coachAnalysis').innerHTML=`<b>${c.headline}</b><p>${c.detail} Minggu ini: ${c.runs} sesi, ${c.km.toFixed(1)} km.</p>`;$('nextAdvice').innerHTML='<ul>'+c.advice.map(a=>`<li>${a}</li>`).join('')+'</ul>';$('athleteName').value=state.profile.name||'';$('target').value=state.profile.target||'5K';$('pbTarget').value=state.profile.pbTarget||state.profile.pb5k||'';$('customDistance').value=state.profile.customDistance||'';$('weeklyGoal').value=state.profile.weeklyGoal||20;syncPlanDist();renderPlan()}
function openModal(){$('runDate').value=dateISO();$('runModal').classList.add('open')}function closeModal(){$('runModal').classList.remove('open')}
$('addRun').onclick=openModal;$('addRun2').onclick=openModal;$('closeModal').onclick=closeModal;$('runModal').addEventListener('click',e=>{if(e.target===$('runModal'))closeModal()});$('runForm').addEventListener('submit',e=>{e.preventDefault();let r={id:(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2)),date:$('runDate').value,type:$('runType').value,distance:Number($('distance').value),duration:Number($('duration').value),heartRate:$('heartRate').value?Number($('heartRate').value):null,rpe:$('rpe').value?Number($('rpe').value):null,sleep:$('sleep').value?Number($('sleep').value):null,legs:$('legs').value,notes:$('notes').value.trim()};if(!r.date||r.distance<=0||r.duration<=0)return toast('Periksa tanggal, jarak, dan durasi.');state.runs.push(r);save();e.target.reset();closeModal();toast('Latihan berhasil disimpan')});
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tab,.panel').forEach(x=>x.classList.remove('active'));b.classList.add('active');$(b.dataset.tab).classList.add('active');document.body.dataset.tab=b.dataset.tab;window.scrollTo({top:0})});document.querySelectorAll('[data-goto]').forEach(b=>b.onclick=()=>document.querySelector(`[data-tab="${b.dataset.goto}"]`).click());$('saveProfile').onclick=()=>{state.profile={name:$('athleteName').value.trim(),target:$('target').value,pbTarget:$('pbTarget').value.trim(),customDistance:$('customDistance').value,weeklyGoal:Math.max(1,Number($('weeklyGoal').value)||20)};save();toast('Profil disimpan')};$('exportBtn').onclick=()=>{let cols=['date','type','distance','duration','heartRate','rpe','sleep','legs','notes'];let csv=[cols.join(','),...state.runs.map(r=>cols.map(k=>'"'+String(r[k]??'').replaceAll('"','""')+'"').join(','))].join('\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='runcoach-pro-training.csv';a.click();URL.revokeObjectURL(a.href)};$('clearData').onclick=()=>{if(confirm('Hapus semua riwayat latihan dan profil? Tindakan ini tidak dapat dibatalkan.')){state={runs:[],profile:{...DEFAULT_PROFILE}};save();toast('Data lokal dihapus')}};$('stravaInfo').onclick=()=>alert('Integrasi Strava belum aktif. Untuk mengaktifkannya, developer perlu membuat aplikasi di Strava API, menyiapkan OAuth redirect dan backend token exchange. Token rahasia tidak boleh disimpan di APK.');
if($('planDist'))$('planDist').addEventListener('change',()=>{planDistTouched=true});$('generatePlan').onclick=generatePlan;if($('adaptPlan'))$('adaptPlan').onclick=()=>{if(!state.plan)return toast('Belum ada program');const r=PlanEngine.adapt(state.plan,state.runs,dateISO());persist();renderPlan();alert(r.message+(r.marked?'\n\n'+r.marked+' sesi ditandai selesai dari lari tercatat.':''))};$('planStart').value=dateISO();renderPlan();window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e});$('installBtn').onclick=async()=>{if(deferredPrompt){deferredPrompt.prompt();deferredPrompt=null}else toast('Gunakan menu browser → Tambahkan ke layar utama')};if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
/* ===== AI Coach chat ===== */
const chatHistory=[];
function addMsg(text,who,meta){const d=document.createElement('div');d.className='msg '+who;d.textContent=text;if(meta){const s=document.createElement('small');s.textContent=meta;d.appendChild(s)}$('chatLog').appendChild(d);$('chatLog').scrollTop=$('chatLog').scrollHeight;return d}
function refreshAiLabel(){const c=window.CoachAI.loadCfg();const on=c.mode==='gemini'&&c.apiKey;$('aiMode').textContent=on?'Gemini · Gratis':'Offline · Gratis';$('aiModeSel').value=c.mode;$('aiKey').value=c.apiKey||'';$('aiModel').value=c.model||window.CoachAI.DEFAULT_MODEL}
async function sendChat(q){q=(q||'').trim();if(!q)return;addMsg(q,'user');chatHistory.push({role:'user',text:q});$('chatInput').value='';const w=addMsg('Coach sedang berpikir…','bot');const r=await window.CoachAI.ask(q,state,chatHistory.slice(0,-1));w.textContent=r.text;if(r.plan){state.plan=r.plan;persist();renderPlan();toast('Program baru tersimpan di tab Program')}const s=document.createElement('small');s.textContent='Coach '+r.source+(r.note?' · '+r.note:'');w.appendChild(s);chatHistory.push({role:'model',text:r.text});$('chatLog').scrollTop=$('chatLog').scrollHeight}
$('chatForm').addEventListener('submit',e=>{e.preventDefault();sendChat($('chatInput').value)});
document.querySelectorAll('.chip-btn').forEach(b=>b.addEventListener('click',()=>sendChat(b.textContent)));
$('saveAi').onclick=()=>{window.CoachAI.saveCfg({mode:$('aiModeSel').value,apiKey:$('aiKey').value.trim(),model:$('aiModel').value.trim()||window.CoachAI.DEFAULT_MODEL});refreshAiLabel();toast('Pengaturan AI disimpan')};
refreshAiLabel();

/* ===== Impor file ===== */
$('importBtn').onclick=()=>$('importFile').click();
$('importFile').addEventListener('change',async e=>{const files=Array.from(e.target.files||[]);if(!files.length)return;toast('Membaca '+files.length+' file…');const r=await RunImport.importFiles(files,state.runs);if(r.added.length){state.runs.push(...r.added);save()}e.target.value='';const msg=r.added.length+' aktivitas diimpor'+(r.skipped.length?', '+r.skipped.length+' duplikat dilewati':'')+(r.errors.length?', '+r.errors.length+' gagal':'');toast(msg);if(r.errors.length)alert('Beberapa file gagal:\n'+r.errors.join('\n'))});
render();
