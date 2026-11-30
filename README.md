# RUNCOACH PRO — Android-first MVP

This is a working mobile-first installable web app (PWA) prototype with selectable goals from middle-distance events through ultra marathon. It can be added to an Android home screen from a secure HTTPS host. It is not yet a compiled APK.

## Included in this MVP
- Manual run logging: date, type, distance, duration, average HR, RPE, sleep, leg status, notes.
- Local dashboard: weekly mileage, number of runs, average pace, weekly goal progress.
- Activity history and CSV export.
- Local coach insights with conservative rules for reported pain, fatigue, low sleep, high RPE, and multiple hard sessions.
- Local profile settings with goals for 800 m, 1500 m, 3000 m, 5K, 10K, half marathon, marathon, ultra marathon, custom distance, and general fitness.
- PWA manifest and service worker for offline app shell.

## Important current limitations
- Data is stored only in the browser's local storage on this device. Clearing browser/app data may erase it. CSV export is provided for backup.
- Strava is shown as a planned integration, not connected. A real integration needs a Strava developer app, OAuth authorization, redirect URI, token storage and refresh on a backend.
- AI coach: chat built-in and FREE (offline rules engine, `ai.js`). Optional Gemini mode uses the user's own free Google AI Studio key, stored only on the device; falls back to offline automatically. The selected race distance is a profile setting in this prototype; individualized periodized training plans for each distance are a future feature and are not yet generated automatically.
- No GPS recording, smartwatch sync, cloud account, or push notifications yet.

## Run locally
Serve this folder over HTTPS or localhost. For example:

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080` in a browser. For Android installation, deploy the folder to an HTTPS host and open it in Chrome, then choose **Add to Home screen / Install app**.

## Roadmap to a native Android APK
1. Wrap the PWA using Capacitor or implement native Kotlin screens.
2. Add a secure backend (authentication, database, Strava OAuth, AI coach endpoint).
3. Add privacy consent, data deletion, export and backup controls.
4. Configure Android package ID, app icon, signing key and release build in Android Studio.

A native signed APK cannot be produced in this workspace because the Android SDK/Gradle build toolchain is not installed.


## Mode Coach gratis offline
Evaluasi dan saran Coach Intelligence dihitung secara lokal di browser dari profil dan catatan latihan. Tidak memerlukan API key, kartu kredit, langganan, atau koneksi AI eksternal. Ini adalah analisis berbasis aturan, bukan AI generatif, dan tidak menjamin layanan pihak ketiga gratis selamanya. Strava belum terhubung.


## Training Plan Generator (local)
The app now generates a conservative 8-, 10-, or 12-week outline using recent 28-day training volume when available, selected goal and a chosen level. It provides five scheduled running days and two rest days per week; checkboxes are saved locally. This is a basic rules-based template, not generative AI, medical assessment, or individualized professional coaching. The mileage progression is intentionally conservative. Marathon and ultra goals need separate assessment and qualified coaching, particularly for younger athletes.


## AI Coach gratis (v1.1)
- Tab **AI Coach → Tanya coach**: chat dengan tombol cepat. Default **Offline** (tanpa internet, tanpa API key, tanpa biaya).
- Opsional **Gemini gratis**: Profil → AI Coach → pilih Gemini, tempel API key dari aistudio.google.com. Kuota/model gratis ditentukan Google dan bisa berubah; bila gagal, otomatis pakai Offline. Ubah nama model di kolom "Model Gemini" jika Google mengganti model.
- Jangan membagikan APK/file yang sudah berisi key orang lain; key diketik pengguna sendiri di aplikasi.

## Membuat APK (gratis, tanpa Android Studio)
1. Buat repo GitHub, unggah semua isi folder ini (termasuk `.github`).
2. Tab **Actions → Build APK → Run workflow**.
3. Unduh `runcoach-pro-debug-apk` dari hasil workflow, ekstrak, instal `app-debug.apk` di Android (izinkan sumber tidak dikenal).

Atau lokal: `npm install && npm run android:add && npm run apk:debug` (perlu Node 20, JDK 17, Android SDK).

## Program otomatis dari chat (v1.2)
Tulis di tab **AI Coach**, misalnya: "aku mau marathon, masih virgin", "5K sub 20 dalam 8 minggu, aku lari 25 km per minggu", "10K sub 40, PB 10k 42:30", "ubah jadi 5 hari". Coach membaca jarak, level, target waktu, jumlah minggu, hari lari/minggu, volume saat ini, dan usia, lalu menyimpan program lengkap di tab **Program**.
- Mesin: `plan.js` — pace dari VDOT (Daniels), fase Base→Build→Peak→Taper→Lomba, minggu pemulihan tiap 4 minggu, maksimal 2 sesi keras/minggu, cek kelayakan target terhadap Time Trial tercatat.
- Batas keamanan: ultra tidak dibuatkan program; usia <18 tidak dibuatkan program half/marathon; peringatan jika basis lari belum cukup untuk marathon.
- Ini berbasis aturan dari prinsip pelatihan baku, BUKAN program yang disahkan pelatih bersertifikat.

## Impor riwayat (v1.3)
Tab Riwayat → "Impor dari file (GPX / TCX / FIT)". Berjalan offline di HP. Duplikat dilewati, aktivitas non-lari ditolak. Parser FIT hanya diuji dengan file sintetis; jika ada file FIT asli yang gagal, laporkan.

## Coach percakapan (v1.3)
Offline: tanda bahaya (nyeri dada, sesak, pingsan → hubungi layanan darurat), intake bertahap untuk nyeri/capek/tidak enak badan, dan "analisis mendalam" (rasio beban, porsi sesi keras, efisiensi pace-HR, tidur vs RPE). Mode online (Gemini) opsional untuk obrolan bebas.

## APK bertanda tangan tetap (supaya bisa di-update tanpa hapus data)
1. GitHub repo → Settings → Secrets and variables → Actions → New repository secret. Buat 4 secret: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` (nilai dari file rahasia, JANGAN diunggah ke repo).
2. Workflow `build-apk.yml` + `patch-signing.js` membuat `app-release.apk` bertanda tangan tetap dengan versionCode naik tiap build. Tanpa secret, workflow membuat APK debug (tidak bisa di-update di atas versi lama).
3. Simpan cadangan keystore. Jika hilang, pengguna harus uninstall dulu sebelum memasang versi baru.

