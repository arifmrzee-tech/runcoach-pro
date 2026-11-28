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
