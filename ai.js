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
      return `Halo${c.name ? ' ' + c.name : ''}! Aku coach lokalmu. Tanyakan misalnya: "Hari ini lari apa?", "Evaluasi minggu ini", "Kenapa pace-ku lambat?", atau "Aku capek, harus bagaimana?".`;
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

  async function ask(question, state, history) {
    const c = buildContext(state), cfg = loadCfg();
    if (cfg.mode === 'gemini' && cfg.apiKey && navigator.onLine !== false) {
      try { return { text: await geminiReply(question, c, history, cfg), source: 'Gemini' }; }
      catch (e) { return { text: offlineReply(question, c), source: 'Offline', note: 'Gemini tidak dapat dihubungi (' + (e && e.message ? e.message : 'error') + '). Memakai coach offline.' }; }
    }
    return { text: offlineReply(question, c), source: 'Offline' };
  }

  window.CoachAI = { ask, loadCfg, saveCfg, buildContext, offlineReply, DEFAULT_MODEL };
})();
