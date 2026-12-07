# SisaBaik Mobile

Project Expo + TypeScript + Expo Router. Tahap awal menggunakan starter resmi Expo; fitur login dan tiga role belum diimplementasikan.

## Menjalankan di iOS Simulator (Mac)

1. Selesaikan instalasi Xcode dari App Store.
2. Buka Xcode, selesaikan first-launch setup dan instal runtime iOS melalui Settings → Components (atau Platforms, tergantung versi).
3. Di Xcode → Settings → Locations, pilih Xcode pada **Command Line Tools**.
4. Jalankan dari folder project:

   ```sh
   npm install
   npm run ios
   ```

Expo akan membuka iOS Simulator dan menjalankan aplikasi melalui Expo Go **di simulator**. Tidak perlu memasang aplikasi di iPhone fisik atau memiliki akun Apple Developer berbayar.

Jika simulator belum terdeteksi:

```sh
xcode-select -p
xcrun simctl list devices available
```

Developer directory seharusnya mengarah ke `/Applications/Xcode.app/Contents/Developer`, bukan `/Library/Developer/CommandLineTools`.

## Pemeriksaan

```sh
npm run typecheck
npx expo install --check
npx expo-doctor
```

Route berada di `src/app`. Untuk menjalankan Metro saja: `npm start`, lalu tekan `i` setelah simulator siap.
