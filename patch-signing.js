// Dijalankan oleh GitHub Actions setelah "npx cap add android".
// Menambahkan penandatanganan release (keystore tetap) dan versionCode yang naik tiap build.
const fs = require('fs');
const f = 'android/app/build.gradle';
let g = fs.readFileSync(f, 'utf8');
if (!/signingConfigs/.test(g)) {
  g = g.replace(/buildTypes\s*\{/, `signingConfigs {
        release {
            storeFile file(System.getenv("KEYSTORE_PATH") ?: "release.jks")
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
    buildTypes {`);
  g = g.replace(/release\s*\{(\s*)minifyEnabled/, 'release {$1signingConfig signingConfigs.release$1minifyEnabled');
}
const vc = process.env.VERSION_CODE || '1';
g = g.replace(/versionCode\s+\d+/, 'versionCode ' + vc).replace(/versionName\s+"[^"]*"/, 'versionName "1.' + vc + '"');
if (!/signingConfig signingConfigs\.release/.test(g)) { console.error('GAGAL: blok release tidak ditemukan di build.gradle'); process.exit(1); }
fs.writeFileSync(f, g);
console.log('build.gradle dipatch: versionCode', vc);
