# SisaBaik Mobile

> **Selamatkan makanan berlebih, sebarkan kebaikan.**
> Aplikasi mobile resmi **SisaBaik** berbasis **Expo (React Native)** & **Supabase** yang menghubungkan penyedia makanan berlebih (*Penyedia Makanan*) dengan *Mitra Penyalur* terverifikasi secara real-time untuk mengurangi pemborosan pangan.

![Expo](https://img.shields.io/badge/Expo-SDK%2058-185DDC?style=flat-square&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.88-2563EB?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20%26%20Realtime-10B981?style=flat-square&logo=supabase&logoColor=white)
![Platform](https://img.shields.io/badge/Platform-iOS%20%7C%20Android%20%7C%20Web-090C12?style=flat-square)

---

## Fitur Utama

### Tiga Peran Terintegrasi (`RoleGuard`)
- **Penyedia Makanan (`provider`)**
  - Buat, edit, dan kelola donasi makanan lengkap dengan foto, kategori, jumlah porsi, batas konsumsi (*freshness*), dan titik lokasi pengambilan.
  - Pantau status klaim & penjemputan, serta bagikan **kode verifikasi 4 digit** ke mitra saat serah terima.
  - Kumpulkan **Poin Kebaikan** (`+10 poin` setiap donasi selesai) dan tukarkan di katalog **Hadiah**.
- **Mitra Penyalur (`partner`)**
  - Jelajahi donasi tersedia dalam mode **Daftar** maupun **Peta interaktif** lengkap dengan estimasi jarak dan indikator kesegaran.
  - Klaim donasi, pantau progres penjemputan (3 tahap), dan selesaikan serah terima dengan verifikasi **kode 4 digit** beserta layar selebrasi dampak.
  - Status **Mitra Terverifikasi** untuk menjaga keamanan penyaluran.
- **Admin (`admin`)**
  - Verifikasi akun mitra penyalur, moderasi donasi & pesanan, pengelolaan pengguna, katalog hadiah, penukaran poin, serta pusat pesan bantuan.

### Pengalaman Mobile Modern
- **Chat Real-Time Permanen**: Percakapan 1-on-1 persisten antar penyedia–mitra dan bantuan admin, lengkap dengan kirim foto, *photo lightbox*, indikator mengetik, dan transisi slide halus.
- **Papan Peringkat Pahlawan Pangan (Leaderboard)**: Podium 3 besar interaktif, statistik kontribusi, dan **Kartu Dampak (Impact Share Card)** siap bagikan ke media sosial.
- **Dwi-Bahasa & Tema Adaptif**: Mendukung **Bahasa Indonesia & English** serta **Light Mode & Deep Obsidian Dark Mode** (termasuk efek kaca *Liquid Glass* di iOS).
- **Animasi Ringan & Aksesibel**: Splash screen animasi logo, *skeleton shimmer* sesuai bentuk tiap halaman, haptic feedback, dan dukungan `prefers-reduced-motion`.

---

## Tech Stack

| Kategori | Teknologi |
| :--- | :--- |
| Framework | Expo SDK 58, React Native 0.88, React 19 (React Compiler) |
| Routing | Expo Router (Typed Routes, File-based Routing) |
| Bahasa | TypeScript |
| Backend & Realtime | Supabase (Auth, PostgreSQL + RLS, Storage, Realtime) |
| Animasi & Visual | React Native Reanimated 4, `react-native-svg`, `expo-glass-effect`, `expo-image` |
| Native Modules | `expo-secure-store`, `expo-location`, `expo-image-picker`, `expo-notifications`, `expo-sharing`, `expo-haptics`, `react-native-maps` |

---

## Struktur Direktori

```text
sisabaik-mobile/
├── assets/               # Ikon aplikasi, splash, dan aset visual
├── docs/                 # Dokumentasi paritas fitur & setup push notification
└── src/
    ├── app/              # Halaman & layout Expo Router
    │   ├── provider/     # Tab & halaman Penyedia Makanan
    │   ├── partner/      # Tab & halaman Mitra Penyalur
    │   ├── admin/        # Tab & halaman Admin
    │   ├── leaderboard.tsx
    │   ├── notifications.tsx
    │   └── onboarding.tsx
    ├── components/       # Komponen UI reusable (HeroCard, ChatInbox, Skeletons, ImpactShareSheet, dll.)
    ├── constants/        # Tema Light/Dark, tipografi Plus Jakarta Sans, spacing
    ├── hooks/            # Custom hooks (theme, color scheme, dll.)
    └── lib/              # Supabase client, auth session, i18n, haptics, upload gambar
```

---

## Mulai Cepat (Local Development)

### 1. Prasyarat
- Node.js 20+ & npm
- Akun & project **Supabase** (berbagi backend yang sama dengan web SisaBaik)
- **Expo Go** di iPhone/Android, atau **Xcode** (iOS Simulator) / **Android Studio** (Emulator)

### 2. Instalasi & Variabel Lingkungan

```sh
git clone <url-repo-anda>
cd sisabaik-mobile
npm install
cp .env.example .env
```

Isi file `.env` dengan URL dan Anon Key publik dari project Supabase Anda:

```env
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<supabase-anon-key>
```

> **Catatan Keamanan:** Variabel `EXPO_PUBLIC_*` ikut terbundel ke aplikasi klien. Jangan pernah menaruh `service_role` key atau secret server di sini. Sesi login pengguna disimpan aman menggunakan `expo-secure-store`.

### 3. Menjalankan Aplikasi

```sh
# Menjalankan Metro dev server (scan QR lewat Expo Go di iPhone/Android)
npm start

# Menjalankan di iOS Simulator (macOS + Xcode)
npm run ios

# Menjalankan di Android Emulator
npm run android

# Menjalankan versi Web
npm run web
```

---

## Build Perangkat dengan EAS

Project Expo `@abdaamariis-team/sisabaik` menggunakan bundle/package ID `id.sisabaik.mobile`.

```sh
# Android APK mandiri (preview)
npx eas-cli@latest build -p android --profile preview

# Android Development Build (terhubung ke Metro di Wi-Fi yang sama)
npx eas-cli@latest build -p android --profile development
npx expo start --dev-client

# iOS Development Build untuk iPhone fisik
npx eas-cli@latest device:create
npx eas-cli@latest build -p ios --profile development
```

Untuk konfigurasi Push Notification (FCM/APNs) dan Google Maps Android sebelum build ulang, lihat [docs/feature-parity.md](docs/feature-parity.md#device-push-setup).

---

## Pemeriksaan Kualitas Kode

```sh
npm run typecheck          # TypeScript check (tsc --noEmit)
npm run lint               # ESLint (expo lint)
npx expo install --check   # Cek kompatibilitas paket Expo SDK
npx expo-doctor            # Diagnosa konfigurasi & dependensi
```

---

## Lisensi

Hak cipta © SisaBaik.
