/* RUNCOACH PRO — Mesin program latihan (offline, gratis)
 * Dasar: rumus VDOT (Jack Daniels) untuk estimasi pace, progresi volume ≤ ~10%/minggu,
 * minggu pemulihan tiap 4 minggu, fase base → build → peak → taper, maksimal 2 sesi keras/minggu.
 * Ini rancangan berbasis aturan, BUKAN pengganti pelatih bersertifikat atau saran medis.
 */
(function () {
  const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  const DIST = { '5K': 5, '10K': 10, 'Half Marathon': 21.0975, 'Marathon': 42.195 };
  const SUPPORTED = Object.keys(DIST);

  const CFG = {
    '5K': { minW: { beginner: 6, intermediate: 6, advanced: 6 }, defW: { beginner: 8, intermediate: 8, advanced: 8 }, peak: { beginner: 25, intermediate: 40, advanced: 55 }, longCap: { beginner: 9, intermediate: 12, advanced: 14 }, longFrac: 0.35, taper: 1, floor: 8, race: [4, 4, 2.5] },
    '10K': { minW: { beginner: 8, intermediate: 8, advanced: 8 }, defW: { beginner: 10, intermediate: 10, advanced: 10 }, peak: { beginner: 32, intermediate: 50, advanced: 65 }, longCap: { beginner: 13, intermediate: 16, advanced: 18 }, longFrac: 0.35, taper: 1, floor: 10, race: [5, 4, 3] },
    'Half Marathon': { minW: { beginner: 10, intermediate: 10, advanced: 10 }, defW: { beginner: 14, intermediate: 12, advanced: 12 }, peak: { beginner: 38, intermediate: 55, advanced: 70 }, longCap: { beginner: 18, intermediate: 21, advanced: 24 }, longFrac: 0.43, taper: 2, floor: 14, race: [5, 5, 3] },
    'Ultra': { minW: { beginner: 20, intermediate: 20, advanced: 20 }, defW: { beginner: 22, intermediate: 20, advanced: 20 }, peak: { beginner: 60, intermediate: 75, advanced: 95 }, longCap: { beginner: 30, intermediate: 32, advanced: 38 }, longFrac: 0.38, taper: 3, floor: 30, race: [8, 6, 4] },
    'Marathon': { minW: { beginner: 16, intermediate: 14, advanced: 12 }, defW: { beginner: 20, intermediate: 16, advanced: 16 }, peak: { beginner: 48, intermediate: 65, advanced: 80 }, longCap: { beginner: 30, intermediate: 32, advanced: 35 }, longFrac: 0.42, taper: 3, floor: 16, race: [6, 5, 3] }
  };

  /* ---------- util ---------- */
  const r05 = (x) => Math.round(x * 2) / 2;
  const pad = (n) => String(n).padStart(2, '0');
  const fmtPace = (s) => { s = Math.round(s); return Math.floor(s / 60) + ':' + pad(s % 60); };
  const fmtTime = (sec) => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s); };
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const nextMonday = (s) => { const d = new Date(s + 'T12:00:00'); const k = (8 - d.getDay()) % 7; return addDays(s, k === 0 ? 0 : k); };

  /* ---------- VDOT (Daniels/Gilbert) ---------- */
  const vo2 = (v) => -4.6 + 0.182258 * v + 0.000104 * v * v;
  const pctMax = (t) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
  const vdotFrom = (km, sec) => { const t = sec / 60, v = km * 1000 / t; return vo2(v) / pctMax(t); };
  const velForVo2 = (x) => { const a = 0.000104, b = 0.182258, c = -4.6 - x; return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a); };
  const paceAt = (vdot, f) => 1000 / velForVo2(vdot * f) * 60; // detik/km
  function timeForVdot(km, vdot) {
    let lo = km * 150, hi = km * 900;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (vdotFrom(km, mid) > vdot) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  function pacesFromVdot(vdot, goalPaceSec) {
    return {
      easyFast: paceAt(vdot, 0.70), easySlow: paceAt(vdot, 0.62),
      T: paceAt(vdot, 0.88), I: paceAt(vdot, 0.98), R: paceAt(vdot, 1.05),
      M: goalPaceSec || paceAt(vdot, 0.80)
    };
  }
  function bestVdot(runs, today) {
    const from = addDays(today, -120);
    let best = null;
    (runs || []).forEach(r => {
      if (r.type === 'Race / Time Trial' && Number(r.distance) >= 3 && Number(r.duration) > 0 && r.date >= from) {
        const v = vdotFrom(Number(r.distance), Number(r.duration) * 60);
        if (!best || v > best.vdot) best = { vdot: v, km: Number(r.distance), sec: Number(r.duration) * 60, date: r.date };
      }
    });
    return best;
  }

  /* ---------- parser target waktu ---------- */
  function parseGoalTime(text, distKm) {
    let t = String(text || '').toLowerCase().trim();
    if (/^\d{1,2}[.,]\d{2}$/.test(t)) t = t.replace(/[.,]/, ':');
    const strict = /(^|\s)(sub|di ?bawah|under)[\s-]*\d/.test(t);
    let m, sec = null;
    if (strict && (m = t.match(/(?:sub|di ?bawah|under)[\s-]*(\d{1,2})\s*(?:jam|j|h)(?![a-z])(?:\s*(\d{1,2})\s*(?:menit|mnt|min|m)?(?![a-z]))?/))) sec = (+m[1]) * 3600 + (+(m[2] || 0)) * 60;
    else if (strict && (m = t.match(/(?:sub|di ?bawah|under)[\s-]*(\d{1,2}):(\d{2})(?::(\d{2}))?/))) sec = m[3] !== undefined ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : (distKm >= 21 ? (+m[1]) * 3600 + (+m[2]) * 60 : (+m[1]) * 60 + (+m[2]));
    else if (strict && (m = t.match(/(?:sub|di ?bawah|under)[\s-]*(\d{1,3})\b(?!:)/))) { const n = +m[1]; sec = (distKm >= 21 && n <= 7) ? n * 3600 : n * 60; }
    else if ((m = t.match(/(\d{1,2})\s*(?:jam|j|h)(?![a-z])(?:\s*(\d{1,2})\s*(?:menit|mnt|min|m)?(?![a-z]))?/))) sec = (+m[1]) * 3600 + (+(m[2] || 0)) * 60;
    else if ((m = t.match(/(\d{1,3})\s*(?:menit|mnt|min)\b/))) sec = (+m[1]) * 60;
    else if ((m = t.match(/^(\d{1,3})$/))) { const n = +m[1]; sec = (distKm >= 21 && n <= 7) ? n * 3600 : n * 60; }
    else if ((m = t.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/))) {
      if (m[3] !== undefined) sec = (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]);
      else sec = distKm >= 21 ? (+m[1]) * 3600 + (+m[2]) * 60 : (+m[1]) * 60 + (+m[2]);
    } else if ((m = t.match(/(?:sub|di ?bawah|under)[\s-]*(\d{1,3})\b/))) {
      const n = +m[1]; sec = (distKm >= 21 && n <= 7) ? n * 3600 : n * 60;
    }
    if (!sec || sec <= 0) return null;
    // "1:40" untuk 10K+ yang terbaca 1 mnt 40 dtk (mustahil) -> artikan 1 jam 40 menit
    if (distKm >= 8 && sec / distKm < 150 && (m = t.match(/(\d{1,2}):(\d{2})(?![\d:])/)) && !/jam|menit|mnt/.test(t)) { const alt = (+m[1]) * 3600 + (+m[2]) * 60; if (alt / distKm >= 150 && alt / distKm <= 900) sec = alt; }
    return { sec: strict ? Math.floor(sec * 0.995) : sec, strict, raw: sec };
  }

  function inferLevel(label, baseKm, hasData) {
    if (!hasData) return 'beginner';
    const th = { '5K': [12, 35], '10K': [15, 40], 'Half Marathon': [20, 45], 'Marathon': [25, 50], 'Ultra': [30, 55] }[label];
    return baseKm < th[0] ? 'beginner' : baseKm < th[1] ? 'intermediate' : 'advanced';
  }

  /* ---------- isi sesi ---------- */
  const PICK = (a, i) => a[i % a.length];
  const QUAL = {
    short: { // 5K / 10K
      base_beginner: ['Easy run + strides: 4×20 detik cepat-santai, jalan/jog 40 detik di antaranya'],
      base_adv: ['Hill repeats 6×45 detik di tanjakan landai (usaha keras terkontrol), jalan/jog turun santai', 'Tempo ringan 2×6 menit di {T}, jog 2 menit', 'Easy run + strides: 6×20 detik'],
      build_beginner: ['Easy run dengan 10 menit steady di tengah ({M})', 'Tempo ringan 2×6 menit di {T}, jog 2 menit'],
      build_adv: ['Tempo 2×8 menit di {T}, jog 2 menit', 'Hill repeats 6×45 detik di tanjakan landai (usaha keras terkontrol), jalan/jog turun santai', 'Tempo 15 menit non-stop di {T}', 'Interval 6×400 m di {I}, jog 200 m', 'Tempo 2×12 menit di {T}, jog 2 menit'],
      peak5_beginner: ['Interval 5×400 m di {I}, jalan/jog 2 menit'], peak5_adv: ['Interval 5×800 m di {I}, jog 400 m', 'Interval 4×1000 m di {I}, jog 3 menit', 'Interval 6×600 m di {I}, jog 300 m', 'Interval 5×1000 m di {I}, jog 3 menit'],
      peak10_beginner: ['Tempo 2×8 menit di {T}, jog 2 menit'], peak10_adv: ['Interval 5×1000 m di {I}, jog 3 menit', 'Tempo 20 menit non-stop di {T}', 'Interval 4×1600 m di antara {T} dan {I}, jog 3 menit', 'Tempo 3×8 menit di {T}, jog 2 menit']
    },
    long: { // Half / Marathon
      base_beginner: ['Easy run + strides: 4×20 detik cepat-santai'],
      base_adv: ['Easy run + strides: 6×20 detik', 'Hill repeats 8×45 detik di tanjakan landai, jalan/jog turun santai'],
      build_beginner: ['Easy run + strides: 4×20 detik', 'Steady 15 menit di tengah easy run ({M})', 'Easy run + strides: 4×20 detik', 'Steady 20 menit di tengah easy run ({M})'],
      build_adv: ['Tempo 15 menit di {T} di tengah easy run', 'Hill repeats 8×45 detik di tanjakan landai, jalan/jog turun santai', 'Tempo 2×10 menit di {T}, jog 3 menit', 'Progression run 35–45 menit: 10 menit awal easy, tengah steady ({M}), 10 menit akhir di {T}', 'Steady 30 menit di antara {M} dan {T}', 'Tempo 20 menit non-stop di {T}'],
      peak_beginner: ['Steady 20 menit di tengah easy run ({M})', 'Easy run + strides: 4×20 detik'],
      peak_adv: ['Tempo 25 menit non-stop di {T}', 'Interval 5×1000 m di {I}, jog 3 menit', 'Tempo 3×10 menit di {T}, jog 3 menit', '2×(3 km di {M}, jog 1 km santai)']
    }
  };

  function fillTokens(s, P) {
    const rep = P ? { T: 'pace ' + fmtPace(P.T) + '/km', I: 'pace ' + fmtPace(P.I) + '/km', M: 'pace ' + fmtPace(P.M) + '/km' }
      : { T: 'usaha nyaman-keras (RPE 7)', I: 'usaha keras (RPE 8–9)', M: 'usaha stabil (RPE 6)' };
    return s.replace(/\{([TIM])\}/g, (_, k) => rep[k]);
  }

  const TEMPO = {
    short: {
      Build: ['Threshold 2×8 menit di {T}, jog 2 menit', 'Cruise interval 4×1 km di {T}, jog 60 detik', 'Tempo 15 menit non-stop di {T}', 'Threshold 3×8 menit di {T}, jog 90 detik'],
      Peak: ['Tempo 20 menit non-stop di {T}', 'Threshold 3×10 menit di {T}, jog 2 menit', 'Cruise interval 5×1 km di {T}, jog 60 detik']
    },
    long: {
      Build: ['Tempo 15 menit di {T} di tengah easy run', 'Threshold 2×10 menit di {T}, jog 3 menit', 'Cruise interval 4×1,6 km di {T}, jog 90 detik', 'Tempo 20 menit non-stop di {T}'],
      Peak: ['Tempo 25 menit non-stop di {T}', 'Threshold 3×10 menit di {T}, jog 3 menit', 'Cruise interval 5×1,6 km di {T}, jog 90 detik']
    }
  };
  const qKindOf = (t) => /^Interval/.test(t) ? 'Interval' : /^(Tempo|Threshold|Cruise)/.test(t) ? 'Tempo / Threshold' : /^Hill/.test(t) ? 'Hill repeats' : /^(Steady|Race-pace|Progression)/.test(t) ? 'Steady / pace lomba' : 'Easy + strides';
  const isQual = (k) => k === 'Interval' || k === 'Tempo / Threshold' || k === 'Hill repeats' || k === 'Steady / pace lomba';

  /* ---------- tangga interval progresif (400×10, 600×10, 800×6, 1000×5, ...) ---------- */
  const LADDER = {
    short: [[400, 8], [600, 6], [800, 5], [1000, 4], [400, 10], [600, 8], [800, 6], [1000, 5], [600, 10], [1200, 4]],
    ten: [[800, 5], [1000, 4], [1200, 3], [1000, 5], [800, 6], [1200, 4], [1600, 3], [1000, 6]],
    long: [[1000, 4], [800, 6], [1200, 4], [1000, 5]]
  };
  const REC = { 400: 'jog 200 m (±75–90 dtk)', 600: 'jog 200 m (±90 dtk)', 800: 'jog 400 m (±2 menit)', 1000: 'jog 400 m atau 2–3 menit santai', 1200: 'jog 400 m (±2,5–3 menit)', 1600: 'jog 400 m (±3 menit)' };
  function ladderSet(distKm, level, phase, n, vol, P) {
    const seq = distKm <= 7.5 ? LADDER.short : distKm <= 12.5 ? LADDER.ten : LADDER.long;
    const [m, c0] = seq[Math.min(seq.length - 1, n + (phase === 'Peak' ? 3 : 0))];
    let c = c0;
    const cap = Math.min(level === 'advanced' ? 6.4 : 4.8, Math.max(2.4, vol * 0.15));
    while (c > 3 && m * c / 1000 > cap) c--;
    if (m * c / 1000 > cap + 0.01) return null;
    const pace = P ? `pace ${fmtPace(P.I)}/km (±${fmtTime(P.I * m / 1000)} per repetisi)` : 'usaha keras (RPE 8–9)';
    return `Interval ${c}×${m} m di ${pace}, ${REC[m]}. Total ${(m * c / 1000).toFixed(1)} km cepat. Repetisi pertama jangan terlalu ngebut; yang terakhir harus sama cepat dengan yang pertama`;
  }

  const classify = (d) => d <= 6.5 ? '5K' : d <= 12.5 ? '10K' : d <= 26 ? 'Half Marathon' : d <= 43 ? 'Marathon' : 'Ultra';
  const STRENGTH = [
    'Kekuatan A (±25 mnt): squat 3×12, lunge 3×10/kaki, glute bridge 3×15, calf raise 3×15. Gerakan terkontrol, hentikan bila nyeri.',
    'Kekuatan B (±20 mnt): plank 3×40 dtk, side plank 3×25 dtk/sisi, dead bug 3×10, back extension 2×12.',
    'Kekuatan C (±25 mnt): squat satu kaki ke bangku 3×8, step-up 3×10/kaki, single-leg bridge 3×10, jalan jinjit-tumit 2×20 langkah.'
  ];
  const TIPS = {
    Base: ['Fokus konsisten: lebih baik 4 lari ringan rutin daripada 1 lari berat. Tidur 8 jam.', 'Bangun fondasi aerobik. Semua lari ringan harus bisa sambil bicara.', 'Periksa sepatu: ganti jika sudah >600–800 km atau terasa mati.'],
    Build: ['Beban mulai naik. Makan cukup karbohidrat dan protein, jangan lewatkan hari istirahat.', 'Pantau pagi hari: kaki berat berhari-hari berarti kurangi beban.', 'Latih kebiasaan lomba: sarapan, sepatu, dan minum yang sama dengan hari H.'],
    Peak: ['Minggu paling spesifik. Latih pace lomba dan strategi minum/gel di long run.', 'Jangan menambah beban di minggu puncak, jaga kualitas bukan kuantitas.'],
    Pemulihan: ['Minggu pemulihan: tubuh menyerap latihan di sini. Jangan "menebus" jarak yang dikurangi.'],
    Taper: ['Volume turun, tubuh pulih. Rasa gelisah atau kaki "berat" saat taper itu normal.', 'Percayai latihanmu. Tidur cukup dan siapkan perlengkapan lomba.'],
    Lomba: ['Checklist: bib/jadwal, sepatu & baju yang sudah dicoba, sarapan 2–3 jam sebelum, datang lebih awal. Mulai santai!']
  };
  const tipFor = (phase, w) => { const a = TIPS[phase] || TIPS.Base; return a[w % a.length]; };

  /* ---------- builder utama ---------- */
  function build(o) {
    const label = o.label, distKm = Number(o.distKm) || DIST[label];
    if (!distKm || distKm < 0.8 || distKm > 100) throw new Error('Jarak tidak didukung (0,8–100 km): ' + label);
    const cls = CFG[label] ? label : classify(distKm), cfg = CFG[cls];
    const notes = [];
    const today = o.today || iso(new Date());
    const baseKm = Math.max(0, Number(o.baseKm) || 0);
    const hasData = baseKm > 0;
    const level = o.level && o.level !== 'adaptive' ? o.level : inferLevel(cls, baseKm, hasData);
    if (o.goalSec && cls !== 'Ultra' && (o.goalSec / distKm < 150 || o.goalSec / distKm > (distKm >= 21 ? 900 : 720)))
      throw new Error(`Target waktu ${fmtTime(o.goalSec)} untuk ${Math.round(distKm * 10) / 10} km tidak masuk akal (pace ${fmtPace(o.goalSec / distKm)}/km). Contoh benar: 5K "25:00" atau "sub 25"; 10K "50:00"; half "1:50:00" atau "1:50"; marathon "4:00:00" atau "4 jam". Kalau targetnya lebih lambat dari lari santai biasa, pilih program "Pemula dari nol" dulu.`);
    if (o.goalSec && cls !== 'Ultra' && vdotFrom(distKm, o.goalSec) > 80)
      throw new Error(`Target ${fmtTime(o.goalSec)} untuk ${Math.round(distKm * 10) / 10} km setara level elite dunia. Periksa lagi format waktunya (menit:detik untuk 5K/10K, jam:menit:detik untuk half/marathon).`);
    if (cls === 'Ultra') {
      if (level === 'beginner' || (hasData && baseKm < 20))
        throw new Error('Ultra butuh pengalaman: idealnya sudah pernah marathon/half dan rutin ≥30 km per minggu. Mulailah dari Marathon atau Half Marathon dulu. Jika kamu memang sudah berpengalaman, pilih level Menengah/Lanjutan dan isi data larimu.');
      if (distKm > 100) throw new Error('Jarak di atas 100 km perlu pelatih khusus.');
    }

    const lowBaseMar = cls === 'Marathon' && level === 'beginner' && baseKm < 15;
    const lowBaseHalf = cls === 'Half Marathon' && level === 'beginner' && baseKm < 12;
    let W = Number(o.weeks) || (lowBaseMar ? 24 : lowBaseHalf ? 20 : cfg.defW[level]);
    if (lowBaseMar && !o.weeks) notes.push('Karena basis larimu masih rendah, program marathon diperpanjang menjadi 24 minggu.');
    if (lowBaseHalf && !o.weeks) notes.push('Karena basis larimu masih rendah, program half marathon diperpanjang menjadi 20 minggu agar long run bisa naik bertahap ke 16–18 km.');
    if (W < cfg.minW[level]) { notes.push(`Untuk ${label} level ${level} dibutuhkan minimal ${cfg.minW[level]} minggu agar aman; durasi dinaikkan dari ${W}.`); W = cfg.minW[level]; }
    if (W > 24) W = 24;
    const D = Math.max(3, Math.min(6, Number(o.days) || (level === 'beginner' ? 4 : 5)));
    if (cls === 'Marathon' && D < 4) notes.push('Marathon dengan 3 hari lari/minggu kurang ideal; 4–5 hari lebih disarankan.');

    // Pace
    let P = null, goalSec = o.goalSec || null, vdot = null, feas = null;
    const best = bestVdot(o.runs, today);
    if (cls === 'Ultra' && goalSec) { notes.push('Ultra dijalankan berdasarkan usaha (RPE), jalan di tanjakan, dan waktu di kaki, bukan pace; target waktu tidak dipakai menghitung pace.'); goalSec = null; }
    if (goalSec) {
      let gv = vdotFrom(distKm, goalSec);
      if (best) {
        const allow = 1 + Math.min(0.10, W * 0.005);
        if (gv > best.vdot * allow) {
          const realistic = timeForVdot(distKm, best.vdot * (1 + (allow - 1) * 0.8));
          feas = { ok: false, bestSec: best.sec, bestKm: best.km, realisticSec: realistic };
          notes.push(`Target ${fmtTime(goalSec)} terlihat terlalu jauh dari lari terbaikmu (${best.km} km dalam ${fmtTime(best.sec)}) untuk ${W} minggu. Program memakai target antara ${fmtTime(realistic)}. Jika latihan berjalan baik dan Time Trial baru lebih cepat, buat ulang program dengan target awalmu.`);
          goalSec = realistic; gv = vdotFrom(distKm, goalSec);
        } else feas = { ok: true };
      } else {
        notes.push('Belum ada catatan "Race / Time Trial" ≥3 km, jadi kelayakan target belum bisa dicek. Catat satu Time Trial lalu buat ulang program agar pace lebih akurat.');
        if (!hasData && level === 'beginner' && gv > 45) notes.push('PERHATIAN: target ini setara pelari yang sudah terlatih (VDOT ' + Math.round(gv) + '), padahal kamu memilih level pemula tanpa data lari. Pertimbangkan target yang lebih santai dulu atau lakukan Time Trial untuk mengukur kemampuan.');
      }
      vdot = gv; P = pacesFromVdot(vdot, goalSec / distKm);
    } else if (best) {
      vdot = best.vdot; P = pacesFromVdot(vdot, null);
      notes.push(`Pace dihitung dari lari terbaikmu (${best.km} km dalam ${fmtTime(best.sec)}).`);
    } else {
      notes.push('Tidak ada target waktu atau Time Trial, jadi sesi memakai usaha (RPE) dan "talk test", bukan pace angka.');
    }
    const slow = vdot !== null && vdot < 32;
    if (slow) notes.push('Target ini setara pelari yang masih membangun dasar. Pace easy memang pelan; selang-seling jalan dan lari sepenuhnya boleh, dan itu bukan kegagalan.');
    if (distKm < 3) notes.push('Untuk jarak di bawah 3 km (mis. 800/1500 m) program ini membangun dasar aerobik dan kecepatan umum. Latihan lintasan spesifik sebaiknya bersama pelatih.');
    const E = (P ? `pace ${fmtPace(P.easyFast)}–${fmtPace(P.easySlow)}/km` : 'usaha mudah (RPE 3–4, bisa bicara)') + (slow ? ' (boleh selang-seling jalan)' : '');
    if (cls === 'Ultra') {
      notes.push('Ultra: latih makan-minum dan perlengkapan (rompi hidrasi, sepatu medan) di long run; jalan di tanjakan itu strategi, bukan kelemahan. Pemeriksaan kesehatan sebelum mulai sangat disarankan.');
      if (distKm > 60) notes.push('Untuk ' + Math.round(distKm) + ' km program ini hanya kerangka dasar; susun strategi lomba, pos bantuan, dan perlengkapan bersama pelari/pelatih ultra berpengalaman.');
    }
    notes.push('Cuaca panas/lembap: tambahkan 10–20 detik/km pada pace, utamakan usaha (RPE) daripada angka, dan bawa minum.');

    // Volume awal
    let start;
    if (!hasData) { start = level === 'beginner' ? cfg.floor * ({ '5K': 1, '10K': 1, 'Half Marathon': 0.85, 'Marathon': 0.75 }[cls]) : cfg.peak[level] * 0.55;
      if (level === 'beginner' && cfg.floor <= 10) notes.push('Jika kamu belum bisa lari 20–30 menit nonstop, pakai dulu program "pemula dari nol" (tulis ke coach: "aku belum bisa lari, mulai dari nol"), lalu kembali ke program target ini.'); notes.push(`Belum ada data lari 4 minggu terakhir, jadi program mulai dari perkiraan ±${Math.round(start)} km/minggu. Beri tahu coach "aku lari X km per minggu" untuk program yang lebih tepat, atau turunkan jika terasa berat.`); }
    else if (baseKm >= cfg.floor) start = baseKm;
    else start = Math.max(baseKm * 1.1, Math.min(cfg.floor, baseKm + 4));
    start = Math.min(start, cfg.peak[level] * 0.7);
    if (cls === 'Marathon' && level === 'beginner' && baseKm < 15)
      notes.push('Marathon pertama idealnya dimulai setelah 3–6 bulan lari rutin (±20 km/minggu, bisa lari 60 menit nonstop). Jika belum, pertimbangkan Half Marathon dulu atau perpanjang masa persiapan.');

    const taper = cfg.taper, B = W - taper;
    const baseEnd = Math.ceil(B * 0.3), buildEnd = Math.ceil(B * 0.75);

    // Volume per minggu
    const growth = (level === 'beginner' && distKm >= 21) ? 1.12 : 1.10;
    const vols = []; let lastBuild = start, prevCut = false, peakVol = start;
    for (let w = 1; w <= B; w++) {
      let v, cut = false;
      if (w === 1) v = start;
      else if (w % 4 === 0 && w < B) { v = lastBuild * 0.8; cut = true; }
      else v = Math.min(cfg.peak[level], lastBuild * (prevCut ? 1.07 : growth));
      if (!cut) { lastBuild = v; peakVol = Math.max(peakVol, v); }
      prevCut = cut; vols.push({ v, cut });
    }

    // Susunan hari
    const RUN = { 3: [1, 3, 6], 4: [1, 3, 5, 6], 5: [0, 1, 3, 5, 6], 6: [0, 1, 2, 3, 5, 6] }[D];
    const QD = 1, LD = 6;

    let qCount = 0, ladderN = 0, usedLadder = false;
    const plan = []; let prevLong = Math.max(4, Math.min(start * 0.35, level === 'beginner' ? 8 : 12)), lastLongBuild = prevLong, longPeak = 0;
    for (let w = 1; w <= W; w++) {
      const isTaper = w > B, isRaceWeek = w === W;
      let phase, vol, cut = false;
      if (!isTaper) { vol = vols[w - 1].v; cut = vols[w - 1].cut; phase = cut ? 'Pemulihan' : w <= baseEnd ? 'Base' : w <= buildEnd ? 'Build' : 'Peak'; }
      else {
        const f = ({ 1: [0.6], 2: [0.75, 0.5], 3: [0.8, 0.6, 0.4] })[taper][w - B - 1];
        vol = peakVol * f; phase = isRaceWeek ? 'Lomba' : 'Taper';
      }
      const sessions = DAYS.map((d, i) => ({ day: d, kind: 'Istirahat', desc: 'Tidak lari. Tidur cukup, makan cukup, mobilitas ringan opsional.', km: 0, date: null, done: false }));

      if (isRaceWeek) {
        const [a, b, c] = cfg.race;
        const days = D >= 4 ? [1, 3, 5] : [1, 4, 5];
        [a, b, c].forEach((km, k) => {
          const s = sessions[days[k]];
          s.kind = k === 0 ? 'Easy + strides' : k === 2 ? 'Shake-out' : 'Easy run';
          s.km = km; s.desc = (k === 2 ? 'Lari sangat ringan, 4 strides pendek. ' : '') + 'Lari santai: ' + E + '.';
        });
        const rs = sessions[LD]; rs.kind = '★ HARI LOMBA'; rs.km = Math.round(distKm * 10) / 10;
        rs.desc = cls === 'Ultra' ? `LOMBA ULTRA ${Math.round(distKm)} km. Mulai sangat santai, jalan di tanjakan, makan-minum terjadwal sejak jam pertama, pantau perlengkapan wajib. Tujuan utama: finis sehat.` : `LOMBA ${label}${goalSec ? ', target ' + fmtTime(goalSec) + ' (pace ' + fmtPace(goalSec / distKm) + '/km)' : ''}. Mulai 5–10 detik/km lebih santai dari target pada kilometer awal. Jangan coba sepatu/makanan baru. Nikmati!`;
      } else {
        // long run
        let longKm;
        if (cut) longKm = prevLong * 0.75;
        else if (isTaper) longKm = Math.min(prevLong * 0.7, vol * 0.4);
        else longKm = Math.min(cfg.longCap[level], (cls === 'Half Marathon' || cls === 'Marathon') ? (distKm >= 21 ? distKm * 0.95 : distKm * 1.3) : 99, vol * cfg.longFrac, lastLongBuild + (w === 1 ? 0 : (w > 1 && vols[w - 2] && vols[w - 2].cut ? 1.5 : 2)));
        longKm = Math.max(3, longKm);
        if (!cut && !isTaper) lastLongBuild = longKm;
        prevLong = longKm; longPeak = Math.max(longPeak, longKm);
        // kualitas
        const hasQ = !isTaper || (taper >= 2 && w === B + 1);
        let qKind = 'Easy run', qDesc = 'Lari santai: ' + E + '.';
        const wi = w;
        const pool = QUAL[distKm <= 10 ? 'short' : 'long'];
        let qText = null;
        if (cut) { qText = null; }
        else if (isTaper) { qText = distKm <= 10 ? 'Tempo ringan 2×5 menit di {T}, jog 2 menit' : 'Tempo ringan 10 menit di {T} di tengah easy run'; }
        else if (phase === 'Base') {
          if (level === 'beginner') qText = (wi >= 3 || distKm <= 10) && wi >= 2 ? PICK(pool.base_beginner, wi) : null;
          else qText = PICK(pool.base_adv, wi);
        } else if (phase === 'Build') {
          qText = PICK(level === 'beginner' ? pool.build_beginner : pool.build_adv, wi);
          if (cls === 'Marathon' && level === 'beginner' && wi <= 6) qText = PICK(pool.base_beginner, wi);
        } else if (phase === 'Peak') {
          if (distKm <= 10) qText = PICK(level === 'beginner' ? pool[(distKm <= 7.5 ? 'peak5' : 'peak10') + '_beginner'] : pool[(distKm <= 7.5 ? 'peak5' : 'peak10') + '_adv'], wi);
          else qText = PICK(level === 'beginner' ? pool.peak_beginner : pool.peak_adv, wi);
        }
        let q2Text = null;
        if (hasQ && !cut && !isTaper && level !== 'beginner' && phase === 'Base' && D >= 4 && wi >= 2) {
          qText = PICK(['Tempo ringan 2×6 menit di {T}, jog 2 menit', 'Tempo ringan 3×5 menit di {T}, jog 1 menit'], wi);
          q2Text = PICK(['Hill repeats 6×45 detik di tanjakan landai (usaha keras terkontrol), jalan/jog turun santai', 'Hill repeats 8×45 detik di tanjakan landai (usaha keras terkontrol), jalan/jog turun santai'], wi);
        }
        if (hasQ && !cut && !isTaper && level !== 'beginner' && (phase === 'Build' || phase === 'Peak')) {
          const shortD = distKm <= 12.5;
          const tempoText = PICK(TEMPO[shortD ? 'short' : 'long'][phase], qCount);
          let intText = null, ladderUsed = false;
          if (shortD || phase === 'Build') { intText = ladderSet(distKm, level, phase, ladderN, vol, P); ladderUsed = !!intText; }
          else intText = cls === 'Marathon' ? 'Race-pace 2×5 km di {M}, jog 1 km santai' : 'Race-pace 2×4 km di {M}, jog 1 km santai';
          if (!intText) intText = 'Interval 6×400 m di {I}, jog 200 m';
          if (D >= 4) { qText = tempoText; q2Text = intText; if (ladderUsed) { ladderN++; usedLadder = true; } }
          else if (qCount % 2 === 0) qText = tempoText;
          else { qText = intText; if (ladderUsed) { ladderN++; usedLadder = true; } }
          qCount++;
        }
        if (qText && hasQ) { qKind = qKindOf(qText); qDesc = fillTokens(qText, P) + '. Pemanasan 10–15 menit & pendinginan 10 menit dengan ' + E + '.'; }
        const q2Desc = q2Text ? fillTokens(q2Text, P) + '. Pemanasan 10–15 menit & pendinginan 10 menit dengan ' + E + '.' : null;

        // long run description
        let lDesc = 'Long run: lari santai ' + E + '; boleh run-walk (mis. 9 menit lari / 1 menit jalan). Bawa minum.';
        if (cut) lDesc = 'Long run pemulihan: santai ' + E + '.';
        else if (isTaper) lDesc = 'Long run taper: santai, jangan memaksa. ' + E + '.';
        else if (phase === 'Peak' && distKm >= 21 && cls !== 'Marathon' && level !== 'beginner') { const n = Math.min(8, Math.round(longKm * 0.35)); lDesc = `Long run: ${n} km terakhir di ${fillTokens('{M}', P)}, sisanya santai (${E}).`; }
        else if (phase === 'Peak' && cls === 'Marathon' && level !== 'beginner' && wi % 2 === 0) { const n = Math.min(16, Math.round(longKm * 0.45)); lDesc = `Long run: ${n} km terakhir di ${fillTokens('{M}', P)} (pace lomba), sisanya santai (${E}). Latih juga strategi minum/gel.`; }
        else if (phase === 'Peak' && distKm >= 21 && level === 'beginner') lDesc = 'Long run: santai ' + E + '; 3–4 km terakhir boleh sedikit lebih bertenaga (RPE 5–6) jika tubuh terasa baik. Latih juga strategi minum/gel.';

        if (!cut && !isTaper && longKm >= 14) lDesc += ' Latih nutrisi lomba: minum tiap 15–20 menit; bila >75 menit pertimbangkan karbohidrat (gel/pisang/isotonik) sesuai toleransi perutmu.';
        // distribusi km
        const rest = RUN.filter(d => d !== LD && !(cls === 'Ultra' && !cut && !isTaper && (phase === 'Build' || phase === 'Peak') && D >= 4 && d === 5));
        const hasQuality = isQual(qKind);
        const wts = rest.map(d => d === QD ? 1.3 : (d === 3 && q2Desc) ? 1.2 : d === 5 ? 0.75 : 1);
        const b2b = cls === 'Ultra' && !cut && !isTaper && (phase === 'Build' || phase === 'Peak') && D >= 4 && RUN.includes(5);
        const b2bKm = b2b ? r05(longKm * 0.5) : 0;
        const remain = Math.max(0, vol - longKm - b2bKm), totW = wts.reduce((a, x) => a + x, 0);
        rest.forEach((d, k) => {
          const s = sessions[d]; let km = Math.max(2, r05(remain * wts[k] / totW));
          if (d === 3 && q2Desc) { s.kind = qKindOf(q2Text); s.desc = q2Desc; }
          else if (d === QD) { s.kind = qKind; s.desc = qDesc; if (!hasQuality) s.desc = 'Lari santai: ' + E + (qKind === 'Easy + strides' ? '. ' + qDesc : '.'); }
          else { s.kind = d === 5 ? 'Easy pendek' : 'Easy run'; s.desc = 'Lari santai: ' + E + '. Harus bisa bicara dalam kalimat penuh.'; }
          if (level === 'beginner' && w <= 4 && baseKm < 10 && !isQual(s.kind)) s.desc += ' Gunakan run-walk (mis. 4 menit lari / 1 menit jalan) bila perlu.';
          s.km = km;
        });
        const ls = sessions[LD]; ls.kind = 'Long run'; ls.km = r05(longKm); ls.desc = lDesc;
        if (cls === 'Ultra' && !cut && !isTaper && (phase === 'Build' || phase === 'Peak') && D >= 4 && RUN.includes(5)) {
          const b = sessions[5]; b.kind = 'Long run hari-1 (back-to-back)'; b.km = b2bKm;
          b.desc = 'Lari santai panjang sehari sebelum long run, melatih kaki lelah. Pace sangat nyaman (' + E + '), jalan di tanjakan, latih makan-minum.';
          ls.desc += ' Dijalankan setelah lari panjang kemarin: mulai pelan.';
        }
      }
      // sesi kekuatan / mobilitas di hari istirahat
      const free = [2, 4].filter(d => !RUN.includes(d));
      if (isRaceWeek) { /* tidak ada kekuatan di minggu lomba */ }
      else if (isTaper) { const d = free[0]; if (d !== undefined) { sessions[d].kind = 'Mobilitas'; sessions[d].desc = 'Mobilitas & peregangan ringan 15 menit. Tidak ada latihan kekuatan berat di masa taper.'; } }
      else free.slice(0, D <= 3 ? 2 : 1).forEach((d, k) => { sessions[d].kind = 'Kekuatan'; sessions[d].desc = STRENGTH[(w + k) % 3]; });
      plan.push({ week: w, phase, recovery: phase === 'Pemulihan', tip: tipFor(phase, w), sessions });
    }

    if (cls === 'Marathon' && distKm >= 40 && longPeak < 24) notes.push(`PERHATIAN: dengan titik awal ini long run terpanjang hanya ±${Math.round(longPeak)} km, belum cukup untuk marathon penuh (ideal 28–32 km). Saran: mulai dari Half Marathon dulu, atau jadwalkan marathon 6–12 bulan lagi. Program tetap bisa dipakai sebagai fondasi.`);
    if (cls === 'Half Marathon' && distKm >= 20 && longPeak < 15) notes.push(`PERHATIAN: long run terpanjang hanya ±${Math.round(longPeak)} km; idealnya ≥16–18 km untuk half marathon. Pertimbangkan durasi lebih panjang atau mulai dari 10K.`);
    if (usedLadder) notes.push('Sesi interval mengikuti tangga progresif (mis. 400×8 → 400×10, 600×6 → 600×8, 800×5 → 800×6, 1000×4 → 1000×5). Lakukan di lintasan/jalan datar, jaga pace tiap repetisi tetap sama, dan turunkan jumlah repetisi bila nyeri atau sangat lelah.');
    // tanggal (mulai Senin)
    const start0 = nextMonday(o.start || today);
    if (start0 !== (o.start || today)) notes.push(`Program dimulai Senin ${start0} agar hari mingguan cocok.`);
    plan.forEach((wk, wi) => { wk.sessions.forEach((s, i) => { s.date = addDays(start0, wi * 7 + i); }); wk.weekly = wk.sessions.reduce((a, s) => a + s.km, 0); });

    const maxVol = Math.max(...plan.map(w => w.weekly));
    return {
      weeks: W, start: start0, target: label, kind: 'race', level, baseline: baseKm || start, created: today,
      daysPerWeek: D, goalSec: goalSec || null, vdot: vdot ? Math.round(vdot * 10) / 10 : null,
      paces: P ? { easy: fmtPace(P.easyFast) + '–' + fmtPace(P.easySlow), tempo: fmtPace(P.T), interval: fmtPace(P.I), race: fmtPace(P.M) } : null,
      raceDate: addDays(start0, (W - 1) * 7 + 6), peakWeekly: Math.round(maxVol), longestRun: Math.round(longPeak),
      notes, feasibility: feas,
      disclaimer: 'Dirancang dari prinsip pelatihan baku (VDOT, progresi bertahap ±10–12%/minggu, minggu pemulihan, taper). Bukan pengganti pelatih bersertifikat atau saran medis. Hentikan lari bila ada nyeri.',
      plan
    };
  }


  /* ---------- Program pemula dari nol (jalan-lari bertahap, berbasis waktu) ---------- */
  function buildStarter(o) {
    const today = o.today || iso(new Date()), start0 = nextMonday(o.start || today);
    const STEPS = [[1, 2, 8], [2, 2, 6], [3, 2, 5], [4, 2, 5], [5, 2, 4], [8, 2, 3], [10, 1, 3], [15, 1, 2], [25, 0, 1], [30, 0, 1], [35, 0, 1], [40, 0, 1]];
    const notes = ['Program 12 minggu untuk yang belum terbiasa lari: jalan-lari bertahap hingga bisa lari 40 menit nonstop (sekitar 4–5 km).',
      'Jika suatu minggu terasa terlalu berat, ULANGI minggu itu. Itu normal dan justru aman.',
      'Lari pelan: kamu harus bisa bicara pendek-pendek. Pakai sepatu lari yang nyaman.',
      'Jika punya kondisi jantung, asma, nyeri sendi, atau sudah lama tidak berolahraga, periksa ke dokter dulu.'];
    const plan = []; let longest = 0;
    STEPS.forEach(([run, walk, reps], i) => {
      const w = i + 1, cont = walk === 0;
      const runMin = run * reps, walkMin = walk * Math.max(0, reps - 1), tot = 10 + runMin + walkMin;
      const km = r05(runMin / 8.5 + (walkMin + 10) / 12);
      longest = Math.max(longest, km);
      const main = cont ? `Lari pelan ${run} menit nonstop (boleh jalan sebentar bila perlu).` : `${reps}× (lari ${run} menit / jalan ${walk} menit).`;
      const desc = `Jalan cepat 5 menit → ${main} → jalan pendinginan 5 menit. Total ±${tot} menit. Lari pelan (RPE 3–4).`;
      const sessions = DAYS.map(d => ({ day: d, kind: 'Istirahat', desc: 'Istirahat. Tidur cukup; jalan santai ringan boleh.', km: 0, date: null, done: false }));
      [1, 3, 5].forEach(d => { sessions[d].kind = cont ? 'Lari pelan' : 'Jalan-lari'; sessions[d].desc = desc; sessions[d].km = km; });
      sessions[2].kind = 'Kekuatan'; sessions[2].desc = 'Kekuatan ringan 15 menit: squat 2×10, glute bridge 2×12, plank 2×30 dtk, calf raise 2×12.';
      sessions[6].kind = 'Jalan santai'; sessions[6].desc = 'Opsional: jalan santai 30–40 menit.';
      if (w === 12) { sessions[5].kind = '★ TES AKHIR'; sessions[5].desc = 'Lari pelan 40 menit nonstop atau 5 km sesuai kondisi. Selamat, kamu sudah menjadi pelari!'; }
      plan.push({ week: w, phase: w <= 4 ? 'Dasar' : w <= 8 ? 'Naik bertahap' : 'Nonstop', recovery: false, tip: w % 3 === 0 ? 'Ulangi minggu ini bila terasa berat. Konsistensi lebih penting daripada cepat.' : 'Mulai pelan. Napas dan langkah harus nyaman, bukan ngos-ngosan.', sessions });
    });
    plan.forEach((wk, wi) => { wk.sessions.forEach((s, i) => { s.date = addDays(start0, wi * 7 + i); }); wk.weekly = wk.sessions.reduce((a, s) => a + s.km, 0); });
    return { weeks: 12, start: start0, target: 'Pemula dari nol → lari nonstop', kind: 'starter', level: 'beginner', baseline: 0, created: today, daysPerWeek: 3, goalSec: null, vdot: null, paces: null,
      raceDate: addDays(start0, 11 * 7 + 5), peakWeekly: Math.round(Math.max(...plan.map(w => w.weekly))), longestRun: Math.round(longest), notes, feasibility: null,
      disclaimer: 'Dirancang dari prinsip jalan-lari bertahap yang umum. Bukan pengganti pelatih atau saran medis. Hentikan bila ada nyeri dada, pusing, atau sesak.', plan };
  }

  /* ---------- Program kebugaran umum / menurunkan berat badan (berbasis waktu) ---------- */
  function buildFitness(o) {
    const today = o.today || iso(new Date()), start0 = nextMonday(o.start || today);
    const W = Math.max(8, Math.min(16, Number(o.weeks) || 12)), D = Math.max(3, Math.min(5, Number(o.days) || 4));
    const baseKm = Math.max(0, Number(o.baseKm) || 0), lowBase = baseKm < 8;
    const notes = ['Program kebugaran: lari/jalan ringan berbasis waktu, variasi, dan kekuatan. Tujuan: stamina, kesehatan, dan komposisi tubuh lebih baik.',
      'Penurunan berat badan terutama dipengaruhi pola makan, tidur, dan konsistensi jangka panjang. Aplikasi ini tidak menetapkan target kalori atau berat; konsultasikan ke dokter/ahli gizi untuk itu.',
      'Jika ada kondisi medis (jantung, diabetes, hipertensi, nyeri sendi) atau berat badan turun drastis tanpa sebab, periksa ke dokter.'];
    if (lowBase) notes.push('Karena basis lari rendah, minggu-minggu awal memakai selang-seling jalan-lari.');
    const RUN = { 3: [1, 3, 6], 4: [1, 3, 5, 6], 5: [0, 1, 3, 5, 6] }[D];
    const plan = []; let longest = 0;
    for (let w = 1; w <= W; w++) {
      const cut = w % 4 === 0 && w < W, f = cut ? 0.8 : 1;
      const easyMin = Math.round(Math.min(45, 20 + 2.5 * (w - 1)) * f / 5) * 5;
      const longMin = Math.round(Math.min(60, 30 + 3 * (w - 1)) * f / 5) * 5;
      const sessions = DAYS.map(d => ({ day: d, kind: 'Istirahat', desc: 'Istirahat aktif: jalan santai, tidur cukup.', km: 0, date: null, done: false }));
      const rw = lowBase && w <= 4 ? ' Pakai jalan-lari (mis. lari 2 menit / jalan 1 menit).' : '';
      RUN.forEach(d => {
        const s = sessions[d];
        if (d === 6) { s.kind = 'Lari/jalan panjang'; s.desc = `Santai ${longMin} menit, nikmati. RPE 3–4, bisa bicara.${rw}`; s.km = r05(longMin / 8); }
        else if (d === 3 && w >= 3 && !cut) { s.kind = 'Variasi'; const v = ['Tempo ringan: 8 menit di usaha nyaman-keras (RPE 6) di tengah easy', 'Hill: 6×30 detik tanjakan landai, jalan turun santai', 'Strides: 6×20 detik cepat terkontrol setelah easy']; s.desc = `Easy 10 menit → ${v[w % 3]} → easy sampai total ±${easyMin} menit. Pemanasan & pendinginan jalan.`; s.km = r05(easyMin / 8); }
        else { s.kind = d === 5 ? 'Easy pendek' : 'Easy'; const m = d === 5 ? Math.max(20, easyMin - 10) : easyMin; s.desc = `Lari/jalan santai ±${m} menit (RPE 3–4).${rw}`; s.km = r05(m / 8); }
        longest = Math.max(longest, s.km);
      });
      const free = [2, 4].filter(d => !RUN.includes(d));
      free.slice(0, 2).forEach((d, k) => { sessions[d].kind = 'Kekuatan'; sessions[d].desc = STRENGTH[(w + k) % 3]; });
      plan.push({ week: w, phase: cut ? 'Pemulihan' : w <= 4 ? 'Dasar' : 'Bangun', recovery: cut, tip: cut ? 'Minggu ringan: biarkan tubuh pulih.' : 'Tambahan: 7.000–10.000 langkah/hari bila memungkinkan. Tidur 7–9 jam.', sessions });
    }
    plan.forEach((wk, wi) => { wk.sessions.forEach((s, i) => { s.date = addDays(start0, wi * 7 + i); }); wk.weekly = wk.sessions.reduce((a, s) => a + s.km, 0); });
    return { weeks: W, start: start0, target: 'Kebugaran umum', kind: 'fitness', level: 'beginner', baseline: baseKm, created: today, daysPerWeek: D, goalSec: null, vdot: null, paces: null,
      raceDate: null, peakWeekly: Math.round(Math.max(...plan.map(w => w.weekly))), longestRun: Math.round(longest), notes, feasibility: null,
      disclaimer: 'Saran umum kebugaran, bukan saran medis atau gizi. Hentikan bila ada nyeri dada, pusing, atau sesak.', plan };
  }

  /* ---------- Adaptif: auto-centang + penyesuaian dari data lari ---------- */
  function autoMark(pl, runs, today) {
    let n = 0;
    (pl.plan || []).forEach(w => w.sessions.forEach(s => {
      if (s.km > 0 && s.date && s.date <= today && !s.done && (runs || []).some(r => r.date === s.date)) { s.done = true; n++; }
    }));
    return n;
  }

  function adapt(pl, runs, today) {
    const marked = autoMark(pl, runs, today);
    const weeks = pl.plan || [];
    if (!weeks.length) return { changed: false, marked, message: 'Belum ada program.' };
    if (today < weeks[0].sessions[0].date) return { changed: false, marked, message: `Program belum dimulai (mulai ${weeks[0].sessions[0].date}). Belum ada yang perlu disesuaikan.` };
    let cur = weeks.findIndex(w => w.sessions[0].date <= today && today <= w.sessions[6].date);
    if (cur < 0) return { changed: false, marked, message: 'Program sudah selesai. Buat program baru dengan target berikutnya.' };
    if (cur === 0) return { changed: false, marked, message: `Ini minggu pertama program; belum ada data minggu lalu. ${marked ? marked + ' sesi ditandai selesai dari lari yang tercatat.' : ''}`.trim() };
    const pw = weeks[cur - 1], from = pw.sessions[0].date, to = pw.sessions[6].date;
    const wr = (runs || []).filter(r => r.date >= from && r.date <= to);
    const planned = pw.sessions.reduce((a, s) => a + (s.km || 0), 0), actual = wr.reduce((a, r) => a + (Number(r.distance) || 0), 0);
    const ratio = planned > 0 ? actual / planned : 1;
    const rp = wr.filter(r => r.rpe), rpe = rp.length ? rp.reduce((a, r) => a + Number(r.rpe), 0) / rp.length : null;
    const pain = wr.some(r => r.legs === 'pain');
    let f = 1, why = '';
    if (pain) { f = 0.75; why = 'ada nyeri tercatat'; }
    else if (ratio < 0.6) { f = 0.9; why = 'hanya ±' + Math.round(ratio * 100) + '% dari rencana terlaksana'; }
    else if (rpe !== null && rpe >= 8 && ratio >= 0.8) { f = 0.92; why = 'usaha (RPE ' + rpe.toFixed(1) + ') terlalu tinggi'; }
    const head = `Minggu ${pw.week}: ${actual.toFixed(1)} dari ${planned.toFixed(1)} km (${Math.round(ratio * 100)}%)${rpe !== null ? ', RPE rata-rata ' + rpe.toFixed(1) : ''}.`;
    if (f === 1) return { changed: false, marked, ratio, rpe, message: `${head} Sesuai jalur, program tidak diubah.${ratio > 1.15 ? ' Kamu berlari lebih banyak dari rencana; tahan agar tidak melonjak.' : ''}` };
    if (pl.kind === 'starter') return { changed: false, marked, ratio, rpe, message: `${head} Karena ${why}, ulangi minggu ${pw.week} sebelum lanjut. Itu aman dan normal.${pain ? ' Jika nyeri menetap, periksakan ke tenaga kesehatan.' : ''}` };
    let touched = 0;
    for (let i = cur; i <= Math.min(cur + 1, weeks.length - 1); i++) {
      const w = weeks[i]; if (w.phase === 'Lomba') continue;
      w.sessions.forEach(s => { if (s.km > 0 && !/HARI LOMBA|TES AKHIR/.test(s.kind) && !s.done) { s.km = Math.max(2, r05(s.km * f)); } });
      w.weekly = w.sessions.reduce((a, s) => a + s.km, 0); w.tip = 'Disesuaikan otomatis (' + why + '). ' + (w.tip || ''); touched++;
    }
    (pl.adaptLog = pl.adaptLog || []).push({ date: today, factor: f, reason: why });
    return { changed: true, factor: f, marked, ratio, rpe, message: `${head} Karena ${why}, jarak minggu ini dan minggu depan diturunkan ±${Math.round((1 - f) * 100)}% (${touched} minggu).${pain ? ' Jika nyeri menetap, periksakan ke tenaga kesehatan dan jangan memaksa sesi keras.' : ''}` };
  }

  window.PlanEngine = { build, buildStarter, buildFitness, adapt, autoMark, classify, parseGoalTime, inferLevel, bestVdot, vdotFrom, timeForVdot, fmtTime, fmtPace, DIST, SUPPORTED };
})();
