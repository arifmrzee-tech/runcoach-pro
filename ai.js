/* RUNCOACH PRO — AI Coach (gratis)
 * Mode 1 (default): "Offline" — mesin aturan lokal, tanpa internet, tanpa API key, selamanya gratis.
 * Mode 2 (opsional): "Gemini" — memakai API key GRATIS milik pengguna sendiri dari Google AI Studio.
 *   Key disimpan hanya di perangkat ini. Jika gagal/limit/offline, otomatis kembali ke mode Offline.
 */
(function () {
  const CFG_KEY = 'runcoach_ai_cfg_v1';
  const DEFAULT_MODEL = 'gemini-2.5-flash';

  function loadCfg() {
    try { return Object.assign({ mode: 'offline', apiKey: '', model: DEFAULT_MODEL }, JSON.parse(localStorage.getItem(CFG_KEY) || '{}')); }
    catch (e) { return { mode: 'offline', apiKey: '', model: DEFAULT_MODEL }; }
  }
  function saveCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) {} }

  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
  const paceStr = (km, min) => { if (!km || !min) return '—'; const s = Math.round(min * 60 / km); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const sum = (a, f) => a.reduce((x, r) => x + (Number(f(r)) || 0), 0);

  /* ---------- Ringkasan data pelari ---------- */
  function buildContext(state) {
    const runs = [...(state.runs || [])].sort((a, b) => a.date.localeCompare(b.date));
    const p = state.profile || {};
    const last7 = runs.filter(r => r.date >= daysAgo(6));
    const last28 = runs.filter(r => r.date >= daysAgo(27));
    const prev7 = runs.filter(r => r.date >= daysAgo(13) && r.date < daysAgo(6));
    const hard7 = last7.filter(r => ['Tempo', 'Interval', 'Race / Time Trial'].includes(r.type)).length;
    const last = runs[runs.length - 1] || null;
    let today = null;
    if (state.plan) {
      const t = iso(new Date());
      for (const w of state.plan.plan) for (const s of w.sessions) if (s.date === t) today = s;
    }
    return {
      name: p.name || '', target: p.target || '5K', pbTarget: p.pbTarget || '', weeklyGoal: Number(p.weeklyGoal) || 20,
      total: runs.length, last, last7, last28, prev7, hard7,
      km7: sum(last7, r => r.distance), km28: sum(last28, r => r.distance), kmPrev7: sum(prev7, r => r.distance),
      pace7: paceStr(sum(last7, r => r.distance), sum(last7, r => r.duration)),
      avgRpe7: last7.filter(r => r.rpe).length ? sum(last7, r => r.rpe) / last7.filter(r => r.rpe).length : null,
      avgSleep7: last7.filter(r => r.sleep != null).length ? sum(last7, r => r.sleep) / last7.filter(r => r.sleep != null).length : null,
      painRecent: runs.slice(-3).some(r => r.legs === 'pain'),
      tiredRecent: runs.slice(-3).some(r => r.legs === 'tired'),
      today
    };
  }

  function summaryText(c) {
    const l = c.last;
    return [
      `Pelari: ${c.name || 'tanpa nama'}, target ${c.target}${c.pbTarget ? ' (PB target ' + c.pbTarget + ')' : ''}, goal mingguan ${c.weeklyGoal} km.`,
      `7 hari terakhir: ${c.km7.toFixed(1)} km, ${c.last7.length} sesi, pace rata-rata ${c.pace7}/km, sesi keras ${c.hard7}.`,
      `Minggu sebelumnya: ${c.kmPrev7.toFixed(1)} km. 28 hari terakhir: ${c.km28.toFixed(1)} km.`,
      c.avgRpe7 ? `RPE rata-rata 7 hari: ${c.avgRpe7.toFixed(1)}/10.` : '',
      c.avgSleep7 ? `Tidur rata-rata 7 hari: ${c.avgSleep7.toFixed(1)} jam.` : '',
      l ? `Sesi terakhir: ${l.date} ${l.type} ${Number(l.distance).toFixed(2)} km, pace ${paceStr(l.distance, l.duration)}/km, RPE ${l.rpe ?? '-'}, kaki ${l.legs}.` : 'Belum ada sesi tercatat.',
      c.painRecent ? 'PERINGATAN: ada nyeri tercatat pada 3 sesi terakhir.' : '',
      c.today ? `Jadwal program hari ini: ${c.today.kind}${c.today.km ? ' ' + c.today.km.toFixed(1) + ' km' : ''}.` : ''
    ].filter(Boolean).join('\n');
  }

  /* ---------- Mesin aturan offline ---------- */
  const has = (q, re) => re.test(q);
  const TARGET_NOTE = {
    '800m': 'Untuk 800 m: bangun dasar aerobik, teknik, dan kecepatan bertahap; jangan menumpuk interval cepat.',
    '1500m': 'Untuk 1500 m: konsistensi easy run + 1 sesi kualitas per minggu sudah cukup.',
    '3000m': 'Untuk 3000 m: padukan dasar aerobik dengan satu sesi tempo/interval pendek per minggu.',
    '5K': 'Untuk 5K: easy run konsisten, 1 sesi kualitas (interval/tempo) per minggu, 1 long run ringan.',
    '10K': 'Untuk 10K: long run bertahap + 1 sesi tempo; naikkan volume pelan-pelan.',
    'Half Marathon': 'Untuk half marathon: long run progresif dan volume aerobik lebih penting daripada mengejar pace tiap hari.',
    'Marathon': 'Untuk marathon: butuh persiapan panjang. Naikkan volume maksimal sekitar 10% per minggu, dan jangan lompat jauh dari long run terbiasa.',
    'Ultra Marathon': 'Untuk ultra: fondasi jangka panjang, pemulihan, nutrisi saat lari, dan pendampingan pelatih berpengalaman sangat penting.',
    'Custom': 'Untuk jarak custom: naikkan jarak dan volume bertahap menuju jarak sasaran.',
    'General Fitness': 'Untuk kebugaran umum: konsistensi, variasi ringan, dan pemulihan lebih penting daripada kecepatan.'
  };

  function safetyLine() {
    return 'Catatan: ini saran umum berbasis data latihanmu, bukan diagnosis medis. Jika nyeri menetap atau memburuk, hentikan lari dan konsultasikan ke tenaga kesehatan.';
  }

  function offlineReply(question, c) {
    const q = String(question || '').toLowerCase();
    const out = [];
    const noData = c.total === 0;

    // 1. Keselamatan dulu
    if (has(q, /nyeri|sakit|cedera|cidera|pain|injur|bengkak|keram|shin|lutut|tumit|betis|pergelangan|plantar|itb/)) {
      out.push('Soal nyeri: jangan memaksa lari. Berhenti dari sesi cepat/long run sampai nyeri hilang. Kalau nyeri mengubah cara melangkahmu, terasa makin parah, atau bertahan lebih dari 2–3 hari, periksakan ke dokter/fisioterapis.');
      out.push('Sementara itu: istirahat dari lari atau ganti aktivitas tanpa nyeri (jalan santai), dan kembali bertahap dengan easy run pendek saat langkah sudah normal.');
      if (c.painRecent) out.push('Di catatanmu memang ada nyeri pada sesi terakhir, jadi prioritaskan pemulihan dulu.');
      return out.concat([safetyLine()]).join('\n\n');
    }

    // 2. Hari ini lari apa?
    if (has(q, /hari ini|today|lari apa|latihan apa|harus lari|besok/)) {
      if (c.painRecent) out.push('Ada nyeri di catatan terakhir → hari ini sebaiknya istirahat atau jalan santai, bukan lari.');
      else if (c.today) out.push(`Menurut programmu hari ini: ${c.today.kind}${c.today.km ? ' sekitar ' + c.today.km.toFixed(1) + ' km' : ''}. ${c.today.desc}`);
      else if (c.hard7 >= 2) out.push('Minggu ini sudah ada ≥2 sesi keras → hari ini pilih easy run pendek atau istirahat.');
      else if (c.tiredRecent) out.push('Kaki terakhir terasa lelah → easy run 20–30 menit atau istirahat.');
      else if (noData) out.push('Belum ada data. Mulai dengan easy run 20–30 menit yang bisa kamu lakukan sambil bicara.');
      else out.push(`Pilihan aman: easy run 30–45 menit pada pace yang nyaman. Volume 7 hari: ${c.km7.toFixed(1)} km dari goal ${c.weeklyGoal} km.`);
      return out.concat([safetyLine()]).join('\n\n');
    }

    // 3. Evaluasi / progres / minggu ini
    if (has(q, /evaluasi|progres|progress|minggu ini|ringkas|rangkum|analisis|bagaimana latihan|perkembangan/)) {
      if (noData) return 'Belum ada latihan tercatat. Tekan "Catat Latihan" untuk sesi pertamamu, lalu aku bisa mengevaluasi.';
      out.push(`7 hari terakhir: ${c.km7.toFixed(1)} km dalam ${c.last7.length} sesi (pace rata-rata ${c.pace7}/km). Goal mingguan ${c.weeklyGoal} km → ${Math.min(100, Math.round(c.km7 / c.weeklyGoal * 100))}% tercapai.`);
      if (c.kmPrev7 > 0) {
        const ch = (c.km7 - c.kmPrev7) / c.kmPrev7 * 100;
        out.push(`Dibanding 7 hari sebelumnya (${c.kmPrev7.toFixed(1)} km): ${ch >= 0 ? '+' : ''}${ch.toFixed(0)}%. ${ch > 20 ? 'Lonjakannya cukup besar — tahan dulu agar risiko cedera tidak naik.' : ch < -30 ? 'Volume turun cukup banyak; tidak apa jika memang sedang recovery.' : 'Perubahan masih wajar.'}`);
      }
      if (c.hard7 >= 2) out.push('Ada ≥2 sesi keras dalam 7 hari; cukup, jangan tambah lagi.');
      if (c.avgSleep7 && c.avgSleep7 < 7) out.push(`Tidur rata-rata ${c.avgSleep7.toFixed(1)} jam, di bawah 7 jam. Pemulihan sering terbatas oleh tidur.`);
      if (c.avgRpe7 && c.avgRpe7 >= 7.5) out.push(`RPE rata-rata ${c.avgRpe7.toFixed(1)}/10 tinggi; sisipkan lebih banyak lari yang benar-benar ringan.`);
      return out.join('\n\n');
    }

    // 4. Capek / pemulihan / tidur
    if (has(q, /capek|lelah|letih|kelelahan|pemulihan|recovery|tidur|ngantuk|istirahat|overtrain|berat/)) {
      out.push('Tanda kamu perlu mengurangi beban: kaki berat berhari-hari, tidur kurang dari 7 jam, RPE naik di pace yang sama, atau malas latihan.');
      if (c.avgSleep7 && c.avgSleep7 < 7) out.push(`Datamu: tidur rata-rata ${c.avgSleep7.toFixed(1)} jam → targetkan 8–9 jam (usia remaja butuh lebih banyak tidur).`);
      if (c.tiredRecent) out.push('Kaki lelah tercatat di sesi terbaru → 1–2 hari istirahat atau lari sangat ringan.');
      out.push('Aturan praktis: setelah sesi keras beri 1–2 hari ringan; setiap 3–4 minggu pakai 1 minggu pemulihan (volume turun ±20%).');
      return out.concat([safetyLine()]).join('\n\n');
    }

    // 5. Pace / kecepatan
    if (has(q, /pace|cepat|kecepatan|speed|pb|rekor|waktu target|lebih cepat/)) {
      out.push(`Pace rata-rata 7 harimu: ${c.pace7}/km.${c.pbTarget ? ' PB target: ' + c.pbTarget + '.' : ''}`);
      out.push('Cara jadi lebih cepat dengan aman: 80% volume di pace mudah, 1 sesi kualitas per minggu (interval pendek atau tempo), dan konsisten berminggu-minggu. Pace baru naik setelah dasar aerobik kuat — jangan mengejar pace di semua sesi.');
      out.push(TARGET_NOTE[c.target] || TARGET_NOTE['5K']);
      return out.join('\n\n');
    }

    // 6. Jenis sesi
    if (has(q, /interval|tempo|fartlek|strides|akselerasi/)) {
      out.push('Interval: repetisi cepat dengan jeda jogging (mis. 6×400 m, jeda 90 dtk). Tempo: 15–25 menit di pace "nyaman-keras". Maksimal 1–2 sesi keras per minggu, dengan hari ringan di antaranya.');
      if (c.hard7 >= 2) out.push('Datamu: sudah ' + c.hard7 + ' sesi keras dalam 7 hari — tunda sesi keras berikutnya.');
      else if (c.painRecent || c.tiredRecent) out.push('Kamu mencatat nyeri/lelah baru-baru ini; hindari sesi keras sampai pulih.');
      return out.concat([safetyLine()]).join('\n\n');
    }
    if (has(q, /long run|lari panjang|jarak jauh/)) {
      const cap = c.last28 ? Math.max(3, Math.round((c.km28 / 4) * 0.35 * 10) / 10) : 5;
      out.push('Long run dilakukan 1× per minggu dengan intensitas percakapan, kira-kira 25–35% volume mingguan. Naikkan maksimal sekitar 10% dari long run terakhir, boleh run-walk.');
      if (c.km28 > 0) out.push(`Dari volume 28 harimu, long run yang masuk akal sekitar ${cap} km (naikkan pelan).`);
      return out.join('\n\n');
    }

    // 7. Rencana / program
    if (has(q, /rencana|program|jadwal|plan|minggu depan/)) {
      out.push('Buka tab "Program" lalu tekan "Buat Program Latihan" — ia memakai volume 28 harimu sebagai dasar dan menaikkannya pelan dengan minggu pemulihan tiap 4 minggu.');
      if (c.today) out.push(`Hari ini di programmu: ${c.today.kind}${c.today.km ? ' ' + c.today.km.toFixed(1) + ' km' : ''}.`);
      out.push(TARGET_NOTE[c.target] || '');
      return out.filter(Boolean).join('\n\n');
    }

    // 8. Nutrisi / hidrasi / cuaca
    if (has(q, /makan|nutrisi|gizi|minum|hidrasi|karbo|protein|sarapan|energi|gel|panas|cuaca|hujan/)) {
      out.push('Nutrisi dasar: makan cukup (terutama karbohidrat sebelum sesi panjang), protein di tiap makan, dan minum teratur. Jangan lari dalam keadaan sangat lapar. Untuk lari <60 menit biasanya air cukup; lebih lama pertimbangkan karbohidrat dan elektrolit.');
      out.push('Cuaca panas/lembap (seperti di Indonesia): turunkan pace 10–20 dtk/km, lari pagi/sore, bawa minum, dan berhenti bila pusing atau mual.');
      return out.concat(['Untuk kebutuhan gizi pribadi, tanyakan ahli gizi.']).join('\n\n');
    }

    // 9. Lomba / taper
    if (has(q, /lomba|race|taper|hari h|event|pacing|strategi/)) {
      out.push('Menjelang lomba: kurangi volume 30–50% dalam 7–10 hari terakhir tetapi pertahankan sedikit intensitas. Jangan coba sepatu/makanan baru di hari H. Mulai 5–10 detik/km lebih santai dari target di kilometer awal.');
      out.push(TARGET_NOTE[c.target] || '');
      return out.filter(Boolean).join('\n\n');
    }

    // 10. Pemanasan / pendinginan / kekuatan
    if (has(q, /pemanasan|warm|cool|pendinginan|kekuatan|strength|plank|squat|stretch|peregangan/)) {
      out.push('Pemanasan 5–10 menit: jalan cepat/jogging ringan + gerakan dinamis (leg swing, high knees, lunges). Setelah lari: jalan 5 menit dan peregangan ringan.');
      out.push('Latihan kekuatan 2×/minggu (squat, lunge, calf raise, plank, glute bridge) membantu mengurangi risiko cedera.');
      return out.join('\n\n');
    }

    // 11. Sapaan
    if (has(q, /^(hai|halo|hi|hello|pagi|siang|sore|malam)\b|terima kasih|makasih|thanks/)) {
      return `Halo${c.name ? ' ' + c.name : ''}! Aku coach lokalmu. Aku juga bisa membuat program: ketik "aku mau marathon, masih pemula" atau "5K sub 20". Atau tanyakan: "Hari ini lari apa?", "Evaluasi minggu ini", "Kenapa pace-ku lambat?", atau "Aku capek, harus bagaimana?".`;
    }

    // Default
    if (noData) {
      return 'Aku belum punya data lari darimu. Catat satu sesi dulu agar saranku relevan. Sementara itu kamu bisa bertanya: pemanasan, nutrisi, tempo/interval, long run, atau lomba.';
    }
    out.push(summaryText(c));
    out.push(TARGET_NOTE[c.target] || '');
    out.push('Coba tanya lebih spesifik: "Hari ini lari apa?", "Evaluasi minggu ini", "Aku capek", "Cara jadi lebih cepat", atau "Strategi lomba".');
    return out.filter(Boolean).join('\n\n');
  }

  /* ---------- Mode Gemini (opsional, gratis dengan key pribadi) ---------- */
  async function geminiReply(question, c, history, cfg) {
    const system =
      'Kamu adalah RUNCOACH, pelatih lari yang suportif dan berhati-hati. Jawab dalam Bahasa Indonesia, singkat (maks ±150 kata), praktis, dan berdasarkan data pelari. ' +
      'Jangan memberi diagnosis medis; jika ada nyeri, sarankan istirahat dan menemui tenaga kesehatan. Utamakan peningkatan beban bertahap (maks ±10%/minggu) dan keamanan, terutama untuk pelari muda.\n\nDATA PELARI:\n' + summaryText(c);
    const contents = (history || []).slice(-8).map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] }));
    contents.push({ role: 'user', parts: [{ text: question }] });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cfg.model || DEFAULT_MODEL) + ':generateContent', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.6, maxOutputTokens: 500 } })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const text = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts
        ? data.candidates[0].content.parts.map(p => p.text || '').join('').trim() : '';
      if (!text) throw new Error('empty');
      return text;
    } finally { clearTimeout(timer); }
  }


  /* ---------- Deteksi permintaan program dari bahasa biasa ---------- */
  let lastReq = null;

  function parsePlanRequest(text) {
    let q = String(text || '').toLowerCase();
    q = q.replace(/(\d{1,3}(?:[.,]\d+)?)\s*(?:mil|miles?)\b/g, (_, n) => Math.round(parseFloat(n.replace(',', '.')) * 1.609) + ' km');
    const req0 = {};
    let mm;
    if ((mm = q.match(/(\d{1,3})\s*km\s*(?:per|\/|tiap|dalam)\s*(?:minggu|mgg|pekan)|(?:seminggu|per minggu)\s*(?:lari\s*)?(\d{1,3})\s*km/))) { req0.baseKm = +(mm[1] || mm[2]); q = q.replace(mm[0], ' '); }
    let pbText = null;
    let pbKm = null;
    if ((mm = q.match(/(?:pb|rekor|tercepat|terbaik|best|time ?trial|tt)\D{0,8}(?:(\d{1,2}(?:[.,]\d{1,2})?) ?(?:k|km|kilo)\b|(800|1500|3000) ?(?:m|meter)\b)?\D{0,14}(\d{1,2}:\d{2}(?::\d{2})?)/))) {
      pbText = mm[3]; if (mm[1]) pbKm = parseFloat(mm[1].replace(',', '.')); else if (mm[2]) pbKm = +mm[2] / 1000; q = q.replace(mm[0], ' ');
    }
    let label = null;
    if (/ultra|\b50 ?k\b|\b50 ?km\b|\b100 ?k\b|\b100 ?km\b/.test(q)) label = 'Ultra';
    else if (/marathon|maraton|\bfm\b|\b42 ?k\b|\b42 ?km\b|full marathon/.test(q) && !/half|setengah|21 ?k/.test(q)) label = 'Marathon';
    else if (/half|setengah|\bhm\b|\b21 ?k\b|\b21 ?km\b|21[.,]1/.test(q)) label = 'Half Marathon';
    else if (/\b10 ?k\b|\b10 ?km\b|10 ?kilo/.test(q)) label = '10K';
    else if (/\b5 ?k\b|\b5 ?km\b|5 ?kilo/.test(q)) label = '5K';

    let distKm = null;
    const dm = q.match(/(\d{1,2}[.,]\d{1,2})\s*(?:k|km|kilo)\b/);
    if (dm) { const d = parseFloat(dm[1].replace(',', '.')); if (Math.abs(d - 21.0975) < 0.3) label = 'Half Marathon'; else if (Math.abs(d - 42.195) < 0.3) label = 'Marathon'; else if (d > 42.3) { label = 'Ultra'; distKm = d; } else if (d >= 1.5) { distKm = d; label = d + 'K'; } }
    if (!label) {
      const mt = q.match(/\b(800|1500|3000)\s*(?:m|meter)\b/);
      const cm = q.match(/(\d{1,2})\s*(?:k|km|kilo)\b(?!\s*(?:per|tiap|setiap|\/|sehari|seminggu|dalam seminggu))/);
      if (mt) { distKm = +mt[1] / 1000; label = mt[1] + ' m'; }
      else if (cm) { const d = +cm[1]; if (d > 42.3) { label = 'Ultra'; distKm = d; } else if (d >= 1.5) { distKm = d; label = d + 'K'; } }
    }
    if (label === 'Ultra' && !distKm) { const um = q.match(/\b(4[3-9]|[5-9]\d|100)\s*(?:k|km)\b/); distKm = um ? +um[1] : 50; }
    const starter = /belum (bisa|kuat|mampu) lari|dari nol|nol banget|couch|c25k|tidak pernah lari|belum pernah lari|bisa lari (nonstop|non-stop|terus)|lari 30 menit (tanpa|non ?stop|terus)|baru mulai lari|mau mulai lari|pemula banget/.test(q);
    const fitness = /kebugaran|\bsehat\b|turun (berat|bb)|menurunkan berat|\bdiet\b|kurus|bakar lemak|\bbugar\b|fitness|stamina/.test(q);
    const intent0 = /program|rencana|jadwal|plan|latihan|persiapan|mau|pengen|pingin|ingin|target|ikut|siap|sub[\s-]?\d|di ?bawah|under|buat|bikin|susun/.test(q);
    const past = /tadi|kemarin|barusan|hari ini|habis|baru saja|selesai|kok|kenapa|mengapa/.test(q);
    const intent = intent0 || starter || (!past && (/\d{1,2}:\d{2}|\d\s*(?:jam|menit)|\b\d{1,2}\s*h\b|umur|usia|\d\s*tahun/.test(q) || q.trim().split(/\s+/).length <= 3));
    const modify = /ubah|ganti|revisi|jadi|pakai|pake|tambah|kurangi/.test(q);

    const req = Object.assign({ label }, req0);
    if (distKm) req.distKm = distKm;
    if (starter) req.kind = 'starter'; else if (fitness && !label) req.kind = 'fitness';
    let m;
    if (/virgin|pemula|baru (mulai|pertama|belajar)|first[- ]?time|pertama kali|belum pernah|newbie|beginner|masih hijau/.test(q)) req.level = 'beginner';
    else if (/menengah|intermediate|sudah (biasa|sering|pernah|rutin)/.test(q)) req.level = 'intermediate';
    else if (/lanjutan|advanced|berpengalaman|expert|elite/.test(q)) req.level = 'advanced';
    if ((m = q.match(/(\d{1,2})\s*(?:minggu|mgg|pekan|week)/))) req.weeks = +m[1];
    if ((m = q.match(/(\d)\s*(?:hari|x)\s*(?:per\s*minggu|seminggu|\/\s*minggu|dalam seminggu)/)) || (m = q.match(/lari\s*(\d)\s*(?:hari|x)/)) || (modify && (m = q.match(/(?:jadi|pakai|pake|ubah|ganti)[^\d]{0,8}(\d)\s*hari/)))) req.days = +m[1];
    if ((m = q.match(/(?:umur|usia)\s*(\d{1,2})|(\d{1,2})\s*(?:tahun|thn)\b/))) req.age = +(m[1] || m[2]);
    const gdist = distKm || (label && window.PlanEngine.DIST[label] ? window.PlanEngine.DIST[label] : (lastReq && (lastReq.distKm || window.PlanEngine.DIST[lastReq.label])) || 5);
    const stripped = q.replace(/(\d{1,2})\s*(?:minggu|mgg|pekan|week)/g, ' ').replace(/(\d)\s*(?:hari|x)\s*(?:per\s*minggu|seminggu)/g, ' ').replace(/(\d{1,2})\s*(?:tahun|thn)\b/g, ' ').replace(/\b\d{1,3}(?:[.,]\d{1,2})? ?(?:k|km|kilo)\b/g, ' ').replace(/\b(800|1500|3000) ?(?:m|meter)\b/g, ' ');
    const g = window.PlanEngine.parseGoalTime(stripped, gdist);
    if (g) req.goal = g;
    if (pbText) { const pg = window.PlanEngine.parseGoalTime(pbText, pbKm || gdist); if (pg) { req.pb = pg.raw; if (pbKm) req.pbKm = pbKm; } }

    if ((label || req.kind) && intent) { lastReq = Object.assign({}, req); return req; }
    // revisi program sebelumnya ("ubah jadi 5 hari", "pakai 12 minggu")
    if (!label && !req.kind && lastReq && modify && (req.level || req.weeks || req.days || req.goal || req.age || req.baseKm || req.pb)) {
      Object.keys(req).forEach(k => { if (req[k] !== null && req[k] !== undefined) lastReq[k] = req[k]; });
      return Object.assign({}, lastReq);
    }
    return null;
  }

  function planReply(req, state) {
    const PE = window.PlanEngine;
    if (req.label === 'Ultra' && req.distKm > 100) return { text: 'Jarak di atas 100 km butuh pelatih khusus; aku bisa menyusun sampai 100K. Mau 50K atau 100K?', source: 'Program' };
    const c = buildContext(state);
    if (req.kind === 'starter' || req.kind === 'fitness') {
      const baseK = c.km28 > 0 ? c.km28 / 4 : (req.baseKm || 0);
      const pl = req.kind === 'starter' ? PE.buildStarter({ today: iso(new Date()), start: iso(new Date()) }) : PE.buildFitness({ today: iso(new Date()), start: iso(new Date()), weeks: req.weeks, days: req.days, baseKm: baseK });
      const ls = [];
      ls.push(req.kind === 'starter' ? `Program pemula dari nol: ${pl.weeks} minggu, 3 sesi jalan-lari per minggu, menuju lari nonstop 40 menit (±4–5 km).` : `Program kebugaran: ${pl.weeks} minggu, ${pl.daysPerWeek} hari lari/jalan per minggu + sesi kekuatan, berbasis waktu.`);
      ls.push('Catatan:\n- ' + pl.notes.join('\n- '));
      ls.push('Detail tiap hari ada di tab "Program". Setelah beberapa minggu ketik "sesuaikan program" agar aku menyesuaikan dari lari yang tercatat.');
      ls.push(pl.disclaimer);
      return { text: ls.join('\n\n'), source: 'Program', plan: pl };
    }
    let label = req.label, extra = [];
    const reqDist = req.distKm || PE.DIST[label] || (label === 'Ultra' ? 50 : 0);
    if (req.age && req.age < 18 && reqDist >= 21) {
      extra.push(`Karena usiamu di bawah 18 tahun, aku tidak menyusun program ${label}. Jarak itu sebaiknya hanya dengan pelatih, orang tua/wali, dan izin dokter. Sebagai gantinya ini program 10K yang lebih aman.`);
      label = '10K'; req = Object.assign({}, req, { goal: null, weeks: null, distKm: null });
    }
    const dist = req.distKm || PE.DIST[label] || (label === 'Ultra' ? 50 : 0);
    if (label === 'Ultra') label = 'Ultra ' + Math.round(dist) + 'K';
    const goalSec = req.goal ? req.goal.sec : null;
    if (goalSec && !/^Ultra/.test(label) && (goalSec / dist < 150 || goalSec / dist > 720)) {
      return { text: `Target waktu ${PE.fmtTime(goalSec)} untuk ${label} tidak masuk akal (pace ${PE.fmtPace(goalSec / dist)}/km). Tulis ulang dengan format seperti "sub 20", "19:59" (5K/10K) atau "1:45:00", "3 jam 45" (half/marathon).`, source: 'Program' };
    }
    const runs = (state.runs || []).slice();
    if (req.pb) runs.push({ type: 'Race / Time Trial', distance: req.pbKm || dist, duration: req.pb / 60, date: iso(new Date()) });
    const baseKm = c.km28 > 0 ? c.km28 / 4 : (req.baseKm || 0);
    let level = req.level || 'adaptive';
    if (!req.level && baseKm === 0 && goalSec) { const v = PE.vdotFrom(dist, goalSec); level = v < 38 ? 'beginner' : v < 53 ? 'intermediate' : 'advanced'; }
    let plan;
    try {
      plan = PE.build({ label, distKm: dist, level, weeks: req.weeks, days: req.days, goalSec, baseKm, runs, today: iso(new Date()), start: iso(new Date()) });
    } catch (e) { if (e && e.message && /Ultra|Target waktu|Jarak/.test(e.message)) return { text: e.message, source: 'Program' }; return { text: 'Maaf, aku gagal menyusun program itu. Coba sebutkan jarak (misalnya 5K, 8K, 10K, 15K, half, marathon) dan levelmu.', source: 'Program' }; }
    if (!req.level) plan.notes.unshift(`Level tidak disebut, jadi kuanggap ${plan.level === 'beginner' ? 'pemula' : plan.level === 'intermediate' ? 'menengah' : 'lanjutan'} (dari ${baseKm > 0 ? 'data larimu' : 'target waktumu'}). Bilang "aku sudah menengah" atau "pemula" untuk mengubah.`);

    const lines = [];
    lines.push(...extra);
    lines.push(`Program ${plan.target}${goalSec ? ' — target ' + PE.fmtTime(plan.goalSec) : ''}: ${plan.weeks} minggu, ${plan.daysPerWeek} hari lari per minggu, level ${plan.level}.`);
    const phases = plan.plan.map(w => w.phase);
    lines.push(`Fase: Base → Build → Peak → Taper → Lomba, plus sesi kekuatan/mobilitas. Volume puncak ±${plan.peakWeekly} km/minggu, long run terpanjang ±${plan.longestRun} km. Perkiraan hari lomba: ${plan.raceDate}.`);
    if (plan.paces) lines.push(`Pace (estimasi): easy ${plan.paces.easy}/km · tempo ${plan.paces.tempo}/km · interval ${plan.paces.interval}/km · pace lomba ${plan.paces.race}/km.`);
    if (plan.notes.length) lines.push('Catatan:\n- ' + plan.notes.join('\n- '));
    lines.push('Detail tiap hari ada di tab "Program". Ingin mengubah? Tulis misalnya "ubah jadi 5 hari", "pakai 16 minggu", atau "aku sudah menengah".');
    lines.push(plan.disclaimer);
    return { text: lines.join('\n\n'), source: 'Program', plan };
  }

  /* ====================================================================
   * Percakapan bertahap (offline): tanda bahaya, intake nyeri / capek / tidak enak badan,
   * dan analisis data mendalam. Bukan diagnosis medis.
   * ==================================================================== */
  let pending = null; // { topic, step, data, ts }
  const PENDING_TTL = 15 * 60 * 1000;
  const EMERGENCY = 'Gejala seperti itu bisa serius. Berhenti beraktivitas sekarang, duduk/berbaring, dan segera hubungi layanan darurat (di Indonesia 112 atau 119) atau minta orang di dekatmu mengantarmu ke IGD terdekat. Jangan lanjut lari dan jangan menunggu sendirian. Aku tidak bisa menilai kondisi ini dari chat.';
  const RED_FLAG = /nyeri dada|dada (sakit|sesak|nyeri|terasa (berat|ditekan))|sesak (napas|nafas)|sulit (bernapas|bernafas)|susah (bernapas|bernafas)|pingsan|hampir pingsan|jantung berdebar (kencang|tidak|nggak)|pandangan (gelap|kabur mendadak)|kejang|muntah darah|batuk darah|lumpuh|wajah (mencong|miring)|bicara (pelo|cadel mendadak)/;

  const AREAS = [
    ['tulang kering', /tulang kering|shin|tibia/],
    ['betis', /betis|calf/],
    ['lutut', /lutut|knee/],
    ['paha / pinggul', /paha|pangkal paha|hamstring|quad|pinggul|\bhip\b|\bitb\b|selangkangan/],
    ['tumit / telapak kaki', /tumit|telapak|plantar|jari kaki|punggung kaki/],
    ['achilles / pergelangan', /achilles|akhiles|pergelangan|ankle|mata kaki/],
    ['pinggang / punggung', /pinggang|punggung|tulang belakang/]
  ];
  const AREA_TIPS = {
    'tulang kering': 'Nyeri tulang kering sering muncul saat beban naik cepat, sepatu sudah aus, atau terlalu banyak aspal keras. Kurangi volume dan hindari sesi keras sampai nyeri hilang total.',
    'betis': 'Nyeri betis bisa dari beban/interval berlebihan atau kurang pemanasan. Jika betis bengkak, hangat, atau nyeri sebelah saja tanpa sebab jelas, periksa ke dokter (jangan menunggu).',
    'lutut': 'Nyeri lutut sering terkait turunan, beban naik cepat, atau otot paha/pantat lemah. Hindari turunan dan sesi keras dulu; jika lutut terkunci, membengkak, atau terasa "goyah", periksa ke dokter.',
    'paha / pinggul': 'Nyeri paha/pinggul sering terkait ketegangan otot atau beban naik cepat. Nyeri tajam mendadak saat sprint atau nyeri di pangkal paha yang menetap perlu diperiksa.',
    'tumit / telapak kaki': 'Nyeri tumit/telapak (mis. plantar) biasanya terasa paling sakit pada langkah pertama pagi hari. Kurangi lari, periksa kondisi sepatu, dan konsultasikan jika lebih dari 1–2 minggu.',
    'achilles / pergelangan': 'Achilles/pergelangan butuh kehati-hatian: hindari sesi cepat, tanjakan, dan lompat. Jika ada bengkak, nyeri saat jalan biasa, atau terasa "putus", periksa segera.',
    'pinggang / punggung': 'Nyeri punggung/pinggang yang menjalar ke kaki, disertai kesemutan/mati rasa, atau mengganggu buang air kecil perlu pemeriksaan dokter.'
  };

  function parseNumbers(q) {
    const out = {};
    let m;
    if ((m = q.match(/(\d{1,2})\s*(?:\/|dari)\s*10/)) || (m = q.match(/(?:skala|nyeri|sakit|level)\D{0,12}(\d{1,2})(?!\s*(?:hari|minggu|mgg|jam|bulan|tahun))/))) { const v = +m[1]; if (v >= 0 && v <= 10) out.severity = v; }
    if ((m = q.match(/(\d{1,3})\s*(hari|minggu|mgg|pekan|jam|bulan)/))) { const n = +m[1]; out.days = m[2] === 'hari' ? n : /minggu|mgg|pekan/.test(m[2]) ? n * 7 : m[2] === 'bulan' ? n * 30 : n / 24; }
    else if (/kemarin/.test(q)) out.days = 1; else if (/tadi|baru saja|baru mulai|hari ini/.test(q)) out.days = 0.5;
    if (out.severity === undefined && (m = q.match(/\b(\d{1,2})\b(?!\s*(?:hari|minggu|mgg|pekan|jam|bulan|tahun|km|menit))/))) { const v = +m[1]; if (v >= 0 && v <= 10) out.severity = v; }
    if ((m = q.match(/tidur\D{0,12}(\d{1,2}(?:[.,]\d)?)\s*jam|(\d{1,2}(?:[.,]\d)?)\s*jam\s*(?:tidur|semalam)/))) out.sleep = parseFloat((m[1] || m[2]).replace(',', '.'));
    return out;
  }

  function loadStats(state) {
    const c = buildContext(state);
    const runs = [...(state.runs || [])].sort((a, b) => a.date.localeCompare(b.date));
    const w = 7 * 4, chronic = c.km28 / 4;
    c.acr = chronic > 0 ? c.km7 / chronic : null;
    c.runs = runs;
    return c;
  }

  function loadNote(c) {
    const out = [];
    if (c.acr !== null && c.km28 > 0) {
      if (c.acr > 1.5) out.push(`Beban 7 harimu (${c.km7.toFixed(1)} km) jauh di atas rata-rata 4 minggu (${(c.km28 / 4).toFixed(1)} km/minggu); lonjakan seperti ini sering mendahului keluhan.`);
      else if (c.acr > 1.3) out.push(`Beban 7 harimu sedikit di atas rata-rata 4 minggu (${c.km7.toFixed(1)} vs ${(c.km28 / 4).toFixed(1)} km); jangan naik lagi dulu.`);
    }
    if (c.hard7 >= 2) out.push(`Ada ${c.hard7} sesi keras dalam 7 hari terakhir.`);
    if (c.painRecent) out.push('Catatan larimu juga menunjukkan nyeri pada sesi terbaru.');
    return out;
  }

  function areaDetect(q) { for (const [n, re] of AREAS) if (re.test(q)) return n; return null; }

  function painAssess(d, c) {
    const out = [];
    const sev = d.severity, days = d.days, q = d.text || '';
    const traumatic = /bengkak|memar|sobek|robek|klik|krek|bunyi|tidak bisa (menumpu|jalan|berdiri)|pincang|jatuh|terpeleset|terkilir/.test(q);
    const rest = /istirahat|malam|diam|tidur|saat duduk/.test(q);
    const walking = /jalan|melangkah|naik tangga/.test(q);
    let level = 'low';
    if (traumatic || (sev !== undefined && sev >= 7) || rest || (days !== undefined && days > 14)) level = 'high';
    else if ((sev !== undefined && sev >= 4) || (days !== undefined && days >= 3) || walking) level = 'medium';
    out.push(`Nyeri di ${d.area}${sev !== undefined ? ', skala ' + sev + '/10' : ''}${days !== undefined ? ', sudah ±' + (days < 1 ? 'beberapa jam' : Math.round(days) + ' hari') : ''}.`);
    if (level === 'high') {
      out.push('Penilaian: perlu diperiksa. Hentikan lari sampai ada pemeriksaan (dokter/fisioterapis, dalam beberapa hari; lebih cepat jika ada bengkak setelah cedera, tidak bisa menumpu, atau nyeri makin berat). Gantilah dengan istirahat atau aktivitas tanpa nyeri seperti jalan santai jika benar-benar tidak sakit.');
    } else if (level === 'medium') {
      out.push('Penilaian: kurangi dulu. Berhenti lari 3–7 hari (relatif istirahat), tanpa sesi keras. Kembali dengan jalan 20–30 menit tanpa nyeri, lalu lari-jalan pendek, lalu easy run bertahap. Jika nyeri naik di atas 3/10 atau mengubah langkahmu, berhenti dan periksa.');
    } else {
      out.push('Penilaian: ringan. Easy run pendek (20–30 menit) di permukaan datar boleh dicoba jika nyeri tidak naik di atas 2–3/10 dan langkahmu normal. Tidak ada sesi keras atau long run dulu. Jika nyeri muncul lagi, berhenti.');
    }
    out.push(AREA_TIPS[d.area] || '');
    const ln = loadNote(c); if (ln.length) out.push('Dari datamu: ' + ln.join(' '));
    out.push('Ini saran umum, bukan diagnosis. Kalau nyeri menetap, makin parah, atau kamu ragu, periksakan ke tenaga kesehatan.');
    return out.filter(Boolean).join('\n\n');
  }

  function tiredAssess(d, c) {
    const out = [], causes = [];
    const q = d.text || '';
    const sleep = d.sleep !== undefined ? d.sleep : c.avgSleep7;
    if (sleep !== null && sleep !== undefined && sleep < 7) causes.push(`Tidur ${Number(sleep).toFixed(1)} jam — di bawah 7 jam. Ini penyebab paling mudah diperbaiki: target 8–9 jam.`);
    if (c.acr !== null && c.km28 > 0 && c.acr > 1.3) causes.push(`Beban naik cepat: 7 hari ${c.km7.toFixed(1)} km vs rata-rata ${(c.km28 / 4).toFixed(1)} km/minggu.`);
    if (c.hard7 >= 2) causes.push(`${c.hard7} sesi keras dalam 7 hari: pemulihan kurang.`);
    if (c.avgRpe7 && c.avgRpe7 >= 7.5) causes.push(`RPE rata-rata ${c.avgRpe7.toFixed(1)}/10 tinggi: terlalu sedikit lari yang benar-benar ringan.`);
    if (/stres|stress|ujian|deadline|pikiran|cemas/.test(q)) causes.push('Stres/pikiran juga menguras pemulihan; turunkan target latihan di masa padat.');
    if (/nafsu makan|jarang makan|lupa makan|diet|lapar/.test(q)) causes.push('Asupan energi kurang bisa membuat kaki berat dan cepat lelah; makan cukup karbohidrat dan protein.');
    if (/haus|kurang minum|dehidrasi|panas/.test(q)) causes.push('Cuaca panas + kurang minum bisa membuat lari terasa jauh lebih berat.');
    out.push('Kemungkinan penyebab dari datamu dan ceritamu:');
    out.push(causes.length ? '- ' + causes.join('\n- ') : '- Belum terlihat penyebab jelas dari data. Mungkin masih fase adaptasi — pantau 3–4 hari.');
    out.push('Untuk 3 hari ke depan: ganti sesi keras dengan easy run 20–40 menit atau istirahat; tidur lebih awal; makan dan minum cukup. Naikkan beban lagi hanya setelah kakimu terasa ringan.');
    out.push('Perlu diperiksa jika kelelahan berlangsung >2 minggu walau sudah istirahat, ada penurunan berat badan tanpa sebab, sering pusing, atau detak jantung istirahat naik jauh dari biasanya.');
    return out.join('\n\n');
  }

  function sickAssess(d) {
    const q = d.text || '';
    const below = /demam|panas badan|menggigil|pegal|nyeri otot|batuk (dalam|berdahak)|mual|muntah|diare|sakit perut|sesak/.test(q);
    const above = /pilek|hidung|bersin|tenggorokan|sakit kepala ringan|meler/.test(q);
    const out = [];
    if (below) out.push('Ada gejala "di bawah leher" (demam, pegal, batuk dalam, mual/perut): jangan lari dulu. Istirahat total sampai demam reda sekitar 24–48 jam dan tubuh terasa pulih. Kembali dengan easy run pendek, bukan langsung beban penuh.');
    else if (above) out.push('Gejala ringan "di atas leher" (pilek, hidung tersumbat, tenggorokan ringan): easy run 20–30 menit boleh jika badan terasa cukup enak dan tanpa demam. Jika makin berat atau terasa lemas, berhenti dan istirahat.');
    else out.push('Kalau badan terasa tidak enak tanpa gejala jelas, ambil easy run pendek atau istirahat. Jangan memaksa sesi keras.');
    out.push('Perlu ke dokter jika demam lebih dari 3 hari, sesak, dehidrasi (sulit minum/buang air kecil sedikit), atau gejala makin parah.');
    out.push('Ini saran umum, bukan diagnosis.');
    return out.join('\n\n');
  }

  function startFlow(q, c) {
    if (/nyeri|sakit|cedera|cidera|pain|injur|bengkak|keram|kram|pegal sebelah|ngilu|linu|tegang/.test(q) && !/sakit (kepala|perut|tenggorokan|gigi)/.test(q) && !/enak badan|badan (tidak|nggak|gak|ga|kurang) enak/.test(q)) {
      const area = areaDetect(q);
      if (area) { const n = parseNumbers(q); if (n.severity !== undefined || n.days !== undefined) return { text: painAssess({ area, text: q, ...n }, c) }; pending = { topic: 'pain', step: 1, data: { area, text: q }, ts: Date.now() }; return { text: `Nyeri di ${area}. Dua hal supaya penilaianku tepat: seberapa sakit (0–10) dan sudah berapa lama? Apakah ada bengkak/memar, sakit saat jalan biasa atau saat istirahat/malam?` }; }
      pending = { topic: 'pain', step: 0, data: { text: q }, ts: Date.now() };
      return { text: 'Maaf kamu merasa tidak nyaman. Di bagian mana tepatnya? (tulang kering, betis, lutut, paha/pinggul, tumit/telapak, Achilles/pergelangan, pinggang/punggung, atau lainnya). Boleh tulis sekalian skala 0–10 dan sudah berapa lama.' };
    }
    if (/tidak enak badan|nggak enak badan|gak enak badan|kurang enak badan|badan (tidak|nggak|gak|ga|kurang) enak|badan (lemas|panas|meriang)|kurang sehat|sakit kepala|pusing|demam|meriang|flu|pilek|batuk|mual|diare|sakit perut|sakit tenggorokan|panas dingin/.test(q)) {
      const d = { text: q };
      if (/demam|meriang|menggigil|pegal|batuk|mual|diare|pilek|hidung|tenggorokan|bersin/.test(q)) return { text: sickAssess(d) };
      pending = { topic: 'sick', step: 0, data: d, ts: Date.now() };
      return { text: 'Semoga cepat pulih. Gejalanya apa saja? Di atas leher (pilek, hidung tersumbat, tenggorokan) atau di bawah leher (demam, badan pegal, batuk dalam, mual/perut)? Ada demam?' };
    }
    if (/capek|capai|lelah|letih|kelelahan|lemas|kaki berat|tidak semangat|malas lari|ngantuk terus|overtrain/.test(q)) {
      const n = parseNumbers(q);
      if (/tidur|stres|stress|makan|minum|panas/.test(q) || n.sleep !== undefined) return { text: tiredAssess({ text: q, sleep: n.sleep }, c) };
      pending = { topic: 'tired', step: 0, data: { text: q }, ts: Date.now() };
      return { text: 'Capeknya seperti apa? (kaki berat, napas cepat habis, ngantuk seharian, atau malas/tidak semangat). Rata-rata tidurmu berapa jam semalam, dan ada stres atau jadwal padat belakangan ini?' };
    }
    return null;
  }

  function continueFlow(q, c) {
    const p = pending;
    if (!p) return null;
    if (/^(batal|skip|lewati|ganti topik|sudah|tidak jadi)\b/.test(q)) { pending = null; return { text: 'Oke, kita lanjut. Tanyakan apa saja.' }; }
    const n = parseNumbers(q);
    p.data.text = (p.data.text + ' ' + q).trim(); p.ts = Date.now();
    if (p.topic === 'pain') {
      if (!p.data.area) { const a = areaDetect(q); if (!a) { if (++p.step > 2) { pending = null; return { text: 'Aku belum tahu bagian mana yang sakit. Sebutkan misalnya "lutut", "betis", atau "tumit", atau periksakan ke tenaga kesehatan jika ragu.' }; } return { text: 'Bagian mana yang sakit? Sebut salah satu: tulang kering, betis, lutut, paha/pinggul, tumit/telapak, Achilles/pergelangan, pinggang/punggung.' }; } p.data.area = a; }
      Object.assign(p.data, n);
      if (p.data.severity === undefined && p.data.days === undefined && p.step < 3) { p.step++; return { text: `Di ${p.data.area}. Seberapa sakit (0–10) dan sudah berapa lama? Ada bengkak/memar, atau sakit saat jalan/istirahat?` }; }
      pending = null; return { text: painAssess(p.data, c) };
    }
    if (p.topic === 'tired') { pending = null; return { text: tiredAssess({ text: p.data.text, sleep: n.sleep }, c) }; }
    if (p.topic === 'sick') { pending = null; return { text: sickAssess(p.data) }; }
    pending = null; return null;
  }

  /* ---------- Analisis data mendalam ---------- */
  function analysisReport(state) {
    const c = loadStats(state), runs = c.runs;
    if (runs.length < 3) return 'Datamu masih sedikit (kurang dari 3 sesi). Catat atau impor lebih banyak lari (GPX/TCX/FIT), lalu minta "analisis mendalam" lagi.';
    const out = [];
    const wk = (n) => { const from = daysAgo(n * 7 + 6), to = daysAgo(n * 7); const rs = runs.filter(r => r.date >= from && r.date <= to); return { km: sum(rs, r => r.distance), n: rs.length }; };
    const weeks = [3, 2, 1, 0].map(wk);
    out.push('Konsistensi 4 minggu terakhir (km / sesi): ' + weeks.map((w, i) => `M-${3 - i}: ${w.km.toFixed(1)}/${w.n}`).join(' · ') + '.');
    if (c.acr !== null) {
      const z = c.acr < 0.8 ? 'di bawah rata-rata (detraining ringan)' : c.acr <= 1.3 ? 'zona aman' : c.acr <= 1.5 ? 'waspada (naik cepat)' : 'tinggi (risiko cedera naik)';
      out.push(`Rasio beban (7 hari / rata-rata 4 minggu) = ${c.acr.toFixed(2)} → ${z}.`);
    }
    const hard = runs.filter(r => r.date >= daysAgo(27) && ['Tempo', 'Interval', 'Race / Time Trial'].includes(r.type));
    const tot28 = runs.filter(r => r.date >= daysAgo(27)).length;
    if (tot28) out.push(`Porsi sesi keras 28 hari: ${hard.length}/${tot28} (${Math.round(hard.length / tot28 * 100)}%). Idealnya sekitar 20% atau kurang.`);
    const easy = runs.filter(r => ['Easy Run', 'Recovery'].includes(r.type) && r.distance >= 2);
    const half = Math.floor(easy.length / 2);
    if (easy.length >= 6) {
      const pc = (a) => sum(a, r => r.duration) / sum(a, r => r.distance);
      const old = easy.slice(0, half), neu = easy.slice(-half);
      const dp = (pc(neu) - pc(old)) * 60;
      out.push(Math.abs(dp) <= 3 ? 'Pace easy run: stabil dibanding paruh awal.' : `Pace easy run: ${dp < 0 ? 'membaik' : 'melambat'} (${Math.abs(dp).toFixed(0)} dtk/km ${dp < 0 ? 'lebih cepat' : 'lebih lambat'} dibanding paruh awal).`);
    }
    const withHr = runs.filter(r => r.heartRate && r.distance >= 2).slice(-12);
    if (withHr.length >= 6) {
      const eff = (r) => (r.distance * 1000 / r.duration) / r.heartRate; // m/menit per bpm
      const h = Math.floor(withHr.length / 2), a = withHr.slice(0, h), b = withHr.slice(-h);
      const ea = sum(a, eff) / a.length, eb = sum(b, eff) / b.length, ch = (eb - ea) / ea * 100;
      out.push(`Efisiensi aerobik (kecepatan per detak jantung): ${ch >= 0 ? '+' : ''}${ch.toFixed(1)}%. ${ch > 2 ? 'Naik: kebugaranmu tampak membaik.' : ch < -3 ? 'Turun: bisa tanda lelah, panas, kurang tidur, atau sakit.' : 'Relatif stabil.'}`);
    }
    const withSleep = runs.filter(r => r.sleep != null && r.rpe).slice(-20);
    const lo = withSleep.filter(r => r.sleep < 7), hi = withSleep.filter(r => r.sleep >= 7);
    if (lo.length >= 3 && hi.length >= 3) { const rl = sum(lo, r => r.rpe) / lo.length, rh = sum(hi, r => r.rpe) / hi.length; out.push(`Tidur vs usaha: saat tidur <7 jam RPE rata-rata ${rl.toFixed(1)}, saat ≥7 jam ${rh.toFixed(1)}${rl - rh >= 0.7 ? ' → kurang tidur membuat lari terasa lebih berat.' : '.'}`); }
    const longest = Math.max(...runs.filter(r => r.date >= daysAgo(27)).map(r => Number(r.distance) || 0), 0);
    if (longest > 0 && c.km28 > 0) out.push(`Long run terpanjang 28 hari: ${longest.toFixed(1)} km (${Math.round(longest / (c.km28 / 4) * 100)}% dari volume mingguan rata-rata).`);
    const tips = [];
    if (c.acr !== null && c.acr > 1.3) tips.push('tahan kenaikan volume minggu ini');
    if (tot28 && hard.length / tot28 > 0.3) tips.push('ganti satu sesi keras dengan easy run');
    if (c.avgSleep7 && c.avgSleep7 < 7) tips.push('naikkan tidur ke 8 jam');
    if (c.painRecent) tips.push('prioritaskan pemulihan nyeri sebelum menambah beban');
    out.push(tips.length ? 'Fokus minggu ini: ' + tips.join('; ') + '.' : 'Fokus minggu ini: pertahankan pola sekarang dan naikkan volume maksimal ±10%.');
    return out.join('\n\n');
  }

  function converse(question, state) {
    const q = String(question || '').toLowerCase().trim();
    const c = loadStats(state);
    if (RED_FLAG.test(q)) { pending = null; return { text: EMERGENCY, source: 'Peringatan' }; }
    if (pending && Date.now() - pending.ts > PENDING_TTL) pending = null;
    if (pending) { const r = continueFlow(q, c); if (r) return Object.assign({ source: 'Offline' }, r); }
    if (/analisis (mendalam|lengkap|detail)|laporan|insight|tren (lari|pace|latihan)|efisiensi|rasio beban|beban latihan|kenapa pace|pace.*(turun|lambat|menurun)|progres mendalam/.test(q)) return { text: analysisReport(state), source: 'Offline' };
    const r = startFlow(q, c);
    return r ? Object.assign({ source: 'Offline' }, r) : null;
  }

  async function ask(question, state, history) {
    if (/sesuaikan|adaptasi|adaptif|perbarui program|update program|evaluasi program|cek program/.test(String(question || '').toLowerCase())) {
      if (!state.plan) return { text: 'Belum ada program. Tulis misalnya "5K sub 30" atau "aku mau marathon" dulu.', source: 'Program' };
      const r = window.PlanEngine.adapt(state.plan, state.runs || [], iso(new Date()));
      return { text: r.message + (r.marked ? `\n\n${r.marked} sesi otomatis ditandai selesai dari lari yang tercatat.` : ''), source: 'Program', plan: state.plan };
    }
    const req = parsePlanRequest(question);
    if (req && (req.label || req.kind)) { pending = null; return planReply(req, state); }
    const cv = converse(question, state);
    if (cv) return cv;
    if (req) return planReply(req, state);
    const c = buildContext(state), cfg = loadCfg();
    if (cfg.mode === 'gemini' && cfg.apiKey && navigator.onLine !== false) {
      try { return { text: await geminiReply(question, c, history, cfg), source: 'Gemini' }; }
      catch (e) { return { text: offlineReply(question, c), source: 'Offline', note: 'Gemini tidak dapat dihubungi (' + (e && e.message ? e.message : 'error') + '). Memakai coach offline.' }; }
    }
    return { text: offlineReply(question, c), source: 'Offline' };
  }

  window.CoachAI = { ask, resetConversation: () => { pending = null; }, parsePlanRequest, loadCfg, saveCfg, buildContext, offlineReply, DEFAULT_MODEL };
})();
