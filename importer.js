/* RUNCOACH PRO — Impor aktivitas dari file GPX / TCX / FIT (jalan di perangkat, tanpa internet)
 * Hampir semua jam/aplikasi (Garmin, COROS, Huawei, Haylou, Strava, dll.) bisa mengekspor salah satu format ini.
 */
(function () {
  const pad = (n) => String(n).padStart(2, '0');
  const localISO = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const rad = (x) => x * Math.PI / 180;
  function hav(a, b) {
    const R = 6371000, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : null; };

  /* ---------- GPX ---------- */
  function parseGPX(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('File GPX rusak');
    const typeEl = doc.getElementsByTagName('type')[0];
    const type = typeEl ? typeEl.textContent.toLowerCase() : '';
    if (type && !/run|lari|jog|trail|9|treadmill/.test(type)) throw new Error('Bukan aktivitas lari (' + type + ')');
    const pts = [];
    Array.from(doc.getElementsByTagName('trkpt')).forEach(p => {
      const t = p.getElementsByTagName('time')[0];
      const lat = num(p.getAttribute('lat')), lon = num(p.getAttribute('lon'));
      if (!t || lat === null || lon === null) return;
      let hr = null;
      Array.from(p.getElementsByTagName('*')).forEach(e => { if (/(^|:)hr$/i.test(e.nodeName)) hr = num(e.textContent); });
      pts.push({ lat, lon, ms: Date.parse(t.textContent), hr });
    });
    if (pts.length < 2) throw new Error('GPX tidak punya titik waktu/lokasi');
    let dist = 0, moving = 0, hrSum = 0, hrN = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = hav(pts[i - 1], pts[i]), dt = (pts[i].ms - pts[i - 1].ms) / 1000;
      if (dt > 0 && dt <= 30 && d / dt < 12) { dist += d; moving += dt; }
      if (pts[i].hr) { hrSum += pts[i].hr; hrN++; }
    }
    return { date: localISO(pts[0].ms), distance: dist / 1000, duration: moving / 60, heartRate: hrN ? Math.round(hrSum / hrN) : null };
  }

  /* ---------- TCX ---------- */
  function parseTCX(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('File TCX rusak');
    const act = doc.getElementsByTagName('Activity')[0];
    if (!act) throw new Error('TCX tanpa Activity');
    const sport = (act.getAttribute('Sport') || '').toLowerCase();
    if (sport && !/running|other/.test(sport)) throw new Error('Bukan aktivitas lari (' + sport + ')');
    let dist = 0, sec = 0, hrW = 0, hrT = 0, first = null;
    Array.from(act.getElementsByTagName('Lap')).forEach(l => {
      const g = (n) => { const e = l.getElementsByTagName(n)[0]; return e ? num(e.textContent) : null; };
      const d = g('DistanceMeters'), t = g('TotalTimeSeconds');
      if (!first) first = l.getAttribute('StartTime');
      if (d) dist += d; if (t) sec += t;
      const avg = l.getElementsByTagName('AverageHeartRateBpm')[0];
      const v = avg ? num((avg.getElementsByTagName('Value')[0] || {}).textContent) : null;
      if (v && t) { hrW += v * t; hrT += t; }
    });
    if (!dist || !sec) throw new Error('TCX tanpa jarak/waktu');
    const idEl = act.getElementsByTagName('Id')[0];
    const start = Date.parse(first || (idEl && idEl.textContent));
    return { date: localISO(isFinite(start) ? start : Date.now()), distance: dist / 1000, duration: sec / 60, heartRate: hrT ? Math.round(hrW / hrT) : null };
  }

  /* ---------- FIT (decoder minimal: pesan Session) ---------- */
  function parseFIT(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    if (buf.byteLength < 14) throw new Error('File FIT terlalu kecil');
    const hs = dv.getUint8(0);
    if (String.fromCharCode(u8[8], u8[9], u8[10], u8[11]) !== '.FIT') throw new Error('Bukan file FIT');
    const dataSize = dv.getUint32(4, true), end = Math.min(buf.byteLength, hs + dataSize);
    const defs = {}; let p = hs; const sessions = [];
    const rd = (off, size, le, signed) => {
      if (size === 1) return signed ? dv.getInt8(off) : dv.getUint8(off);
      if (size === 2) return signed ? dv.getInt16(off, le) : dv.getUint16(off, le);
      if (size === 4) return signed ? dv.getInt32(off, le) : dv.getUint32(off, le);
      return null;
    };
    while (p < end) {
      const h = dv.getUint8(p++);
      if (h & 0x80) { // compressed timestamp header -> data message
        const lt = (h >> 5) & 3, d = defs[lt]; if (!d) break;
        p += d.total; continue;
      }
      const lt = h & 0x0F;
      if (h & 0x40) { // definition
        const hasDev = !!(h & 0x20);
        p++; const arch = dv.getUint8(p++); const le = arch === 0;
        const gnum = dv.getUint16(p, le); p += 2;
        const nf = dv.getUint8(p++); const fields = []; let total = 0;
        for (let i = 0; i < nf; i++) { fields.push({ num: dv.getUint8(p), size: dv.getUint8(p + 1), type: dv.getUint8(p + 2) }); total += dv.getUint8(p + 1); p += 3; }
        if (hasDev) { const nd = dv.getUint8(p++); for (let i = 0; i < nd; i++) { total += dv.getUint8(p + 1); p += 3; } }
        defs[lt] = { gnum, le, fields, total };
      } else {
        const d = defs[lt]; if (!d) break;
        if (d.gnum === 18) { // session
          const s = {}; let o = p;
          d.fields.forEach(f => {
            if (f.size === 1 || f.size === 2 || f.size === 4) {
              const v = rd(o, f.size, d.le, false);
              const inv = f.size === 1 ? 0xFF : f.size === 2 ? 0xFFFF : 0xFFFFFFFF;
              if (v !== inv) s[f.num] = v;
            }
            o += f.size;
          });
          sessions.push(s);
        }
        p += d.total;
      }
    }
    const runs = sessions.filter(s => s[5] === 1 || s[5] === undefined || s[5] === 0);
    if (!sessions.length) throw new Error('FIT tanpa data sesi');
    if (!runs.length) throw new Error('Bukan aktivitas lari');
    let dist = 0, sec = 0, hrW = 0, hrT = 0, start = null;
    runs.forEach(s => {
      const dm = s[9] != null ? s[9] / 100 : 0, t = (s[8] != null ? s[8] : s[7]) / 1000 || 0;
      dist += dm; sec += t; if (s[16] && t) { hrW += s[16] * t; hrT += t; }
      if (start === null && s[2] != null) start = s[2];
    });
    if (!dist || !sec) throw new Error('FIT tanpa jarak/waktu');
    const ms = (start + 631065600) * 1000;
    return { date: localISO(ms), distance: dist / 1000, duration: sec / 60, heartRate: hrT ? Math.round(hrW / hrT) : null };
  }

  /* ---------- API ---------- */
  async function parseFile(file) {
    const name = file.name || 'file', ext = name.split('.').pop().toLowerCase();
    let r;
    if (ext === 'fit') r = parseFIT(await file.arrayBuffer());
    else if (ext === 'gpx') r = parseGPX(await file.text());
    else if (ext === 'tcx') r = parseTCX(await file.text());
    else throw new Error('Format tidak didukung (pakai GPX, TCX, atau FIT)');
    if (!(r.distance >= 0.2) || !(r.duration >= 1)) throw new Error('Jarak/durasi terlalu kecil');
    const pace = r.duration / r.distance;
    if (pace < 2 || pace > 20) throw new Error('Pace tidak wajar (' + pace.toFixed(1) + ' menit/km); mungkin bukan lari');
    r.distance = Math.round(r.distance * 100) / 100; r.duration = Math.round(r.duration * 10) / 10;
    r.name = name; return r;
  }

  function toRun(r) {
    return {
      id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)),
      date: r.date, type: r.distance >= 15 ? 'Long Run' : 'Easy Run', distance: r.distance, duration: r.duration,
      heartRate: r.heartRate || null, rpe: null, sleep: null, legs: 'good', notes: 'Impor: ' + r.name
    };
  }
  const isDup = (runs, r) => runs.some(x => x.date === r.date && Math.abs(Number(x.distance) - r.distance) < 0.05 && Math.abs(Number(x.duration) - r.duration) < 0.5);

  async function importFiles(files, existing) {
    const added = [], skipped = [], errors = [];
    for (const f of files) {
      try {
        const r = await parseFile(f);
        if (isDup(existing.concat(added), r)) { skipped.push(f.name); continue; }
        added.push(toRun(r));
      } catch (e) { errors.push(f.name + ': ' + (e && e.message ? e.message : 'gagal dibaca')); }
    }
    return { added, skipped, errors };
  }

  window.RunImport = { importFiles, parseFile, parseGPX, parseTCX, parseFIT };
})();