## Program lebih lengkap (v1.4)
- Jarak bebas: 3K, 8K, 10,5K, 15K, 30K, 800/1500/3000 m, selain 5K/10K/half/marathon. Target waktu apa pun (mis. 5K sub 35 atau sub 25) → pace dari VDOT; pelari lambat dapat catatan run-walk.
- "Pemula dari nol": 12 minggu jalan-lari bertahap menuju lari nonstop 40 menit. "Kebugaran/turun berat badan": program berbasis waktu + kekuatan (tanpa target kalori).
- Lebih kaya: hill repeats, progression run, sesi kekuatan (A/B/C) dan mobilitas saat taper, tips mingguan, nutrisi long run, catatan cuaca panas.
- Adaptif: sesi otomatis tercentang dari lari tercatat; "Sesuaikan program dari latihanku" (atau ketik "sesuaikan program") menurunkan beban jika ada nyeri, kepatuhan <60%, atau RPE terlalu tinggi.
- Tetap: ultra tidak dibuatkan; usia <18 tidak dibuatkan half/marathon; bukan program yang disahkan pelatih bersertifikat.

## v1.5.0
- Perbaikan mesin: back-to-back ultra tidak lagi menggelembungkan volume mingguan; half marathon pemula basis rendah otomatis 20 minggu dengan long run lebih tinggi.
- Parser target waktu: terima "45", "25 min", "1h45", "1.45", "sub 1 jam"; batas pace lebih ketat (≤12:00/km, ≤15:00/km untuk half+), target setara elite ditolak.
- Chat: kenali "hm/fm", "100 mil", kalimat pendek seperti "50k" atau "5k 28 menit"; usia <18 selalu dicek.
- Label versi di bagian bawah aplikasi (cek bahwa semua file terunggah).

## v1.5.1
- Sesi interval progresif untuk level menengah/lanjutan: tangga 400×8→10, 600×6→10, 800×5→6, 1000×4→5, 1200×4 (5K), dan 800/1000/1200/1600 (10K). Pace + waktu per repetisi dihitung dari VDOT; jumlah repetisi otomatis dikurangi bila volume mingguan belum cukup (total cepat ≤15% volume, maks 4,8 km menengah / 6,4 km lanjutan).

## v1.6.0
- Program: level menengah/lanjutan (≥4 hari/minggu) mendapat 2 sesi kualitas di fase Build/Peak: Selasa tempo/threshold (tangga 3×5 → 30 menit) dan Kamis interval (tangga 400–1600 m), ditambah long run Minggu. Fartlek dihapus. Tidak pernah ada sesi keras beruntun.
- UI baru: tema terang/gelap otomatis, tab bawah dengan ikon, kartu ringkasan program (target, pace, progres), minggu bisa dilipat dengan bar komposisi, kartu hari berwarna per jenis sesi (interval/tempo/long/easy/kekuatan/lomba), hari ini disorot; header hanya di Beranda; chat di bagian atas tab Coach.

## v1.6.1
- Fase Base level menengah/lanjutan (≥4 hari/minggu, mulai minggu ke-2) kini juga punya 2 sesi kualitas: Selasa tempo ringan, Kamis hill repeats.

## v1.6.2
- Dukungan iPhone sebagai web-app (PWA): ikon apple-touch-icon + meta iOS. Hosting gratis lewat GitHub Pages (Settings → Pages → Deploy from branch → main / root), lalu di Safari: Bagikan → Tambah ke Layar Utama.

## v1.6.3
- Label versi dipindah ke header (sebelumnya tertutup tab bawah).
