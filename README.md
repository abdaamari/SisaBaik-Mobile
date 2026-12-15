# SisaBaik Mobile

Aplikasi mobile SisaBaik (Expo + TypeScript + Expo Router) untuk tiga role: penyedia makanan, mitra penyalur, dan admin.

## Login dan navigasi role

- Saat belum login, aplikasi membuka landing page; tombol **Masuk** menuju halaman login.
- Login email/password memakai Supabase Auth yang sama dengan web.
- Sesi disimpan di `expo-secure-store`, jadi tetap masuk setelah aplikasi ditutup.
- Setelah login, pengguna diarahkan ke tab sesuai role di `profiles.role`.
- Setiap grup route (`provider`, `partner`, `admin`) dijaga `RoleGuard`; role lain diarahkan kembali ke berandanya.

## Variabel lingkungan

Salin `.env.example` menjadi `.env`, lalu isi URL dan anon key project Supabase:

```sh
cp .env.example .env
```

`EXPO_PUBLIC_*` ikut terbundel ke aplikasi, jadi hanya boleh berisi nilai publik (URL dan anon key).

## Menjalankan di iOS Simulator (Mac)

1. Selesaikan instalasi Xcode dari App Store.
2. Buka Xcode, selesaikan first-launch setup dan instal runtime iOS melalui Settings → Components (atau Platforms, tergantung versi).
3. Di Xcode → Settings → Locations, pilih Xcode pada **Command Line Tools**.
4. Jalankan dari folder project:

   ```sh
   npm install
   npm run ios
   ```

Expo akan memasang development build SisaBaik di simulator dan menjalankan Metro. Simulator tidak memerlukan akun Apple Developer berbayar. Setelah instalasi pertama, gunakan `npx expo start --dev-client` untuk mengedit JavaScript/TypeScript dengan Fast Refresh.

Jika simulator belum terdeteksi:

```sh
xcode-select -p
xcrun simctl list devices available
```

Developer directory seharusnya mengarah ke `/Applications/Xcode.app/Contents/Developer`, bukan `/Library/Developer/CommandLineTools`.

## Build untuk perangkat

Project Expo `@abdaamariis-team/sisabaik` memakai `id.sisabaik.mobile` di Android dan iOS. Ketiga environment EAS saat ini mengakses **database produksi yang sama**.

```sh
# APK mandiri, bisa dibuka tanpa laptop
npx eas-cli@latest build -p android --profile preview

# APK untuk pengembangan, hubungkan ke Metro di Wi-Fi yang sama
npx eas-cli@latest build -p android --profile development
npx expo start --dev-client

# iPhone fisik: daftarkan perangkat dengan akun Apple Developer
npx eas-cli@latest device:create
npx eas-cli@latest build -p ios --profile development
```

Unduh build dari [Expo](https://expo.dev/accounts/abdaamariis-team/projects/sisabaik/builds). Untuk notifikasi perangkat dan peta Android, ikuti [konfigurasi Firebase, APNs, dan Maps](docs/feature-parity.md#device-push-setup) sebelum build ulang.

## Pemeriksaan

```sh
npm run lint
npm run typecheck
npx expo install --check
npx expo-doctor
```

Route berada di `src/app`. Untuk menjalankan Metro saja: `npm start`, lalu tekan `i` setelah simulator siap.
